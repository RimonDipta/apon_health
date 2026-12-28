import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { requireAuth, requirePermissions } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { AppError } from '../../utils/AppError.js';

export const auditRouter = Router();
auditRouter.use(requireAuth);

const listAuditQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  action: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

auditRouter.get(
  '/',
  requirePermissions('audit:read'),
  validateRequest({ query: listAuditQuerySchema }),
  async (req: Request, res: Response) => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const query = (res.locals.validatedQuery ?? {
      page: 1,
      limit: 25,
    }) as z.infer<typeof listAuditQuerySchema>;

    let branchIds: string[] | undefined;
    if (req.user.role === 'SUPER_ADMIN') {
      branchIds = query.branchId ? [query.branchId] : undefined;
    } else {
      if (
        query.branchId &&
        !req.user.allowedBranchIds.includes(query.branchId) &&
        req.user.branchId !== query.branchId
      ) {
        throw new AppError(
          'Access restricted to your assigned branch',
          403,
          'BRANCH_ACCESS_DENIED',
        );
      }
      branchIds = query.branchId
        ? [query.branchId]
        : req.user.allowedBranchIds.length > 0
          ? req.user.allowedBranchIds
          : req.user.branchId
            ? [req.user.branchId]
            : [];
    }

    const where = {
      ...(branchIds ? { branchId: { in: branchIds } } : {}),
      ...(query.action ? { action: { contains: query.action } } : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await prisma.$transaction([
      prisma.auditLog.findMany({
        where,
        include: {
          actorUser: { select: { id: true, fullName: true, email: true } },
          branch: { select: { id: true, code: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.status(200).json({
      success: true,
      data: { items, total, page: query.page, limit: query.limit },
    });
  },
);
