import { Request, Response } from 'express';
import { PrismaClient, SplitType, ImportStatus } from '@prisma/client';
import { parseAndAnalyzeCsv } from '../services/importService';
import { validateAndCalculateSplits } from '../services/expenseService';
import { resolveExchangeRate } from '../services/exchangeRateService';
import fs from 'fs';

const prisma = new PrismaClient();

export const uploadCsv = async (req: Request, res: Response): Promise<void> => {
    try {
        const groupId = req.body.groupId || req.params.groupId;
        if (!req.file) { res.status(400).json({ error: 'No file uploaded' }); return; }
        if (!groupId) { res.status(400).json({ error: 'groupId is required' }); return; }

        const session = await parseAndAnalyzeCsv(req.file.path, groupId);
        res.status(201).json(session);
    } catch (error: any) { res.status(500).json({ error: error.message }); }
};

export const getSession = async (req: Request, res: Response): Promise<void> => {
    try {
        const sessionId = (req.params.sessionId || req.params.id) as string;

        const sessions = await prisma.$queryRawUnsafe<any[]>(
            `SELECT * FROM "ImportSession" WHERE "id" = $1`,
            sessionId
        );
        const session = sessions[0];

        if (!session) { res.status(404).json({ error: 'Session not found' }); return; }

        const records = await prisma.importTracking.findMany({
            where: { sessionId },
            include: { anomalies: true },
            orderBy: { csvRowNumber: 'asc' }
        });

        res.json({ ...session, records });
    } catch (error: any) { res.status(500).json({ error: error.message }); }
};

export const reviewRow = async (req: Request, res: Response): Promise<void> => {
    try {
        const { trackingId } = req.params;
        const { status, resolutionReason, exchangeRateOverride, metadata } = req.body;

        if (!['APPROVED', 'SKIPPED'].includes(status)) {
            res.status(400).json({ error: 'Status must be APPROVED or SKIPPED' }); return;
        }

        const tracker = await prisma.importTracking.findUnique({ where: { id: trackingId } });
        if (!tracker) { res.status(404).json({ error: 'Not found' }); return; }

        const track = await prisma.importTracking.update({
            where: { id: trackingId },
            data: {
                status,
                resolutionReason,
                exchangeRateOverride: exchangeRateOverride !== undefined ? parseFloat(exchangeRateOverride) : undefined,
                metadata: metadata || undefined
            } as any
        });

        // Mark anomalies resolved
        if (status === 'APPROVED' || status === 'SKIPPED') {
            await prisma.importAnomaly.updateMany({
                where: { importTrackingId: trackingId },
                data: { resolved: true }
            });
        }

        res.json(track);
    } catch (err: any) { res.status(500).json({ error: err.message }); }
};

export const commitSession = async (req: Request, res: Response): Promise<void> => {
    try {
        const sessionId = (req.params.sessionId || req.params.id) as string;

        const sessions = await prisma.$queryRawUnsafe<any[]>(
            `SELECT * FROM "ImportSession" WHERE "id" = $1`,
            sessionId
        );
        const session = sessions[0];

        if (!session) {
            res.status(404).json({ error: 'Session not found' });
            return;
        }

        const groupId = session.groupId || req.body.groupId;
        if (!groupId) { res.status(400).json({ error: 'groupId is required' }); return; }

        const records = await prisma.importTracking.findMany({
            where: { sessionId }
        });

        const approvedRecords = records.filter(r => r.status === 'APPROVED');
        const skippedRecords = records.filter(r => r.status === 'SKIPPED');

        const allUsers = await prisma.user.findMany();

        // OPTIMIZATION: Pre-fetch all current group members
        const currentMembers = await prisma.groupMember.findMany({
            where: { groupId }
        });
        const activeMemberIds = new Set(currentMembers.map(m => m.userId));
        const exchangeRateCache = new Map<string, any>();

        fs.writeFileSync('IMPORT_LOG.txt', `Starting commit for session ${sessionId} in group ${groupId}\n`);
        let importCount = 0;

        for (const record of approvedRecords) {
            fs.appendFileSync('IMPORT_LOG.txt', `Processing record ${record.id} (Row ${record.csvRowNumber})\n`);
            try {
                const row = typeof record.originalRow === 'string' ? JSON.parse(record.originalRow) : record.originalRow;
                const metadata = (record as any).metadata || {};
                const effectivePayerName = metadata.paid_by || row.paid_by;
                const effectiveExRate = (record as any).exchangeRateOverride || row.exchangeRateOverride;

                let finalAmount = parseFloat((row.amount || '0').replace(/,/g, ''));
                let finalCurrency = row.currency?.toUpperCase() || 'INR';
                let originalConfig: any = {};

                if (finalCurrency !== 'INR') {
                    const cacheKey = `${finalCurrency}_${effectiveExRate || 'sys'}`;
                    let exRate = exchangeRateCache.get(cacheKey);

                    if (!exRate) {
                        exRate = await resolveExchangeRate(finalCurrency, effectiveExRate);
                        exchangeRateCache.set(cacheKey, exRate);
                    }

                    originalConfig.originalAmount = finalAmount;
                    originalConfig.originalCurrency = finalCurrency;
                    originalConfig.exchangeRateId = exRate.id;

                    finalAmount = parseFloat((finalAmount * Number(exRate.rate)).toFixed(2));
                    finalCurrency = 'INR';
                }

                const splitType = (row.split_type || 'EQUAL').toUpperCase() as SplitType;

                const parseCsvDate = (dateStr: string) => {
                    let d = Date.parse(dateStr);
                    if (isNaN(d)) {
                        const dmy = dateStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
                        if (dmy) d = Date.parse(`${dmy[3]}-${dmy[2]}-${dmy[1]}`);
                    }
                    return isNaN(d) ? new Date() : new Date(d);
                };
                const finalDate = parseCsvDate(row.date);

                const paidBy = allUsers.find(u => u.name.toLowerCase() === (effectivePayerName || '').trim().toLowerCase());
                if (!paidBy) throw new Error(`User not found: ${effectivePayerName}`);

                // Auto-ensure membership (Optimized: Check Set instead of DB)
                if (!activeMemberIds.has(paidBy.id)) {
                    await prisma.groupMember.create({ data: { groupId, userId: paidBy.id, isActive: true, joinedAt: finalDate } });
                    activeMemberIds.add(paidBy.id);
                }

                const participantStr = metadata.split_with || row.split_with;
                const participantNames = participantStr ? participantStr.split(';').map((n: string) => n.trim()) : [];
                let inputSplits: any[] = [];

                for (let i = 0; i < participantNames.length; i++) {
                    const u = allUsers.find(x => x.name.toLowerCase() === participantNames[i].toLowerCase());
                    if (u) {
                        // Optimized: Check Set instead of DB
                        if (!activeMemberIds.has(u.id)) {
                            await prisma.groupMember.create({ data: { groupId, userId: u.id, isActive: true, joinedAt: finalDate } });
                            activeMemberIds.add(u.id);
                        }

                        const detailVals = row.split_details ? row.split_details.split(';') : [];
                        const sVal = parseFloat(detailVals[i]) || undefined;
                        inputSplits.push({
                            userId: u.id,
                            amount: splitType === 'UNEQUAL' ? (sVal as number) : undefined,
                            share: (splitType === 'PERCENTAGE' || splitType === 'SHARE') ? (sVal as number) : undefined
                        } as any);
                    }
                }

                if (record.isSettlement || row.description?.toLowerCase().includes('settlement')) {
                    const receiver = inputSplits[0];
                    if (receiver) {
                        const s = await prisma.settlement.create({
                            data: { groupId, paidById: paidBy.id, paidToId: receiver.userId, amount: finalAmount, date: finalDate, description: row.description }
                        });
                        await prisma.importTracking.update({ where: { id: record.id }, data: { status: 'IMPORTED', settlementId: s.id } });
                        importCount++;
                        continue;
                    }
                }

                const calculated = await validateAndCalculateSplits(groupId, paidBy.id, finalAmount, finalDate, splitType, inputSplits);

                const expense = await prisma.expense.create({
                    data: {
                        groupId,
                        paidById: paidBy.id,
                        amount: finalAmount,
                        currency: finalCurrency,
                        description: row.description || 'Imported Expense',
                        date: finalDate,
                        splitType,
                        ...originalConfig,
                        splits: {
                            create: calculated.map((s: any) => ({
                                userId: s.userId,
                                amount: s.amount,
                                share: s.share
                            }))
                        }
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

        fs.appendFileSync('IMPORT_LOG.txt', `Finished loop. Imported: ${importCount}\n`);

        await prisma.$executeRawUnsafe(
            `UPDATE "ImportSession" SET "status" = 'COMPLETED' WHERE "id" = $1`,
            sessionId
        );

        fs.appendFileSync('IMPORT_LOG.txt', `Session marked COMPLETED. Done.\n`);

        res.json({ importCount, skippedCount: skippedRecords.length });
    } catch (err: any) {
        fs.appendFileSync('IMPORT_LOG.txt', `FATAL COMMIT ERROR: ${err.message}\n`);
        res.status(500).json({ error: err.message });
    }
};
