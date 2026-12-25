import { z } from 'zod';

export const updateTenantNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters long')
    .max(120, 'Workspace name cannot exceed 120 characters'),
});

export type UpdateTenantNameInput = z.infer<typeof updateTenantNameSchema>;
