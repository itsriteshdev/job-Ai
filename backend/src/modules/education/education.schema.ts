import { z } from 'zod';
import { optionalTrimmedText } from '../../utils/validation';

const currentYear = new Date().getFullYear() + 10;

export const createEducationSchema = z
  .object({
    institution: z.string().trim().min(2, 'Institution name is required').max(160),
    degree: z.string().trim().min(2, 'Degree is required').max(120),
    specialization: optionalTrimmedText(120, 'Specialization'),
    startYear: z.coerce.number().int().min(1950).max(currentYear),
    endYear: z.coerce
      .number()
      .int()
      .min(1950)
      .max(currentYear)
      .optional()
      .nullable()
      .transform((v) => v ?? null),
    isCurrent: z.boolean().optional().default(false),
    grade: optionalTrimmedText(40, 'Grade / CGPA'),
    description: optionalTrimmedText(1000, 'Description'),
  })
  .refine((d) => d.isCurrent || !d.endYear || d.endYear >= d.startYear, {
    message: 'End year cannot be before start year',
    path: ['endYear'],
  });

export const updateEducationSchema = createEducationSchema;

export type CreateEducationInput = z.infer<typeof createEducationSchema>;
export type UpdateEducationInput = z.infer<typeof updateEducationSchema>;
