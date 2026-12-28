import { Router, type Request, type Response } from 'express';
import { requireAuth, requireRoles } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { AppError } from '../../utils/AppError.js';
import {
  analyticsQuerySchema,
  type AnalyticsQuery,
} from './analytics.schema.js';
import { getAnalyticsOverviewService } from './analytics.service.js';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

analyticsRouter.get(
  '/overview',
  requireRoles('SUPER_ADMIN', 'BRANCH_ADMIN', 'DOCTOR'),
  validateRequest({ query: analyticsQuerySchema }),
  async (req: Request, res: Response) => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }
    const data = await getAnalyticsOverviewService(
      req.user,
      (res.locals.validatedQuery ?? { range: 'today' }) as AnalyticsQuery,
    );
    res.status(200).json({ success: true, data });
  },
);
