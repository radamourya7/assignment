import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

export const isUserActiveOnDate = async (userId: string, groupId: string, expenseDate: Date | string): Promise<boolean> => {
    const dateObj = new Date(expenseDate);

    const member = await prisma.groupMember.findFirst({
        where: { userId, groupId }
    });

    if (!member) return false;

    const joinedAt = new Date(member.joinedAt);
    const leftAt = member.leftAt ? new Date(member.leftAt) : null;

    // Exact comparison checks based on historical bounds
    if (joinedAt > dateObj) return false;
    if (leftAt && leftAt < dateObj) return false;

    return true;
};
