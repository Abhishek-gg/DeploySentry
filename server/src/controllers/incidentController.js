import Incident from '../models/Incident.js';
import Service from '../models/Service.js';
import {
  incidentFiltersSchema,
  incidentIdSchema,
  incidentServiceIdSchema,
  serviceIncidentFiltersSchema
} from '../validation/incidentSchemas.js';

function sendValidationError(res, error) {
  return res.status(400).json({
    error: 'Invalid request',
    details: error.issues.map(({ path, message }) => ({ path: path.join('.'), message }))
  });
}

function presentIncident(incident) {
  const value = incident.toObject();
  const deployments = value.possibleDeploymentIds ?? [];
  delete value.possibleDeploymentIds;
  return {
    ...value,
    possibleCorrelations: {
      type: 'TEMPORAL_ASSOCIATION',
      windowMinutes: 30,
      causeConfirmed: false,
      note: 'These deployments were recorded within 30 minutes before the incident opened; temporal proximity does not prove cause.',
      deployments: deployments.filter(Boolean).map((deployment) => ({
        id: deployment._id.toString(),
        version: deployment.version,
        environment: deployment.environment,
        status: deployment.status,
        commitHash: deployment.commitHash,
        deployedAt: deployment.deployedAt
      }))
    }
  };
}

const correlationPopulation = {
  path: 'possibleDeploymentIds',
  select: 'version environment status commitHash deployedAt'
};

export async function listIncidents(req, res, next) {
  try {
    const parsed = incidentFiltersSchema.safeParse(req.query);
    if (!parsed.success) return sendValidationError(res, parsed.error);

    const filter = { userId: req.auth.userId, ...parsed.data };
    const incidents = await Incident.find(filter).populate(correlationPopulation).sort({ startedAt: -1 });
    return res.status(200).json({ incidents: incidents.map(presentIncident) });
  } catch (error) {
    return next(error);
  }
}

export async function getIncident(req, res, next) {
  try {
    const parsed = incidentIdSchema.safeParse(req.params);
    if (!parsed.success) return sendValidationError(res, parsed.error);

    const incident = await Incident.findOne({ _id: parsed.data.id, userId: req.auth.userId })
      .populate(correlationPopulation);
    if (!incident) return res.status(404).json({ error: 'Incident not found' });
    return res.status(200).json({ incident: presentIncident(incident) });
  } catch (error) {
    return next(error);
  }
}

export async function listServiceIncidents(req, res, next) {
  try {
    const parsedId = incidentServiceIdSchema.safeParse(req.params);
    if (!parsedId.success) return sendValidationError(res, parsedId.error);
    const parsedFilters = serviceIncidentFiltersSchema.safeParse(req.query);
    if (!parsedFilters.success) return sendValidationError(res, parsedFilters.error);

    const service = await Service.findOne({ _id: parsedId.data.id, userId: req.auth.userId }).select('_id');
    if (!service) return res.status(404).json({ error: 'Service not found' });

    const incidents = await Incident.find({
      userId: req.auth.userId,
      serviceId: service._id,
      ...parsedFilters.data
    }).populate(correlationPopulation).sort({ startedAt: -1 });
    return res.status(200).json({ incidents: incidents.map(presentIncident) });
  } catch (error) {
    return next(error);
  }
}
