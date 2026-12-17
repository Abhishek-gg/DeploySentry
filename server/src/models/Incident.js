import mongoose from 'mongoose';

const incidentSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    status: { type: String, enum: ['OPEN', 'RESOLVED'], required: true, default: 'OPEN' },
    severity: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], required: true, default: 'HIGH' },
    startedAt: { type: Date, required: true },
    resolvedAt: { type: Date, default: null },
    failureCount: { type: Number, required: true, min: 0, default: 0 },
    recoveryCount: { type: Number, required: true, min: 0, default: 0 },
    lastFailureAt: { type: Date, required: true },
    possibleDeploymentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Deployment' }],
    lastProcessedCheckId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthCheck',
      select: false
    }
  },
  { timestamps: true }
);

incidentSchema.index(
  { serviceId: 1 },
  { unique: true, partialFilterExpression: { status: 'OPEN' }, name: 'uniq_open_incident_per_service' }
);
incidentSchema.index({ userId: 1, startedAt: -1 });
incidentSchema.index({ serviceId: 1, startedAt: -1 });

const Incident = mongoose.model('Incident', incidentSchema);
export default Incident;
