import { PrismaClient } from '@prisma/client';
import { isUserActiveOnDate } from './src/services/membershipService';

const API_URL = 'http://localhost:3000/api';

async function testGroups() {
    console.log('--- Groups Tests ---');

    // Authenticate first
    const loginRes = await fetch(`${API_URL}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'testauth@example.com', password: 'password123' })
    });
    const { token, user: testUser } = await loginRes.json() as any;

    // 1. Create group
    const createGroupRes = await fetch(`${API_URL}/groups`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ name: 'Test Group', description: 'Test desc' })
    });
    const group = await createGroupRes.json() as any;
    console.log('1. Create group:', group.id);

    // 2. Add member
    const prisma = new PrismaClient();
    const aisha = await prisma.user.findFirst({ where: { email: 'aisha@example.com' } });

    const addRes = await fetch(`${API_URL}/groups/${group.id}/members`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ userId: aisha?.id })
    });
    const addedMember = await addRes.json() as any;
    console.log('2. Add member Aisha:', addedMember.userId);

    // 3. Member appears active
    const groupById = await fetch(`${API_URL}/groups/${group.id}`, { headers: { 'Authorization': `Bearer ${token}` } });
    const groupDetails = await groupById.json() as any;
    const isAishaActive = groupDetails.activeMembers.some((m: any) => m.userId === aisha?.id);
    console.log('3. Aisha appears active:', isAishaActive);

    // 4. Leave member
    const leaveRes = await fetch(`${API_URL}/groups/${group.id}/members/${aisha?.id}/leave`, {
        method: 'PATCH', headers: { 'Authorization': `Bearer ${token}` }
    });
    const leftMember = await leaveRes.json() as any;
    console.log('4. Leave member updated:', leftMember.isActive === false);

    // 5. Member becomes inactive
    const groupByIdAfter = await fetch(`${API_URL}/groups/${group.id}`, { headers: { 'Authorization': `Bearer ${token}` } });
    const groupDetailsAfter = await groupByIdAfter.json() as any;
    const isAishaActiveAfter = groupDetailsAfter.activeMembers.some((m: any) => m.userId === aisha?.id);
    const isAishaInactiveAfter = groupDetailsAfter.inactiveMembers.some((m: any) => m.userId === aisha?.id);
    console.log('5. Aisha active?', isAishaActiveAfter, '| Inactive?', isAishaInactiveAfter);

    // 6. Membership history preserved
    const hasHistory = groupDetailsAfter.membershipHistory.some((m: any) => m.userId === aisha?.id);
    console.log('6. Membership history preserved:', hasHistory);

    // 7. Historical date validation before join date
    const testUserId = testUser.id;
    const joinedAtDate = new Date(group.members[0].joinedAt);
    const beforeJoin = new Date(joinedAtDate.getTime() - 100000); // check 100s prior
    const activeBeforeJoin = await isUserActiveOnDate(testUserId, group.id, beforeJoin);
    console.log('7. Historical validation BEFORE join date:', activeBeforeJoin, '(should be false)');

    // 8. Historical date validation after leave date
    const leftAtDate = new Date(leftMember.leftAt);
    const afterLeave = new Date(leftAtDate.getTime() + 100000);
    const activeAfterLeave = await isUserActiveOnDate(aisha?.id!, group.id, afterLeave);
    console.log('8. Historical validation AFTER leave date:', activeAfterLeave, '(should be false)');
}

testGroups();
