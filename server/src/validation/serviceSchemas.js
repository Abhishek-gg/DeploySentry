import { z } from 'zod';
import { isSafeHealthUrl } from '@deploysentry/shared/health-url';

const healthUrlSchema = z.string().trim().superRefine((value, context) => {
  if (!isSafeHealthUrl(value)) {
    context.addIssue({ code: 'custom', message: 'Must be an HTTP or HTTPS URL with a public host' });
  }
});

export const createServiceSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  healthUrl: healthUrlSchema,
  checkInterval: z.number().int().min(30).optional(),
  isActive: z.boolean().optional()
}).strict();

export const updateServiceSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100).optional(),
  healthUrl: healthUrlSchema.optional(),
  checkInterval: z.number().int().min(30).optional(),
  isActive: z.boolean().optional()
}).strict().refine((value) => Object.keys(value).length > 0, {
  message: 'At least one field must be provided'
});

export const serviceIdSchema = z.object({
  id: z.string().regex(/^[\da-f]{24}$/i, 'Invalid service ID')
});

export const healthCheckHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50)
}).strict();
