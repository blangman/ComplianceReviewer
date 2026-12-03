// Applies supabase/migrations/*.sql and then supabase/seed.sql with psql, in one transaction.
// Reads SUPABASE_DB_URL from .env.local (never printed). Refuses if the schema already exists.
// Usage: npm run db:setup
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error(
    "SUPABASE_DB_URL is not set in .env.local. Copy the connection string from Supabase → Connect (Session pooler) and put your database password in it.",
  );
  process.exit(1);
}

let pgEnv: Record<string, string>;
try {
  const u = new URL(url);
  pgEnv = {
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: u.pathname.replace(/^\//, "") || "postgres",
    PGSSLMODE: "require",
  };
} catch {
  console.error("SUPABASE_DB_URL isn't a valid postgresql:// URL.");
  process.exit(1);
}
if (!pgEnv.PGPASSWORD || /YOUR-(DATABASE-)?PASSWORD/.test(pgEnv.PGPASSWORD)) {
  console.error(
    "SUPABASE_DB_URL has no password. Replace the [YOUR-…PASSWORD] placeholder (brackets included) with your database password.",
  );
  process.exit(1);
}

function psql(args: string[]) {
  // Pass the URL through the environment, not argv, so it never shows in a process list.
  return spawnSync("psql", ["-X", "-v", "ON_ERROR_STOP=1", ...args], {
    env: { ...process.env, ...pgEnv, PGCONNECT_TIMEOUT: "15" },
    encoding: "utf8",
  });
}

const probe = psql(["-tAc", "select to_regclass('public.submissions') is not null"]);
if (probe.status !== 0) {
  console.error(
    "Couldn't connect to the database:\n" + probe.stderr.replace(url, "<SUPABASE_DB_URL>"),
  );
  process.exit(1);
}
if (probe.stdout.trim() === "t") {
  console.log("The schema is already there (public.submissions exists). Nothing to do.");
  process.exit(0);
}

const dir = join(process.cwd(), "supabase");
const migrations = readdirSync(join(dir, "migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => join(dir, "migrations", f));
const files = [...migrations, join(dir, "seed.sql")];

console.log("Applying in one transaction:");
for (const f of files) console.log("  " + f.replace(process.cwd() + "/", ""));
const res = psql(["--single-transaction", "-q", ...files.flatMap((f) => ["-f", f])]);
if (res.status !== 0) {
  console.error("\nFailed, nothing was applied:\n" + res.stderr.replace(url, "<SUPABASE_DB_URL>"));
  process.exit(1);
}
console.log("\nDone. Next: npm run db:check, then npm run seed:queue");
