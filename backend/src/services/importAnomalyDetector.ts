import { isUserActiveOnDate } from './membershipService';

export const detectAnomalies = (
    row: any,
    rowIndex: number,
    users: any[],
    groupMemberIds: Set<string>,
    dbExpenses: any[],
    allRows: any[],
    groupId: string,
    existingRowMap: Map<string, number[]>,
    membershipMap: Map<string, { joinedAt: number, leftAt: number | null }>
) => {
    const anomalies: { type: string, details: string, isBlocking: boolean }[] = [];

    const getFuzzyMatch = (name: string, users: any[]) => {
        const threshold = 0.7; // Similarity threshold
        const target = name.toLowerCase().trim();
        return users.find(u => {
            const source = u.name.toLowerCase().trim();
            if (source.includes(target) || target.includes(source)) return true;
            return false; // Simple containment for now, could expand to Levenshtein
        });
    };

    // Date Parsing - Strict YYYY-MM-DD is preferred, but we support common formats
    let parsedDate = Date.parse(row.date);
    let strictFormat = /^\d{4}-\d{2}-\d{2}$/.test(row.date);

    if (isNaN(parsedDate)) {
        // Try Fallback: DD/MM/YYYY or MM/DD/YYYY
        const dmy = row.date.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if (dmy) {
            const val1 = parseInt(dmy[1]);
            const val2 = parseInt(dmy[2]);
            const year = parseInt(dmy[3]);

            // Heuristic: If val1 > 12, it must be DD/MM/YYYY
            if (val1 > 12) {
                parsedDate = Date.parse(`${year}-${val2}-${val1}`);
            } else {
                // Otherwise assume MM/DD/YYYY (US standard) or prompt
                // For now normalized to YYYY-MM-DD
                parsedDate = Date.parse(`${year}-${val1}-${val2}`);
            }
        }
    }

    if (isNaN(parsedDate)) {
        anomalies.push({ type: 'DATE_AMBIGUITY', details: `Invalid or ambiguous date format: ${row.date}`, isBlocking: true });
    } else if (!strictFormat) {
        anomalies.push({ type: 'DATE_AMBIGUITY', details: `Date ${row.date} normalized to ${new Date(parsedDate).toISOString().split('T')[0]}`, isBlocking: false });
    }

    const checkMemberActive = (userId: string, name: string) => {
        if (isNaN(parsedDate)) return;
        const mem = membershipMap.get(userId);
        if (!mem) {
            anomalies.push({ type: 'MEMBERSHIP_VIOLATION', details: `${name} is not a member of this group.`, isBlocking: true });
            return;
        }
        // Historical Membership is a WARNING (isBlocking: false)
        if (mem.joinedAt > parsedDate) {
            anomalies.push({ type: 'MEMBERSHIP_VIOLATION', details: `${name} not active on date (joined later).`, isBlocking: false });
        }
        if (mem.leftAt && mem.leftAt < parsedDate) {
            anomalies.push({ type: 'MEMBERSHIP_VIOLATION', details: `${name} not active on date (left earlier).`, isBlocking: false });
        }
    };

    // Payer Checking
    if (!row.paid_by) {
        anomalies.push({ type: 'MISSING_PAYER', details: 'No payer identified', isBlocking: true });
    } else {
        const payerUser = users.find(u => u.name.toLowerCase() === row.paid_by.trim().toLowerCase());
        if (!payerUser) {
            const suggestion = getFuzzyMatch(row.paid_by, users);
            const details = suggestion
                ? `Unknown payer: ${row.paid_by}. Did you mean ${suggestion.name}?`
                : `Unknown payer: ${row.paid_by}`;
            anomalies.push({ type: 'UNKNOWN_PARTICIPANT', details, isBlocking: true });
        } else {
            if (payerUser.name !== row.paid_by.trim()) {
                anomalies.push({ type: 'NAME_VARIATION', details: `Casing discrepancy for payer: ${row.paid_by}`, isBlocking: false });
            }
            // Check if system user is actually in group (WARNING only, auto-add on commit)
            if (!groupMemberIds.has(payerUser.id)) {
                anomalies.push({ type: 'MEMBERSHIP_VIOLATION', details: `${row.paid_by} exists in Spreetrail but is not a member of this group.`, isBlocking: false });
            } else {
                checkMemberActive(payerUser.id, row.paid_by);
            }
        }
    }

    // Participants
    if (row.split_with) {
        const participants = row.split_with.split(';').map((p: string) => p.trim());
        for (const p of participants) {
            const pUser = users.find(u => u.name.toLowerCase() === p.toLowerCase());
            if (!pUser) {
                const suggestion = getFuzzyMatch(p, users);
                const details = suggestion
                    ? `Unknown participant: ${p}. Did you mean ${suggestion.name}?`
                    : `Unknown participant: ${p}`;
                anomalies.push({ type: 'UNKNOWN_PARTICIPANT', details, isBlocking: true });
            } else {
                if (pUser.name !== p) {
                    anomalies.push({ type: 'NAME_VARIATION', details: `Casing discrepancy for participant: ${p}`, isBlocking: false });
                }

                if (!groupMemberIds.has(pUser.id)) {
                    anomalies.push({ type: 'MEMBERSHIP_VIOLATION', details: `${p} exists in Spreetrail but is not a member of this group.`, isBlocking: false });
                } else {
                    checkMemberActive(pUser.id, p);
                }
            }
        }
    }

    // Formatting & Numbers
    let rawAmount = row.amount || '';
    if (rawAmount.includes(',')) {
        anomalies.push({ type: 'NUMBER_FORMATTING', details: 'Amount contained commas (will be auto-fixed)', isBlocking: false });
        rawAmount = rawAmount.replace(/,/g, '');
    }

    const amt = parseFloat(rawAmount);
    if (isNaN(amt)) {
        anomalies.push({ type: 'NUMBER_FORMATTING', details: 'Amount is not numeric', isBlocking: true });
    } else {
        if (rawAmount.split('.')[1]?.length > 2) {
            anomalies.push({ type: 'PRECISION_ROUNDING', details: `Amount ${rawAmount} exceeds 2 decimal precision`, isBlocking: false });
        }
        if (amt === 0) anomalies.push({ type: 'ZERO_AMOUNT', details: 'Amount is strictly 0', isBlocking: true });
        if (amt < 0) anomalies.push({ type: 'NEGATIVE_AMOUNT', details: 'Negative amount detected. This will be imported as a Refund.', isBlocking: false });
    }

    // Splits Validation
    if (row.split_type?.toUpperCase() === 'PERCENTAGE' && row.split_details) {
        const percs = row.split_details.split(';').map((n: string) => parseFloat(n));
        const sum = percs.reduce((a: number, b: number) => a + b, 0);
        if (Math.abs(sum - 100) > 0.01) {
            anomalies.push({ type: 'PERCENTAGE_TOTAL_INVALID', details: `Percentages sum to ${sum}, not 100`, isBlocking: true });
        }
    }

    if (row.split_type?.toUpperCase() === 'EQUAL' && row.split_details) {
        anomalies.push({ type: 'CONTRADICTORY_SPLIT_DEFINITION', details: `Equal split should not have explicit numeric detail overrides`, isBlocking: false });
    }

    // Currency
    if (!row.currency) {
        anomalies.push({ type: 'MISSING_CURRENCY', details: 'Currency code is missing', isBlocking: true });
    } else if (row.currency.toUpperCase() !== 'INR') {
        const suggestRate = row.currency.toUpperCase() === 'USD' ? '83.0' : '1.0';
        anomalies.push({
            type: 'CURRENCY_CONVERSION_REQUIRED',
            details: `Currency ${row.currency} requires conversion. (Suggested rate: ${suggestRate} INR per ${row.currency})`,
            isBlocking: true
        });
    }

    // Duplicates Logic O(1)
    const rowKey = `${row.date}|${amt}|${row.paid_by?.toLowerCase().trim()}`;
    const matches = existingRowMap.get(rowKey) || [];
    if (matches.some(idx => idx !== rowIndex)) {
        anomalies.push({ type: 'DUPLICATE_ENTRY', details: 'Exact match detected with another intra-CSV row', isBlocking: false });
    }

    // Settlements
    if (row.description?.toLowerCase().includes('settlement') || row.description?.toLowerCase().includes('paid to')) {
        anomalies.push({ type: 'POSSIBLE_SETTLEMENT', details: 'Description flags this heavily as a settlement transaction', isBlocking: false });
    }

    return anomalies;
};
