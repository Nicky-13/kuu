import { z } from 'zod';

export const submitNrcSchema = z.object({
  nrcNumber: z.string().trim().min(5, 'nrcNumberTooShort'),
  photoUri: z.string().min(1).optional(),
});
export type SubmitNrcInput = z.infer<typeof submitNrcSchema>;
