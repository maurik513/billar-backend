import { Router } from 'express';
import { stats, cashSummary, income, topProducts } from '../controllers/reportsController.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);
router.get('/stats', stats);
router.get('/cash-summary', cashSummary);
router.get('/income', requireRole('superadmin', 'admin'), income);
router.get('/top-products', requireRole('superadmin', 'admin'), topProducts);

export default router;
