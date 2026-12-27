import { z } from 'zod';
import { optionalTrimmedText } from '../../utils/validation';

export const savedJobStatusSchema = z.enum([
  'SAVED',
  'SHORTLISTED',
  'PREPARING',
  'APPLIED',
  'ARCHIVED',
]);

export const saveJobSchema = z.object({
  notes: optionalTrimmedText(2000, 'Notes'),
  status: savedJobStatusSchema.optional().default('SAVED'),
});

export const updateSavedJobSchema = z.object({
  notes: optionalTrimmedText(2000, 'Notes'),
  status: savedJobStatusSchema.optional(),
});

export const jobIdParamSchema = z.object({
  jobId: z.string().uuid('Invalid job identifier format'),
});

export type SaveJobInput = z.infer<typeof saveJobSchema>;
export type UpdateSavedJobInput = z.infer<typeof updateSavedJobSchema>;
