import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';

/**
 * Authorization middleware for AI Observability & Evaluation endpoints.
 * Restricts access strictly to workspace administrators (OWNER or ADMIN).
 * Regular MEMBER accounts cannot view platform/workspace execution telemetry.
 */
export function requireObservabilityAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const role = req.tenant?.role;
  if (!req.user || !req.tenant) {
    return next(ApiError.unauthorized('Authentication required.'));
  }
  if (role !== 'OWNER' && role !== 'ADMIN') {
    return next(
      ApiError.forbidden(
        'Administrator privileges are required to access AI observability and evaluation metrics.',
        'OBSERVABILITY_ADMIN_REQUIRED'
      )
    );
  }
  next();
}
