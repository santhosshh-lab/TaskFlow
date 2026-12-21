import type { NextFunction, Response } from 'express';
import { User } from '../models';
import { AppError } from '../utils/errors';
import { verifyAccessToken } from '../utils/jwt';
import type { AuthenticatedRequest, Role } from '../types';

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required', 'AUTH_REQUIRED');
    }

    const token = header.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'Authentication token missing', 'AUTH_REQUIRED');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(401, 'Access token is invalid or expired', 'TOKEN_EXPIRED');
    }

    const user = await User.findById(payload.sub).select(
      '_id name email role department jobTitle isActive'
    );
    if (!user) {
      throw new AppError(401, 'Account not found', 'AUTH_REQUIRED');
    }
    if (!user.isActive) {
      throw new AppError(403, 'Your account has been deactivated', 'ACCOUNT_DISABLED');
    }

    req.user = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
      department: user.department,
      jobTitle: user.jobTitle,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function authorize(...allowedRoles: Role[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required', 'AUTH_REQUIRED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          403,
          'You do not have permission to perform this action',
          'FORBIDDEN'
        )
      );
    }
    next();
  };
}
