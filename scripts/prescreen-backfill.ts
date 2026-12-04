// Pre-screens ads that are awaiting review but were submitted before the rules engine existed.
// Only the current version of live (not simulated) ads in submitted or in_review status, and
// only versions with no pre-screen run yet (record_prescreen also refuses a second run).
//   npm run prescreen:backfill            dry run: lists what it would do
//   npm run prescreen:backfill -- --apply writes through record_prescreen
import { db, must } from "../src/lib/db/client";
import { prescreenVersion } from "../src/lib/db/prescreen";
import { runRules } from "../src/lib/prescreen/deterministic";

const apply = process.argv.includes("--apply");

async function main() {
  const subs = must(
    await db()
      .from("submissions")
      .select("id, title, product, channel, source, current_version, status")
      .eq("is_simulated", false)
      .in("status", ["submitted", "in_review"]),
  ) as {
    id: string;
    title: string;
    product: "personal_loan" | "credit_card" | "mortgage_prequal";
    channel: never;
    source: "in_house" | "affiliate";
    current_version: number;
    status: string;
  }[];
  let done = 0;
  for (const s of subs) {
    const v = must(
      await db()
        .from("versions")
        .select("id, content, prescreen_runs(id)")
        .eq("submission_id", s.id)
        .eq("version_no", s.current_version)
        .single(),
    ) as { id: string; content: string; prescreen_runs: { id: string }[] };
    if (v.prescreen_runs.length) continue;
    const preview = runRules({
      content: v.content,
      product: s.product,
      channel: s.channel,
      source: s.source,
    });
    console.log(
      `${apply ? "✓" : "·"} ${s.title.slice(0, 40).padEnd(40)} ${preview.length} flags ${preview.map((f) => f.ruleId).join(", ")}`,
    );
    if (apply) {
      const r = await prescreenVersion(v.id);
      if (!r) console.log("   failed (see error above)");
      else done++;
    }
  }
  console.log(apply ? `\nPre-screened ${done} ads.` : "\nDry run. Add -- --apply to write.");
}

main().catch((e) => {
  console.error("Backfill failed:", e.message);
  process.exit(1);
});
