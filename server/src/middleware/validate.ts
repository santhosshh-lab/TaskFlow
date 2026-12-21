import type { NextFunction, Request, Response } from 'express';
import { type ZodTypeAny, ZodError } from 'zod';
import { AppError } from '../utils/errors';

interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        return next(
          new AppError(400, 'Validation failed', 'VALIDATION_ERROR', err.flatten().fieldErrors)
        );
      }
      next(err);
    }
  };
}
