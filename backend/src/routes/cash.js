import { Router } from 'express';
import { listCashMovements, createCashMovement } from '../controllers/cashController.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);
router.get('/', listCashMovements);
router.post('/', requireRole('superadmin', 'admin'), createCashMovement);

export default router;
