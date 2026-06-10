import { Router } from 'express';
import { listClients, createClient, updateClient, deleteClient } from '../controllers/whitelabelController.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware, requireRole('superadmin'));
router.get('/', listClients);
router.post('/', createClient);
router.put('/:id', updateClient);
router.delete('/:id', deleteClient);

export default router;
