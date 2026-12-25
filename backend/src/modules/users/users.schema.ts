import { z } from 'zod';

export const updatePrivacySettingsSchema = z.object({
  profileVisibility: z.enum(['PRIVATE', 'WORKSPACE']),
  allowAnalytics: z.boolean(),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required to delete your account').max(128),
  confirmation: z.literal('DELETE', {
    errorMap: () => ({ message: 'Please type DELETE to confirm account deletion' }),
  }),
});

export type UpdatePrivacySettingsInput = z.infer<typeof updatePrivacySettingsSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
