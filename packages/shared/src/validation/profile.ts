import { z } from 'zod';
import { phoneNumberSchema } from './auth';

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'fullNameRequired').optional(),
  phoneNumber: phoneNumberSchema.optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const updateWorkerProfileSchema = z.object({
  skills: z.array(z.string().min(1)).min(1, 'skillsRequired').optional(),
  isAvailable: z.boolean().optional(),
  payoutInfo: z.record(z.unknown()).optional(),
});
export type UpdateWorkerProfileInput = z.infer<typeof updateWorkerProfileSchema>;
