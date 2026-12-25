import { z } from 'zod';

export const updateNotificationPreferencesSchema = z.object({
  emailEnabled: z.boolean(),
  inAppEnabled: z.boolean(),
  browserEnabled: z.boolean(),
  jobMatchAlerts: z.boolean().optional(),
  applicationUpdates: z.boolean().optional(),
  weeklyDigest: z.boolean().optional(),
});

export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;
