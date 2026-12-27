import type { NextFunction, Request, Response } from 'express';
import { type ZodTypeAny, ZodError } from 'zod';
import { ApiError } from '../utils/apiError';

interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body ?? {});
      }
      if (schemas.query) {
        const parsedQuery = schemas.query.parse(req.query);
        // Express 5 exposes req.query as a getter returning a fresh object each access.
        req.validatedQuery = parsedQuery as Record<string, unknown>;
      }
      if (schemas.params) {
        const parsedParams = schemas.params.parse(req.params);
        Object.assign(req.params, parsedParams);
      }
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.issues.map((issue) => ({
          field: issue.path.join('.') || undefined,
          message: issue.message,
        }));
        next(ApiError.validation('Invalid request data', details));
        return;
      }
      next(err);
    }
  };
}
