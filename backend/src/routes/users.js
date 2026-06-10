import { Router } from 'express';
import { listUsers, createUser, updateUser, deleteUser } from '../controllers/usersController.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';

const router = Router();

router.use(authMiddleware, requireRole('superadmin', 'admin'));
router.get('/', listUsers);
router.post('/', createUser);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);

export default router;
