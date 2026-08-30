import { z } from 'zod';

/**
 * Messages here are i18n dictionary keys (under `validation.*`), not display
 * text — screens translate `issue.message` via `t(`validation.${message}`)`
 * before showing it, so these strings must match a key in every locale's
 * Dictionary['validation'].
 */

/** Myanmar mobile numbers: local (09xxxxxxxxx) or E.164 (+959xxxxxxxxx). */
export const phoneNumberSchema = z
  .string()
  .trim()
  .regex(/^(\+?95|0)?9\d{7,9}$/, 'phoneInvalid');

export const emailSchema = z.string().trim().email('emailInvalid');

export const passwordSchema = z
  .string()
  .min(8, 'passwordTooShort')
  .regex(/[A-Za-z]/, 'passwordNeedsLetter')
  .regex(/[0-9]/, 'passwordNeedsNumber');

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, 'fullNameRequired'),
  phoneNumber: phoneNumberSchema,
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(['customer', 'worker']).default('customer'),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  identifier: z.string().trim().min(1, 'identifierRequired'),
  password: z.string().min(1, 'passwordRequired'),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const verifyEmailSchema = z.object({
  email: emailSchema,
  token: z.string().length(6, 'otpCodeLength'),
});
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
