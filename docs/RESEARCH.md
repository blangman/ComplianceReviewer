# How the industry automates compliance review, and what we took from it

Research notes behind ClearPath Review's design (December 2026). Vendor figures are self-reported marketing claims.

## Patterns that recur across vendors and industries

| Pattern                                                            | Who does it                                                                                        | What ClearPath Review does                                                                                                              |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| A workflow system of record is the foundation; AI is a layer on it | Red Oak, RegEd, Veeva PromoMats, PerformLine                                                       | Submissions, versions, decisions, append-only activity log, approval codes (L1)                                                         |
| Pre-approved content shrinks what needs review                     | Veeva claims library; Hearsay pre-approved content library; RegEd disclosure library               | Claims and disclosures library; verbatim library text satisfies disclosure requirements (roadmap; seeded in the database, not yet used) |
| Keyword/rule checks plus ML/LLM, not one or the other              | Smarsh, Global Relay, Bloomberg's case for lexicons; PerformLine rulebooks                         | Deterministic rules first, Claude second, same `Flag` schema (L2–L3)                                                                    |
| Check before submission ("shift left")                             | Red Oak AI Review, Saifr, Veeva Quick Check Agent                                                  | Marketer self-check panel (roadmap)                                                                                                     |
| Spend review effort by risk                                        | Veeva tier-based review; FINRA's 2026 proposal for risk-based supervision of retail communications | Risk-factor routing with an explainable breakdown (L3)                                                                                  |
| Watch third parties after they publish                             | PerformLine discovery and monitoring; CFPB holds lenders responsible for service providers         | Affiliates as first-class partners; live-URL monitoring on the roadmap                                                                  |
| Evidence of review is part of the product                          | FINRA Rule 2210 recordkeeping; PerformLine's discovery-to-remediation history                      | Prompt, rules and model versions logged per run; evidence-pack export on the roadmap                                                    |
| Measure the AI against human reviewers                             | Saifr ("share of issues a human would flag"); Smarsh workload vs. signals lost                     | Offline eval with a zero-critical-miss gate, plus live flag-acceptance and catch-rate metrics                                           |

## What regulators expect from AI in this workflow

- Rules are technology-neutral: the firm is responsible for a communication whether a person or an AI produced or reviewed it (FINRA Regulatory Notice 24-09).
- Some human oversight and testing of GenAI outputs is expected; autonomous agents are flagged as an emerging supervisory concern (FINRA 2026 Annual Regulatory Oversight Report).
- FINRA proposed (Notice 26-14, July 2026) replacing mandatory pre-use principal approval with risk-based supervision, weighing factors like product complexity, preparer experience, affiliate/third-party involvement, rates or comparisons, medium, and past issues. Still a proposal. Our routing adapts these factors; we still keep a human click on every approval by default.
- For a consumer lender, the CFPB expects oversight of service providers, explicitly including marketing and affiliate partners (CFPB Bulletin 2012-03, reissued as 2016-02).

## Reported results (vendor claims)

- Credit union: pre-publication review cut from a week to a day (86%) — PerformLine
- 100-year-old bank: 90% less document-review time — PerformLine
- Mortgage lender: content approved 6× faster; compliant pieces need no human hours — PerformLine
- Up to 10× faster compliant content; AI catches up to 90% of issues a human would flag — Saifr
- 77% less alert workload with under 2% of risk signals lost (communications surveillance) — Smarsh
- Baseline problem: over half of firms say one piece takes 4–5 days to clear; 61% see rising volumes — Saifr survey

## Failure modes we designed against

AI bolted on without workflow · false positives that train reviewers to ignore flags · unverifiable or hallucinated output · unmeasured AI · content that never enters review (affiliates)

## Sources

- Red Oak AI Review — https://redoakcompliance.com/ai-review
- RegEd advertising review — https://www.reged.com/advertising-review/
- Saifr marketing compliance review — https://saifr.ai/saifrreview
- Saifr survey coverage (FinTech Global) — https://fintech.global/2026/06/25/why-compliance-teams-are-losing-the-content-race/
- Veeva AI for MLR — https://www.veeva.com/eu/compliant-content-at-scale
- PerformLine customer stories — https://content.performline.com/customer-stories/credit-union-implementation
- Smarsh Intelligent Agent — https://www.smarsh.com/media/intelligent-agent-datasheet.pdf
- Bloomberg, "Lexicon surveillance is not dead" — https://www.bloomberg.com/professional/insights/risk/lexicon-surveillance-is-not-dead
- FINRA Regulatory Notice 24-09 — https://www.finra.org/rules-guidance/notices/24-09
- FINRA Regulatory Notice 26-14 summary (Holland & Knight) — https://www.hklaw.com/en/insights/publications/2026/07/finra-seeks-to-modernize-rule-2210-communications-with-the-public
- FINRA 2026 oversight report summary (Debevoise) — https://www.debevoise.com/insights/publications/2025/12/finras-2026-regulatory-oversight-report-continued
- CFPB service provider bulletin — https://www.consumerfinance.gov/compliance/supervisory-guidance/compliance-bulletin-and-policy-guidance-2016-02-service-providers/
- Reg Z advertising (Federal Reserve Consumer Compliance Outlook) — https://www.consumercomplianceoutlook.org/articles/2021/first-issue-2021/understanding-regulation-zs-advertising-requirements
