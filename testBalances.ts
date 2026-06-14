import { PrismaClient } from '@prisma/client';

const API_URL = 'http://localhost:3000/api';

async function testBalances() {
    console.log('--- Phase 7: Balance Engine & Explainability Tests ---');

    // Authenticate
    const loginRes = await fetch(`${API_URL}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'testauth@example.com', password: 'password123' })
    });
    const { token } = await loginRes.json() as any;
    const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

    const prisma = new PrismaClient();
    const aisha = await prisma.user.findFirst({ where: { email: 'aisha@example.com' } });
    const rohan = await prisma.user.findFirst({ where: { email: 'rohan@example.com' } });

    // Create a clean new group specifically for Balance Testing so historical data from Phase 5/6 doesn't muddy logs!
    const createGroupRes = await fetch(`${API_URL}/groups`, {
        method: 'POST', headers, body: JSON.stringify({ name: 'Balance Engine Test Group', description: 'Test' })
    });
    const group = await createGroupRes.json() as any;

    await fetch(`${API_URL}/groups/${group.id}/members`, { method: 'POST', headers, body: JSON.stringify({ userId: aisha?.id }) });
    await fetch(`${API_URL}/groups/${group.id}/members`, { method: 'POST', headers, body: JSON.stringify({ userId: rohan?.id }) });

    const dateValid = new Date().toISOString();

    // 1. Basic Balance Expense (USD conversion verification: 1 USD = 83.5 INR)
    // Aisha pays 100 USD (8350 INR). Splitting equally -> Aisha: 4175, Rohan: 4175.
    // Net Balance: Aisha paid 8350, used 4175 -> Aisha: +4175. Rohan used 4175, paid 0 -> Rohan: -4175.
    await fetch(`${API_URL}/groups/${group.id}/expenses`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 100, currency: 'USD', description: 'American Dinner', date: dateValid, splitType: 'EQUAL',
            splits: [{ userId: aisha?.id }, { userId: rohan?.id }]
        })
    });

    // 2. Settlement Execution
    // Rohan pays Aisha 1000 INR
    // Net Balance: Aisha: +4175 - 1000 = +3175. Rohan: -4175 + 1000 = -3175.
    await fetch(`${API_URL}/groups/${group.id}/settlements`, {
        method: 'POST', headers,
        body: JSON.stringify({ paidById: rohan?.id, paidToId: aisha?.id, amount: 1000, currency: 'INR', date: dateValid })
    });

    // Fetch Aisha's View (Net Balances and Recommendations)
    const balanceRes = await fetch(`${API_URL}/groups/${group.id}/balances`, { headers });
    console.log('\n=== AISHAS VIEW (Group Balances) === ');
    console.log(JSON.stringify(await balanceRes.json(), null, 2));

    // Fetch Rohan's View (Traceability)
    const explainRes = await fetch(`${API_URL}/groups/${group.id}/balances/explain/${rohan?.id}`, { headers });
    console.log('\n=== ROHANS VIEW (Explainability Engine) === ');
    console.log(JSON.stringify(await explainRes.json(), null, 2));

}

testBalances().catch(console.error).finally(() => process.exit(0));
