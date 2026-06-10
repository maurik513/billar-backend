import { Router } from 'express';
import { listSales, getSale, createSale } from '../controllers/salesController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);
router.get('/', listSales);
router.get('/:id', getSale);
router.post('/', createSale);

export default router;
