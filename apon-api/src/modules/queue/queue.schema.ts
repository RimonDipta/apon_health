import { z } from 'zod';

export const QUEUE_STATUSES = [
  'WAITING',
  'CALLED',
  'IN_PROGRESS',
  'COMPLETED',
  'SKIPPED',
  'CANCELLED',
] as const;

export const queueIdParamSchema = z.object({
  id: z.string().uuid('Valid queue entry UUID is required'),
});

export const listQueueQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  doctorId: z.string().uuid().optional(),
  status: z.enum(QUEUE_STATUSES).optional(),
});

export const checkInQueueSchema = z.object({
  branchId: z.string().uuid().optional(),
  patientId: z.string().uuid(),
  doctorId: z.string().uuid().optional(),
  appointmentId: z.string().uuid().optional(),
  departmentCode: z.string().trim().min(2).max(32).default('GENERAL'),
  priority: z.coerce.number().int().min(0).max(10).default(0),
});

export const callNextQueueSchema = z.object({
  branchId: z.string().uuid().optional(),
  doctorId: z.string().uuid().optional(),
  departmentCode: z.string().trim().max(32).optional(),
});

export type ListQueueQuery = z.infer<typeof listQueueQuerySchema>;
export type CheckInQueueInput = z.infer<typeof checkInQueueSchema>;
export type CallNextQueueInput = z.infer<typeof callNextQueueSchema>;
