# ClearPath product sheet (fictional, effective 2026-12-01)

The "available terms" checks (REGZ-AVAILABLE-TERMS, AFF-STALE-TERMS) compare advertised numbers against this sheet. Keep it in the database (`product_terms` table) or a typed constant, not hard-coded in regexes.

## Personal loan

- APR: **7.99%–35.99%** (fixed for the life of the loan)
- Amounts: **$2,000–$50,000**
- Terms: **24–60 months**
- Origination fee: **0%–8%** of the loan amount, deducted from proceeds
- Rate check: soft inquiry; a hard inquiry happens only when the applicant accepts an offer
- Funding: as soon as the next business day after approval
- Representative example: $10,000 over 36 months at 12.99% APR → 36 payments of $337

## ClearPath Rewards credit card

- Intro APR: **0% intro APR on purchases for 15 months**
- After the intro period: **19.99%–29.99% variable APR**
- Balance transfer: 0% intro for 15 months; fee **5% (min $5)**
- Cash advance: **29.99% variable APR**; fee **5% (min $10)**
- Annual fee: **$0**
- Rewards: **1.5% cash back on purchases**
- No deferred-interest promotions

## Mortgage prequalification

- Prequalification only (not a pre-approval or a commitment to lend); soft inquiry
- Company NMLS ID: **NMLS #1234567** (fictional)
- Must show the Equal Housing Opportunity statement
- Rate examples in ads must follow REGZ-CE-TRIGGER and use a dated rate sheet
