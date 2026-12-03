// ClearPath's fictional product sheet. The "terms actually available" checks
// (REGZ-AVAILABLE-TERMS, AFF-STALE-TERMS) compare advertised numbers against this.
// Mirrors .claude/skills/compliance-rules/reference/products.md.
import type { Product } from "./types";

export const PRODUCT_SHEET_EFFECTIVE = "2026-12-01";

export const PRODUCT_TERMS = {
  personal_loan: {
    label: "Personal loan",
    aprMin: 7.99,
    aprMax: 35.99,
    aprType: "fixed",
    amountMin: 2_000,
    amountMax: 50_000,
    termMonthsMin: 24,
    termMonthsMax: 60,
    originationFeePctMin: 0,
    originationFeePctMax: 8,
    rateCheck: "soft inquiry; hard inquiry only when the applicant accepts an offer",
    funding: "as soon as the next business day after approval",
    representativeExample:
      "A $10,000 loan over 36 months at 12.99% APR has 36 monthly payments of $337.",
  },
  credit_card: {
    label: "ClearPath Rewards credit card",
    introPurchaseApr: 0,
    introMonths: 15,
    purchaseAprMin: 19.99,
    purchaseAprMax: 29.99,
    aprType: "variable",
    balanceTransferIntroApr: 0,
    balanceTransferIntroMonths: 15,
    balanceTransferFee: "5% (min $5)",
    cashAdvanceApr: 29.99,
    cashAdvanceFee: "5% (min $10)",
    annualFee: 0,
    rewards: "1.5% cash back on purchases",
    deferredInterestPromotions: false,
  },
  mortgage_prequal: {
    label: "Mortgage prequalification",
    kind: "prequalification only — not a pre-approval or commitment to lend",
    rateCheck: "soft inquiry",
    nmlsId: "NMLS #1234567",
    equalHousing: "Equal Housing Opportunity",
  },
} as const satisfies Record<Product, Record<string, unknown>>;
