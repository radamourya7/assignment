import { Request, Response } from 'express';
import { getGroupBalances, getExplainabilityAudit } from '../services/balanceService';

export const getBalances = async (req: Request, res: Response): Promise<void> => {
    try {
        const { groupId } = req.params;
        const data = await getGroupBalances(groupId);
        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
};

export const explainBalance = async (req: Request, res: Response): Promise<void> => {
    try {
        const { groupId, userId } = req.params;
        const data = await getExplainabilityAudit(groupId, userId);
        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
};
