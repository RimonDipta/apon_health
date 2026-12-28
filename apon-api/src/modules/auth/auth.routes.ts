import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { authRateLimiter } from '../../middleware/security.js';
import { validateRequest } from '../../middleware/validate.js';
import {
  csrfController,
  loginController,
  logoutController,
  meController,
  refreshController,
  revokeSessionsController,
} from './auth.controller.js';
import { loginSchema } from './auth.schema.js';

export const authRouter = Router();

authRouter.get('/csrf', csrfController);
authRouter.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  loginController,
);
authRouter.post('/refresh', authRateLimiter, refreshController);
authRouter.post('/logout', logoutController);
authRouter.post('/revoke-sessions', requireAuth, revokeSessionsController);
authRouter.get('/me', requireAuth, meController);
