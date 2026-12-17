import { z } from 'zod';

const objectId = z.string().regex(/^[\da-f]{24}$/i, 'Invalid ID');

export const incidentIdSchema = z.object({ id: objectId });
export const incidentServiceIdSchema = z.object({ id: objectId });
export const incidentFiltersSchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED']).optional(),
  serviceId: objectId.optional()
}).strict();
export const serviceIncidentFiltersSchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED']).optional()
}).strict();
