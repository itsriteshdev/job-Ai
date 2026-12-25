import { z } from 'zod';
import {
  optionalDateSchema,
  optionalTrimmedText,
  requiredDateSchema,
  stringArraySchema,
} from '../../utils/validation';

export const employmentTypeSchema = z.enum([
  'FULL_TIME',
  'PART_TIME',
  'INTERNSHIP',
  'FREELANCE',
  'CONTRACT',
]);

export const createExperienceSchema = z
  .object({
    company: z.string().trim().min(1, 'Company name is required').max(160),
    jobTitle: z.string().trim().min(1, 'Job title is required').max(160),
    employmentType: employmentTypeSchema.default('FULL_TIME'),
    location: optionalTrimmedText(120, 'Location'),
    startDate: requiredDateSchema,
    endDate: optionalDateSchema,
    isCurrent: z.boolean().optional().default(false),
    responsibilities: stringArraySchema,
    achievements: stringArraySchema,
    technologies: stringArraySchema,
  })
  .refine(
    (d) =>
      d.isCurrent ||
      !d.endDate ||
      !(d.endDate instanceof Date) ||
      d.endDate.getTime() >= d.startDate.getTime(),
    {
      message: 'End date cannot be earlier than start date',
      path: ['endDate'],
    }
  );

export const updateExperienceSchema = createExperienceSchema;

export type CreateExperienceInput = z.infer<typeof createExperienceSchema>;
export type UpdateExperienceInput = z.infer<typeof updateExperienceSchema>;
