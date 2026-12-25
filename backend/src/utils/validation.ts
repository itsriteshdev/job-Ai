import { z } from 'zod';

export const optionalUrlSchema = z
  .string()
  .trim()
  .max(255, 'URL cannot exceed 255 characters')
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) => {
      if (!value) return true;
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Please enter a valid http(s) URL' }
  );

export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(40, 'Phone number cannot exceed 40 characters')
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) => {
      if (!value) return true;
      return /^[+()0-9\s.-]{6,40}$/.test(value);
    },
    { message: 'Please enter a valid phone number' }
  );

export const optionalTrimmedText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} cannot exceed ${max} characters`)
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null));

export const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => {
    if (!value || value.length === 0) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'INVALID_DATE' : date;
  })
  .refine((value) => value !== 'INVALID_DATE', {
    message: 'Please provide a valid date',
  });

export const requiredDateSchema = z
  .string()
  .trim()
  .min(1, 'Date is required')
  .transform((value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  })
  .refine((value): value is Date => value instanceof Date, {
    message: 'Please provide a valid date',
  });

export const stringArraySchema = z
  .array(z.string().trim().min(1).max(200))
  .max(50, 'Too many items')
  .optional()
  .default([]);

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid identifier format'),
});
