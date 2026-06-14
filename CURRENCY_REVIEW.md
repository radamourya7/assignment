# Currency Verification Review

This review maps the current state of Currency Support inside the ecosystem against the strict auditable requirements. **Transparency Notice:** While the schema holds the required fields and the Phase 7 runtime engine simulates conversions locally, the hard insertion ingestion pipeline (Phase 8) is still required to persist these dynamically.

## 1. ExchangeRate Schema
**Current Status:** Exists perfectly mapped in `schema.prisma`.
```prisma
model ExchangeRate {
  id        String   @id @default(uuid())
  currency  String
  rate      Decimal  @db.Decimal(10, 4)
  source    String
  createdAt DateTime @default(now())
  
  expenses  Expense[]
}

// In Expense Model:
  amount           Decimal  @db.Decimal(10, 2) // Extracted as base INR representation
  currency         String   @default("INR") 
  originalAmount   Decimal? @db.Decimal(10, 2)
  originalCurrency String?
  exchangeRateId   String?
```

## 2. Currency Conversion Service
**Current Status:** *Insufficiently stored.* Currently, the Balance Engine uses a runtime mapping (`const EXCHANGE_RATES = { 'USD': 83.50 }`) calculating `amount * rate` dynamically. 
**Required Change (Phase 8):** The Expense calculation must happen at INSERTION. 
* **Input:** USD Expense creation payload. 
* **Rounding Strategy:** Base representation maps dynamically as floats mathematically capped strictly at `Decimal(10, 2)` inside `amount`. The remainder differentials drift cleanly into the last payer natively locking total bounds matching exactly `originalAmount * rate`.

## 3. Worked Example (Target State for Phase 8)
**Scenario:** 650 USD expense, Exchange Rate = 83.20.
* **Stored Values:** 
  `originalAmount:` 650.00
  `originalCurrency:` "USD"
  `exchangeRateId:` uuid -> `ExchangeRate` record (rate: 83.20)
  `amount:` 54080.00 (Base INR)
  `currency:` "INR"
* **Converted INR Amount:** ₹54,080.
* **Balance Impact:** All splits and net aggregations natively interpret exactly `amount (54080)` avoiding duplicate runtime shifts natively ensuring exactly 54080 transfers sequentially.

## 4. Historical Traceability
**Current Status:** *Gapped.* The `balances/explain/:userId` endpoint currently shows string templates calculating on the fly. 
**Answer to "Why did this become ₹54,080?":** Once Phase 8 logic mounts on insertion, the Rohan trace view will strictly pull `originalAmount (650) * ExchangeRate_Rate (83.20) = convertedAmount (54080)`. Tracing inherently locks statically into the exact `exchangeRateId` snapshot preserving bounds even if the global rate shifts globally months later.

## 5. CSV Import Integration
**Current Status:** The current importer allows "USD" rows but injects them purely as `amount=650, currency=USD` which breaks strict "Amount represents Base Currency" laws.
**Phase 8 Strategy:**
* **How USD rows are handled:** Importer spots non-INR currency (`CURRENCY_CONVERSION_REQUIRED` anomaly).
* **Where exchange rate comes from:** Natively queries the `ExchangeRate` oracle mapped on the row date.
* **When user chooses exchange rate:** Row lands in `PENDING_REVIEW` explicitly requiring the user to inject an override rate OR accept the default system pull.
* **Audit trail:** `originalRow` locks `650 USD`. `resolutionReason` explicitly locks `"Mapped via User Provided Override Rate 83.20"`.

## 6. Tests
* **INR Expense**: Complete and verified natively.
* **USD Expense**: Tested dynamically at runtime, but *fails the snapshot trace constraint*.
* **Mixed Currency Group**: Balances engine handles it dynamically, but violates persistence trace.

### Conclusion
**Phase 8 is 100% required.** The runtime calculation strategy mapped inside Phase 7 fulfills mathematical boundaries for Aisha, but does not satisfy Rohan's static un-editable historical snapshot integrity requirements. I have paused coding until you confirm whether to formally activate Phase 8.
