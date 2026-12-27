import { z } from 'zod';

export const DEFAULT_SECTION_ORDER = [
  'summary',
  'skills',
  'experience',
  'projects',
  'education',
  'certifications',
  'optional',
] as const;

export const resumeSectionKeySchema = z.enum(DEFAULT_SECTION_ORDER);

export const resumeTemplateKeySchema = z.enum([
  'ats-classic',
  'modern-professional',
  'minimal',
  'developer',
]);

const optionalString = z.string().trim().max(500).nullable().optional().transform((v) => (v && v.length > 0 ? v : null));

const stringList = z
  .array(z.string().trim().max(600))
  .default([])
  .transform((arr) => arr.filter(Boolean));

export const resumeContentSchema = z.object({
  personalInfo: z.object({
    fullName: z.string().trim().min(1).max(160),
    email: z.string().trim().email().max(255),
    phone: optionalString.default(null),
    location: optionalString.default(null),
    linkedinUrl: optionalString.default(null),
    githubUrl: optionalString.default(null),
    portfolioUrl: optionalString.default(null),
    headline: optionalString.default(null),
  }),
  professionalSummary: z.string().trim().max(2000).default(''),
  skills: z.object({
    programmingLanguages: stringList,
    frameworks: stringList,
    databases: stringList,
    developerTools: stringList,
    cloudTechnologies: stringList,
    otherTechnicalSkills: stringList,
    softSkills: stringList,
  }),
  experience: z
    .array(
      z.object({
        company: z.string().trim().min(1).max(160),
        jobTitle: z.string().trim().min(1).max(160),
        employmentType: z.string().trim().max(40).default('FULL_TIME'),
        location: optionalString.default(null),
        startDate: z.string().trim().min(1).max(40),
        endDate: optionalString.default(null),
        isCurrent: z.boolean().default(false),
        responsibilities: stringList,
        achievements: stringList,
        technologies: stringList,
      })
    )
    .default([]),
  projects: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        description: z.string().trim().max(1500).default(''),
        role: optionalString.default(null),
        technologies: stringList,
        achievements: stringList,
        githubUrl: optionalString.default(null),
        liveUrl: optionalString.default(null),
      })
    )
    .default([]),
  education: z
    .array(
      z.object({
        institution: z.string().trim().min(1).max(160),
        degree: z.string().trim().min(1).max(120),
        specialization: optionalString.default(null),
        startYear: z.coerce.number().int().min(1950).max(2100),
        endYear: z.coerce.number().int().min(1950).max(2100).nullable().optional().default(null),
        isCurrent: z.boolean().default(false),
        grade: optionalString.default(null),
      })
    )
    .default([]),
  certifications: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        issuingOrganization: z.string().trim().min(1).max(160),
        issueDate: z.string().trim().min(1).max(40),
        credentialId: optionalString.default(null),
        credentialUrl: optionalString.default(null),
      })
    )
    .default([]),
  optionalSections: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(80),
        heading: z.string().trim().min(1).max(120),
        items: stringList,
      })
    )
    .default([]),
  sectionOrder: z
    .array(resumeSectionKeySchema)
    .default([...DEFAULT_SECTION_ORDER])
    .transform((order) => {
      const seen = new Set<string>();
      const cleaned = order.filter((k) => {
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      for (const k of DEFAULT_SECTION_ORDER) {
        if (!seen.has(k)) cleaned.push(k);
      }
      return cleaned;
    }),
});

export const aiResumeOutputSchema = z.object({
  professionalSummary: z.string().trim().max(1500).nullable().optional(),
  skills: z
    .object({
      programmingLanguages: z.array(z.string()).optional().default([]),
      frameworks: z.array(z.string()).optional().default([]),
      databases: z.array(z.string()).optional().default([]),
      developerTools: z.array(z.string()).optional().default([]),
      cloudTechnologies: z.array(z.string()).optional().default([]),
      otherTechnicalSkills: z.array(z.string()).optional().default([]),
      softSkills: z.array(z.string()).optional().default([]),
    })
    .optional(),
  experience: z
    .array(
      z.object({
        company: z.string().trim().min(1),
        jobTitle: z.string().trim().min(1),
        responsibilities: z.array(z.string()).optional().default([]),
        achievements: z.array(z.string()).optional().default([]),
      })
    )
    .optional()
    .default([]),
  projects: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        description: z.string().trim().max(1200).optional().default(''),
        achievements: z.array(z.string()).optional().default([]),
      })
    )
    .optional()
    .default([]),
});

export const generateResumeBodySchema = z.object({
  jobId: z.string().uuid('Invalid job ID format'),
  templateKey: resumeTemplateKeySchema.optional().default('ats-classic'),
  title: z.string().trim().min(2).max(180).optional(),
});

export const updateGeneratedResumeBodySchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  templateKey: resumeTemplateKeySchema.optional(),
  templateId: z.string().uuid('Invalid template ID').optional(),
  content: resumeContentSchema.optional(),
  note: z.string().trim().max(255).optional(),
});

export const generatedResumeIdParamSchema = z.object({
  id: z.string().uuid('Invalid generated resume ID'),
});

export const resumeExportDownloadParamSchema = z.object({
  id: z.string().uuid('Invalid generated resume ID'),
  exportId: z.string().uuid('Invalid export ID'),
});

export const listGeneratedResumesQuerySchema = z.object({
  jobId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
});
