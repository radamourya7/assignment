import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware';
import { createGroup, getGroups, getGroupById, addMember, leaveMember } from '../controllers/groupController';

const router = Router();

router.use(requireAuth);

router.post('/', createGroup);
router.get('/', getGroups);
router.get('/:id', getGroupById);
router.post('/:id/members', addMember);
router.patch('/:id/members/:memberId/leave', leaveMember);

export default router;
