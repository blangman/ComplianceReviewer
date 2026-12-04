-- ClearPath Review — initial schema.
-- Access model: the app talks to Postgres only from the server (server actions / route
-- handlers) with the service-role key. RLS is enabled on every table with NO policies,
-- so the public anon key can read or write nothing. Demo personas replace real auth.

create type product as enum ('personal_loan', 'credit_card', 'mortgage_prequal');
create type channel as enum ('email', 'sms', 'social', 'display', 'landing_page', 'direct_mail', 'affiliate_page');
create type source as enum ('in_house', 'affiliate');
create type severity as enum ('high', 'medium', 'low');
create type app_role as enum ('marketer', 'reviewer', 'senior_reviewer', 'admin');
create type submission_status as enum ('submitted', 'in_review', 'changes_requested', 'approved', 'rejected');
create type review_route as enum ('fast_lane', 'standard', 'senior');
create type flag_layer as enum ('det', 'llm', 'human');
create type flag_disposition as enum ('open', 'accepted', 'dismissed');
create type decision_kind as enum ('approve', 'approve_with_changes', 'request_changes', 'reject');
create type library_kind as enum ('claim', 'disclosure');
create type routing_mode as enum ('human_approval', 'post_use_sampling');

create table app_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  role app_role not null,
  created_at timestamptz not null default now()
);

create table partners (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null check (kind in ('affiliate', 'in_house_team')),
  status text not null default 'active' check (status in ('active', 'paused', 'terminated')),
  created_at timestamptz not null default now()
);

create table rules (
  id text primary key,                       -- e.g. REGZ-CE-TRIGGER, stable forever
  title text not null,
  severity severity not null,
  products product[],                        -- null = all
  channels channel[],                        -- null = all
  sources source[],                          -- null = all
  citation text not null,
  guidance text not null default '',
  fix_template text,
  patterns text[] not null default '{}',     -- unused for now: the rules engine's checks live in src/lib/prescreen/deterministic.ts
  requires text[] not null default '{}',
  enabled boolean not null default true,
  version int not null default 1,
  updated_at timestamptz not null default now()
);

create sequence approval_code_seq;

create table submissions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  product product not null,
  channel channel not null,
  source source not null,
  partner_id uuid references partners (id),
  submitter_id uuid not null references app_users (id),
  assignee_id uuid references app_users (id),
  status submission_status not null default 'submitted',
  route review_route,
  risk_score int check (risk_score between 0 and 100),
  risk_breakdown jsonb not null default '[]',
  current_version int not null default 1,
  precheck_issues_fixed int not null default 0,
  approval_code text unique,
  launch_date date,
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint affiliate_needs_partner check (source <> 'affiliate' or partner_id is not null),
  constraint approved_has_code check (status <> 'approved' or approval_code is not null)
);

create table versions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references submissions (id) on delete cascade,
  version_no int not null,
  content text not null,
  created_by uuid not null references app_users (id),
  created_at timestamptz not null default now(),
  unique (submission_id, version_no)
);

create table prescreen_runs (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references versions (id) on delete cascade,
  layer flag_layer not null check (layer in ('det', 'llm')),
  model text,
  prompt_hash text,
  rules_version text,
  tokens_in int,
  tokens_out int,
  cost_usd numeric(10, 6),
  latency_ms int,
  error text,
  created_at timestamptz not null default now()
);

create table flags (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references versions (id) on delete cascade,
  run_id uuid references prescreen_runs (id) on delete set null,
  rule_id text references rules (id),        -- null only for human-added "other" issues
  severity severity not null,
  quote text not null,
  start_offset int,
  end_offset int,
  explanation text not null,
  suggested_fix text,
  layer flag_layer not null,
  confidence numeric(4, 3) check (confidence between 0 and 1),
  disposition flag_disposition not null default 'open',
  dismiss_reason text,
  decided_by uuid references app_users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint dismissed_needs_reason check (disposition <> 'dismissed' or dismiss_reason is not null)
);

create table decisions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references submissions (id) on delete cascade,
  version_id uuid not null references versions (id),
  reviewer_id uuid not null references app_users (id),
  kind decision_kind not null,
  comment text,
  created_at timestamptz not null default now()
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references submissions (id) on delete cascade,
  version_id uuid references versions (id),
  author_id uuid not null references app_users (id),
  body text not null,
  anchor_start int,
  anchor_end int,
  created_at timestamptz not null default now()
);

create table library_items (
  id uuid primary key default gen_random_uuid(),
  kind library_kind not null,
  product product,                           -- null = any product
  channel channel,                           -- null = any channel
  title text not null,
  body text not null,
  status text not null default 'active' check (status in ('active', 'retired')),
  version int not null default 1,
  approved_by uuid references app_users (id),
  approved_at timestamptz,
  source_submission_id uuid references submissions (id),
  created_at timestamptz not null default now()
);

create table routing_policies (
  id uuid primary key default gen_random_uuid(),
  product product,                           -- null = any
  channel channel,
  source source,
  mode routing_mode not null default 'human_approval',
  sample_rate numeric(4, 3) not null default 0 check (sample_rate between 0 and 1),
  updated_by uuid references app_users (id),
  updated_at timestamptz not null default now()
);

-- Append-only activity log: the evidence trail examiners ask for.
create table audit_events (
  id bigint generated always as identity primary key,
  submission_id uuid references submissions (id),
  actor_id uuid references app_users (id),
  action text not null,                      -- e.g. submitted, prescreened, flag_dismissed, decided, approved
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create function forbid_audit_mutation() returns trigger language plpgsql as $$
begin
  raise exception 'audit_events is append-only';
end $$;
create trigger audit_events_append_only
  before update or delete on audit_events
  for each row execute function forbid_audit_mutation();

create function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger submissions_touch before update on submissions for each row execute function touch_updated_at();
create trigger rules_touch before update on rules for each row execute function touch_updated_at();

-- CP-2026-0001 style codes, issued at approval.
create function next_approval_code() returns text language sql as $$
  select 'CP-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('approval_code_seq')::text, 4, '0');
$$;

create index submissions_queue_idx on submissions (status, route, due_at);
create index submissions_partner_idx on submissions (partner_id);
create index versions_submission_idx on versions (submission_id);
create index flags_version_idx on flags (version_id);
create index flags_rule_idx on flags (rule_id, disposition);
create index decisions_submission_idx on decisions (submission_id);
create index audit_events_submission_idx on audit_events (submission_id, created_at);

-- Lock everything down for the anon key; the server uses the service role (bypasses RLS).
alter table app_users enable row level security;
alter table partners enable row level security;
alter table rules enable row level security;
alter table submissions enable row level security;
alter table versions enable row level security;
alter table prescreen_runs enable row level security;
alter table flags enable row level security;
alter table decisions enable row level security;
alter table comments enable row level security;
alter table library_items enable row level security;
alter table routing_policies enable row level security;
alter table audit_events enable row level security;
