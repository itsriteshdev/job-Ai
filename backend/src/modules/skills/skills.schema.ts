import { z } from 'zod';

export const skillCategorySchema = z.enum([
  'TECHNICAL',
  'PROGRAMMING_LANGUAGE',
  'FRAMEWORK',
  'DATABASE',
  'TOOL',
  'SOFT_SKILL',
]);

export const skillLevelSchema = z.enum([
  'BEGINNER',
  'INTERMEDIATE',
  'ADVANCED',
  'EXPERT',
]);

export const createSkillSchema = z.object({
  name: z.string().trim().min(1, 'Skill name is required').max(100),
  category: skillCategorySchema.default('TECHNICAL'),
  level: skillLevelSchema.default('INTERMEDIATE'),
  yearsExperience: z.coerce
    .number()
    .min(0, 'Years of experience cannot be negative')
    .max(60)
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  isVerified: z.boolean().optional().default(true),
});

export const updateSkillSchema = z.object({
  category: skillCategorySchema.optional(),
  level: skillLevelSchema.optional(),
  yearsExperience: z.coerce
    .number()
    .min(0)
    .max(60)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v)),
  isVerified: z.boolean().optional(),
});

export const listSkillsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: skillCategorySchema.optional(),
});

export type CreateSkillInput = z.infer<typeof createSkillSchema>;
export type UpdateSkillInput = z.infer<typeof updateSkillSchema>;
