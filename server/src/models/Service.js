import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    healthUrl: { type: String, required: true, trim: true },
    checkInterval: { type: Number, required: true, default: 60, min: 30 },
    isActive: { type: Boolean, required: true, default: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true }
  },
  { timestamps: true }
);

const Service = mongoose.model('Service', serviceSchema);
export default Service;
