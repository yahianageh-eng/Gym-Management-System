import { AppError } from './errorHandler.js';

/**
 * Enforces role-based access control on backend routes.
 * Must be placed after `authenticate`.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(403, 'You do not have permission to perform this action.')
      );
    }
    return next();
  };
}
