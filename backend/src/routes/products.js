import { Router } from 'express';
import { listProducts, createProduct, updateProduct, deleteProduct, addStock } from '../controllers/productsController.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);
router.get('/', listProducts);
router.post('/', requireRole('superadmin', 'admin'), createProduct);
router.put('/:id', requireRole('superadmin', 'admin'), updateProduct);
router.delete('/:id', requireRole('superadmin', 'admin'), deleteProduct);
router.post('/:id/stock', requireRole('superadmin', 'admin'), addStock);

export default router;
