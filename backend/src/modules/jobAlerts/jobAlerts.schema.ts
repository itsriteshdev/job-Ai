import { z } from 'zod';
import { employmentTypeSchema } from '../experience/experience.schema';
import { experienceLevelSchema, remoteTypeSchema } from '../jobs/jobs.schema';
import { optionalTrimmedText, stringArraySchema } from '../../utils/validation';

export const alertFrequencySchema = z.enum(['INSTANT', 'DAILY', 'WEEKLY']);

export const createJobAlertSchema = z.object({
  alertName: z.string().trim().min(2, 'Alert name is required').max(120),
  keywords: stringArraySchema,
  locations: stringArraySchema,
  employmentTypes: z.array(employmentTypeSchema).optional().default([]),
  experienceLevel: optionalTrimmedText(40, 'Experience level').refine(
    (v) => !v || experienceLevelSchema.safeParse(v).success,
    { message: 'Experience level must be entry, mid, senior, or lead' }
  ),
  remotePreference: remoteTypeSchema.optional().nullable().transform((v) => v ?? null),
  frequency: alertFrequencySchema.optional().default('DAILY'),
  isActive: z.boolean().optional().default(true),
});

export const updateJobAlertSchema = createJobAlertSchema;

export type CreateJobAlertInput = z.infer<typeof createJobAlertSchema>;
export type UpdateJobAlertInput = z.infer<typeof updateJobAlertSchema>;
