import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { getIncident, listIncidents } from '../controllers/incidentController.js';

const router = Router();
router.use(authenticate);
router.get('/', listIncidents);
router.get('/:id', getIncident);

export default router;
