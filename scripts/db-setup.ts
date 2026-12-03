// Applies new supabase/migrations/*.sql, then supabase/seed.sql (idempotent), with psql, in one
// transaction. Applied migrations are tracked in public._migrations.
// Reads SUPABASE_DB_URL from .env.local (never printed).
// Usage: npm run db:setup            (add -- --with-history to load supabase/simulated_history.sql)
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

const hide = (t: string) => t.replaceAll(url, "<SUPABASE_DB_URL>");
const q = (sql: string) => {
  const r = psql(["-tAc", sql]);
  if (r.status !== 0) {
    console.error("Database error:\n" + hide(r.stderr));
    process.exit(1);
  }
  return r.stdout.trim();
};

// Track applied migrations. A database set up before tracking existed has the init schema.
q(`create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now());
   alter table public._migrations enable row level security;`);
if (
  q("select count(*) from public._migrations") === "0" &&
  q("select to_regclass('public.submissions') is not null") === "t"
) {
  q("insert into public._migrations (name) values ('20261203190000_init.sql')");
}
const applied = new Set(q("select name from public._migrations").split("\n").filter(Boolean));

const dir = join(process.cwd(), "supabase");
const pending = readdirSync(join(dir, "migrations"))
  .filter((f) => f.endsWith(".sql") && !applied.has(f))
  .sort();
const withHistory = process.argv.includes("--with-history");

// Pending migrations, then the (idempotent) seed, then optional simulated history: one transaction.
const files = [
  ...pending.map((f) => join(dir, "migrations", f)),
  join(dir, "seed.sql"),
  ...(withHistory ? [join(dir, "simulated_history.sql")] : []),
];
const record = pending
  .map((f) => `insert into public._migrations (name) values ('${f}');`)
  .join(" ");

console.log(
  pending.length ? "Applying in one transaction:" : "No new migrations. Re-applying the seed:",
);
for (const f of files) console.log("  " + f.replace(process.cwd() + "/", ""));
const res = psql([
  "--single-transaction",
  "-q",
  ...files.flatMap((f) => ["-f", f]),
  ...(record ? ["-c", record] : []),
]);
if (res.status !== 0) {
  console.error("\nFailed, nothing was applied:\n" + hide(res.stderr));
  process.exit(1);
}
console.log("\nDone. Check with: npm run db:check");
