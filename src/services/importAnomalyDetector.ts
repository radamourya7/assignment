import { isUserActiveOnDate } from './membershipService';

export const detectAnomalies = async (row: any, rowIndex: number, users: any[], dbExpenses: any[], allRows: any[], groupId: string) => {
    const anomalies: { type: string, details: string }[] = [];

    // Date Parsing
    let parsedDate = Date.parse(row.date);
    if (isNaN(parsedDate)) {
        anomalies.push({ type: 'DATE_AMBIGUITY', details: `Invalid or ambiguous date format: ${row.date}` });
    } else {
        // If strict YYYY-MM-DD not matched, flag it just in case
        if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
            anomalies.push({ type: 'DATE_AMBIGUITY', details: `Date not in strict YYYY-MM-DD format: ${row.date}` });
        }
    }

    // Payer Checking
    if (!row.paid_by) {
        anomalies.push({ type: 'MISSING_PAYER', details: 'No payer identified' });
    } else {
        const payerUser = users.find(u => u.name.toLowerCase() === row.paid_by.trim().toLowerCase());
        if (!payerUser) {
            anomalies.push({ type: 'UNKNOWN_PARTICIPANT', details: `Unknown payer: ${row.paid_by}` });
        } else {
            if (payerUser.name !== row.paid_by.trim()) {
                anomalies.push({ type: 'NAME_VARIATION', details: `Casing discrepancy for payer: ${row.paid_by}` });
            }
            if (!isNaN(parsedDate)) {
                const active = await isUserActiveOnDate(payerUser.id, groupId, new Date(parsedDate));
                if (!active) anomalies.push({ type: 'MEMBERSHIP_VIOLATION', details: `Payer ${row.paid_by} not active on date.` });
            }
        }
    }

    // Participants
    if (row.split_with) {
        const participants = row.split_with.split(';').map((p: string) => p.trim());
        for (const p of participants) {
            const pUser = users.find(u => u.name.toLowerCase() === p.toLowerCase());
            if (!pUser) {
                anomalies.push({ type: 'UNKNOWN_PARTICIPANT', details: `Unknown participant: ${p}` });
            } else {
                if (pUser.name !== p) {
                    anomalies.push({ type: 'NAME_VARIATION', details: `Casing discrepancy for participant: ${p}` });
                }
                if (!isNaN(parsedDate)) {
                    const active = await isUserActiveOnDate(pUser.id, groupId, new Date(parsedDate));
                    if (!active) anomalies.push({ type: 'MEMBERSHIP_VIOLATION', details: `Participant ${p} not active on date.` });
                }
            }
        }
    }

    // Formatting & Numbers
    let rawAmount = row.amount || '';
    if (rawAmount.includes(',')) {
        anomalies.push({ type: 'NUMBER_FORMATTING', details: 'Amount contained commas (will be auto-fixed)' });
        rawAmount = rawAmount.replace(/,/g, '');
    }

    const amt = parseFloat(rawAmount);
    if (isNaN(amt)) {
        anomalies.push({ type: 'NUMBER_FORMATTING', details: 'Amount is not numeric' });
    } else {
        // 3 decimals check
        if (rawAmount.split('.')[1]?.length > 2) {
            anomalies.push({ type: 'PRECISION_ROUNDING', details: `Amount ${rawAmount} exceeds 2 decimal precision` });
        }
        if (amt === 0) anomalies.push({ type: 'ZERO_AMOUNT', details: 'Amount is strictly 0' });
        if (amt < 0) anomalies.push({ type: 'NEGATIVE_AMOUNT', details: 'Amount is negative' });
    }

    // Splits Validation
    if (row.split_type?.toUpperCase() === 'PERCENTAGE' && row.split_details) {
        // split_details like "40;60" -> verify
        const percs = row.split_details.split(';').map((n: string) => parseFloat(n));
        const sum = percs.reduce((a: number, b: number) => a + b, 0);
        if (Math.abs(sum - 100) > 0.01) {
            anomalies.push({ type: 'PERCENTAGE_TOTAL_INVALID', details: `Percentages sum to ${sum}, not 100` });
        }
    }

    if (row.split_type?.toUpperCase() === 'EQUAL' && row.split_details) {
        anomalies.push({ type: 'CONTRADICTORY_SPLIT_DEFINITION', details: `Equal split should not have explicit numeric detail overrides` });
    }

    // Currency
    if (!row.currency) {
        anomalies.push({ type: 'MISSING_CURRENCY', details: 'Currency code is missing' });
    } else if (row.currency.toUpperCase() !== 'INR') {
        anomalies.push({ type: 'CURRENCY_CONVERSION_REQUIRED', details: `Currency ${row.currency} deviates from base group currency.` });
    }

    // Duplicates Logic
    // Check against other rows in CSV:
    const csvMatch = allRows.filter((r, idx) =>
        idx !== rowIndex &&
        r.date === row.date &&
        parseFloat((r.amount || '').replace(/,/g, '')) === amt &&
        r.paid_by?.toLowerCase() === row.paid_by?.toLowerCase()
    );
    if (csvMatch.length > 0) {
        anomalies.push({ type: 'DUPLICATE_ENTRY', details: 'Exact match detected with another intra-CSV row' });
    }

    // Settlements
    if (row.description?.toLowerCase().includes('settlement') || row.description?.toLowerCase().includes('paid to')) {
        anomalies.push({ type: 'POSSIBLE_SETTLEMENT', details: 'Description flags this heavily as a settlement transaction' });
    }

    return anomalies;
};
