import { z } from 'zod';

export const createJobSchema = z.object({
  category: z.string().min(1, 'categoryRequired'),
  description: z.string().trim().min(10, 'descriptionTooShort'),
  locationAddress: z.string().trim().min(5, 'addressTooShort'),
  // Shown to workers browsing the open feed instead of the exact address,
  // which stays hidden until a worker actually takes the job (see
  // apps/mobile/app/(worker)/job-feed.tsx).
  township: z.enum(
    ['aungmyethazan', 'chanayethazan', 'maha_aungmye', 'chan_mya_tharsi', 'pyigyidagon', 'amarapura', 'patheingyi'],
    { errorMap: () => ({ message: 'townshipRequired' }) }
  ),
  locationCoords: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
    })
    .optional(),
  photoUris: z.array(z.string()).max(5, 'tooManyPhotos').optional(),
  estimatedAmount: z.number().nonnegative().default(0),
  paymentMethod: z.enum(['cash', 'kbzpay', 'wavepay', 'card']).default('cash'),
  // Both unset means "as soon as possible" (today, whenever a worker
  // accepts) — the same as before scheduling existed. When one is set the
  // other must be too; there's no such thing as a date with no time window
  // or a window with no date.
  scheduledDate: z.string().optional(),
  scheduledWindow: z.enum(['morning', 'afternoon', 'evening']).optional(),
});
export type CreateJobInput = z.infer<typeof createJobSchema>;

export const updateJobStatusSchema = z.object({
  jobId: z.string().uuid(),
  status: z.enum(['requested', 'assigned', 'in_progress', 'completed', 'cancelled']),
});
export type UpdateJobStatusInput = z.infer<typeof updateJobStatusSchema>;
