import { z } from 'zod';
import { USER_ROLES } from '../../types/auth.types.js';

export const userIdParamsSchema = z.object({
  id: z.string().uuid('Valid user UUID is required'),
});

export const patientIdParamsSchema = z.object({
  patientId: z.string().uuid('Valid patient UUID is required'),
});

export const listUsersQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  role: z.enum(USER_ROLES).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().trim().max(100).optional(),
});

export const createUserSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().min(6).max(32).optional(),
  role: z.enum(USER_ROLES),
  primaryBranchId: z.string().uuid().nullable().optional(),
  branchIds: z.array(z.string().uuid()).optional(),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().min(6).max(32).nullable().optional(),
  primaryBranchId: z.string().uuid().nullable().optional(),
});

export const assignRoleSchema = z.object({
  role: z.enum(USER_ROLES),
});

export const assignBranchesSchema = z.object({
  branchIds: z.array(z.string().uuid()).min(1, 'At least one branch is required'),
  primaryBranchId: z.string().uuid().optional(),
});

export const updateStatusSchema = z.object({
  isActive: z.boolean(),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type AssignRoleInput = z.infer<typeof assignRoleSchema>;
export type AssignBranchesInput = z.infer<typeof assignBranchesSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
