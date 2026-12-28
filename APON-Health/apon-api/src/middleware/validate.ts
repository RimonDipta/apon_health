import type { NextFunction, Request, Response } from 'express';
import type { AnyZodObject, ZodTypeAny } from 'zod';

interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

/**
 * Validates request body, query, and/or route params against Zod schemas.
 * Note: Express 5 defines `req.query` as a getter, so validated query data is
 * stored on `res.locals.validatedQuery` rather than overwriting `req.query`.
 */
export function validateRequest(schemas: ValidationSchemas | AnyZodObject) {
  const normalized: ValidationSchemas =
    'parseAsync' in schemas ? { body: schemas } : schemas;

  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (normalized.params) {
        req.params = (await normalized.params.parseAsync(
          req.params,
        )) as Request['params'];
      }
      if (normalized.query) {
        res.locals.validatedQuery = await normalized.query.parseAsync(req.query);
      }
      if (normalized.body) {
        req.body = await normalized.body.parseAsync(req.body);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
