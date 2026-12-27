import { z } from 'zod';

export const aiWorkflowTypeSchema = z.enum([
  'RESUME_EXTRACTION',
  'JOB_ANALYSIS',
  'SKILL_MATCHING',
  'RESUME_GENERATION',
]);

export const aiExecutionStatusSchema = z.enum([
  'SUCCESS',
  'FAILED',
  'VALIDATION_FAILED',
  'TIMEOUT',
  'RATE_LIMITED',
  'OCR_REQUIRED',
]);

export const observabilityDateRangeQuerySchema = z.object({
  from: z.string().trim().max(40).optional(),
  to: z.string().trim().max(40).optional(),
  workflowType: aiWorkflowTypeSchema.optional(),
  modelName: z.string().trim().max(100).optional(),
});

export const listExecutionsQuerySchema = observabilityDateRangeQuerySchema.extend({
  status: aiExecutionStatusSchema.optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const executionIdParamSchema = z.object({
  id: z.string().uuid('Invalid execution ID format'),
});
