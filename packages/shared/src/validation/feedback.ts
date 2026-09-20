import { z } from 'zod';

export const FEEDBACK_CATEGORIES = ['bug', 'suggestion', 'compliment', 'other'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const submitFeedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES),
  message: z.string().trim().min(5, 'feedbackMessageRequired').max(2000, 'feedbackMessageTooLong'),
});
export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;
