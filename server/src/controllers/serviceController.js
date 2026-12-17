import Service from '../models/Service.js';
import {
  createServiceSchema,
  serviceIdSchema,
  updateServiceSchema
} from '../validation/serviceSchemas.js';

function sendValidationError(res, error) {
  return res.status(400).json({
    error: 'Invalid request',
    details: error.issues.map(({ path, message }) => ({ path: path.join('.'), message }))
  });
}

function parseId(req, res) {
  const parsed = serviceIdSchema.safeParse(req.params);
  if (!parsed.success) {
    sendValidationError(res, parsed.error);
    return null;
  }
  return parsed.data.id;
}

export async function createService(req, res, next) {
  const parsed = createServiceSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const service = await Service.create({ ...parsed.data, userId: req.auth.userId });
    return res.status(201).json({ service });
  } catch (error) {
    return next(error);
  }
}

export async function listServices(req, res, next) {
  try {
    const services = await Service.find({ userId: req.auth.userId }).sort({ createdAt: -1 });
    return res.status(200).json({ services });
  } catch (error) {
    return next(error);
  }
}

export async function getService(req, res, next) {
  const id = parseId(req, res);
  if (!id) return;

  try {
    const service = await Service.findOne({ _id: id, userId: req.auth.userId });
    if (!service) return res.status(404).json({ error: 'Service not found' });
    return res.status(200).json({ service });
  } catch (error) {
    return next(error);
  }
}

export async function updateService(req, res, next) {
  const id = parseId(req, res);
  if (!id) return;
  const parsed = updateServiceSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const service = await Service.findOneAndUpdate(
      { _id: id, userId: req.auth.userId },
      { $set: parsed.data },
      { new: true, runValidators: true }
    );
    if (!service) return res.status(404).json({ error: 'Service not found' });
    return res.status(200).json({ service });
  } catch (error) {
    return next(error);
  }
}

export async function deleteService(req, res, next) {
  const id = parseId(req, res);
  if (!id) return;

  try {
    const service = await Service.findOneAndDelete({ _id: id, userId: req.auth.userId });
    if (!service) return res.status(404).json({ error: 'Service not found' });
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}
