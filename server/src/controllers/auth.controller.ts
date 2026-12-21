import type { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { AppSettings, RefreshToken, User } from '../models';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors';
import {
  REFRESH_COOKIE_NAME,
  getRefreshCookieOptions,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt';
import { recordAudit } from '../services/audit.service';
import type { AuthenticatedRequest } from '../types';

const BCRYPT_ROUNDS = 10;

async function issueSession(
  res: Response,
  user: {
    _id: unknown;
    name: string;
    email: string;
    role: 'ADMIN' | 'REVIEWER' | 'EMPLOYEE';
    department: string;
    jobTitle: string;
  },
  req: Request
) {
  const userId = String(user._id);
  const accessToken = signAccessToken({
    sub: userId,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  const { token: refreshToken, jti, expiresAt } = signRefreshToken(userId);
  await RefreshToken.create({
    userId,
    tokenHash: hashToken(refreshToken),
    jti,
    expiresAt,
    userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300),
    ipAddress: String(req.ip ?? '').slice(0, 80),
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions(expiresAt));

  return {
    accessToken,
    user: {
      id: userId,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      jobTitle: user.jobTitle,
    },
  };
}

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body as { email: string; password: string };
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  if (!user) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (!user.isActive) {
    throw new AppError(403, 'Your account has been deactivated. Contact an administrator.', 'ACCOUNT_DISABLED');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const session = await issueSession(res, user, req);
  return sendSuccess(res, session);
});

export const register = asyncHandler(async (req: Request, res: Response) => {
  const settings = await AppSettings.findOne({ key: 'global' }).lean();
  if (!settings?.allowPublicRegistration) {
    throw new AppError(
      403,
      'Public self-registration is disabled. Please ask your administrator to create an account.',
      'REGISTRATION_DISABLED'
    );
  }

  const { name, email, password, department, jobTitle } = req.body as {
    name: string;
    email: string;
    password: string;
    department?: string;
    jobTitle?: string;
  };

  const exists = await User.findOne({ email: email.toLowerCase() }).lean();
  if (exists) {
    throw new AppError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  // SECURITY: Public registration can ONLY ever create EMPLOYEE accounts, never ADMIN/REVIEWER
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role: 'EMPLOYEE',
    department: department || 'General',
    jobTitle: jobTitle || 'Team Member',
    isActive: true,
    lastLoginAt: new Date(),
  });

  await recordAudit({
    actor: { id: String(user._id), name: user.name, email: user.email, role: user.role },
    action: 'USER_REGISTERED',
    entityType: 'USER',
    entityId: String(user._id),
    summary: `${user.name} registered as an EMPLOYEE`,
  });

  const session = await issueSession(res, user, req);
  return sendSuccess(res, session, 201);
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!token) {
    throw new AppError(401, 'Refresh token missing', 'REFRESH_REQUIRED');
  }

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    throw new AppError(401, 'Refresh token expired or invalid', 'REFRESH_INVALID');
  }

  const tokenHash = hashToken(token);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored || stored.revokedAt || stored.expiresAt.getTime() < Date.now()) {
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    throw new AppError(401, 'Session has expired. Please log in again.', 'SESSION_REVOKED');
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    stored.revokedAt = new Date();
    await stored.save();
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    throw new AppError(401, 'Account unavailable', 'ACCOUNT_DISABLED');
  }

  // Rotate refresh token
  const { token: newRefreshToken, jti, expiresAt } = signRefreshToken(String(user._id));
  const newHash = hashToken(newRefreshToken);
  stored.revokedAt = new Date();
  stored.replacedByTokenHash = newHash;
  await stored.save();

  await RefreshToken.create({
    userId: user._id,
    tokenHash: newHash,
    jti,
    expiresAt,
    userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300),
    ipAddress: String(req.ip ?? '').slice(0, 80),
  });

  res.cookie(REFRESH_COOKIE_NAME, newRefreshToken, getRefreshCookieOptions(expiresAt));

  const accessToken = signAccessToken({
    sub: String(user._id),
    email: user.email,
    name: user.name,
    role: user.role,
  });

  return sendSuccess(res, {
    accessToken,
    user: user.toJSON(),
  });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (token) {
    await RefreshToken.updateOne(
      { tokenHash: hashToken(token), revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }
  res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
  return sendSuccess(res, { message: 'Logged out successfully' });
});

export const me = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const user = await User.findById(req.user!.id);
  if (!user) {
    throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
  }
  return sendSuccess(res, user.toJSON());
});
