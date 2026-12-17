import mongoose from 'mongoose';

const deploymentSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    version: { type: String, required: true, trim: true, maxlength: 100 },
    environment: { type: String, enum: ['development', 'staging', 'production'], required: true },
    status: { type: String, enum: ['SUCCESS', 'FAILED'], required: true },
    commitHash: { type: String, trim: true, maxlength: 128, default: null },
    deployedAt: { type: Date, required: true, default: Date.now }
  },
  { timestamps: true }
);

deploymentSchema.index({ serviceId: 1, deployedAt: -1 });
deploymentSchema.index({ userId: 1, deployedAt: -1 });

const Deployment = mongoose.model('Deployment', deploymentSchema);
export default Deployment;
