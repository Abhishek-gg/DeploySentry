import mongoose from 'mongoose';

const healthCheckLockSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, unique: true },
    token: { type: String, required: true },
    leaseUntil: { type: Date, required: true }
  },
  { timestamps: false }
);

const HealthCheckLock = mongoose.model('HealthCheckLock', healthCheckLockSchema);
export default HealthCheckLock;
