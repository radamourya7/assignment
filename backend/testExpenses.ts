import { PrismaClient } from '@prisma/client';

const API_URL = 'http://localhost:3000/api';

async function testExpenses() {
    console.log('--- Expenses & Settlements Tests ---');

    const loginRes = await fetch(`${API_URL}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'testauth@example.com', password: 'password123' })
    });
    const { token, user: testUser } = await loginRes.json() as any;
    const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

    const prisma = new PrismaClient();
    const aisha = await prisma.user.findFirst({ where: { email: 'aisha@example.com' } });
    const rohan = await prisma.user.findFirst({ where: { email: 'rohan@example.com' } });

    const createGroupRes = await fetch(`${API_URL}/groups`, {
        method: 'POST', headers, body: JSON.stringify({ name: 'Expense Test Group', description: 'Test' })
    });
    const group = await createGroupRes.json() as any;

    await fetch(`${API_URL}/groups/${group.id}/members`, {
        method: 'POST', headers, body: JSON.stringify({ userId: aisha?.id })
    });
    await fetch(`${API_URL}/groups/${group.id}/members`, {
        method: 'POST', headers, body: JSON.stringify({ userId: rohan?.id })
    });

    // 1. Equal split
    const res1 = await fetch(`${API_URL}/groups/${group.id}/expenses`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 100, currency: 'INR', description: 'Equal', date: new Date().toISOString(), splitType: 'EQUAL',
            splits: [{ userId: aisha?.id }, { userId: rohan?.id }]
        })
    });
    const exp1 = await res1.json() as any;
    console.log('1. Equal:', exp1.splits ? 'Passed' : exp1);

    // 2. Unequal split
    const res2 = await fetch(`${API_URL}/groups/${group.id}/expenses`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 100, currency: 'INR', description: 'Unequal', date: new Date().toISOString(), splitType: 'UNEQUAL',
            splits: [{ userId: aisha?.id, amount: 30 }, { userId: rohan?.id, amount: 70 }]
        })
    });
    console.log('2. Unequal:', (await res2.json() as any).splits ? 'Passed' : 'Failed');

    // 3. Percentage Valid
    const res3 = await fetch(`${API_URL}/groups/${group.id}/expenses`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 100, currency: 'INR', description: 'Percentage', date: new Date().toISOString(), splitType: 'PERCENTAGE',
            splits: [{ userId: aisha?.id, share: 40 }, { userId: rohan?.id, share: 60 }]
        })
    });
    console.log('3. Percentage Valid:', (await res3.json() as any).splits ? 'Passed' : 'Failed');

    // 4. Percentage Invalid
    const res4 = await fetch(`${API_URL}/groups/${group.id}/expenses`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 100, currency: 'INR', description: 'Percentage Inv', date: new Date().toISOString(), splitType: 'PERCENTAGE',
            splits: [{ userId: aisha?.id, share: 40 }, { userId: rohan?.id, share: 50 }]
        })
    });
    console.log('4. Percentage Invalid:', (await res4.json() as any).error !== undefined);

    // 5. Share
    const res5 = await fetch(`${API_URL}/groups/${group.id}/expenses`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 100, currency: 'INR', description: 'Share', date: new Date().toISOString(), splitType: 'SHARE',
            splits: [{ userId: aisha?.id, share: 1 }, { userId: rohan?.id, share: 3 }]
        })
    });
    console.log('5. Share:', (await res5.json() as any).splits ? 'Passed' : 'Failed');

    // 6. Before Join Date
    const dateBefore = new Date(Date.now() - 1000000000).toISOString();
    const res6 = await fetch(`${API_URL}/groups/${group.id}/expenses`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 100, currency: 'INR', description: 'Before', date: dateBefore, splitType: 'EQUAL',
            splits: [{ userId: aisha?.id }, { userId: rohan?.id }]
        })
    });
    console.log('6. Member before join:', (await res6.json() as any).error !== undefined);

    // 7. After leave Date
    await fetch(`${API_URL}/groups/${group.id}/members/${rohan?.id}/leave`, { method: 'PATCH', headers });
    const dateAfter = new Date(Date.now() + 10000).toISOString();
    const res7 = await fetch(`${API_URL}/groups/${group.id}/expenses`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 100, currency: 'INR', description: 'After Leave', date: dateAfter, splitType: 'EQUAL',
            splits: [{ userId: aisha?.id }, { userId: rohan?.id }]
        })
    });
    console.log('7. Member after leave:', (await res7.json() as any).error !== undefined);

    // 8. Settlement
    const res8 = await fetch(`${API_URL}/groups/${group.id}/settlements`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: rohan?.id, paidToId: aisha?.id, amount: 50, currency: 'INR', date: new Date().toISOString()
        })
    });
    console.log('8. Settlement Valid:', (await res8.json() as any).error === undefined);

    // 9. Invalid settlement
    const res9 = await fetch(`${API_URL}/groups/${group.id}/settlements`, {
        method: 'POST', headers,
        body: JSON.stringify({
            paidById: rohan?.id, paidToId: rohan?.id, amount: 50, currency: 'INR', date: new Date().toISOString()
        })
    });
    console.log('9. Invalid Settlement:', (await res9.json() as any).error !== undefined);

    // 10. Edit expense
    const expenseId = exp1.id;
    const res10 = await fetch(`${API_URL}/groups/${group.id}/expenses/${expenseId}`, {
        method: 'PUT', headers,
        body: JSON.stringify({
            paidById: aisha?.id, amount: 200, currency: 'INR', description: 'Equal Edited', date: new Date().toISOString(), splitType: 'EQUAL',
            splits: [{ userId: aisha?.id }]
        })
    });
    console.log('10. Expense Edit:', (await res10.json() as any).amount === '200');

    // 11. Delete expense
    const res11 = await fetch(`${API_URL}/groups/${group.id}/expenses/${expenseId}`, {
        method: 'DELETE', headers
    });
    console.log('11. Delete expense:', (await res11.json() as any).message === 'Deleted');
}

testExpenses().catch(console.error).finally(() => process.exit(0));
