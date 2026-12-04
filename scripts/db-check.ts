// Confirms .env.local points at a Supabase project with the migration and seed applied.
// Prints table row counts only, never key values. Usage: npm run db:check
import { db } from "../src/lib/db/client";

const TABLES = ["app_users", "partners", "rules", "library_items", "submissions", "audit_events"];

async function main() {
  console.log("Env:");
  for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ANTHROPIC_API_KEY"]) {
    console.log(`  ${k.padEnd(28)} ${process.env[k] ? "set" : "MISSING"}`);
  }
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  try {
    const u = new URL(raw);
    const shapeOk =
      u.protocol === "https:" && /\.supabase\.co$/.test(u.hostname) && u.pathname === "/";
    console.log(
      `  URL shape: ${shapeOk ? "ok" : `unexpected (host ends ${u.hostname.split(".").slice(-2).join(".")}, path "${u.pathname}"${raw.trim() !== raw ? ", has spaces" : ""}). It should be exactly https://<project-ref>.supabase.co`}`,
    );
  } catch {
    console.log(
      "  URL shape: not a valid URL. It should be exactly https://<project-ref>.supabase.co",
    );
  }
  console.log("\nTables:");
  let ok = true;
  for (const t of TABLES) {
    const { count, error } = await db().from(t).select("*", { count: "exact" }).limit(1);
    if (error || count === null) ok = false;
    console.log(`  ${t.padEnd(16)} ${error ? `ERROR: ${error.message}` : count}`);
  }
  if (!ok) {
    console.log(
      "\nSomething's missing. Run the migration, then seed.sql, in the Supabase SQL editor.",
    );
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
