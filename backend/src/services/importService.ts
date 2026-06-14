import fs from 'fs';
import csvParser from 'csv-parser';
import { PrismaClient, ImportStatus } from '@prisma/client';
import { detectAnomalies } from './importAnomalyDetector';

const prisma = new PrismaClient();

export const parseAndAnalyzeCsv = async (filePath: string, groupId: string) => {
    const rows: any[] = [];

    return new Promise((resolve, reject) => {
        const stream = fs.createReadStream(filePath);

        stream.on('error', (err) => {
            console.error("Stream error:", err);
            reject(new Error(`Failed to read uploaded file: ${err.message}`));
        });

        const parser = stream.pipe(csvParser());

        parser.on('error', (err) => {
            console.error("Parser error:", err);
            reject(new Error(`Failed to parse CSV: ${err.message}`));
        });

        parser.on('data', (data) => rows.push(data));

        parser.on('end', async () => {
            try {
                if (rows.length === 0) {
                    throw new Error("The uploaded CSV file is empty or invalid.");
                }

                console.log(`Processing ${rows.length} rows for group ${groupId}...`);

                const sessionResult = await prisma.$queryRawUnsafe<any[]>(
                    `INSERT INTO "ImportSession" ("id", "status", "groupId", "createdAt") VALUES (gen_random_uuid(), $1, $2, NOW()) RETURNING *`,
                    'PENDING_REVIEW', groupId
                );
                const session = sessionResult[0];

                // Optimization: Pre-fetch all group members and their active ranges
                const groupMembers = await prisma.groupMember.findMany({
                    where: { groupId },
                    include: { user: true }
                });

                const allUsers = await prisma.user.findMany(); // Fetch all system users
                const groupMemberIds = new Set(groupMembers.map(m => m.userId));
                const dbExpenses = await prisma.expense.findMany({ where: { groupId } });

                // Map membership for O(1) checks
                const membershipMap = new Map<string, { joinedAt: number, leftAt: number | null }>();
                groupMembers.forEach(m => {
                    membershipMap.set(m.userId, {
                        joinedAt: new Date(m.joinedAt).getTime(),
                        leftAt: m.leftAt ? new Date(m.leftAt).getTime() : null
                    });
                });

                // Map rows for O(1) duplicate checks
                const rowMap = new Map<string, number[]>();
                rows.forEach((r, idx) => {
                    const amt = parseFloat((r.amount || '').replace(/,/g, ''));
                    const key = `${r.date}|${amt}|${r.paid_by?.toLowerCase().trim()}`;
                    if (!rowMap.has(key)) rowMap.set(key, []);
                    rowMap.get(key)!.push(idx);
                });

                // Process anomalies IN MEMORY first
                const trackingPromises = rows.map((rawRow, i) => {
                    const anomalies = detectAnomalies(rawRow, i, allUsers, groupMemberIds, dbExpenses, rows, groupId, rowMap, membershipMap);
                    let rowStatus: ImportStatus = anomalies.some(a => a.isBlocking) ? 'PENDING_REVIEW' : 'APPROVED';

                    const amountStr = rawRow.amount ? rawRow.amount.replace(/,/g, '') : '0';

                    return prisma.importTracking.create({
                        data: {
                            sessionId: session.id,
                            csvRowNumber: i + 2,
                            originalRow: rawRow,
                            status: rowStatus,
                            isSettlement: rawRow.description?.toLowerCase().includes('settlement') || false,
                            anomalies: {
                                create: anomalies.map(a => ({
                                    type: a.type,
                                    details: a.details,
                                    resolved: false
                                }))
                            }
                        }
                    });
                });

                await prisma.$transaction(trackingPromises);

                console.log(`Finished processing session ${session.id}`);
                resolve(session);
            } catch (err: any) {
                console.error("CSV Processing Exception:", err);
                reject(err);
            } finally {
                if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            }
        });
    });
};
