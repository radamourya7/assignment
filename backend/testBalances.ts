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

    // 1. Basic Balance Expense (USD conversion verification: 1 USD = 83.5 INR default or specific snapshot)
    // We expect the system exchange rate oracle to pick 83.20 as we hardcoded it in SYSTEM_RATES
    // 100 USD = 8320 INR. Aisha pays.
    const expenseRes = await fetch(`${API_URL}/groups/${group.id}/expenses`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 100, currency: 'USD', description: 'American Dinner', date: dateValid, splitType: 'EQUAL',
            splits: [{ userId: aisha?.id }, { userId: rohan?.id }]
        })
    });
    console.log('Expense Creation Status:', expenseRes.status);

    // Fetch Rohan's View (Traceability) - Should show 83.20 snapshot
    let explainRes = await fetch(`${API_URL}/groups/${group.id}/balances/explain/${rohan?.id}`, { headers });
    console.log('\n=== ROHANS VIEW (Initial Explainer with 83.20) === ');
    console.log(JSON.stringify(await explainRes.json(), null, 2));

    // Force a runtime table change bypassing APIs directly simulating rate fluctuation years later manually
    await prisma.exchangeRate.create({ data: { currency: 'USD', rate: 150.00, source: 'Future Fluctuation' } });

    // Re-fetch Rohan's View checking trace integrity. Should STILL SHOW 83.20!
    explainRes = await fetch(`${API_URL}/groups/${group.id}/balances/explain/${rohan?.id}`, { headers });
    console.log('\n=== ROHANS VIEW (Post-Fluctuation Trace Integrity) === ');
    console.log(JSON.stringify(await explainRes.json(), null, 2));

    // Fetch Aisha's View
    const balanceRes = await fetch(`${API_URL}/groups/${group.id}/balances`, { headers });
    console.log('\n=== AISHAS VIEW (Group Balances) === ');
    console.log(JSON.stringify(await balanceRes.json(), null, 2));

}

testBalances().catch(console.error).finally(() => process.exit(0));
