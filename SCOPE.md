# Shared Expenses App - Scope Document

## Product Understanding
A robust shared expenses application similar to Splitwise. The goal is accurately tracking group balances, individual balances, and membership history over a unified timeline, while also providing a rigorous CSV import engine dealing with edge errors efficiently without silent data manipulation.

## Feature Scope
- User & Group Management 
- Membership Time-Boundary Tracking (joinedAt, leftAt)
- Complex Splitting Strategies (Equal, Unequal, Percentage, Share)
- Settlement tracking
- Multi-Currency (USD/INR)
- Advanced CSV Validation & Interactive Upload Flow
- Transparent Balance Walkthrough

## Auth Architecture & Strategy
- **Core Security**: Standard `JWT` authentication structure protecting API resources against unauthorized inspection.
- **Hashing**: Passwords are one-way hashed utilizing `bcrypt` (10 salt rounds) natively prior to insertion.
- **Validation Rules**: Required fields include `name`, `email`, and `password`. Email formats are strictly enforced natively via Regex, passwords enforce a `< 6` character boundary.
- **JWT Lifespan**: Signed utilizing the overarching `.env` secrets with a 1-day expiration lock (`1d`).

## Group & Membership Validation Contexts
- **Membership Timeline Rules**: Groups utilize temporal boundaries via `joinedAt` and `leftAt` timestamps. Removing a member sets `isActive = false` rather than destroying the relationship tracking row to preserve historical ties. 
- **Validation Logic**: The `isUserActiveOnDate` unified validator acts chronologically strictly requiring `expenseDate >= joinedAt` AND `expenseDate <= leftAt` (if inactive).
- **Import Historical Parity**: The database explicitly permits overwriting `joinedAt` to correctly anchor backwards imported CSV configurations.

## Expense & Split Algorithms
- **Base Algorithms**: Handles four native categories (`EQUAL`, `UNEQUAL`, `PERCENTAGE`, `SHARE`). Percentages must uniformly equal 100 on execution.
- **Rounding Enforcements**: Core floating-point limitations restrict values identically dropping constraints rounding out to `toFixed(2)`. The remaining differential sweep occurs natively applied against the tail member iteration matching precisely exact total amounts natively.
- **Settlement Operations**: Cross-user boundary constraints securely reject dual transactions mirroring each other logically (`payer != receiver`).

## Import Architecture & Anomaly Taxonomy
- **Upload Parsing**: Uses natively mapped multipart configurations. `original_row` shapes securely convert towards strictly indexed `ImportTracking` metrics avoiding financial ingestion immediately.
- **Taxonomy Definitions**: Integrates rigid flag parameters enforcing exactly 15 defined failure mechanisms (DATE_AMBIGUITY, MISSING_PAYER, PRECSION_ROUNDING etc). Anomalies uniquely track natively matching the rows securely spanning multiple detection limits.
- **Review Workflow**: A standard iteration updating specific states (`APPROVED`, `SKIPPED`) gracefully flags rows sequentially towards the native Commit module allowing pure manual curation.
- **Reporting Generator**: Exports natively built Markdown reports (`IMPORT_REPORT.md`) logging exactly how validation affected parsing. Importer deliberately auto-fixes commas but natively halts arbitrary conversions.

## Initial CSV Anomaly Log
1. **Date Ambiguity**: Inconsistent date formats (e.g., YYYY-MM-DD vs DD/MM/YYYY vs MM/DD/YYYY? vs "Mar 14").
2. **Duplicate/Conflicting Entries**: Multiple entries for the same expense with slight deviations.
3. **Empty/Null Columns**: Missing `paid_by` and `currency`.
4. **Number Formatting**: Commas (`"1,200"`) and unrounded precision (`899.995`).
5. **Zero & Negative Values**: Overridden `0` values and refunds (`-30`).
6. **Settlements**: Repayment transactions intermingled with group expenses.
7. **Name Casing/Typographical Variation**: "Priya", "priya", "Priya S".
8. **Mathematical Inconsistencies**: Percentages summing up to 110%.
9. **Contradictory Logic**: "Equal" split type with "shares" details.
10. **One-Off Members**: Non-regular users in splits (e.g. "Dev's friend Kabir").
11. **Boundary Violations**: Charging members after they officially move out.
12. **Currencies**: Needs explicit exchange rate management.

## Import Assumptions & Policies
*(Detailed prominently in DECISIONS.md)*
*   **Guiding Rule:** Never silently modify financial meaning.
*   **Low-risk formatting issues:** Auto-fix and log (e.g. trimming commas and rounding decimals).
*   **Financial intent issues:** Flag and require user review (e.g. mismatched percentages, ambiguous dates, missing values).

## Database Schema (Prisma)
```prisma
enum SplitType {
  EQUAL
  UNEQUAL
  PERCENTAGE
  SHARE
}

enum ImportStatus {
  PENDING_REVIEW
  APPROVED
  SKIPPED
  IMPORTED
}

model ExchangeRate {
  id        String   @id @default(uuid())
  currency  String
  rate      Decimal  @db.Decimal(10, 4)
  source    String
  createdAt DateTime @default(now())
  
  expenses  Expense[]
}

model User {
  id        String   @id @default(uuid())
  name      String
  email     String   @unique
  password  String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  
  memberships GroupMember[]
  expensesPaid Expense[] @relation("ExpensePayer")
  splits      ExpenseSplit[]
  settlementsPaid Settlement[] @relation("SettlementPayer")
  settlementsReceived Settlement[] @relation("SettlementReceiver")
}

model Group {
  id          String   @id @default(uuid())
  name        String
  description String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  
  members     GroupMember[]
  expenses    Expense[]
  settlements Settlement[]
}

model GroupMember {
  id        String    @id @default(uuid())
  userId    String
  groupId   String
  isActive  Boolean   @default(true)
  joinedAt  DateTime  @default(now())
  leftAt    DateTime? // Null means still active
  
  user      User      @relation(fields: [userId], references: [id])
  group     Group     @relation(fields: [groupId], references: [id])
}

model Expense {
  id            String   @id @default(uuid())
  groupId       String
  paidById      String
  amount        Decimal  @db.Decimal(10, 2)
  currency      String   @default("INR") 
  originalAmount Decimal? @db.Decimal(10, 2)
  originalCurrency String?
  exchangeRateId String?
  description   String
  date          DateTime
  splitType     SplitType
  notes         String?
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
  
  group         Group    @relation(fields: [groupId], references: [id])
  paidBy        User     @relation("ExpensePayer", fields: [paidById], references: [id])
  exchangeRate  ExchangeRate? @relation(fields: [exchangeRateId], references: [id])
  splits        ExpenseSplit[]
  importTracking ImportTracking?
}

model ExpenseSplit {
  id          String   @id @default(uuid())
  expenseId   String
  userId      String
  amount      Decimal  @db.Decimal(10, 2) // Calculated exact amount owed
  share       Decimal? @db.Decimal(10, 2) // Optional share if splitType is SHARE or PERCENTAGE
  
  expense     Expense  @relation(fields: [expenseId], references: [id])
  user        User     @relation(fields: [userId], references: [id])
}

model Settlement {
  id            String   @id @default(uuid())
  groupId       String
  paidById      String
  paidToId      String
  amount        Decimal  @db.Decimal(10, 2)
  currency      String   @default("INR")
  date          DateTime
  description   String?
  createdAt     DateTime @default(now())
  
  group         Group    @relation(fields: [groupId], references: [id])
  paidBy        User     @relation("SettlementPayer", fields: [paidById], references: [id])
  paidTo        User     @relation("SettlementReceiver", fields: [paidToId], references: [id])
  importTracking ImportTracking?
}

// Model for tracking the overall import process
model ImportSession {
  id          String   @id @default(uuid())
  createdAt   DateTime @default(now())
  status      String   // "PENDING", "COMPLETED", "FAILED"
  
  records     ImportTracking[]
}

// Model for tracking individual rows and anomalies
model ImportTracking {
  id              String   @id @default(uuid())
  sessionId       String
  csvRowNumber    Int
  originalRow     Json     // Store original CSV row as JSON object
  status          ImportStatus
  actionDecision  String?  // Action taken by user (e.g. "MERGE", "KEEP_BOTH")
  resolutionReason String? // Provide auditing logic, e.g. "User chose KEEP_BOTH because amounts differ"
  isSettlement    Boolean  @default(false)
  
  // Relation to anomalies
  anomalies       ImportAnomaly[]
  
  // Link to created entities if imported successfully
  expenseId       String?   @unique
  settlementId    String?   @unique
  
  session         ImportSession @relation(fields: [sessionId], references: [id])
  expense         Expense?  @relation(fields: [expenseId], references: [id])
  settlement      Settlement? @relation(fields: [settlementId], references: [id])
}

model ImportAnomaly {
  id              String   @id @default(uuid())
  importTrackingId String
  type            String   // e.g., "MEMBERSHIP_VIOLATION", "DATE_AMBIGUITY", "DUPLICATE"
  details         String   // Detailed text describing the anomaly
  resolved        Boolean  @default(false)
  
  importTracking  ImportTracking @relation(fields: [importTrackingId], references: [id], onDelete: Cascade)
}
```

## Database Implementation Status
- **PostgreSQL Neon DB**: Successfully migrated and seeded (`Aisha`, `Rohan`, `Priya`, `Meera`, `Sam`, `Dev`) using `prisma@6.15.0` via standard direct connection setup.
- **Verification**: The tables (`User`, `Group`, `GroupMember`, `Expense`, `ExpenseSplit`, `Settlement`, `ImportSession`, `ImportTracking`, `ImportAnomaly`, `ExchangeRate`) are confirmed live. 
- **Environment**: Requires `DATABASE_URL` as a standard PostgreSQL connection URI without `pgbouncer=true` explicitly embedded in unsupported Prisma versions unless routed natively. 

## Known Limitations
*TBD*
