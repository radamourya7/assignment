import { Request, Response } from 'express';
import { PrismaClient, SplitType } from '@prisma/client';
import { validateAndCalculateSplits } from '../services/expenseService';
import { resolveExchangeRate } from '../services/exchangeRateService';

const prisma = new PrismaClient();

export const createExpense = async (req: Request, res: Response): Promise<void> => {
    try {
        const { groupId } = req.params;
        const { paidById, amount, currency, description, date, splitType, splits, notes } = req.body;

        if (!date) { res.status(400).json({ error: 'Expense date is required.' }); return; }

        let finalAmount = Number(amount);
        let finalCurrency = currency || 'INR';
        let originalConfig: any = {};

        if (finalCurrency.toUpperCase() !== 'INR') {
            const exRate = await resolveExchangeRate(finalCurrency);
            originalConfig.originalAmount = finalAmount;
            originalConfig.originalCurrency = finalCurrency.toUpperCase();
            originalConfig.exchangeRateId = exRate.id;

            finalAmount = parseFloat((finalAmount * Number(exRate.rate)).toFixed(2));
            finalCurrency = 'INR';
        }

        const processedSplits = await validateAndCalculateSplits(groupId, paidById, finalAmount, new Date(date), splitType as SplitType, splits);

        const expense = await prisma.expense.create({
            data: {
                groupId, paidById, amount: finalAmount, currency: finalCurrency, description, splitType, notes,
                date: new Date(date),
                ...originalConfig,
                splits: {
                    create: processedSplits.map((s: any) => ({
                        userId: s.userId,
                        amount: s.amount,
                        share: s.share
                    }))
                }
            },
            include: { splits: true }
        });

        res.status(201).json(expense);
    } catch (error: any) { res.status(400).json({ error: error.message || 'Internal error' }); }
};

export const editExpense = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const { groupId, paidById, amount, currency, description, date, splitType, splits, notes } = req.body;

        const existing = await prisma.expense.findUnique({ where: { id } });
        if (!existing) { res.status(404).json({ error: 'Not found' }); return; }

        let finalAmount = Number(amount);
        let finalCurrency = currency || 'INR';
        let originalConfig: any = {};

        if (finalCurrency.toUpperCase() !== 'INR') {
            const exRate = await resolveExchangeRate(finalCurrency);
            originalConfig.originalAmount = finalAmount;
            originalConfig.originalCurrency = finalCurrency.toUpperCase();
            originalConfig.exchangeRateId = exRate.id;

            finalAmount = parseFloat((finalAmount * Number(exRate.rate)).toFixed(2));
            finalCurrency = 'INR';
        }

        const processedSplits = await validateAndCalculateSplits(groupId, paidById, finalAmount, new Date(date), splitType as SplitType, splits);

        const updated = await prisma.$transaction(async (tx) => {
            await tx.expenseSplit.deleteMany({ where: { expenseId: id } });
            return tx.expense.update({
                where: { id },
                data: {
                    groupId, paidById, amount: finalAmount, currency: finalCurrency, description, splitType, notes, date: new Date(date),
                    ...originalConfig,
                    splits: { create: processedSplits }
                },
                include: { splits: true }
            });
        });

        res.json(updated);
    } catch (error: any) { res.status(400).json({ error: error.message }); }
};

export const deleteExpense = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        await prisma.expenseSplit.deleteMany({ where: { expenseId: id } });
        await prisma.expense.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    } catch (error) { res.status(400).json({ error: 'Delete failed' }); }
};

export const createSettlement = async (req: Request, res: Response): Promise<void> => {
    try {
        const { groupId } = req.params;
        const { paidById, paidToId, amount, currency, date, description } = req.body;

        if (!date) { res.status(400).json({ error: 'Date is required.' }); return; }
        if (paidById === paidToId) { res.status(400).json({ error: 'Payer and receiver cannot identically match.' }); return; }
        if (amount <= 0) { res.status(400).json({ error: 'Settlement amount > 0 required.' }); return; }

        const payer = await prisma.groupMember.findFirst({ where: { groupId, userId: paidById } });
        const receiver = await prisma.groupMember.findFirst({ where: { groupId, userId: paidToId } });

        if (!payer || !receiver) { res.status(400).json({ error: 'Both users must belong strictly to this tracking group.' }); return; }

        const settlement = await prisma.settlement.create({
            data: { groupId, paidById, paidToId, amount, currency: currency || 'INR', date: new Date(date), description }
        });

        res.status(201).json(settlement);
    } catch (error: any) { res.status(400).json({ error: error.message }); }
};
