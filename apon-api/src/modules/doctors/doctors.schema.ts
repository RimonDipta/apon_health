import { z } from 'zod';

const timeHmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM 24h format');

export const doctorIdParamSchema = z.object({
  id: z.string().uuid('Valid doctor UUID is required'),
});

export const listDoctorsQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  specialization: z.string().trim().max(120).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const createDoctorSchema = z.object({
  userId: z.string().uuid('Valid user UUID is required'),
  bmdcRegNo: z.string().trim().min(3).max(64),
  specialization: z.string().trim().min(2).max(120),
  qualification: z.string().trim().min(2).max(200),
  defaultConsultationFee: z.coerce.number().nonnegative(),
});

export const updateDoctorSchema = z.object({
  specialization: z.string().trim().min(2).max(120).optional(),
  qualification: z.string().trim().min(2).max(200).optional(),
  defaultConsultationFee: z.coerce.number().nonnegative().optional(),
  isActive: z.boolean().optional(),
});

export const createDoctorScheduleSchema = z.object({
  branchId: z.string().uuid(),
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startTime: timeHmSchema,
  endTime: timeHmSchema,
  breakStartTime: timeHmSchema.optional(),
  breakEndTime: timeHmSchema.optional(),
  slotDurationMinutes: z.coerce.number().int().min(5).max(120).default(15),
  consultationFee: z.coerce.number().nonnegative(),
  roomNumber: z.string().trim().max(32).optional(),
});

export const createScheduleExceptionSchema = z.object({
  branchId: z.string().uuid().nullable().optional(),
  exceptionType: z.enum(['UNAVAILABLE', 'HOLIDAY', 'TEMPORARY_HOURS']),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  reason: z.string().trim().min(3).max(320),
});

export const doctorSlotsQuerySchema = z.object({
  branchId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
});

export type ListDoctorsQuery = z.infer<typeof listDoctorsQuerySchema>;
export type CreateDoctorInput = z.infer<typeof createDoctorSchema>;
export type UpdateDoctorInput = z.infer<typeof updateDoctorSchema>;
export type CreateDoctorScheduleInput = z.infer<typeof createDoctorScheduleSchema>;
export type CreateScheduleExceptionInput = z.infer<
  typeof createScheduleExceptionSchema
>;
export type DoctorSlotsQuery = z.infer<typeof doctorSlotsQuerySchema>;
