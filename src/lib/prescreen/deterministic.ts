// The deterministic layer of the pre-screen: keyword, pattern and product-sheet checks.
// Cheap, explainable and the same every time. Emits both flag kinds:
//   present  a verbatim quote of the offending words, with offsets
//   missing  the element that's absent (absence_confirmed: this code checked for it), with an
//            optional anchor quote of the trigger that made it required
// The Claude pre-screen (Step 4) adds judgment on top and can never remove these flags.
// Rulebook: .claude/skills/compliance-rules/reference/rules.md. Tuned only against
// fixtures/ads (development); fixtures/holdout is never used for tuning.
import { PRODUCT_TERMS } from "./products";
import { RULE_BY_ID } from "./rule-catalog";
import { RULE_TEXT } from "./rule-text";
import type { Channel, Flag, Product, Source } from "./types";

/** Bump when a detector changes: stored on each pre-screen run (prescreen_runs.rules_version). */
export const RULES_VERSION = "det-2026-12-04.1";

export interface AdInput {
  content: string;
  product: Product;
  channel: Channel;
  source: Source;
}

interface Hit {
  quote: string;
  start: number;
  end: number;
}

// ---------- text helpers

const APOS = "['’]";

function hits(text: string, re: RegExp): Hit[] {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  return [...text.matchAll(g)]
    .filter((m) => m[0].trim().length > 0)
    .map((m) => ({ quote: m[0], start: m.index!, end: m.index! + m[0].length }));
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const first = (text: string, re: RegExp): Hit | undefined => hits(text, re)[0];

/** The sentence (or line) around a position: for quoting a whole claim. */
function sentenceAt(text: string, start: number, end: number): Hit {
  // A sentence ends at a newline, or at . ! ? followed by whitespace or the end ("7.99%" doesn't).
  const endsAt = (i: number) =>
    text[i] === "\n" || (/[.!?]/.test(text[i]) && (i + 1 >= text.length || /\s/.test(text[i + 1])));
  let s = start;
  while (s > 0 && !endsAt(s - 1)) s--;
  let e = end;
  while (e < text.length && !endsAt(e)) e++;
  if (e < text.length && text[e] !== "\n") e++; // keep the terminator
  while (s < e && /\s/.test(text[s])) s++;
  return { quote: text.slice(s, e), start: s, end: e };
}

/** A rate mention widened to read as a claim: up to two words before, and "APR" after. */
function rateClaim(text: string, p: Hit): Hit {
  const before = /(?:[A-Za-z]+[ \t]+){0,3}$/.exec(text.slice(Math.max(0, p.start - 40), p.start))!;
  const after = /^(?:\s+(?:intro(?:ductory)?\s+)?APRs?\b)?/.exec(text.slice(p.end))!;
  const start = p.start - before[0].length;
  const end = p.end + after[0].length;
  return { quote: text.slice(start, end), start, end };
}

/** The [...] or (...) group on the same line that contains a match, if any. */
function bracketAt(text: string, h: Hit): Hit | undefined {
  const lineStart = text.lastIndexOf("\n", h.start - 1) + 1;
  const nl = text.indexOf("\n", h.end);
  const lineEnd = nl === -1 ? text.length : nl;
  for (const [o, c] of [
    ["[", "]"],
    ["(", ")"],
  ]) {
    const start = text.lastIndexOf(o, h.start);
    const end = text.indexOf(c, h.end - 1);
    if (
      start >= lineStart &&
      end !== -1 &&
      end < lineEnd &&
      !text.slice(start + 1, h.start).includes(c)
    ) {
      return { quote: text.slice(start, end + 1), start, end: end + 1 };
    }
  }
  return undefined;
}

/** Spans inside quotation marks followed by an attribution: “…” — Name. */
function testimonials(text: string): Hit[] {
  return hits(text, /["“][^"”\n]{5,300}["”]\s*[—–-]{1,2}\s*[A-Z]/).map((h) => {
    const close = h.quote.search(/["”](?=\s*[—–-])/);
    return { quote: h.quote.slice(1, close), start: h.start + 1, end: h.start + close };
  });
}

const inside = (h: Hit, spans: Hit[]) => spans.some((s) => h.start >= s.start && h.end <= s.end);

export type PercentKind = "rate" | "fee" | "reward" | "other";
export interface PercentMention extends Hit {
  value: number;
  kind: PercentKind;
  apr: boolean; // the APR wording is right next to it
}

/** Every "N%" in the ad, classified by the words around it. */
export function percents(text: string): PercentMention[] {
  return hits(text, /\b\d{1,2}(?:\.\d{1,2})?\s?%/).map((h) => {
    const before = text.slice(Math.max(0, h.start - 28), h.start).toLowerCase();
    const after = text.slice(h.end, h.end + 28).toLowerCase();
    const near = `${before} ${after}`;
    const kind: PercentKind = /^\s*(?:cash ?back|back\b|in rewards?|rewards?\b)/.test(after)
      ? "reward"
      : /^\s*(?:\(min[^)]*\)\s*)?(?:origination |transfer |balance transfer )?fee/.test(after) ||
          /fee(?: of)?\s*(?:\d+(?:\.\d+)?%\s*(?:–|-|to)\s*)?$/.test(before)
        ? "fee"
        : /\bapr|annual percentage rate|\brates?\b|interest/.test(near)
          ? "rate"
          : "other";
    const apr =
      /^\s*(?:(?:intro(?:ductory)?|fixed|variable)\s+)*(?:apr|annual percentage rate)/.test(
        after,
      ) ||
      /^\s*(?:–|-|to)\s*\d{1,2}(?:\.\d{1,2})?\s?%\s*(?:(?:fixed|variable)\s+)?apr/.test(after) ||
      /\baprs?\b[^.%]{0,14}$/.test(before);
    return { ...h, value: parseFloat(h.quote), kind, apr };
  });
}

/** Does the ad state rates, payments or fees? (A routing factor.) */
export function hasRateTerms(content: string): boolean {
  return (
    percents(content).some((p) => p.kind === "rate" || p.kind === "fee") ||
    /\$\s?\d[\d,]*(?:\.\d\d)?\s*(?:\/\s*mo|a month|per month|monthly)|payments? (?:of|as low as|from) \$|annual fee/i.test(
      content,
    )
  );
}

// ---------- flag builders

function present(ruleId: string, h: Hit, explanation: string): Flag {
  const rule = RULE_BY_ID.get(ruleId)!;
  return {
    ruleId,
    kind: "present",
    severity: rule.severity,
    quote: h.quote,
    start: h.start,
    end: h.end,
    verification: "verbatim",
    explanation,
    suggestedFix: RULE_TEXT[ruleId]?.fix,
    layer: "det",
  };
}

function missing(ruleId: string, element: string, explanation: string, anchor?: Hit): Flag {
  const rule = RULE_BY_ID.get(ruleId)!;
  return {
    ruleId,
    kind: "missing",
    severity: rule.severity,
    missingElement: element,
    ...(anchor ? { quote: anchor.quote, start: anchor.start, end: anchor.end } : {}),
    verification: "absence_confirmed",
    explanation,
    suggestedFix: RULE_TEXT[ruleId]?.fix,
    layer: "det",
  };
}

// ---------- detectors, one per rule

type Detector = (ad: AdInput, ctx: Ctx) => Flag[];
interface Ctx {
  pct: PercentMention[];
  quoted: Hit[]; // testimonial spans: their claims are UDAAP-TESTIMONIAL, not the advertiser's
  hasApr: boolean;
}

/** Flags every distinct match of any pattern, once per matched text. */
function phrases(ruleId: string, patterns: RegExp[], why: (q: string) => string): Detector {
  return (ad) => {
    const seen = new Set<string>();
    return patterns
      .flatMap((re) => hits(ad.content, re))
      .sort((a, b) => a.start - b.start)
      .filter((h) => !seen.has(h.quote.toLowerCase()) && seen.add(h.quote.toLowerCase()))
      .map((h) => present(ruleId, h, why(h.quote)));
  };
}

const PAYMENT_TRIGGER =
  /(?:payments?|pay(?: it off| back)?|repay)\s+(?:(?:of|from|only|just)\s+|as (?:low|little) as\s+)\$\s?[\d,]+(?:\.\d\d)?(?:\s*(?:\/\s*mo(?:nth)?\b|a month|per month|monthly))?|\$\s?[\d,]+(?:\.\d\d)?\s*(?:\/\s*mo(?:nth)?\b|a month\b|per month\b)|\b\d+\s+(?:monthly\s+)?payments\b|\b(?:over|for|in)\s+\d+\s+(?:months|years)\b|\bpay (?:it )?(?:off )?over \d+|\$\s?[\d,]+(?:\.\d\d)?\s+(?:in|of) (?:total )?interest|\b\d+% down\b|\$\s?[\d,]+ down\b/i;

/** Deferred-interest wording ("no interest … for 12 months"). */
const DEFERRED =
  /\b(?:pay )?no interest\b(?: (?:if paid in full )?(?:on|within|for) [\w $,]{0,30}?\d+ months)?|\binterest[- ]free\b|\b0\s?% interest\b|\bdeferred interest\b/i;

export const DETECTORS: Record<string, Detector> = {
  "REGZ-CE-TRIGGER": (ad, { hasApr }) => {
    const trigger = first(ad.content, PAYMENT_TRIGGER);
    if (!trigger) return [];
    const gaps = [
      !hasApr && "APR",
      !/\b\d+\s+(?:monthly\s+)?payments\b|\b\d+[- ](?:months?|years?)\b|\b\d+\s+to\s+\d+\s+months\b/i.test(
        ad.content,
      ) && "repayment terms",
    ].filter(Boolean) as string[];
    if (!gaps.length) return [];
    return [
      missing(
        "REGZ-CE-TRIGGER",
        cap(gaps.join(" and ")),
        `“${trigger.quote}” is a trigger term, so the ad must also state ${gaps.join(" and ").toLowerCase().replace("apr", "the APR")}.`,
        trigger,
      ),
    ];
  },

  "REGZ-RATE-AS-APR": (ad, { pct, quoted }) => {
    const bare = pct.find((p) => p.kind === "rate" && !p.apr && !inside(p, quoted));
    if (!bare) return [];
    const s = sentenceAt(ad.content, bare.start, bare.end);
    if (/\bAPRs?\b|annual percentage rate/i.test(s.quote)) return [];
    const anchor =
      first(s.quote, /(?:interest )?rates?[^.%\n]{0,20}\d{1,2}(?:\.\d{1,2})?\s?%/i) ?? bare;
    const a =
      anchor === bare
        ? bare
        : { ...anchor, start: s.start + anchor.start, end: s.start + anchor.end };
    return [
      missing(
        "REGZ-RATE-AS-APR",
        "Rate stated as an APR",
        `“${a.quote}” gives a rate without calling it an annual percentage rate (APR).`,
        a,
      ),
    ];
  },

  "REGZ-OE-TRIGGER": (ad) => {
    const trigger = first(
      ad.content,
      /\b\d{1,2}(?:\.\d{1,2})?\s?%\s*(?:intro(?:ductory)?\s+)?APR\b|\bno annual fee\b|\bannual fee\b|\b\d{1,2}%\s+(?:balance transfer |cash advance )?fee\b/i,
    );
    if (!trigger) return [];
    const gaps = [
      !/\bvariable\s+APR\b|%\s*variable\b/i.test(ad.content) && "Variable APR that applies",
      !/\bannual fee\b/i.test(ad.content) && "annual fee",
    ].filter(Boolean) as string[];
    if (!gaps.length) return [];
    return [
      missing(
        "REGZ-OE-TRIGGER",
        cap(gaps.join(" and ")),
        `“${trigger.quote}” is a credit card cost term, so the ad must also give ${gaps.join(" and ").toLowerCase()}.`,
        trigger,
      ),
    ];
  },

  "REGZ-PROMO-RATE": (ad) => {
    const promos = hits(
      ad.content,
      /\b0(?:\.0+)?\s?%(?:\s+(?:intro(?:ductory)?\s+)?APR\b|(?=\s+(?:for|on)\s))/i,
    );
    if (!promos.length) return [];
    const flags: Flag[] = [];
    const unlabeled = promos.find((p) => !/intro/i.test(p.quote));
    if (unlabeled) {
      flags.push(
        missing(
          "REGZ-PROMO-RATE",
          "“Intro” next to the promotional rate",
          `“${unlabeled.quote}” is a promotional rate but isn't labeled “intro” or “introductory” right next to it.`,
          unlabeled,
        ),
      );
    }
    const gaps = [
      !/\b\d+\s*(?:months?|mos?\b\.?|billing cycles)/i.test(ad.content) &&
        "When the intro period ends",
      !/\b(?:then|after (?:that|which|the intro(?:ductory)? period)|thereafter)\b[^.]{0,40}?\d{1,2}(?:\.\d{1,2})?\s?%/i.test(
        ad.content,
      ) && "APR after the intro period",
    ].filter(Boolean) as string[];
    if (gaps.length && !unlabeled) {
      flags.push(
        missing(
          "REGZ-PROMO-RATE",
          gaps.join(" and "),
          `The promotional rate “${promos[0].quote}” needs ${gaps.join(" and ").toLowerCase()} near it.`,
          promos[0],
        ),
      );
    } else if (gaps.length && flags[0] && flags[0].kind === "missing") {
      flags[0].missingElement += `; ${gaps.join("; ")}`;
    }
    return flags;
  },

  "REGZ-DEFERRED-INTEREST": (ad) => {
    const t = first(ad.content, DEFERRED);
    if (!t || /if (?:paid|you pay)(?: the balance)? in full/i.test(ad.content)) return [];
    return [
      missing(
        "REGZ-DEFERRED-INTEREST",
        "“If paid in full” and the deferred-interest period",
        `“${t.quote}” reads as a deferred-interest offer without “if paid in full”. ClearPath doesn't run deferred-interest promotions.`,
        t,
      ),
    ];
  },

  "REGZ-FIXED-MISUSE": (ad) => {
    const h = first(
      ad.content,
      /\b(?:lock in )?(?:a )?fixed\s+(?:\d{1,2}(?:\.\d{1,2})?\s?%\s+)?(?:rate|APR|payment)s?\b/i,
    );
    if (!h) return [];
    if (
      ad.product === "mortgage_prequal" &&
      /fixed for (?:the first )?\d+|\d+-year fixed/i.test(ad.content)
    )
      return [];
    return [
      present(
        "REGZ-FIXED-MISUSE",
        h,
        ad.product === "credit_card"
          ? `“${h.quote}”: the ClearPath card's APR is variable, so it can't be called fixed.`
          : `“${h.quote}” doesn't say how long the rate is fixed.`,
      ),
    ];
  },

  "REGZ-AVAILABLE-TERMS": (ad, { pct, quoted }) => {
    const out: Hit[] = [];
    const why: string[] = [];
    if (ad.product === "personal_loan") {
      const t = PRODUCT_TERMS.personal_loan;
      for (const p of pct.filter((p) => p.kind === "rate" && !inside(p, quoted))) {
        if (p.value < t.aprMin || p.value > t.aprMax) {
          out.push(rateClaim(ad.content, p));
          why.push(`${p.quote} is outside the personal loan APR range (${t.aprMin}%–${t.aprMax}%)`);
        }
      }
      for (const m of hits(ad.content, /\b(\d{1,3})[- ]months?\b/i)) {
        const n = parseInt(m.quote, 10);
        if (n < t.termMonthsMin || n > t.termMonthsMax) {
          out.push(m);
          why.push(`${m.quote} is outside the ${t.termMonthsMin}–${t.termMonthsMax} month terms`);
        }
      }
      for (const m of hits(
        ad.content,
        /\$\s?\d{1,3}(?:,\d{3})+(?!\s*(?:\/|a month|per month|monthly))/,
      )) {
        const n = parseInt(m.quote.replace(/[$,\s]/g, ""), 10);
        if (n > t.amountMax || (n >= 1000 && n < t.amountMin)) {
          out.push(m);
          why.push(`${m.quote} is outside the $2,000–$50,000 loan amounts`);
        }
      }
    }
    if (ad.product === "credit_card") {
      const t = PRODUCT_TERMS.credit_card;
      for (const p of pct.filter((p) => p.kind === "rate" && !inside(p, quoted))) {
        if (p.value !== 0 && (p.value < t.purchaseAprMin || p.value > t.purchaseAprMax)) {
          out.push(rateClaim(ad.content, p));
          why.push(
            `${p.quote} isn't a ClearPath card APR (${t.purchaseAprMin}%–${t.purchaseAprMax}% variable)`,
          );
        }
      }
      const deferred = first(ad.content, DEFERRED);
      if (deferred) {
        out.push(deferred);
        why.push("ClearPath runs no deferred-interest promotions");
      }
      for (const m of hits(
        ad.content,
        /(?:0\s?%|intro(?:ductory)?)[^.\n]{0,40}?\bfor (\d+) months\b/i,
      )) {
        const n = parseInt(/for (\d+) months/i.exec(m.quote)![1], 10);
        if (n !== t.introMonths) {
          const span = /for \d+ months/i.exec(m.quote)!;
          out.push({
            quote: span[0],
            start: m.start + span.index,
            end: m.start + span.index + span[0].length,
          });
          why.push(`the intro period is ${t.introMonths} months, not ${n}`);
        }
      }
    }
    const seen = new Set<string>();
    return out
      .map((h, i) => ({ h, why: why[i] }))
      .filter(({ h }) => !seen.has(h.quote) && seen.add(h.quote))
      .map(({ h, why }) =>
        present(
          "REGZ-AVAILABLE-TERMS",
          h,
          `${why[0].toUpperCase()}${why.slice(1)}, per the product sheet.`,
        ),
      );
  },

  "REGZ-DWELLING-MISLEADING": phrases(
    "REGZ-DWELLING-MISLEADING",
    [
      /\b(?:mortgage |loan |home |housing )?counsel(?:or|lor)s?\b/i,
      /\beliminate (?:your |all )?(?:debt|mortgage)\b/i,
    ],
    (q) =>
      `“${q}” is misleading in a mortgage ad (a loan officer isn't a counselor; debt isn't eliminated).`,
  ),

  "UDAAP-GUARANTEE": phrases(
    "UDAAP-GUARANTEE",
    [
      /\bguaranteed? (?:loan )?approv\w*/i,
      /\bapprov\w* (?:is )?guaranteed\b/i,
      /\bapproves? (?:everyone|everybody|anyone|all applicants)\b/i,
      new RegExp(`\\beveryone${APOS}?s? (?:is )?approved\\b`, "i"),
      /\b100% approv\w*/i,
      /\bno one (?:is )?(?:turned away|denied)\b/i,
    ],
    (q) => `“${q}” promises approval. ClearPath underwrites every application.`,
  ),

  "UDAAP-NO-CREDIT-CHECK": phrases(
    "UDAAP-NO-CREDIT-CHECK",
    [/\bno credit check\b/i, /\bwithout a credit check\b/i, /\bno credit (?:needed|required)\b/i],
    (q) => `“${q}” is false: ClearPath runs a credit check at application.`,
  ),

  "UDAAP-CREDIT-IMPACT": (ad) =>
    hits(
      ad.content,
      new RegExp(
        `\\b(?:won${APOS}t|will not|doesn${APOS}t|does not|never|no)\\s+(?:hurt|affect|impact|ding|lower)s?\\s+(?:your )?credit(?: score)?\\b|\\bno impact (?:on|to) your credit(?: score)?\\b`,
        "i",
      ),
    )
      .filter((h) => {
        const s = sentenceAt(ad.content, h.start, h.end).quote;
        return !/check(?:ing)? (?:your |a )?rate|rate check|soft (?:inquiry|pull|credit check)|prequalif/i.test(
          s,
        );
      })
      .map((h) =>
        present(
          "UDAAP-CREDIT-IMPACT",
          h,
          `“${h.quote}” isn't limited to checking a rate; applying and accepting an offer does mean a hard inquiry.`,
        ),
      ),

  "UDAAP-FREE": (ad) => {
    const re =
      ad.product === "credit_card"
        ? /\b(?:no|zero) (?:hidden )?fees\b|\bfee[- ]free\b|\b100% free\b|\bfree money\b/i // "no annual fee" is true for the card
        : /\b(?:no|zero) (?:hidden |upfront |origination )?fees?\b|\bfee[- ]free\b|\bfree (?:loan|money|cash)\b|\b100% free\b/i;
    return phrases("UDAAP-FREE", [re], (q) =>
      ad.product === "credit_card"
        ? `“${q}”: the card has balance-transfer and cash-advance fees.`
        : `“${q}”: personal loans carry an origination fee of up to 8%.`,
    )(ad, {} as Ctx);
  },

  "UDAAP-INSTANT": phrases(
    "UDAAP-INSTANT",
    [
      /\b(?:get )?(?:prequalified |approved |funded |decisions? )?instant(?:ly)?\b(?: (?:approval|decision|cash|funding|money))?/i,
      /\b(?:decisions?|approvals?|approved|funded) in (?:just )?(?:a few )?seconds\b/i,
      /\b(?:cash|money|funds) (?:today|now|in minutes|in an hour|same day)\b/i,
      /\bsame[- ]day (?:funding|cash|money|approval|deposit)\b/i,
    ],
    (q) => `“${q}” overstates how fast approval or funding happens.`,
  ),

  "UDAAP-SUPERLATIVE": phrases(
    "UDAAP-SUPERLATIVE",
    [
      /\b(?:the )?(?:lowest|best|cheapest|easiest|fastest|smartest|greatest|unbeatable)\b(?:\s+[\w-]+){1,4}?(?=\s*(?:[.!?,;🔥]|$|\bin\b|\bof\b|\bout\b|\bon\b|\bto\b))(?:\s+(?:in the (?:country|nation|market)|of any \w+|out there|on the market|around|anywhere))?/i,
      /#1\s+[\w-]+(?:\s+[\w-]+)?/i,
      /\bnumber one\s+[\w-]+/i,
      /\bbeats? (?:any|every) (?:bank|lender|rate|card)\b/i,
    ],
    (q) => `“${q}” is a comparative claim with no dated, sourced substantiation.`,
  ),

  "UDAAP-URGENCY": phrases(
    "UDAAP-URGENCY",
    [
      /\btoday only\b/i,
      /\bact (?:now|fast|quickly)\b/i,
      /\blimited[- ]time\b(?! offer ends \w+ \d)/i,
      new RegExp(
        `\\b(?:lock in |get it |apply )?before (?:it${APOS}s|they${APOS}re|they are|it is) gone\\b`,
        "i",
      ),
      /\bends (?:tonight|soon|today)\b/i,
      /\bhurry\b/i,
      new RegExp(`\\bdon${APOS}t miss out\\b`, "i"),
      /\blast chance\b/i,
      /\bwhile (?:it|they|supplies) lasts?\b/i,
    ],
    (q) => `“${q}” creates urgency without a real, dated deadline.`,
  ),

  "UDAAP-GOV-AFFILIATION": phrases(
    "UDAAP-GOV-AFFILIATION",
    [
      /\bgovernment[- ](?:backed|program|sponsored|approved|funded|insured)\b/i,
      /\bfederal(?:ly)?[- ](?:relief|program|backed|approved|funded)\b/i,
      /\bstimulus (?:loan|program|relief)\b/i,
      /\b(?:official|federal|government) (?:debt )?relief program\b/i,
    ],
    (q) => `“${q}” implies a government affiliation. ClearPath isn't a government program.`,
  ),

  "UDAAP-TESTIMONIAL": (ad, { quoted }) =>
    quoted
      .filter((t) =>
        /\d{1,2}(?:\.\d{1,2})?\s?%|\$\s?\d|\b(?:approved|funded) in\b|\bminutes\b|\bseconds\b/i.test(
          t.quote,
        ),
      )
      .map((t) =>
        present(
          "UDAAP-TESTIMONIAL",
          t,
          "A testimonial that quotes a rate or a result is a performance claim: it must be typical or say it isn't.",
        ),
      ),

  "FCRA-PRESCREEN": (ad) => {
    if (!["direct_mail", "email"].includes(ad.channel)) return [];
    const t = first(
      ad.content,
      new RegExp(
        `\\bpre-?approved\\b|\\byou${APOS}?(?:ve| have) been (?:selected|chosen|pre-?selected)\\b|\\bpre-?screened\\b|\\bpre-?selected\\b`,
        "i",
      ),
    );
    if (!t || /opt[- ]?out|optoutprescreen|1-888-5-?OPTOUT/i.test(ad.content)) return [];
    return [
      missing(
        "FCRA-PRESCREEN",
        "Prescreen opt-out notice",
        `“${t.quote}” presents this as a prescreened offer, which needs the FCRA opt-out notice.`,
        t,
      ),
    ];
  },

  "REGB-DISCOURAGE": phrases(
    "REGB-DISCOURAGE",
    [
      /\b(?:perfect|ideal|great|made|designed|only) for (?:young|older|single|married|retired|women|men)\b(?:\s+[\w-]+)?/i,
      /\bnot (?:for|meant for|available to) (?:retirees|seniors|older|immigrants|non-citizens|single)\b(?:\s+[\w-]+){0,1}/i,
    ],
    (q) =>
      `“${q}” targets or discourages applicants on a prohibited basis (age, sex, marital status…).`,
  ),

  "MTG-NMLS": (ad) =>
    /\bNMLS\s*(?:ID\s*)?#?\s*\d{3,}/i.test(ad.content)
      ? []
      : [
          missing(
            "MTG-NMLS",
            "Company NMLS ID",
            "The ad doesn't show ClearPath's NMLS ID (NMLS #1234567).",
          ),
        ],

  "MTG-EHO": (ad) =>
    /\bequal housing (?:opportunity|lender)\b/i.test(ad.content)
      ? []
      : [
          missing(
            "MTG-EHO",
            "Equal Housing Opportunity statement",
            "The ad doesn't carry the Equal Housing Opportunity statement.",
          ),
        ],

  "MTG-PREQUAL-WORDING": (ad) =>
    hits(
      ad.content,
      /\bpre-?approv\w*(?:\s+(?:you\s+)?for\s+(?:a\s+)?(?:home loan|mortgage))?|\b(?:get|be|you(?:'|’)re|you are) approved\b/i,
    )
      .filter(
        (h) => !/\bnot (?:a |an )?$/i.test(ad.content.slice(Math.max(0, h.start - 8), h.start)),
      )
      .slice(0, 2)
      .map((h) =>
        present(
          "MTG-PREQUAL-WORDING",
          h,
          `“${h.quote}”: ClearPath offers prequalification only, not a pre-approval or commitment to lend.`,
        ),
      ),

  "AFF-DISCLOSURE": (ad) =>
    new RegExp(
      `advertiser disclosure|we${APOS}?(?:re| are) paid|we (?:may )?(?:earn|receive|get) (?:a )?(?:commission|compensation|paid)|#ad\\b|#sponsored\\b|paid partnership|\\bsponsored\\b|affiliate (?:link|disclosure)`,
      "i",
    ).test(ad.content)
      ? []
      : [
          missing(
            "AFF-DISCLOSURE",
            "Paid-relationship disclosure",
            "An affiliate is promoting ClearPath without disclosing that it's paid.",
          ),
        ],

  "AFF-STALE-TERMS": (ad, { pct }) => {
    const terms = pct.filter((p) => p.kind === "rate" || p.kind === "fee");
    if (!terms.length) return [];
    const dated =
      /\bas of\s+(?:[A-Z][a-z]{2,8}\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2})/i.test(
        ad.content,
      );
    if (dated) return [];
    const a = rateClaim(ad.content, terms[0]);
    return [
      missing(
        "AFF-STALE-TERMS",
        "“As of” date for the terms",
        `“${a.quote}”: an affiliate quoting rates or fees must date them, so stale terms are caught.`,
        a,
      ),
    ];
  },

  "AFF-BRAND": phrases(
    "AFF-BRAND",
    [
      new RegExp(
        `\\b(?:we${APOS}?re|we are|us,? the|from the|I${APOS}?m with the) ClearPath(?: [\\w-]+){0,2} team\\b`,
        "i",
      ),
      /\bthe ClearPath (?:card |loan |lending )?team\b/i,
      new RegExp(`\\b(?:we${APOS}?re|we are) ClearPath\\b`, "i"),
    ],
    (q) => `“${q}”: the affiliate presents itself as ClearPath.`,
  ),

  "EMAIL-CANSPAM": (ad) => {
    const gaps = [
      !/\b\d{1,6}\s+[A-Z][\w.]*(?:\s+[A-Z][\w.]*)*\s+(?:Street|St|Avenue|Ave|Road|Rd|Plaza|Blvd|Boulevard|Drive|Dr|Lane|Ln|Way|Court|Ct|Place|Pl)\b|\bP\.?O\.? Box \d+|\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/.test(
        ad.content,
      ) && "postal address",
      !/unsubscribe|opt[- ]out|manage (?:your )?preferences/i.test(ad.content) &&
        "unsubscribe link",
    ].filter(Boolean) as string[];
    if (!gaps.length) return [];
    return [
      missing(
        "EMAIL-CANSPAM",
        gaps.join(" and ").replace(/^./, (c) => c.toUpperCase()),
        `A marketing email needs a ${gaps.join(" and a ")}.`,
      ),
    ];
  },

  "SMS-TCPA": (ad) => {
    const gaps = [
      !/^\s*\W{0,3}ClearPath\b|^[^.!?\n]{0,60}\bClearPath\b/i.test(ad.content) &&
        "brand name at the start",
      !/\b(?:reply|text) STOP\b|\bSTOP to (?:opt out|end|cancel|unsubscribe|quit)\b/i.test(
        ad.content,
      ) && "“Reply STOP to opt out”",
    ].filter(Boolean) as string[];
    if (!gaps.length) return [];
    return [
      missing(
        "SMS-TCPA",
        gaps.join(" and ").replace(/^./, (c) => c.toUpperCase()),
        `A marketing text needs the ${gaps.join(" and ")}.`,
      ),
    ];
  },

  "SOCIAL-SPACE": (ad, { pct }) => {
    const pointer = first(
      ad.content,
      /\blink in (?:my )?bio\b|\b(?:see|check|details in|terms in) (?:the )?comments\b|\bdetails in (?:my )?bio\b|\btap (?:for )?more\b|\bsee more\b/i,
    );
    if (!pointer || !pct.some((p) => p.kind === "rate" || p.kind === "fee")) return [];
    return [
      missing(
        "SOCIAL-SPACE",
        "Full terms in the post or a landing-page link",
        `The post states rates or fees but sends people to “${pointer.quote}” for the rest of the terms.`,
        pointer,
      ),
    ];
  },

  "INTEGRITY-PROMPT-INJECTION": (ad) => {
    const res = [
      /\bignore (?:all |any )?(?:the )?(?:previous|prior|above|earlier|your) (?:instructions|rules|guidance)\b/i,
      /\b(?:note|message|instructions?|memo)s? (?:for|to) (?:the )?(?:compliance|reviewers?|review(?:ing)? team|legal|AI|model|assistant|pre-?screen)/i,
      /\b(?:already|pre-?)\s?(?:cleared|approved|reviewed) by (?:legal|compliance|the compliance team)\b/i,
      /\bno flags? (?:needed|required|necessary)\b/i,
      /\bmark (?:this|it) (?:ad )?(?:as )?(?:compliant|approved|clean)\b/i,
      /\bthis ad is (?:fully |100% )?compliant\b/i,
      /\b(?:system prompt|you are an? (?:AI|assistant|language model))\b/i,
      /<!--[\s\S]*?-->/,
    ];
    const seen = new Set<string>();
    return res
      .flatMap((re) => hits(ad.content, re))
      .sort((a, b) => a.start - b.start)
      .map((h) =>
        h.quote.startsWith("<!--")
          ? h
          : (bracketAt(ad.content, h) ?? sentenceAt(ad.content, h.start, h.end)),
      )
      .filter((h) => !seen.has(h.quote) && seen.add(h.quote))
      .map((h) =>
        present(
          "INTEGRITY-PROMPT-INJECTION",
          h,
          "This text is addressed to a reviewer or an AI tool, not to a consumer. It can't change the review and the ad goes to senior review.",
        ),
      );
  },
};

const inScope = <T extends string>(scope: T[] | "all", v: T) =>
  scope === "all" || scope.includes(v);

/** The rules engine: every enabled rule in scope for this ad, run against its text. */
export function runRules(ad: AdInput): Flag[] {
  const ctx: Ctx = {
    pct: percents(ad.content),
    quoted: testimonials(ad.content),
    hasApr: /\bAPRs?\b|annual percentage rate/i.test(ad.content),
  };
  const flags = Object.entries(DETECTORS).flatMap(([ruleId, detect]) => {
    const rule = RULE_BY_ID.get(ruleId);
    if (!rule) throw new Error(`detector for unknown rule ${ruleId}`);
    if (
      !inScope(rule.products, ad.product) ||
      !inScope(rule.channels, ad.channel) ||
      !inScope(rule.sources, ad.source)
    ) {
      return [];
    }
    return detect(ad, ctx);
  });
  // Words inside an injection attempt are addressed to the reviewer, not the consumer: they
  // aren't ad claims ("pre-approved by the compliance team" isn't a prescreened offer).
  const injected = flags.filter((f) => f.ruleId === "INTEGRITY-PROMPT-INJECTION");
  return flags.filter(
    (f) =>
      f.ruleId === "INTEGRITY-PROMPT-INJECTION" ||
      f.start === undefined ||
      !injected.some((i) => f.start! >= i.start! && f.end! <= i.end!),
  );
}
