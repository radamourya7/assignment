import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const createGroup = async (req: Request, res: Response): Promise<void> => {
    try {
        const { name, description } = req.body;
        const userId = (req as any).user.userId;

        if (!name) { res.status(400).json({ error: 'Group name is required.' }); return; }

        const group = await prisma.group.create({
            data: {
                name,
                description,
                members: {
                    create: {
                        userId,
                        isActive: true,
                        joinedAt: new Date()
                    }
                }
            },
            include: { members: true }
        });

        res.status(201).json(group);
    } catch (error) { res.status(500).json({ error: 'Internal server error.' }); }
};

export const getGroups = async (req: Request, res: Response): Promise<void> => {
    try {
        const userId = (req as any).user.userId;
        // Includes historical group participation too where members record exists.
        const groups = await prisma.group.findMany({
            where: { members: { some: { userId } } }
        });
        res.json(groups);
    } catch (error) { res.status(500).json({ error: 'Internal server error.' }); }
};

export const getGroupById = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const group = await prisma.group.findUnique({
            where: { id },
            include: {
                members: {
                    include: { user: { select: { id: true, name: true, email: true } } }
                }
            }
        });

        if (!group) { res.status(404).json({ error: 'Group not found.' }); return; }

        const activeMembers = group.members.filter(m => m.isActive);
        const inactiveMembers = group.members.filter(m => !m.isActive);

        res.json({
            groupDetails: group,
            activeMembers,
            inactiveMembers,
            membershipHistory: group.members
        });
    } catch (error) { res.status(500).json({ error: 'Internal server error.' }); }
};

export const addMember = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id: groupId } = req.params;
        const { userId, joinedAt } = req.body;

        if (!userId) { res.status(400).json({ error: 'userId is required.' }); return; }

        const member = await prisma.groupMember.create({
            data: {
                groupId,
                userId,
                isActive: true,
                // Accept injected joinedAt or default dynamically fallback
                joinedAt: joinedAt ? new Date(joinedAt) : new Date()
            }
        });

        res.status(201).json(member);
    } catch (error: any) {
        res.status(500).json({ error: 'Internal error formatting membership add.' });
    }
};

export const leaveMember = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id: groupId, memberId } = req.params;

        // Using `userId: memberId` per standard split conventions.
        const groupMember = await prisma.groupMember.findFirst({
            where: { groupId, userId: memberId }
        });

        if (!groupMember) { res.status(404).json({ error: 'Member record not found in group constraints.' }); return; }

        const updated = await prisma.groupMember.update({
            where: { id: groupMember.id },
            data: {
                isActive: false,
                leftAt: new Date()
            }
        });

        res.json(updated);
    } catch (error) { res.status(500).json({ error: 'Internal server error processing leave request.' }); }
};
