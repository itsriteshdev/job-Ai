import { z } from 'zod';
import { employmentTypeSchema } from '../experience/experience.schema';
import {
  optionalDateSchema,
  optionalTrimmedText,
  optionalUrlSchema,
  stringArraySchema,
} from '../../utils/validation';

export const remoteTypeSchema = z.enum(['ONSITE', 'HYBRID', 'REMOTE', 'UNSPECIFIED']);
export const experienceLevelSchema = z.enum(['entry', 'mid', 'senior', 'lead']);
export const jobSortBySchema = z.enum(['newest', 'oldest', 'salaryHigh', 'company']);

export const listJobsQuerySchema = z.object({
  search: z.string().trim().max(160).optional(),
  keyword: z.string().trim().max(160).optional(),
  company: z.string().trim().max(160).optional(),
  department: z.string().trim().max(160).optional(),
  location: z.string().trim().max(120).optional(),
  remoteType: remoteTypeSchema.optional(),
  employmentType: employmentTypeSchema.optional(),
  experienceLevel: experienceLevelSchema.optional(),
  source: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  sortBy: jobSortBySchema.default('newest'),
});

export const manualJobSchema = z
  .object({
    title: z.string().trim().min(2, 'Job title is required').max(200),
    companyName: z.string().trim().min(1, 'Company name is required').max(160),
    companyWebsite: optionalUrlSchema,
    companyLogoUrl: optionalUrlSchema,
    description: z.string().trim().min(10, 'Job description must be at least 10 characters').max(15000),
    location: optionalTrimmedText(160, 'Location'),
    remoteType: remoteTypeSchema.optional().default('UNSPECIFIED'),
    employmentType: employmentTypeSchema.optional().nullable().transform((v) => v ?? null),
    experienceMin: z.coerce.number().int().min(0).max(40).optional().nullable().transform((v) => v ?? null),
    experienceMax: z.coerce.number().int().min(0).max(40).optional().nullable().transform((v) => v ?? null),
    salaryMin: z.coerce.number().int().min(0).optional().nullable().transform((v) => v ?? null),
    salaryMax: z.coerce.number().int().min(0).optional().nullable().transform((v) => v ?? null),
    salaryCurrency: optionalTrimmedText(10, 'Currency'),
    requiredSkills: stringArraySchema,
    jobUrl: optionalUrlSchema,
    sourceName: z.string().trim().max(80).optional().default('manual'),
    sourceJobId: optionalTrimmedText(160, 'Source job ID'),
    postedAt: optionalDateSchema,
    expiresAt: optionalDateSchema,
  })
  .refine(
    (d) =>
      d.experienceMin === null ||
      d.experienceMax === null ||
      d.experienceMax >= d.experienceMin,
    { message: 'Maximum experience cannot be less than minimum experience', path: ['experienceMax'] }
  )
  .refine(
    (d) =>
      d.salaryMin === null ||
      d.salaryMax === null ||
      d.salaryMax >= d.salaryMin,
    { message: 'Maximum salary cannot be less than minimum salary', path: ['salaryMax'] }
  );

export const submitJobUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .url('Please enter a valid http(s) job URL')
    .max(1024),
  autoSave: z.boolean().optional().default(false),
});

export type ListJobsQuery = z.infer<typeof listJobsQuerySchema>;
export type ManualJobInput = z.infer<typeof manualJobSchema>;
export type SubmitJobUrlInput = z.infer<typeof submitJobUrlSchema>;
