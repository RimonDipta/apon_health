import { z } from 'zod';

export const PATIENT_GENDERS = [
  'MALE',
  'FEMALE',
  'OTHER',
  'PREFER_NOT_TO_SAY',
] as const;

export const patientIdParamSchema = z.object({
  id: z.string().uuid('Valid patient UUID is required'),
});

export const searchPatientsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  branchId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const registerPatientSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'dateOfBirth must be YYYY-MM-DD'),
  gender: z.enum(PATIENT_GENDERS),
  phone: z.string().trim().min(6).max(32),
  email: z.string().trim().email().toLowerCase().optional().or(z.literal('')),
  address: z.string().trim().max(320).optional(),
  bloodGroup: z.string().trim().max(8).optional(),
  emergencyContactName: z.string().trim().max(160).optional(),
  emergencyContactPhone: z.string().trim().max(32).optional(),
  branchId: z.string().uuid().optional(),
});

export const updatePatientSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().min(6).max(32).optional(),
  email: z
    .string()
    .trim()
    .email()
    .toLowerCase()
    .nullable()
    .optional()
    .or(z.literal('')),
  address: z.string().trim().max(320).nullable().optional(),
  bloodGroup: z.string().trim().max(8).nullable().optional(),
  emergencyContactName: z.string().trim().max(160).nullable().optional(),
  emergencyContactPhone: z.string().trim().max(32).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const linkBranchSchema = z.object({
  branchId: z.string().uuid().optional(),
  notes: z.string().trim().max(500).optional(),
});

export type SearchPatientsQuery = z.infer<typeof searchPatientsQuerySchema>;
export type RegisterPatientInput = z.infer<typeof registerPatientSchema>;
export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;
export type LinkBranchInput = z.infer<typeof linkBranchSchema>;
