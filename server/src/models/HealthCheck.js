import mongoose from 'mongoose';

const healthCheckSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    sequence: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['UP', 'DOWN'], required: true },
    statusCode: { type: Number, default: null },
    responseTime: { type: Number, required: true, min: 0 },
    checkedAt: { type: Date, required: true, default: Date.now, index: true },
    errorMessage: { type: String, default: null, maxlength: 300 }
  },
  { timestamps: false }
);

healthCheckSchema.index({ serviceId: 1, checkedAt: -1 });

const HealthCheck = mongoose.model('HealthCheck', healthCheckSchema);
export default HealthCheck;
