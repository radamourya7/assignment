import fs from 'fs';
import { PrismaClient } from '@prisma/client';
import { parseAndAnalyzeCsv } from './src/services/importService';

async function testImport() {
    console.log('--- Import Service Core Tests ---');
    const prisma = new PrismaClient();
    const group = await prisma.group.findFirst({ where: { name: 'Expense Test Group' } });

    const csvContent = `date,description,paid_by,amount,currency,split_type,split_with,split_details,notes
Mar 14,Rent,Aisha,100,INR,EQUAL,Aisha;Rohan,,Ambiguous date
2026-03-01,Food,Aisha,50,INR,EQUAL,Aisha;Rohan,,
2026-03-01,Food,Aisha,50,INR,EQUAL,Aisha;Rohan,,Duplicate
2026-03-02,NoPayer,,20,INR,EQUAL,Rohan,,Missing payer
2026-03-03,NoCurr,Rohan,30,,EQUAL,Rohan;Aisha,,Missing currency
2026-03-04,PercInv,Rohan,100,INR,PERCENTAGE,Aisha;Rohan,60;60,Percentage 120
2026-03-05,UnknownPart,Rohan,100,INR,EQUAL,UnknownUser,,Unknown participant
2000-01-01,MemViol,Rohan,10,INR,EQUAL,Aisha;Rohan,,Membership violation
2026-03-06,Settlement to Aisha,Rohan,200,INR,,,Settlement
2026-03-07,USD Expense,Aisha,50,USD,EQUAL,Aisha;Rohan,,USD
`;
    fs.writeFileSync('test_core_import.csv', csvContent);

    console.log('Parsing Document...');
    const session = await parseAndAnalyzeCsv('test_core_import.csv', group!.id) as any;

    console.log('1. Session Created:', session.id);

    const reviewData = await prisma.importSession.findUnique({
        where: { id: session.id },
        include: { records: { include: { anomalies: true } } }
    });

    console.log('Anomalies Detected:');
    reviewData?.records.forEach(r => {
        console.log(`Row ${r.csvRowNumber}: ${r.anomalies.map(a => a.type).join(', ')}`);
    });

    // Now, simulate the user resolving these. They SKIP everything except Row 3 (which is Row 2 in CSV).
    for (const record of reviewData!.records) {
        let newStatus = 'SKIPPED';
        if (record.csvRowNumber === 3) newStatus = 'APPROVED'; // Row 3 = the valid row

        await prisma.importTracking.update({
            where: { id: record.id },
            data: { status: newStatus as any, actionDecision: 'FORCED_BY_USER' }
        });
    }

    console.log('3. Trigger API Handler for Commit natively...');
    // I will test the commit natively by calling commit logic via HTTP because that runs through the complex loop!
    // It expects `groupId` in req.body
    const API_URL = 'http://localhost:3000/api';
    const loginRes = await fetch(`${API_URL}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'testauth@example.com', password: 'password123' })
    });
    const { token } = await loginRes.json() as any;

    const commitRes = await fetch(`${API_URL}/import/commit/${session.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ groupId: group?.id })
    });

    console.log('4. Commit End State:', await commitRes.json());
}
testImport().catch(console.error).finally(() => process.exit(0));
