import Deployment from '../models/Deployment.js';
import Service from '../models/Service.js';
import {
  createDeploymentSchema,
  deploymentFiltersSchema,
  deploymentIdSchema,
  deploymentServiceIdSchema,
  serviceDeploymentFiltersSchema
} from '../validation/deploymentSchemas.js';

function sendValidationError(res, error) {
  return res.status(400).json({
    error: 'Invalid request',
    details: error.issues.map(({ path, message }) => ({ path: path.join('.'), message }))
  });
}

export async function createDeployment(req, res, next) {
  const parsed = createDeploymentSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const service = await Service.findOne({ _id: parsed.data.serviceId, userId: req.auth.userId }).select('_id');
    if (!service) return res.status(404).json({ error: 'Service not found' });

    const deployment = await Deployment.create({
      ...parsed.data,
      userId: req.auth.userId,
      deployedAt: parsed.data.deployedAt ? new Date(parsed.data.deployedAt) : new Date()
    });
    return res.status(201).json({ deployment });
  } catch (error) {
    return next(error);
  }
}

export async function listDeployments(req, res, next) {
  try {
    const parsed = deploymentFiltersSchema.safeParse(req.query);
    if (!parsed.success) return sendValidationError(res, parsed.error);

    const deployments = await Deployment.find({ userId: req.auth.userId, ...parsed.data })
      .sort({ deployedAt: -1 });
    return res.status(200).json({ deployments });
  } catch (error) {
    return next(error);
  }
}

export async function getDeployment(req, res, next) {
  try {
    const parsed = deploymentIdSchema.safeParse(req.params);
    if (!parsed.success) return sendValidationError(res, parsed.error);

    const deployment = await Deployment.findOne({ _id: parsed.data.id, userId: req.auth.userId });
    if (!deployment) return res.status(404).json({ error: 'Deployment not found' });
    return res.status(200).json({ deployment });
  } catch (error) {
    return next(error);
  }
}

export async function listServiceDeployments(req, res, next) {
  try {
    const parsedId = deploymentServiceIdSchema.safeParse(req.params);
    if (!parsedId.success) return sendValidationError(res, parsedId.error);
    const parsedFilters = serviceDeploymentFiltersSchema.safeParse(req.query);
    if (!parsedFilters.success) return sendValidationError(res, parsedFilters.error);

    const service = await Service.findOne({ _id: parsedId.data.id, userId: req.auth.userId }).select('_id');
    if (!service) return res.status(404).json({ error: 'Service not found' });

    const deployments = await Deployment.find({
      userId: req.auth.userId,
      serviceId: service._id,
      ...parsedFilters.data
    }).sort({ deployedAt: -1 });
    return res.status(200).json({ deployments });
  } catch (error) {
    return next(error);
  }
}
