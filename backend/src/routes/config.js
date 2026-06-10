import { Router } from 'express';
import { getConfig, updateConfig } from '../controllers/configController.js';
import { authMiddleware, requireRole, optionalAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuth, getConfig);
router.put('/', authMiddleware, requireRole('superadmin', 'admin'), updateConfig);

export default router;
