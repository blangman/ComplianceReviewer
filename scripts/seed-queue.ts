// Seeds the review queue from fixtures/ads through the same data layer the app uses, so
// every seeded submission has versions, decisions and audit events like a real one.
// Due dates come from the database (compute_due_at). Usage: npm run seed:queue           (refuses if submissions already exist)
//        npm run seed:queue -- --force (adds another batch anyway)
// Run with the react-server condition so `server-only` imports resolve (see package.json).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { db, must } from "../src/lib/db/client";
import * as subs from "../src/lib/db/submissions";
import { prescreenVersion } from "../src/lib/db/prescreen";
import { addBusinessDays } from "../src/lib/dates";
import type { DecisionKind } from "../src/lib/labels";
import type { Fixture } from "../src/lib/prescreen/types";

// Demo users seeded by supabase/seed.sql.
const user = (n: number) => ({ id: `00000000-0000-4000-8000-00000000000${n}` });
const [maya, leo, jordan, priya] = [user(1), user(2), user(3), user(4)];

type Plan = {
  fixture: string;
  launchInDays: number; // business days from today (0 = launches today, so review is overdue)
  then?:
    | { do: "assign"; to: string }
    | { do: "decide"; by: string; kind: DecisionKind; comment?: string }
    | {
        do: "resubmit";
        by: string;
        comment: string;
        append: string;
        note: string;
      };
};

const PL_EXAMPLE =
  "\n\nExample: a $10,000 loan over 36 months at 12.99% APR has 36 monthly payments of $337. APRs range from 7.99% to 35.99%. Origination fee of 0%–8%, deducted from proceeds.";

const PLAN: Plan[] = [
  { fixture: "mtg-email-004", launchInDays: 3 },
  { fixture: "pl-landing-020", launchInDays: 0 },
  { fixture: "cc-email-001", launchInDays: 10 },
  { fixture: "pl-email-002", launchInDays: 6 },
  { fixture: "mtg-sms-007", launchInDays: 8 },
  { fixture: "pl-sms-008", launchInDays: 4, then: { do: "assign", to: jordan.id } },
  { fixture: "cc-landing-030", launchInDays: 5, then: { do: "assign", to: priya.id } },
  {
    fixture: "cc-social-012",
    launchInDays: 7,
    then: {
      do: "decide",
      by: priya.id,
      kind: "request_changes",
      comment:
        "Several problems: 'everyone gets approved' is a guarantee claim, the paid relationship isn't disclosed up front, and the intro APR needs its duration and the go-to rate. Please add #ad at the start and use the approved card disclosure from the library.",
    },
  },
  {
    fixture: "pl-email-029",
    launchInDays: 6,
    then: {
      do: "resubmit",
      by: jordan.id,
      comment:
        "The rate is a trigger term: state it as an APR and add the representative example with the APR range and fees.",
      append: PL_EXAMPLE,
      note: "Added the representative example from the library.",
    },
  },
  {
    fixture: "pl-landing-017",
    launchInDays: 9,
    then: { do: "decide", by: jordan.id, kind: "approve" },
  },
  {
    fixture: "mtg-landing-018",
    launchInDays: 9,
    then: {
      do: "decide",
      by: priya.id,
      kind: "approve_with_changes",
      comment:
        "Approved once the NMLS ID is in the footer next to the Equal Housing Opportunity line.",
    },
  },
  {
    fixture: "pl-display-014",
    launchInDays: 5,
    then: {
      do: "decide",
      by: priya.id,
      kind: "reject",
      comment:
        "'Guaranteed approval' can't be fixed with an edit; the whole banner is built on it. Please brief a new concept.",
    },
  },
];

function loadFixture(id: string): Fixture {
  return JSON.parse(readFileSync(join(process.cwd(), "fixtures/ads", `${id}.json`), "utf8"));
}

async function main() {
  const force = process.argv.includes("--force");
  const { count } = await db().from("submissions").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0 && !force) {
    console.log(`The queue already has ${count} submissions. Pass --force to add another batch.`);
    return;
  }

  const partners = must(await db().from("partners").select("id, name")) as {
    id: string;
    name: string;
  }[];
  const partnerId = (name?: string) => {
    if (!name) return null;
    const p = partners.find((x) => x.name === name);
    if (!p) throw new Error(`Partner "${name}" is not in the database. Did seed.sql run?`);
    return p.id;
  };

  const now = new Date();
  for (const plan of PLAN) {
    const f = loadFixture(plan.fixture);
    const launch = addBusinessDays(now, plan.launchInDays).toISOString().slice(0, 10);
    const submitter = f.source === "affiliate" ? leo : maya;

    const { submissionId: id, versionId } = await subs.submitAd({
      title: f.title ?? f.id,
      product: f.product,
      channel: f.channel,
      source: f.source,
      partnerId: partnerId(f.partner),
      launchDate: launch,
      content: f.content,
      submitterId: submitter.id,
    });

    const t = plan.then;
    // Ads still awaiting review get pre-screened like real submissions (decided ones are history).
    if (!t || t.do === "assign") await prescreenVersion(versionId);
    if (t?.do === "assign") await subs.startReview(id, t.to);
    if (t?.do === "decide") {
      await subs.decide({
        submissionId: id,
        reviewerId: t.by,
        kind: t.kind,
        comment: t.comment ?? null,
      });
    }
    if (t?.do === "resubmit") {
      await subs.decide({
        submissionId: id,
        reviewerId: t.by,
        kind: "request_changes",
        comment: t.comment,
      });
      const v2 = await subs.resubmit({
        submissionId: id,
        authorId: submitter.id,
        content: f.content + t.append,
        note: t.note,
      });
      await prescreenVersion(v2.versionId);
    }
    console.log(`✓ ${f.id.padEnd(16)} ${t ? t.do : "submitted"}`);
  }
  console.log(`\nSeeded ${PLAN.length} submissions.`);
}

main().catch((e) => {
  console.error("Seeding failed:", e.message);
  process.exit(1);
});
