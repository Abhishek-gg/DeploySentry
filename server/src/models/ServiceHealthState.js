import mongoose from 'mongoose';

const serviceHealthStateSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    consecutiveFailureCount: { type: Number, required: true, default: 0, min: 0 },
    recoveryCount: { type: Number, required: true, default: 0, min: 0 },
    lastAssignedSequence: { type: Number, required: true, default: 0, min: 0 },
    lastProcessedSequence: { type: Number, required: true, default: 0, min: 0 },
    openIncidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Incident', default: null },
    lastProcessedCheckId: { type: mongoose.Schema.Types.ObjectId, ref: 'HealthCheck', default: null }
  },
  { timestamps: true }
);

const ServiceHealthState = mongoose.model('ServiceHealthState', serviceHealthStateSchema);
export default ServiceHealthState;
