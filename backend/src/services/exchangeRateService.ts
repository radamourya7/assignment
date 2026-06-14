import { PrismaClient, ExchangeRate } from '@prisma/client';

const prisma = new PrismaClient();

// Internal fallback oracle (for "System Rate")
const SYSTEM_RATES: Record<string, number> = {
    'USD': 83.20, // using the specific test value mapped by the user
    'EUR': 90.00,
    'GBP': 105.00
};

export const resolveExchangeRate = async (currency: string, overrideRate?: number): Promise<ExchangeRate> => {
    const upperCurr = currency.toUpperCase();

    // If a manual override is provided, we ALWAYS create a unique snapshot for trace purity!
    if (overrideRate !== undefined) {
        return await prisma.exchangeRate.create({
            data: { currency: upperCurr, rate: overrideRate, source: 'Manual Override' }
        });
    }

    // System Rate Lookup
    const sysRate = SYSTEM_RATES[upperCurr];
    if (!sysRate) throw new Error(`Unsupported currency: ${upperCurr}`);

    // Fetch or create the system snapshot
    let exRate = await prisma.exchangeRate.findFirst({
        where: { currency: upperCurr, source: 'System', rate: sysRate },
        orderBy: { createdAt: 'desc' }
    });

    if (!exRate) {
        exRate = await prisma.exchangeRate.create({
            data: { currency: upperCurr, rate: sysRate, source: 'System' }
        });
    }

    return exRate;
};
