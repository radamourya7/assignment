import fs from 'fs';
import csvParser from 'csv-parser';
import { PrismaClient, ImportStatus } from '@prisma/client';
import { detectAnomalies } from './importAnomalyDetector';

const prisma = new PrismaClient();

export const parseAndAnalyzeCsv = async (filePath: string, groupId: string) => {
    const rows: any[] = [];

    return new Promise((resolve, reject) => {
        fs.createReadStream(filePath)
            .pipe(csvParser())
            .on('data', (data) => rows.push(data))
            .on('end', async () => {
                try {
                    const session = await prisma.importSession.create({
                        data: { status: 'PENDING_REVIEW' }
                    });

                    const groupMembers = await prisma.groupMember.findMany({
                        where: { groupId },
                        include: { user: true }
                    });
                    const users = groupMembers.map(m => m.user);
                    const dbExpenses = await prisma.expense.findMany({ where: { groupId } });

                    for (let i = 0; i < rows.length; i++) {
                        const rawRow = rows[i];
                        const anomalies = await detectAnomalies(rawRow, i, users, dbExpenses, rows, groupId);

                        let rowStatus: ImportStatus = anomalies.length > 0 ? 'PENDING_REVIEW' : 'APPROVED';

                        // Allow commas Auto-fix immediately
                        if (rawRow.amount) {
                            rawRow.amount = rawRow.amount.replace(/,/g, '');
                        }

                        await prisma.importTracking.create({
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
                    }

                    resolve(session);
                } catch (err) {
                    reject(err);
                } finally {
                    // Cleanup file
                    fs.unlinkSync(filePath);
                }
            });
    });
};
