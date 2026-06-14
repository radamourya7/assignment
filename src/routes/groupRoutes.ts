import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware';
import { createGroup, getGroups, getGroupById, addMember, leaveMember } from '../controllers/groupController';
import expenseRoutes from './expenseRoutes';
import balanceRoutes from './balanceRoutes';

const router = Router();

router.use(requireAuth);

router.use('/:groupId/expenses', expenseRoutes);
router.use('/:groupId/balances', balanceRoutes);

router.post('/', createGroup);
router.get('/', getGroups);
router.get('/:id', getGroupById);
router.post('/:id/members', addMember);
router.patch('/:id/members/:memberId/leave', leaveMember);

export default router;
