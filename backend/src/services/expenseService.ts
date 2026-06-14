import { PrismaClient, SplitType } from '@prisma/client';
import { isUserActiveOnDate } from './membershipService';

interface SplitInput {
    userId: string;
    amount?: number;
    share?: number;
}

export const validateAndCalculateSplits = async (
    groupId: string,
    paidById: string,
    amount: number,
    expenseDate: Date,
    splitType: SplitType,
    splits: SplitInput[]
) => {
    // Allow negative amounts for refunds, skip 0 check here as detector handles strictly zero
    const isPayerActive = await isUserActiveOnDate(paidById, groupId, expenseDate);
    if (!isPayerActive) throw new Error('Payer must be an active group member on the expense date.');

    for (const split of splits) {
        const isParticipantActive = await isUserActiveOnDate(split.userId, groupId, expenseDate);
        if (!isParticipantActive) throw new Error(`User ${split.userId} was not active on ${expenseDate}`);
    }

    const calculatedSplits: { userId: string, amount: number, share?: number }[] = [];

    if (splitType === 'EQUAL') {
        const splitAmount = parseFloat((amount / splits.length).toFixed(2));
        let totalAssigned = 0;

        splits.forEach((split, index) => {
            let finalAmount = splitAmount;
            if (index === splits.length - 1) {
                finalAmount = parseFloat((amount - totalAssigned).toFixed(2));
            }
            totalAssigned += splitAmount;
            calculatedSplits.push({ userId: split.userId, amount: finalAmount });
        });
    }
    else if (splitType === 'UNEQUAL') {
        let total = 0;
        splits.forEach(s => {
            if (s.amount === undefined || s.amount <= 0) throw new Error('Unequal splits require positive amounts.');
            total += s.amount;
            calculatedSplits.push({ userId: s.userId, amount: s.amount });
        });
        if (Math.abs(total - amount) > 0.01) throw new Error('Sum of unequal splits must exactly match total amount.');
    }
    else if (splitType === 'PERCENTAGE') {
        let totalPercentage = 0;
        splits.forEach(s => {
            if (!s.share || s.share <= 0) throw new Error('Percentage splits require positive percentage shares.');
            totalPercentage += s.share;
        });
        if (Math.abs(totalPercentage - 100) > 0.01) throw new Error('Percentages must sum exactly to 100 without auto-rescaling.');

        let totalAssigned = 0;
        splits.forEach((split, index) => {
            let unrounded = (amount * split.share!) / 100;
            let finalAmount = parseFloat(unrounded.toFixed(2));
            if (index === splits.length - 1) {
                finalAmount = parseFloat((amount - totalAssigned).toFixed(2));
            }
            totalAssigned += parseFloat(unrounded.toFixed(2));
            calculatedSplits.push({ userId: split.userId, amount: finalAmount, share: split.share });
        });
    }
    else if (splitType === 'SHARE') {
        let totalShares = 0;
        splits.forEach(s => {
            if (!s.share || s.share <= 0) throw new Error('Share splits require positive shares.');
            totalShares += s.share;
        });

        let totalAssigned = 0;
        splits.forEach((split, index) => {
            let unrounded = (amount * split.share!) / totalShares;
            let finalAmount = parseFloat(unrounded.toFixed(2));
            if (index === splits.length - 1) {
                finalAmount = parseFloat((amount - totalAssigned).toFixed(2));
            }
            totalAssigned += parseFloat(unrounded.toFixed(2));
            calculatedSplits.push({ userId: split.userId, amount: finalAmount, share: split.share });
        });
    }

    return calculatedSplits;
};
