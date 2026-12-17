import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { listServiceHealthChecks, triggerServiceCheck } from '../controllers/healthCheckController.js';
import { listServiceIncidents } from '../controllers/incidentController.js';
import { listServiceDeployments } from '../controllers/deploymentController.js';
import {
  createService,
  deleteService,
  getService,
  listServices,
  updateService
} from '../controllers/serviceController.js';

const router = Router();
router.use(authenticate);
router.post('/', createService);
router.post('/:id/check', triggerServiceCheck);
router.get('/:id/checks', listServiceHealthChecks);
router.get('/:id/incidents', listServiceIncidents);
router.get('/:id/deployments', listServiceDeployments);
router.get('/', listServices);
router.get('/:id', getService);
router.put('/:id', updateService);
router.delete('/:id', deleteService);

export default router;


