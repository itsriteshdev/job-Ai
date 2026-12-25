import { z } from 'zod';
import {
  optionalDateSchema,
  optionalTrimmedText,
  optionalUrlSchema,
  stringArraySchema,
} from '../../utils/validation';

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(160),
  description: z.string().trim().min(5, 'Project description is required').max(2000),
  technologies: stringArraySchema,
  githubUrl: optionalUrlSchema,
  liveUrl: optionalUrlSchema,
  startDate: optionalDateSchema,
  endDate: optionalDateSchema,
  role: optionalTrimmedText(120, 'Project role'),
  achievements: stringArraySchema,
  displayOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

export const updateProjectSchema = createProjectSchema;

export const reorderProjectsSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1).max(200),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type ReorderProjectsInput = z.infer<typeof reorderProjectsSchema>;
