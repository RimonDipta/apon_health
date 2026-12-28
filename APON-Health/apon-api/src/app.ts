import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { openApiSpec } from './docs/openapi.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { requestLogger } from './middleware/requestLogger.js';
import {
  apiRateLimiter,
  corsMiddleware,
  helmetMiddleware,
} from './middleware/security.js';
import { analyticsRouter } from './modules/analytics/analytics.routes.js';
import { appointmentsRouter } from './modules/appointments/appointments.routes.js';
import { auditRouter } from './modules/audit/audit.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { billingRouter } from './modules/billing/billing.routes.js';
import { diagnosticsRouter } from './modules/diagnostics/diagnostics.routes.js';
import { doctorsRouter } from './modules/doctors/doctors.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { patientsRouter } from './modules/patients/patients.routes.js';
import { queueRouter } from './modules/queue/queue.routes.js';
import { usersRouter } from './modules/users/users.routes.js';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(requestLogger);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use(csrfProtection);

  app.use('/api/v1', apiRateLimiter);
  app.get('/api/v1/openapi.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/patients', patientsRouter);
  app.use('/api/v1/doctors', doctorsRouter);
  app.use('/api/v1/appointments', appointmentsRouter);
  app.use('/api/v1/queue', queueRouter);
  app.use('/api/v1/diagnostics', diagnosticsRouter);
  app.use('/api/v1/billing', billingRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/audit', auditRouter);
  app.use('/api/v1/notifications', notificationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
