import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { AppError } from '../../utils/AppError.js';
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications.service.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

const idParamSchema = z.object({ id: z.string().uuid() });

notificationsRouter.get('/', async (req: Request, res: Response) => {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const unreadOnly = req.query.unreadOnly === 'true';
  const data = await listUserNotifications(req.user.userId, unreadOnly);
  res.status(200).json({ success: true, data });
});

notificationsRouter.patch(
  '/:id/read',
  validateRequest({ params: idParamSchema }),
  async (req: Request, res: Response) => {
    if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    await markNotificationRead(req.user.userId, String(req.params.id));
    res.status(200).json({ success: true, data: { updated: true } });
  },
);

notificationsRouter.patch('/read-all', async (req: Request, res: Response) => {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  await markAllNotificationsRead(req.user.userId);
  res.status(200).json({ success: true, data: { updated: true } });
});
