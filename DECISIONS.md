# Project Decisions

*This document will record every significant decision made during the Shared Expenses App project, along with alternatives considered, chosen options, reasons, and tradeoffs.*

## Import Philosophy
**Decision:** Never silently modify financial meaning. Low-risk formatting issues (auto-fix and log). Financial intent issues (flag and require user review).
**Reason:** To maintain integrity and prevent silent, irrecoverable errors in user's financial records.

## 1. Date Ambiguity
**Decision:** Automatically parse unambiguous formats (`YYYY-MM-DD`, `DD/MM/YYYY`). Any ambiguous format (e.g. `04/05/2026`) must be flagged for manual resolution during import review. The importer must NOT guess.
**Reason:** Financial records should never rely on date assumptions.

## 2. Duplicates
**Decision:** Flag potential duplicates based on similarity. Do not auto-delete. Import review will display original rows, similarity reason, and suggested action. User chooses: Keep both, Keep first, Keep second, Merge.
**Reason:** User explicitly requested approval before deletions or modifications.

## 3. Missing Values
**Decision:** Missing critical fields (`paid_by`, `amount`, `date`, `currency`) block the final import. Rows remain in review state until corrected. Importer does not invent values.
**Reason:** Missing financial ownership is high-risk.

## 4. Number Formatting
**Decision:** Comma formats (e.g., `1,200`) are automatically normalized to `1200.00`. Precision anomalies (e.g., `899.995`) are rounded to 2 decimals using standard rounding. Both are recorded as anomalies but do not block import.
**Reason:** Formatting issues are low-risk and reversible.

## 5. Zero and Negative Values
**Decision:** For `0` amounts, allow import and flag as anomaly. For negative amounts, treat as Refund transactions, flag anomaly, convert transaction type to `REFUND`, and do not delete.
**Reason:** Could represent placeholder/waived charge. Negative expenses occur in real accounting systems.

## 6. Settlement Detection
**Decision:** If a row description indicates repayment, one payer, one receiver, and missing/irrelevant split type, flag it as `POSSIBLE_SETTLEMENT`. Importer suggests conversion, but user must approve.
**Reason:** Avoid silently converting financial records.

## 7. Percentage Errors
**Decision:** If percentages do not total exactly 100, flag anomaly. Do not auto-rescale. Require user correction.
**Reason:** Rescaling changes financial intent. Importer must never alter financial allocations automatically.

## 8. Contradictory Split Rules
**Decision:** If split rules contradict (e.g., `equal` but share values provided), flag as `CONTRADICTORY_SPLIT_DEFINITION`. User must choose Equal or Shares. Importer must not decide automatically.
**Reason:** Both interpretations are valid.

## 9. Non-Members and Membership Violations
**Decision:** Unknown participants are flagged as `UNKNOWN_PARTICIPANT`. User options: Create member, Exclude participant, Map to existing member. Members participating after move-out are flagged as `MEMBERSHIP_VIOLATION`. Do not silently remove; user must approve (Keep participation, Remove, Adjust dates).
**Reason:** Historical records may intentionally include former/guest members.

## 10. Currency Conversion
**Decision:** Store original currency and original amount. Importer shouldn't immediately convert. Prompt for exchange rate source (Manual or Fixed). Store originalCurrency, originalAmount, exchangeRate, and convertedAmount.
**Reason:** Supports auditing and future recalculation.

## 12. Auth Architecture & JWT Strategy
**Decision:** Standard JWT pattern with `.env` injected secrets (1-day validity constraint).
**Reason:** Meets MVP stateless security requirements simply without OAuth overhead.

## 13. Password Hashing
**Decision:** Native `bcrypt` implementation executing 10 salt rounds per password.
**Reason:** Industry standard storage protection preventing plaintext mapping.

## 14. Validation Rules
**Decision:** Standard formatting filters (Regex email boundaries, >5 chars for passwords). Passwords are explicitly scrubbed and never returned in JSON scopes.
**Reason:** Meets exact requested authentication logic limits cleanly without bloated middleware packages.

## 15. Group Membership Lifecycle & Tracking
**Decision:** Group constraints are entirely bounded chronologically using `joinedAt` and `leftAt`. A member deletion translates strictly as updating `isActive` natively instead of physical SQL row purging.
**Reason:** Historical records (especially for retroactively imported expenses) must be natively preserved without corrupting downstream aggregate balances.

## 16. Date Validation Mechanics
**Decision:** Handled via the core `isUserActiveOnDate` reusable central logic checking overlapping epochs.
**Reason:** Guarantees absolute structural parity across direct API manual creations and CSV loop boundaries.

## 17. Expense Split Precision Mechanics
**Decision:** `EQUAL`, `PERCENTAGE`, and `SHARE` splits strictly calculate fractional assignments mathematically via floats (`.toFixed(2)`). Decimal drift (such as `$100.00 / 3`) utilizes a final-sweep configuration attaching the remaining boundaries to the final loop iteration natively avoiding recursive rounding tracking.
**Reason:** Assures `SUM(splits) == runtime_total` guaranteeing perfectly flat calculations inherently.

## 18. Expense Deletion
**Decision:** Routes execute cascade `hard deletions` sweeping splits physically out natively instead of executing un-flagged `.deletedAt` null states.
**Reason:** Avoids explicit masking required by soft-deletions maintaining pristine ledgers dynamically avoiding ghost-balances calculations spanning iterations.

## 19. CSV Import Lifecycle Integrity
**Decision:** All transactions queue natively mapped into an `ImportTracker` resolving entirely into physical anomaly matrices before natively initiating `expenses` schemas natively during the final `Commit` handler.
**Reason:** Ensures absolutely zero "silent" conversions corrupt the primary ledger limits seamlessly mapping all modifications back towards specific tracker decisions. Float adjustments safely convert trailing commas securely directly within loop iteration bounds avoiding schema tracking overhead natively.

## 20. Balance Formula & Recommend Algorithms
**Decision:** Group constraints track flat derivations matching NetBalance = SUM(Payer_Credits) - SUM(Expense_Debits) + SUM(Sent_Settlements) - SUM(Received_Settlements). The recommendation engine operates by segregating the entire Net dataset into strictly ordered Debtors vs Creditors queues natively minimizing cross-ledger iterations matching exactly MIN().
**Reason:** Prevents hidden modifications avoiding cascading drift mapping.

## 21. Explainability Architecture
**Decision:** Audit endpoints inherently reconstruct every ledger execution manually recalculating explicitly exact values of Base Credits versus Assumed Share liabilities dynamically generating a printable Impact parameter explicitly mapped to Database ID references sequentially.
**Reason:** Gives users full control evaluating EXACTLY trace-based parameters.

## 22. Import Review Payload Structure
**Decision:** Frontend status updates must strictly align with the `ImportStatus` enum (`APPROVED`, `SKIPPED`). Shorthand or intermediate labels (FIX/SKIP) are mapped at the component level to these primary database states.
**Reason:** Ensures strict schema validation and reduces ambiguity in the auditing layer.

## 23. System-Wide Participant Matching
**Decision:** Participant lookups during import scan the entire system user base, not just current group members. 
**Reason:** Allows importing historical data for users who may have existed in the tool but were not yet part of the group being imported into.

## 24. Auto-Membership during Import
**Decision:** Valid system users participating in approved import rows are automatically added to the group during the `Commit` phase. The join date is set to the earliest expense date found for that user.
**Reason:** Simplifies the "history import" workflow by removing the requirement to manually populate group membership prior to CSV analysis.
