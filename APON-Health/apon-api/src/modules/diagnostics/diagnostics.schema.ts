import { z } from 'zod';

export const itemIdParamSchema = z.object({
  itemId: z.string().uuid('Valid diagnostic order item UUID is required'),
});

export const createDiagnosticTestSchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
  sampleType: z.string().trim().min(2).max(80),
  turnaroundHours: z.coerce.number().int().min(1).max(720).default(24),
  basePrice: z.coerce.number().nonnegative(),
});

export const listDiagnosticOrdersQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  patientId: z.string().uuid().optional(),
  status: z
    .enum([
      'ORDERED',
      'SAMPLE_COLLECTED',
      'IN_PROCESSING',
      'PENDING_APPROVAL',
      'APPROVED',
      'RELEASED',
      'REJECTED',
      'CANCELLED',
    ])
    .optional(),
});

export const createDiagnosticOrderSchema = z.object({
  branchId: z.string().uuid().optional(),
  patientId: z.string().uuid(),
  orderedByDoctorId: z.string().uuid().optional(),
  appointmentId: z.string().uuid().optional(),
  testIds: z.array(z.string().uuid()).min(1, 'Select at least one test'),
  clinicalNotes: z.string().trim().max(1000).optional(),
});

export const collectSampleSchema = z.object({
  sampleBarcode: z.string().trim().min(4).max(64).optional(),
});

export const rejectSampleSchema = z.object({
  reason: z.string().trim().min(3).max(320),
});

export const enterResultSchema = z.object({
  resultSummary: z.string().trim().min(2).max(2000),
  resultPayload: z.record(z.unknown()).optional(),
  attachment: z
    .object({
      fileName: z.string().trim().min(1).max(180),
      mimeType: z.string().trim().min(1).max(100),
      base64Content: z.string().min(4),
    })
    .optional(),
});

export type CreateDiagnosticTestInput = z.infer<typeof createDiagnosticTestSchema>;
export type ListDiagnosticOrdersQuery = z.infer<
  typeof listDiagnosticOrdersQuerySchema
>;
export type CreateDiagnosticOrderInput = z.infer<
  typeof createDiagnosticOrderSchema
>;
export type CollectSampleInput = z.infer<typeof collectSampleSchema>;
export type RejectSampleInput = z.infer<typeof rejectSampleSchema>;
export type EnterResultInput = z.infer<typeof enterResultSchema>;
