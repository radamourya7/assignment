import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware';
import { getBalances, explainBalance } from '../controllers/balanceController';

const router = Router({ mergeParams: true });

router.use(requireAuth);
router.get('/', getBalances);
router.get('/explain/:userId', explainBalance);

export default router;
