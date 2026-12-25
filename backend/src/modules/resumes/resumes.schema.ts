import { z } from 'zod';
import { skillCategorySchema, skillLevelSchema } from '../skills/skills.schema';
import { employmentTypeSchema } from '../experience/experience.schema';
import {
  optionalPhoneSchema,
  optionalTrimmedText,
  optionalUrlSchema,
} from '../../utils/validation';

export const confirmExtractionSchema = z.object({
  personalInfo: z
    .object({
      fullName: optionalTrimmedText(120, 'Full name'),
      phone: optionalPhoneSchema,
      location: optionalTrimmedText(120, 'Location'),
      linkedinUrl: optionalUrlSchema,
      githubUrl: optionalUrlSchema,
      portfolioUrl: optionalUrlSchema,
      headline: optionalTrimmedText(160, 'Headline'),
    })
    .optional(),
  professionalSummary: optionalTrimmedText(2000, 'Professional summary'),
  skills: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(100),
        category: skillCategorySchema.optional().default('TECHNICAL'),
        level: skillLevelSchema.optional().default('INTERMEDIATE'),
        yearsExperience: z.coerce.number().min(0).max(60).optional().nullable(),
        include: z.boolean().optional().default(true),
      })
    )
    .optional()
    .default([]),
  education: z
    .array(
      z.object({
        institution: z.string().trim().min(1).max(160),
        degree: z.string().trim().min(1).max(120).optional().default('Degree'),
        specialization: optionalTrimmedText(120, 'Specialization'),
        startYear: z.coerce.number().int().min(1950).max(new Date().getFullYear() + 10).optional().nullable(),
        endYear: z.coerce.number().int().min(1950).max(new Date().getFullYear() + 10).optional().nullable(),
        isCurrent: z.boolean().optional().default(false),
        grade: optionalTrimmedText(40, 'Grade / CGPA'),
        include: z.boolean().optional().default(true),
      })
    )
    .optional()
    .default([]),
  experience: z
    .array(
      z.object({
        company: z.string().trim().min(1).max(160),
        jobTitle: z.string().trim().min(1).max(160),
        employmentType: employmentTypeSchema.optional().default('FULL_TIME'),
        location: optionalTrimmedText(120, 'Location'),
        startDate: z.string().trim().optional().nullable(),
        endDate: z.string().trim().optional().nullable(),
        isCurrent: z.boolean().optional().default(false),
        responsibilities: z.array(z.string().trim().min(1).max(300)).optional().default([]),
        achievements: z.array(z.string().trim().min(1).max(300)).optional().default([]),
        technologies: z.array(z.string().trim().min(1).max(100)).optional().default([]),
        include: z.boolean().optional().default(true),
      })
    )
    .optional()
    .default([]),
  projects: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        description: z.string().trim().min(1).max(2000),
        technologies: z.array(z.string().trim().min(1).max(100)).optional().default([]),
        githubUrl: optionalUrlSchema,
        liveUrl: optionalUrlSchema,
        role: optionalTrimmedText(120, 'Role'),
        include: z.boolean().optional().default(true),
      })
    )
    .optional()
    .default([]),
  certifications: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        issuingOrganization: z.string().trim().min(1).max(160).optional().default('Issuer'),
        issueDate: z.string().trim().optional().nullable(),
        credentialId: optionalTrimmedText(120, 'Credential ID'),
        credentialUrl: optionalUrlSchema,
        include: z.boolean().optional().default(true),
      })
    )
    .optional()
    .default([]),
});

export type ConfirmExtractionInput = z.infer<typeof confirmExtractionSchema>;
