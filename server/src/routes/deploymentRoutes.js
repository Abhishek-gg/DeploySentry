import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import {
  createDeployment,
  getDeployment,
  listDeployments
} from '../controllers/deploymentController.js';

const router = Router();
router.use(authenticate);
router.post('/', createDeployment);
router.get('/', listDeployments);
router.get('/:id', getDeployment);

export default router;
