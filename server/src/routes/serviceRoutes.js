import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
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
router.get('/', listServices);
router.get('/:id', getService);
router.put('/:id', updateService);
router.delete('/:id', deleteService);

export default router;
