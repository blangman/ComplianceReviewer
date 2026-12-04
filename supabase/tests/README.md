# Database tests

Runs the migrations against a plain Postgres 15+ set up like Supabase, then exercises every workflow function and every guardrail (separation of duties, senior queue, flag decisions before approval, verbatim quotes, route floors, QA sampling, append-only log for `service_role`, no access for `anon`).

```bash
createdb cr_test
psql -d cr_test -f supabase/tests/00_supabase_roles.sql   # anon / authenticated / service_role + Supabase default grants
for f in supabase/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -d cr_test -f "$f"; done
psql -v ON_ERROR_STOP=1 -d cr_test -f supabase/seed.sql
psql -d cr_test -f supabase/tests/workflow.sql             # lines marked "expect error" should error
psql -d cr_test -f supabase/tests/sign_in.sql              # passwords, sessions, sign-out, expiry, lockout, sign-up, role changes, anon
psql -d cr_test -f supabase/tests/batches.sql              # batch intake: all-or-nothing, per-ad errors, limits
psql -d cr_test -f supabase/tests/prescreen.sql            # pre-screen storage: verbatim quotes, once per version, route floors
psql -d cr_test -f supabase/tests/qa.sql                   # QA samples: senior only, defect needs notes, completed once
```

Order matches `supabase db reset`: all migrations, then `seed.sql` (idempotent), then optionally `supabase/simulated_history.sql`.
