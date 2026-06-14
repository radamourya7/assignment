import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const EXCHANGE_RATES: Record<string, number> = {
    'USD': 83.50,
    'EUR': 90.00,
    'GBP': 105.00,
    'INR': 1.00
};

// Simple debt simplification algorithm
function minimizeTransactions(balances: Record<string, number>): { from: string, to: string, amount: number }[] {
    let debtors = Object.keys(balances).filter(k => balances[k] < -0.01).map(k => ({ id: k, amt: balances[k] })).sort((a, b) => a.amt - b.amt);
    let creditors = Object.keys(balances).filter(k => balances[k] > 0.01).map(k => ({ id: k, amt: balances[k] })).sort((a, b) => b.amt - a.amt);

    const transactions: { from: string, to: string, amount: number }[] = [];

    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
        const debtor = debtors[i];
        const creditor = creditors[j];

        const amount = Math.min(-debtor.amt, creditor.amt);

        // Push the transaction rounded to presentation boundary
        transactions.push({
            from: debtor.id,
            to: creditor.id,
            amount: parseFloat(amount.toFixed(2))
        });

        debtor.amt += amount;
        creditor.amt -= amount;

        if (Math.abs(debtor.amt) < 0.01) i++;
        if (Math.abs(creditor.amt) < 0.01) j++;
    }

    return transactions;
}

export const getGroupBalances = async (groupId: string) => {
    const members = await prisma.groupMember.findMany({ where: { groupId }, include: { user: true } });

    const expenses = await prisma.expense.findMany({
        where: { groupId },
        include: { splits: true, paidBy: true }
    });

    const settlements = await prisma.settlement.findMany({
        where: { groupId },
        include: { paidBy: true, paidTo: true }
    });

    const rawBalances: Record<string, number> = {};
    const names: Record<string, string> = {};

    members.forEach(m => {
        rawBalances[m.userId] = 0;
        names[m.userId] = m.user.name;
    });

    // Process Expenses
    expenses.forEach(exp => {
        const rate = EXCHANGE_RATES[exp.currency.toUpperCase()] || 1;

        // Credit the payer
        if (rawBalances[exp.paidById] !== undefined) {
            rawBalances[exp.paidById] += Number(exp.amount) * rate;
        }

        // Debit the splits
        exp.splits.forEach(split => {
            // It is theoretically possible a split user was soft-removed. Balance engines still track their final state natively!
            if (rawBalances[split.userId] === undefined) {
                rawBalances[split.userId] = 0;
                names[split.userId] = 'Unknown/Inactive';
            }
            rawBalances[split.userId] -= Number(split.amount) * rate; // amount already accurately calculated statically mathematically during expense generation.
        });
    });

    // Process Settlements
    settlements.forEach(settle => {
        const rate = EXCHANGE_RATES[settle.currency.toUpperCase()] || 1;
        const amount = Number(settle.amount) * rate;

        // Payer sent money -> credit
        if (rawBalances[settle.paidById] !== undefined) rawBalances[settle.paidById] += amount;

        // Receiver got money -> debit
        if (rawBalances[settle.paidToId] !== undefined) rawBalances[settle.paidToId] -= amount;
    });

    // Format to presentation
    const userBalances: Record<string, number> = {};
    Object.keys(rawBalances).forEach(uid => {
        if (names[uid]) userBalances[names[uid]] = parseFloat(rawBalances[uid].toFixed(2));
    });

    const recommendedSettlements = minimizeTransactions(rawBalances).map(tx => ({
        from: names[tx.from],
        to: names[tx.to],
        amount: tx.amount
    }));

    return { balances: userBalances, recommendedSettlements };
};

export const getExplainabilityAudit = async (groupId: string, userId: string) => {
    const expenses = await prisma.expense.findMany({
        where: { groupId, OR: [{ paidById: userId }, { splits: { some: { userId } } }] },
        include: { splits: true, paidBy: true }
    });

    const settlements = await prisma.settlement.findMany({
        where: { groupId, OR: [{ paidById: userId }, { paidToId: userId }] },
        include: { paidBy: true, paidTo: true }
    });

    const auditLog: any[] = [];
    let runningTotal = 0;

    expenses.forEach(exp => {
        const rate = EXCHANGE_RATES[exp.currency.toUpperCase()] || 1;
        const isPayer = exp.paidById === userId;
        const split = exp.splits.find(s => s.userId === userId);

        let paidAmt = isPayer ? Number(exp.amount) : 0;
        let shareAmt = split ? Number(split.amount) : 0;

        const impact = (paidAmt - shareAmt) * rate;
        runningTotal += impact;

        auditLog.push({
            type: 'EXPENSE',
            id: exp.id,
            description: exp.description,
            originalAmount: `${Number(exp.amount)} ${exp.currency}`,
            convertedRate: rate !== 1 ? `x${rate} INR` : undefined,
            yourShare: `${shareAmt}`,
            youPaid: `${paidAmt}`,
            impact: `${impact >= 0 ? '+' : ''}${impact.toFixed(2)} INR`
        });
    });

    settlements.forEach(settle => {
        const rate = EXCHANGE_RATES[settle.currency.toUpperCase()] || 1;
        const isPayer = settle.paidById === userId;
        const amount = Number(settle.amount) * rate;

        const impact = isPayer ? amount : -amount;
        runningTotal += impact;

        auditLog.push({
            type: 'SETTLEMENT',
            id: settle.id,
            description: settle.description || `Settlement with ${isPayer ? settle.paidTo.name : settle.paidBy.name}`,
            impact: `${impact >= 0 ? '+' : ''}${impact.toFixed(2)} INR`
        });
    });

    return {
        userId,
        auditTrail: auditLog,
        finalBalance: `${runningTotal >= 0 ? '+' : ''}${runningTotal.toFixed(2)} INR`
    };
};
