import Incident from '../models/Incident.js';
import HealthCheck from '../models/HealthCheck.js';
import ServiceHealthState from '../models/ServiceHealthState.js';
import Deployment from '../models/Deployment.js';

const FAILURE_THRESHOLD = 3;
const RECOVERY_THRESHOLD = 2;
let stateIndexes;
let incidentIndexes;

async function ensureState(service) {
  stateIndexes ??= ServiceHealthState.init();
  incidentIndexes ??= Incident.init();
  await Promise.all([stateIndexes, incidentIndexes]);

  let state = await ServiceHealthState.findOne({ serviceId: service._id });
  if (state) return state;

  const lastExistingCheck = await HealthCheck.findOne({
    serviceId: service._id,
    sequence: { $exists: true }
  })
    .sort({ sequence: -1 })
    .select('_id sequence')
    .lean();
  try {
    return await ServiceHealthState.create({
      serviceId: service._id,
      userId: service.userId,
      lastProcessedCheckId: lastExistingCheck?._id ?? null,
      lastAssignedSequence: lastExistingCheck?.sequence ?? 0,
      lastProcessedSequence: lastExistingCheck?.sequence ?? 0
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    state = await ServiceHealthState.findOne({ serviceId: service._id });
    if (!state) throw error;
    return state;
  }
}

async function findCurrentIncident(state, serviceId) {
  let incident = state.openIncidentId
    ? await Incident.findById(state.openIncidentId).select('+lastProcessedCheckId')
    : null;
  if (incident?.status === 'OPEN') return incident;
  if (!incident) {
    incident = await Incident.findOne({ serviceId, status: 'OPEN' }).select('+lastProcessedCheckId');
  }
  return incident;
}

async function openIncident(service, state, check, failureCount) {
  const correlationWindowStart = new Date(check.checkedAt.getTime() - 30 * 60 * 1000);
  const recentDeployments = await Deployment.find({
    serviceId: service._id,
    userId: service.userId,
    deployedAt: { $gte: correlationWindowStart, $lte: check.checkedAt }
  }).select('_id');

  try {
    return await Incident.create({
      serviceId: service._id,
      userId: service.userId,
      title: `${service.name} is experiencing an outage`,
      status: 'OPEN',
      severity: 'HIGH',
      startedAt: check.checkedAt,
      resolvedAt: null,
      failureCount,
      recoveryCount: 0,
      lastFailureAt: check.checkedAt,
      possibleDeploymentIds: recentDeployments.map(({ _id }) => _id),
      lastProcessedCheckId: check._id
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    return Incident.findOne({ serviceId: service._id, status: 'OPEN' }).select('+lastProcessedCheckId');
  }
}

async function applyCheck(service, state, check) {
  let incident = await findCurrentIncident(state, service._id);

  // A crash may have happened after resolving the incident but before saving the cursor.
  if (incident?.status === 'RESOLVED') {
    if (incident.lastProcessedCheckId?.equals(check._id)) {
      state.openIncidentId = null;
      state.consecutiveFailureCount = 0;
      state.recoveryCount = 0;
      state.lastProcessedCheckId = check._id;
      await state.save();
      return;
    }
    incident = null;
  }

  if (incident?.status === 'OPEN') {
    state.openIncidentId = incident._id;
    if (incident.lastProcessedCheckId?.equals(check._id)) {
      state.recoveryCount = incident.recoveryCount;
      state.lastProcessedCheckId = check._id;
      await state.save();
      return;
    }

    if (check.status === 'DOWN') {
      const updated = await Incident.findOneAndUpdate(
        { _id: incident._id, status: 'OPEN', lastProcessedCheckId: { $ne: check._id } },
        {
          $inc: { failureCount: 1 },
          $set: { recoveryCount: 0, lastFailureAt: check.checkedAt, lastProcessedCheckId: check._id }
        },
        { new: true }
      ).select('+lastProcessedCheckId');
      incident = updated ?? await Incident.findById(incident._id).select('+lastProcessedCheckId');
      state.recoveryCount = 0;
    } else {
      const nextRecoveryCount = incident.recoveryCount + 1;
      const resolves = nextRecoveryCount >= RECOVERY_THRESHOLD;
      const update = {
        $set: {
          recoveryCount: nextRecoveryCount,
          lastProcessedCheckId: check._id,
          ...(resolves ? { status: 'RESOLVED', resolvedAt: check.checkedAt } : {})
        }
      };
      incident = await Incident.findOneAndUpdate(
        { _id: incident._id, status: 'OPEN', lastProcessedCheckId: { $ne: check._id } },
        update,
        { new: true }
      ).select('+lastProcessedCheckId');
      if (!incident) incident = await Incident.findById(state.openIncidentId).select('+lastProcessedCheckId');
      state.recoveryCount = incident?.recoveryCount ?? 0;
    }

    if (incident?.status === 'RESOLVED') {
      state.openIncidentId = null;
      state.consecutiveFailureCount = 0;
      state.recoveryCount = 0;
    }
    state.lastProcessedCheckId = check._id;
    await state.save();
    return;
  }

  state.openIncidentId = null;
  state.recoveryCount = 0;
  if (check.status === 'UP') {
    state.consecutiveFailureCount = 0;
    state.lastProcessedCheckId = check._id;
    await state.save();
    return;
  }

  const nextFailureCount = state.consecutiveFailureCount + 1;
  if (nextFailureCount >= FAILURE_THRESHOLD) {
    incident = await openIncident(service, state, check, nextFailureCount);
    if (incident) {
      state.openIncidentId = incident._id;
      state.consecutiveFailureCount = incident.failureCount;
      state.recoveryCount = incident.recoveryCount;
    } else {
      state.consecutiveFailureCount = nextFailureCount;
    }
  } else {
    state.consecutiveFailureCount = nextFailureCount;
  }
  state.lastProcessedCheckId = check._id;
  await state.save();
}

/** Initialize a durable cursor before a check can be persisted. */
export async function initializeIncidentState(service) {
  return ensureState(service);
}

/** Assigns a durable, per-service ordering key while the executor lock is held. */
export async function allocateHealthCheckSequence(service) {
  await ensureState(service);
  const state = await ServiceHealthState.findOneAndUpdate(
    { serviceId: service._id },
    { $inc: { lastAssignedSequence: 1 } },
    { new: true }
  );
  if (!state) throw new Error('Unable to allocate health-check sequence');
  return state.lastAssignedSequence;
}

/** Resume any persisted but unprocessed health checks in order. */
export async function processPendingHealthChecks(service) {
  const state = await ensureState(service);
  const pending = await HealthCheck.find({
    serviceId: service._id,
    sequence: { $gt: state.lastProcessedSequence }
  }).sort({ sequence: 1 });

  for (const check of pending) {
    await applyCheck(service, state, check);
    state.lastProcessedSequence = check.sequence;
    await state.save();
  }
}
