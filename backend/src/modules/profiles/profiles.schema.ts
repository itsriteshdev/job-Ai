import { z } from 'zod';
import {
  optionalPhoneSchema,
  optionalTrimmedText,
  optionalUrlSchema,
} from '../../utils/validation';

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters long')
    .max(120, 'Full name cannot exceed 120 characters'),
  headline: optionalTrimmedText(160, 'Professional headline'),
  phone: optionalPhoneSchema,
  location: optionalTrimmedText(120, 'Location'),
  linkedinUrl: optionalUrlSchema,
  githubUrl: optionalUrlSchema,
  portfolioUrl: optionalUrlSchema,
  bio: optionalTrimmedText(2000, 'Professional summary'),
  professionalSummary: optionalTrimmedText(2000, 'Professional summary'),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
