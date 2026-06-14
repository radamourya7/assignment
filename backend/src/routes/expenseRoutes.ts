import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware';
import { createExpense, editExpense, deleteExpense, createSettlement } from '../controllers/expenseController';

const router = Router({ mergeParams: true });

router.use(requireAuth);

router.post('/expenses', createExpense);
router.put('/expenses/:id', editExpense);
router.delete('/expenses/:id', deleteExpense);

router.post('/settlements', createSettlement);

export default router;
