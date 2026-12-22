import { z } from 'zod';

export const studentProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  mobile: z
    .string()
    .trim()
    .max(24, 'Phone number is too long')
    .optional()
    .or(z.literal('')),
  organization: z.string().trim().max(160).optional().or(z.literal('')),
  educationQualification: z.string().trim().max(120).optional().or(z.literal('')),
  experience: z.string().trim().max(120).optional().or(z.literal('')),
  acceptedTerms: z.boolean().optional(),
});

export const emailLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const emailSignUpSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Za-z]/, 'Password must contain at least one letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    mobile: z
      .string()
      .trim()
      .max(24, 'Phone number is too long')
      .optional()
      .or(z.literal('')),
    organization: z.string().trim().max(160).optional().or(z.literal('')),
    educationQualification: z.string().trim().max(120).optional().or(z.literal('')),
    experience: z.string().trim().max(120).optional().or(z.literal('')),
    acceptedTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the Terms & Conditions and Privacy Policy' }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});
