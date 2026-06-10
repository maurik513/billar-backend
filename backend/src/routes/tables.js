import { Router } from 'express';
import { listTables, createTable, updateTable, deleteTable } from '../controllers/tablesController.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware);
router.get('/', listTables);
router.post('/', requireRole('superadmin', 'admin'), createTable);
router.put('/:id', requireRole('superadmin', 'admin'), updateTable);
router.delete('/:id', requireRole('superadmin', 'admin'), deleteTable);

export default router;
