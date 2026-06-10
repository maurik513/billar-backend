import { Router } from 'express';
import {
  openSession, getSession, addProduct, removeProduct, closeSession, sessionsHistory
} from '../controllers/sessionsController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);
router.post('/open', openSession);
router.get('/history', sessionsHistory);
router.get('/:id', getSession);
router.post('/:id/products', addProduct);
router.delete('/:id/products/:itemId', removeProduct);
router.post('/close/:id', closeSession);

export default router;
