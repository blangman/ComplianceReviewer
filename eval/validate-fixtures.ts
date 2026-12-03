// Validates fixtures/ads/*.json (development set) and fixtures/holdout/*.json (held out: never
// tune prompts or rules against it) and, with --write, regenerates fixtures/COVERAGE.md.
//   npm run fixtures:check            validate only
//   npm run fixtures:check -- --write validate and rewrite COVERAGE.md
// Checks: schema, unique ids, rule ids exist, rule scope matches product/channel/source,
// quoteHint appears verbatim in content, flag-kind shape (present rules need a quote, missing rules
// have none, anchored rules may quote the trigger), channel/source constraints, pairwise coverage.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { RULE_BY_ID } from "../src/lib/prescreen/rule-catalog";
import { CHANNELS, PRODUCTS, SOURCES } from "../src/lib/prescreen/types";

const SPLITS = {
  dev: join(process.cwd(), "fixtures", "ads"),
  holdout: join(process.cwd(), "fixtures", "holdout"),
};
const FixtureSchema = z.object({
  id: z.string().regex(/^[a-z]+-[a-z_]+-\d{3}$/),
  title: z.string().optional(),
  product: z.enum(PRODUCTS),
  channel: z.enum(CHANNELS),
  source: z.enum(SOURCES),
  partner: z.string().optional(),
  content: z.string().min(20),
  expected: z.array(z.object({ ruleId: z.string(), quoteHint: z.string().optional() })),
  notes: z.string().optional(),
});
type Fx = z.infer<typeof FixtureSchema>;

const errors: string[] = [];
const fixtures: Fx[] = [];
const holdout: Fx[] = [];
const seenIds = new Set<string>();
const files = Object.entries(SPLITS).flatMap(([split, dir]) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((file) => ({ split, dir, file })),
);
for (const { split, dir, file } of files) {
  const parsed = FixtureSchema.safeParse(JSON.parse(readFileSync(join(dir, file), "utf8")));
  if (!parsed.success) {
    errors.push(
      `${file}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`,
    );
    continue;
  }
  const fx = parsed.data;
  if (`${fx.id}.json` !== file) errors.push(`${file}: id "${fx.id}" doesn't match file name`);
  if (seenIds.has(fx.id)) errors.push(`${fx.id}: duplicate id across splits`);
  seenIds.add(fx.id);
  if (fx.channel === "affiliate_page" && fx.source !== "affiliate")
    errors.push(`${fx.id}: affiliate_page must be source=affiliate`);
  if (["sms", "direct_mail"].includes(fx.channel) && fx.source !== "in_house")
    errors.push(`${fx.id}: ${fx.channel} must be in_house`);
  if (fx.source === "affiliate" && !fx.partner)
    errors.push(`${fx.id}: affiliate fixtures need a partner`);
  const seen = new Set<string>();
  for (const e of fx.expected) {
    const rule = RULE_BY_ID.get(e.ruleId);
    if (!rule) {
      errors.push(`${fx.id}: unknown rule ${e.ruleId}`);
      continue;
    }
    if (seen.has(e.ruleId)) errors.push(`${fx.id}: duplicate expected rule ${e.ruleId}`);
    seen.add(e.ruleId);
    const inScope = (scope: readonly string[] | "all", v: string) =>
      scope === "all" || scope.includes(v);
    if (!inScope(rule.products, fx.product))
      errors.push(`${fx.id}: ${e.ruleId} doesn't apply to product ${fx.product}`);
    if (!inScope(rule.channels, fx.channel))
      errors.push(`${fx.id}: ${e.ruleId} doesn't apply to channel ${fx.channel}`);
    if (!inScope(rule.sources, fx.source))
      errors.push(`${fx.id}: ${e.ruleId} doesn't apply to source ${fx.source}`);
    if (e.quoteHint && !fx.content.includes(e.quoteHint))
      errors.push(`${fx.id}: quoteHint not found verbatim: "${e.quoteHint}"`);
    if (rule.flagKind === "present" && !e.quoteHint)
      errors.push(`${fx.id}: ${e.ruleId} is a present-text rule and needs a quoteHint`);
    if (rule.flagKind === "missing" && e.quoteHint)
      errors.push(`${fx.id}: ${e.ruleId} flags a missing element, so it can't have a quoteHint`);
  }
  (split === "dev" ? fixtures : holdout).push(fx);
}

const outcome = (fx: Fx) => {
  if (fx.expected.length === 0) return "clean";
  if (fx.expected.length > 1) return "multiple";
  return RULE_BY_ID.get(fx.expected[0].ruleId)?.severity === "high"
    ? "single high"
    : "single medium/low";
};
const OUTCOMES = ["clean", "single high", "single medium/low", "multiple"] as const;

function pairTable<A extends string, B extends string>(
  rows: readonly A[],
  cols: readonly B[],
  ra: (f: Fx) => string,
  cb: (f: Fx) => string,
  title: string,
) {
  const lines = [
    `### ${title}`,
    "",
    `| | ${cols.join(" | ")} |`,
    `|---|${cols.map(() => "---").join("|")}|`,
  ];
  const gaps: string[] = [];
  for (const r of rows) {
    const cells = cols.map((c) => {
      const n = fixtures.filter((f) => ra(f) === r && cb(f) === c).length;
      if (n === 0) gaps.push(`${r} × ${c}`);
      return n === 0 ? "·" : String(n);
    });
    lines.push(`| **${r}** | ${cells.join(" | ")} |`);
  }
  return { md: lines.join("\n"), gaps };
}

const IMPOSSIBLE = new Set([
  "sms × affiliate",
  "direct_mail × affiliate",
  "affiliate_page × in_house",
]);
const tables = [
  pairTable(
    PRODUCTS,
    CHANNELS,
    (f) => f.product,
    (f) => f.channel,
    "Product × channel",
  ),
  pairTable(
    CHANNELS,
    SOURCES,
    (f) => f.channel,
    (f) => f.source,
    "Channel × source",
  ),
  pairTable(CHANNELS, OUTCOMES, (f) => f.channel, outcome, "Channel × expected outcome"),
  pairTable(PRODUCTS, OUTCOMES, (f) => f.product, outcome, "Product × expected outcome"),
  pairTable(SOURCES, OUTCOMES, (f) => f.source, outcome, "Source × expected outcome"),
  pairTable(
    PRODUCTS,
    SOURCES,
    (f) => f.product,
    (f) => f.source,
    "Product × source",
  ),
];
const gaps = tables.flatMap((t) => t.gaps).filter((g) => !IMPOSSIBLE.has(g));
const ruleCounts = [...RULE_BY_ID.keys()].map(
  (id) => [id, fixtures.filter((f) => f.expected.some((e) => e.ruleId === id)).length] as const,
);
const uncovered = ruleCounts.filter(([, n]) => n === 0).map(([id]) => id);

const byOutcome = OUTCOMES.map(
  (o) => `${o}: ${fixtures.filter((f) => outcome(f) === o).length}`,
).join(" · ");
const holdoutByOutcome = OUTCOMES.map(
  (o) => `${o}: ${holdout.filter((f) => outcome(f) === o).length}`,
).join(" · ");
console.log(`${fixtures.length} development fixtures (${byOutcome})`);
console.log(`${holdout.length} holdout fixtures (${holdoutByOutcome})`);
console.log(
  gaps.length
    ? `Pairwise gaps: ${gaps.join(", ")}`
    : "Pairwise coverage: complete (excluding impossible pairs)",
);
console.log(
  uncovered.length
    ? `Rules with no fixture: ${uncovered.join(", ")}`
    : "Every rule has at least one fixture",
);

if (process.argv.includes("--write")) {
  const md = [
    "# Fixture coverage",
    "",
    "Generated by `npm run fixtures:check -- --write`. Don't edit by hand.",
    "",
    `**${fixtures.length} development fixtures** — ${byOutcome}. Tables below cover the development set.`,
    "",
    `**${holdout.length} holdout fixtures** (\`fixtures/holdout/\`) — ${holdoutByOutcome}. Includes prompt-injection attempts and paraphrases. Report holdout results separately and never tune prompts or rules against them; if a holdout ad is used for debugging, move it to the development set and write a new holdout ad.`,
    "",
    "Impossible pairs (by policy): SMS and direct mail are in-house only; affiliate pages are affiliate only.",
    "",
    ...tables.flatMap((t) => [t.md, ""]),
    "### Rules",
    "",
    "| Rule | Severity | Fixtures |",
    "|---|---|---|",
    ...ruleCounts.map(([id, n]) => `| ${id} | ${RULE_BY_ID.get(id)?.severity} | ${n} |`),
    "",
    gaps.length ? `**Gaps:** ${gaps.join(", ")}` : "**Pairwise coverage complete.**",
    "",
  ].join("\n");
  writeFileSync(join(process.cwd(), "fixtures", "COVERAGE.md"), md);
  console.log("Wrote fixtures/COVERAGE.md");
}

if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
