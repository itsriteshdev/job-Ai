import { z } from 'zod';

export const jobIdParamSchema = z.object({
  jobId: z.string().uuid('Invalid job identifier format'),
});

export const analysisIdParamSchema = z.object({
  analysisId: z.string().uuid('Invalid analysis identifier format'),
});

export const analyzeJobBodySchema = z
  .object({
    sync: z.boolean().optional().default(true),
  })
  .default({ sync: true });

export const jobSkillCategoryEnum = z.enum([
  'PROGRAMMING_LANGUAGE',
  'FRAMEWORK',
  'LIBRARY',
  'DATABASE',
  'CLOUD',
  'DEVELOPER_TOOL',
  'TECHNOLOGY',
  'TESTING_TOOL',
  'OTHER_TECHNICAL',
  'SOFT_SKILL',
]);

export const skillRequirementTypeEnum = z.enum(['MANDATORY', 'PREFERRED']);
export const skillImportanceEnum = z.enum(['HIGH', 'MEDIUM', 'LOW']);

export const aiEmploymentTypeEnum = z
  .enum(['FULL_TIME', 'PART_TIME', 'INTERNSHIP', 'FREELANCE', 'CONTRACT'])
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const aiRemoteTypeEnum = z
  .enum(['ONSITE', 'HYBRID', 'REMOTE', 'UNSPECIFIED'])
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const nullableString = z
  .string()
  .nullable()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : null));

const nullableInt = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  });

const nullableBoolean = z
  .boolean()
  .nullable()
  .optional()
  .transform((v) => (v === undefined ? null : v));

const stringList = z
  .array(z.string())
  .nullable()
  .optional()
  .transform((arr) => (arr ?? []).map((s) => s.trim()).filter(Boolean));

const skillItemSchema = z.object({
  skillName: z.string().trim().min(1).max(120),
  category: jobSkillCategoryEnum.optional().default('OTHER_TECHNICAL'),
  requirementType: skillRequirementTypeEnum.optional().default('PREFERRED'),
  importance: skillImportanceEnum.optional().default('MEDIUM'),
  evidence: nullableString,
});

const evidenceEntrySchema = z.object({
  description: z.string().trim().min(1).max(1000),
  isMandatory: z.boolean().optional().default(false),
  evidence: nullableString,
});

export const aiJobAnalysisSchema = z.object({
  basicInfo: z.object({
    jobTitle: nullableString,
    companyName: nullableString,
    jobCategory: nullableString,
    department: nullableString,
    employmentType: aiEmploymentTypeEnum,
    remoteType: aiRemoteTypeEnum,
    jobLocation: nullableString,
  }),
  summary: nullableString,
  technicalSkills: z.array(skillItemSchema).optional().default([]),
  softSkills: z.array(skillItemSchema).optional().default([]),
  education: z.object({
    minimumEducation: nullableString,
    requiredDegree: nullableString,
    preferredDegree: nullableString,
    specializations: stringList,
    certifications: stringList,
    otherEligibility: stringList,
    evidence: nullableString,
  }),
  experience: z.object({
    experienceMin: nullableInt,
    experienceMax: nullableInt,
    fresherEligible: nullableBoolean,
    internshipEligible: nullableBoolean,
    industryExperience: nullableString,
    projectExperience: nullableString,
    evidence: nullableString,
  }),
  responsibilities: stringList,
  qualifications: z.array(evidenceEntrySchema).optional().default([]),
  preferredQualifications: z.array(evidenceEntrySchema).optional().default([]),
  additionalInfo: z.object({
    salaryMin: nullableInt,
    salaryMax: nullableInt,
    salaryCurrency: nullableString,
    benefits: stringList,
    applicationDeadline: nullableString,
    travelRequirements: nullableString,
    noticePeriod: nullableString,
    additionalRequirements: stringList,
  }),
});

export type AiJobAnalysisOutput = z.infer<typeof aiJobAnalysisSchema>;
