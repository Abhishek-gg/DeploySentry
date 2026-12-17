import { z } from 'zod';

const objectId = z.string().regex(/^[\da-f]{24}$/i, 'Invalid ID');

export const createDeploymentSchema = z.object({
  serviceId: objectId,
  version: z.string().trim().min(1).max(100),
  environment: z.enum(['development', 'staging', 'production']),
  status: z.enum(['SUCCESS', 'FAILED']),
  commitHash: z.string().trim().min(1).max(128).optional(),
  deployedAt: z.string().datetime({ offset: true }).optional()
}).strict();

export const deploymentIdSchema = z.object({ id: objectId });
export const deploymentServiceIdSchema = z.object({ id: objectId });
export const deploymentFiltersSchema = z.object({
  serviceId: objectId.optional(),
  environment: z.enum(['development', 'staging', 'production']).optional(),
  status: z.enum(['SUCCESS', 'FAILED']).optional()
}).strict();
export const serviceDeploymentFiltersSchema = z.object({
  environment: z.enum(['development', 'staging', 'production']).optional(),
  status: z.enum(['SUCCESS', 'FAILED']).optional()
}).strict();
