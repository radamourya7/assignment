import { Request, Response } from 'express';
import { PrismaClient, SplitType, ImportStatus } from '@prisma/client';
import { parseAndAnalyzeCsv } from '../services/importService';
import { validateAndCalculateSplits } from '../services/expenseService';
import fs from 'fs';

const prisma = new PrismaClient();

export const uploadCsv = async (req: Request, res: Response): Promise<void> => {
    try {
        const { groupId } = req.body;
        if (!req.file) { res.status(400).json({ error: 'No file uploaded' }); return; }
        if (!groupId) { res.status(400).json({ error: 'groupId is required' }); return; }

        const session = await parseAndAnalyzeCsv(req.file.path, groupId);
        res.status(201).json(session);
    } catch (error: any) { res.status(500).json({ error: error.message }); }
};

export const getSession = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const session = await prisma.importSession.findUnique({
            where: { id },
            include: {
                records: {
                    include: { anomalies: true }
                }
            }
        });
        if (!session) { res.status(404).json({ error: 'Session not found' }); return; }
        res.json(session);
    } catch (error: any) { res.status(500).json({ error: 'Internal error' }); }
};

export const updateRow = async (req: Request, res: Response): Promise<void> => {
    try {
        const { trackingId } = req.params;
        const { status, actionDecision, resolutionReason, overriddenRowData } = req.body;

        const record = await prisma.importTracking.findUnique({ where: { id: trackingId } });
        if (!record) { res.status(404).json({ error: 'Not found' }); return; }

        await prisma.importTracking.update({
            where: { id: trackingId },
            data: {
                status: status as ImportStatus,
                actionDecision,
                resolutionReason,
                originalRow: overriddenRowData || record.originalRow
            }
        });

        // Mark anomalies resolved
        if (status === 'APPROVED' || status === 'SKIPPED') {
            await prisma.importAnomaly.updateMany({
                where: { importTrackingId: trackingId },
                data: { resolved: true }
            });
        }

        res.json({ message: 'Row updated gracefully.' });
    } catch (error: any) { res.status(500).json({ error: 'Error updating review details.' }); }
};

export const commitSession = async (req: Request, res: Response): Promise<void> => {
    try {
        const { sessionId } = req.params;
        const { groupId } = req.body;

        const records = await prisma.importTracking.findMany({
            where: { sessionId }
        });

        const approvedRecords = records.filter(r => r.status === 'APPROVED');
        const skippedRecords = records.filter(r => r.status === 'SKIPPED');

        let importCount = 0;

        for (const record of approvedRecords) {
            try {
                // Actually import it
                const row = record.originalRow as any;
                const amount = parseFloat(row.amount);
                const splitType = (row.split_type || 'EQUAL').toUpperCase() as SplitType;

                const groupMembers = await prisma.groupMember.findMany({ where: { groupId }, include: { user: true } });
                const users = groupMembers.map(m => m.user);

                const paidBy = users.find(u => u.name.toLowerCase() === row.paid_by?.trim().toLowerCase());
                if (!paidBy) continue; // safety fallback for forced approvals without fixes

                const participantNames = row.split_with ? row.split_with.split(';').map((n: string) => n.trim()) : [];
                let inputSplits: any[] = [];

                for (let i = 0; i < participantNames.length; i++) {
                    const u = users.find(x => x.name.toLowerCase() === participantNames[i].toLowerCase());
                    if (u) {
                        const detailVals = row.split_details ? row.split_details.split(';') : [];
                        const sVal = parseFloat(detailVals[i]) || undefined;
                        inputSplits.push({
                            userId: u.id,
                            amount: splitType === 'UNEQUAL' ? sVal : undefined,
                            share: (splitType === 'PERCENTAGE' || splitType === 'SHARE') ? sVal : undefined
                        });
                    }
                }

                // Convert settlements
                if (record.isSettlement || row.description?.toLowerCase().includes('settlement')) {
                    const receiver = inputSplits[0]; // simple assumption for demo 
                    if (receiver) {
                        const s = await prisma.settlement.create({
                            data: { groupId, paidById: paidBy.id, paidToId: receiver.userId, amount, date: new Date(row.date), description: row.description }
                        });
                        await prisma.importTracking.update({ where: { id: record.id }, data: { status: 'IMPORTED', settlementId: s.id } });
                        importCount++;
                        continue;
                    }
                }

                const calculated = await validateAndCalculateSplits(groupId, paidBy.id, amount, new Date(row.date), splitType, inputSplits);

                const expense = await prisma.expense.create({
                    data: {
                        groupId, paidById: paidBy.id, amount, date: new Date(row.date), splitType, description: row.description, currency: row.currency || 'INR',
                        splits: { create: calculated }
                    }
                });

                await prisma.importTracking.update({ where: { id: record.id }, data: { status: 'IMPORTED', expenseId: expense.id } });
                importCount++;
            } catch (err: any) {
                await prisma.importTracking.update({
                    where: { id: record.id },
                    data: { status: 'PENDING_REVIEW', resolutionReason: `Commit failed: ${err.message}` }
                });
                await prisma.importAnomaly.create({
                    data: { importTrackingId: record.id, type: 'COMMIT_FAILURE', details: err.message, resolved: false }
                });
            }
        }

        await prisma.importSession.update({ where: { id: sessionId }, data: { status: 'COMPLETED' } });

        // Generate IMPORT_REPORT.md
        const reportContent = `# Import Report
**Session ID:** ${sessionId}
**Imported Rows:** ${importCount}
**Skipped Rows:** ${skippedRecords.length}

## Log 
${records.map(r => `- Row ${r.csvRowNumber}: Status ${r.status === 'IMPORTED' ? 'IMPORTED' : r.status}`).join('\n')}
`;
        fs.writeFileSync('IMPORT_REPORT.md', reportContent);

        res.json({ message: 'Committed successfully', importCount });
    } catch (error: any) { res.status(500).json({ error: error.message }); }
};
