import { z } from 'zod';
import {
  optionalDateSchema,
  optionalTrimmedText,
  optionalUrlSchema,
  requiredDateSchema,
} from '../../utils/validation';

export const createCertificationSchema = z.object({
  name: z.string().trim().min(1, 'Certification name is required').max(160),
  issuingOrganization: z.string().trim().min(1, 'Issuing organization is required').max(160),
  issueDate: requiredDateSchema,
  expiryDate: optionalDateSchema,
  credentialId: optionalTrimmedText(120, 'Credential ID'),
  credentialUrl: optionalUrlSchema,
});

export const updateCertificationSchema = createCertificationSchema;

export type CreateCertificationInput = z.infer<typeof createCertificationSchema>;
export type UpdateCertificationInput = z.infer<typeof updateCertificationSchema>;
