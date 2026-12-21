import type { Response } from 'express';
import bcrypt from 'bcrypt';
import { RefreshToken, Task, User } from '../models';
import { AppError, asyncHandler, isValidObjectId, parsePagination, sendSuccess } from '../utils/errors';
import { recordAudit } from '../services/audit.service';
import { createNotification } from '../services/notification.service';
import type { AuthenticatedRequest, Role } from '../types';

const BCRYPT_ROUNDS = 10;

export const listUsers = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { search, role, isActive } = req.query as Record<string, string | undefined>;
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 50, 100);

  const filter: Record<string, unknown> = {};
  if (role && ['ADMIN', 'REVIEWER', 'EMPLOYEE'].includes(role)) {
    filter.role = role;
  }
  if (isActive === 'true') filter.isActive = true;
  if (isActive === 'false') filter.isActive = false;

  // Non-admins only fetch active users for assignment/approver pickers with minimal fields
  if (req.user!.role !== 'ADMIN') {
    filter.isActive = true;
  }

  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { department: regex }, { jobTitle: regex }];
  }

  const projection =
    req.user!.role === 'ADMIN'
      ? '-passwordHash'
      : 'name email role department jobTitle isActive';

  const [users, total] = await Promise.all([
    User.find(filter)
      .select(projection)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const data = users.map((u) => ({
    ...u,
    id: String(u._id),
    _id: undefined,
    __v: undefined,
  }));

  return sendSuccess(res, data, 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  });
});

export const getUserById = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid user ID', 'INVALID_ID');

  const user = await User.findById(id).select('-passwordHash').lean();
  if (!user) throw new AppError(404, 'User not found', 'USER_NOT_FOUND');

  const [assignedCount, createdCount, pendingReviewCount] = await Promise.all([
    Task.countDocuments({ assignedTo: id }),
    Task.countDocuments({ createdBy: id }),
    Task.countDocuments({
      currentReviewerId: id,
      status: { $in: ['PENDING_APPROVAL', 'IN_REVIEW'] },
    }),
  ]);

  return sendSuccess(res, {
    ...user,
    id: String(user._id),
    _id: undefined,
    __v: undefined,
    stats: { assignedCount, createdCount, pendingReviewCount },
  });
});

export const createUser = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { name, email, password, role, department, jobTitle, isActive } = req.body as {
    name: string;
    email: string;
    password: string;
    role: Role;
    department: string;
    jobTitle: string;
    isActive: boolean;
  };

  const exists = await User.findOne({ email: email.toLowerCase() }).lean();
  if (exists) {
    throw new AppError(409, 'A user with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role,
    department,
    jobTitle,
    isActive,
  });

  await recordAudit({
    actor: req.user!,
    action: 'USER_CREATED',
    entityType: 'USER',
    entityId: String(user._id),
    summary: `${req.user!.name} created user ${user.name} (${user.email}) with role ${user.role}`,
    metadata: { role: user.role, department: user.department },
  });

  return sendSuccess(res, user.toJSON(), 201);
});

export const updateUser = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid user ID', 'INVALID_ID');

  const user = await User.findById(id);
  if (!user) throw new AppError(404, 'User not found', 'USER_NOT_FOUND');

  const { name, role, department, jobTitle, password } = req.body as {
    name?: string;
    role?: Role;
    department?: string;
    jobTitle?: string;
    password?: string;
  };

  const previousRole = user.role;
  if (name !== undefined) user.name = name;
  if (department !== undefined) user.department = department;
  if (jobTitle !== undefined) user.jobTitle = jobTitle;
  if (role !== undefined) {
    if (String(user._id) === req.user!.id && role !== 'ADMIN') {
      throw new AppError(400, 'You cannot remove your own ADMIN role', 'CANNOT_DEMOTE_SELF');
    }
    user.role = role;
  }
  if (password) {
    user.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  }

  await user.save();

  const roleChanged = role !== undefined && role !== previousRole;
  await recordAudit({
    actor: req.user!,
    action: roleChanged ? 'USER_ROLE_CHANGED' : 'USER_UPDATED',
    entityType: 'USER',
    entityId: String(user._id),
    summary: roleChanged
      ? `${req.user!.name} changed ${user.name}'s role from ${previousRole} to ${user.role}`
      : `${req.user!.name} updated profile for ${user.name}`,
    metadata: roleChanged ? { previousRole, newRole: user.role } : undefined,
  });

  if (roleChanged) {
    await createNotification({
      userId: user._id,
      type: 'USER_UPDATED',
      title: 'Your role has been updated',
      message: `${req.user!.name} updated your TaskFlow role from ${previousRole} to ${user.role}.`,
      entityType: 'USER',
      entityId: user._id,
      link: '/dashboard',
    });
  }

  return sendSuccess(res, user.toJSON());
});

export const updateUserStatus = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new AppError(400, 'Invalid user ID', 'INVALID_ID');

  const { isActive } = req.body as { isActive: boolean };
  if (String(id) === req.user!.id && !isActive) {
    throw new AppError(400, 'You cannot deactivate your own account', 'CANNOT_DEACTIVATE_SELF');
  }

  const user = await User.findByIdAndUpdate(
    id,
    { $set: { isActive } },
    { new: true }
  );
  if (!user) throw new AppError(404, 'User not found', 'USER_NOT_FOUND');

  if (!isActive) {
    await RefreshToken.updateMany(
      { userId: id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }

  await recordAudit({
    actor: req.user!,
    action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    entityType: 'USER',
    entityId: String(user._id),
    summary: `${req.user!.name} ${isActive ? 'activated' : 'deactivated'} user ${user.name} (${user.email})`,
  });

  return sendSuccess(res, user.toJSON());
});
