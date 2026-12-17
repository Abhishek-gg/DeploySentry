import Service from '../models/Service.js';
import { serviceIdSchema } from '../validation/serviceSchemas.js';
import { runHealthCheck } from '../services/healthCheckExecutor.js';

export async function triggerServiceCheck(req, res, next) {
  const parsed = serviceIdSchema.safeParse(req.params);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid request',
      details: parsed.error.issues.map(({ path, message }) => ({ path: path.join('.'), message }))
    });
  }

  try {
    const service = await Service.findOne({ _id: parsed.data.id, userId: req.auth.userId });
    if (!service) return res.status(404).json({ error: 'Service not found' });

    const result = await runHealthCheck(service);
    if (result.skipped) return res.status(409).json({ error: 'A health check is already in progress' });
    return res.status(200).json({ healthCheck: result.healthCheck });
  } catch (error) {
    return next(error);
  }
}
