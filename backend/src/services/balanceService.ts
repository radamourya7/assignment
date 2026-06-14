import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Simple debt simplification algorithm
function minimizeTransactions(balances: Record<string, number>): { from: string, to: string, amount: number }[] {
    let debtors = Object.keys(balances)
        .filter(k => (balances[k] || 0) < -0.01)
        .map(k => ({ id: k, amt: balances[k]! }))
        .sort((a, b) => a.amt - b.amt);

    let creditors = Object.keys(balances)
        .filter(k => (balances[k] || 0) > 0.01)
        .map(k => ({ id: k, amt: balances[k]! }))
        .sort((a, b) => b.amt - a.amt);

    const transactions: { from: string, to: string, amount: number }[] = [];

    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
        const debtor = debtors[i]!;
        const creditor = creditors[j]!;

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
        if (rawBalances[exp.paidById] !== undefined) {
            rawBalances[exp.paidById] = (rawBalances[exp.paidById] || 0) + Number(exp.amount);
        }

        exp.splits.forEach(split => {
            if (rawBalances[split.userId] === undefined) {
                rawBalances[split.userId] = 0;
                names[split.userId] = 'Unknown/Inactive';
            }
            rawBalances[split.userId] = (rawBalances[split.userId] || 0) - Number(split.amount);
        });
    });

    // Process Settlements
    settlements.forEach(settle => {
        const amount = Number(settle.amount);

        if (rawBalances[settle.paidById] !== undefined) {
            rawBalances[settle.paidById] = (rawBalances[settle.paidById] || 0) + amount;
        }

        if (rawBalances[settle.paidToId] !== undefined) {
            rawBalances[settle.paidToId] = (rawBalances[settle.paidToId] || 0) - amount;
        }
    });

    // Format to presentation
    const userBalances: Record<string, number> = {};
    Object.keys(rawBalances).forEach(uid => {
        const name = names[uid];
        const bal = rawBalances[uid];
        if (name && bal !== undefined) userBalances[name] = parseFloat(bal.toFixed(2));
    });

    // Consolidate complete group audit for Rohan's View
    const explanation = await Promise.all(members.map(async (m) => {
        const audit = await getExplainabilityAudit(groupId, m.userId);
        return {
            userId: m.user.name,
            netBalance: rawBalances[m.userId] || 0,
            history: audit.auditTrail.map(t => `${t.type}: ${t.description} -> ${t.impact}`)
        };
    }));

    return {
        balances: userBalances,
        debts: minimizeTransactions(rawBalances).map(tx => ({
            from: names[tx.from],
            to: names[tx.to],
            amount: tx.amount
        })),
        explanation
    };
};

export const getExplainabilityAudit = async (groupId: string, userId: string) => {
    const expenses = await prisma.expense.findMany({
        where: { groupId, OR: [{ paidById: userId }, { splits: { some: { userId } } }] },
        include: { splits: true, paidBy: true, exchangeRate: true }
    });

    const settlements = await prisma.settlement.findMany({
        where: { groupId, OR: [{ paidById: userId }, { paidToId: userId }] },
        include: { paidBy: true, paidTo: true }
    });

    const auditLog: any[] = [];
    let runningTotal = 0;

    expenses.forEach(exp => {
        const isPayer = exp.paidById === userId;
        const split = exp.splits.find(s => s.userId === userId);

        let paidAmt = isPayer ? Number(exp.amount) : 0;
        let shareAmt = split ? Number(split.amount) : 0;

        const impact = (paidAmt - shareAmt);
        runningTotal += impact;

        let traceBlock: any = {
            type: 'EXPENSE',
            id: exp.id,
            description: exp.description,
            amount: `${Number(exp.amount)} INR`
        };

        if (exp.exchangeRateId && exp.exchangeRate) {
            traceBlock.originalConfiguration = `${Number(exp.originalAmount)} ${exp.originalCurrency}`;
            traceBlock.exchangeRateApplied = `${exp.exchangeRate.rate} (Source: ${exp.exchangeRate.source}, Record: ${exp.exchangeRate.id})`;
            traceBlock.conversionTrace = `${Number(exp.originalAmount)} ${exp.originalCurrency} * ${exp.exchangeRate.rate} = ${Number(exp.amount)} INR`;
        }

        traceBlock.yourShare = `${shareAmt}`;
        traceBlock.youPaid = `${paidAmt}`;
        traceBlock.impact = `${impact >= 0 ? '+' : ''}${impact.toFixed(2)} INR`;

        auditLog.push(traceBlock);
    });

    settlements.forEach(settle => {
        const isPayer = settle.paidById === userId;
        const amount = Number(settle.amount);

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
