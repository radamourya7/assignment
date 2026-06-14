import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('Clearing old data...');
    await prisma.groupMember.deleteMany();
    await prisma.group.deleteMany();
    await prisma.user.deleteMany();

    console.log('Seeding users...');

    const aisha = await prisma.user.create({ data: { name: 'Aisha', email: 'aisha@example.com', password: 'hashedpassword' } });
    const rohan = await prisma.user.create({ data: { name: 'Rohan', email: 'rohan@example.com', password: 'hashedpassword' } });
    const priya = await prisma.user.create({ data: { name: 'Priya', email: 'priya@example.com', password: 'hashedpassword' } });
    const meera = await prisma.user.create({ data: { name: 'Meera', email: 'meera@example.com', password: 'hashedpassword' } });
    const dev = await prisma.user.create({ data: { name: 'Dev', email: 'dev@example.com', password: 'hashedpassword' } });
    const sam = await prisma.user.create({ data: { name: 'Sam', email: 'sam@example.com', password: 'hashedpassword' } });

    console.log('Seeding group...');
    const mainGroup = await prisma.group.create({
        data: {
            name: 'Shared Apartment',
            description: 'Main tracking group',
        }
    });

    console.log('Seeding group members...');
    await prisma.groupMember.createMany({
        data: [
            { userId: aisha.id, groupId: mainGroup.id, isActive: true },
            { userId: rohan.id, groupId: mainGroup.id, isActive: true },
            { userId: priya.id, groupId: mainGroup.id, isActive: true },
            { userId: meera.id, groupId: mainGroup.id, isActive: false, leftAt: new Date('2026-03-31') }, // Meera left
            { userId: sam.id, groupId: mainGroup.id, isActive: true, joinedAt: new Date('2026-04-08') }, // Sam joined later
            { userId: dev.id, groupId: mainGroup.id, isActive: false, leftAt: new Date('2026-03-15') } // Dev was just visiting
        ]
    });

    console.log('Seed completed successfully!');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
