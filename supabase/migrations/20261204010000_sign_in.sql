-- Sign-in: bcrypt password hashes and session tokens, all checked inside Postgres.
-- The app never sees a password hash; it sends the typed password to sign_in() and gets back a
-- random session token, of which only a SHA-256 hash is stored. Sign-out ends the session here,
-- so a copied cookie stops working. Sign-ins and sign-outs land in audit_events.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table app_users add column if not exists password_hash text;

create table user_sessions (
  token_hash bytea primary key,
  user_id uuid not null references app_users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz
);
create index user_sessions_user_idx on user_sessions (user_id);
alter table user_sessions enable row level security;

create table login_attempts (
  id bigint generated always as identity primary key,
  email text not null,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);
create index login_attempts_email_idx on login_attempts (email, created_at);
alter table login_attempts enable row level security;

create function session_token_hash(p_token text) returns bytea language sql immutable as $$
  select sha256(convert_to(p_token, 'UTF8'));
$$;

-- Returns one row (token, user, expiry) on success and no rows on a wrong email or password, so
-- callers can't tell which was wrong. Raises after 10 failures for one email in 15 minutes.
create function sign_in(p_email text, p_password text)
returns table (session_token text, user_id uuid, expires_at timestamptz)
language plpgsql as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user app_users;
  v_token text;
  v_expires timestamptz := now() + interval '7 days';
begin
  if (select count(*) from login_attempts a
      where a.email = v_email and not a.succeeded
        and a.created_at > now() - interval '15 minutes') >= 10 then
    raise exception 'too many failed sign-in attempts for this email; try again in 15 minutes'
      using errcode = '42501';
  end if;

  select * into v_user from app_users u where lower(u.email) = v_email;
  if v_user.id is null or v_user.password_hash is null then
    perform extensions.crypt(coalesce(p_password, ''), extensions.gen_salt('bf', 10)); -- same cost either way
    insert into login_attempts (email, succeeded) values (v_email, false);
    return;
  end if;
  if extensions.crypt(coalesce(p_password, ''), v_user.password_hash) <> v_user.password_hash then
    insert into login_attempts (email, succeeded) values (v_email, false);
    return;
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into user_sessions (token_hash, user_id, expires_at)
  values (session_token_hash(v_token), v_user.id, v_expires);
  insert into login_attempts (email, succeeded) values (v_email, true);
  perform log_event(null, v_user.id, 'signed_in', '{}');

  session_token := v_token;
  user_id := v_user.id;
  expires_at := v_expires;
  return next;
end $$;

-- The signed-in user for a session token, or no rows if it is unknown, expired or ended.
create function session_user_for(p_token text)
returns table (id uuid, name text, email text, role app_role)
language sql stable as $$
  select u.id, u.name, u.email, u.role
  from user_sessions s join app_users u on u.id = s.user_id
  where s.token_hash = session_token_hash(p_token)
    and s.ended_at is null
    and s.expires_at > now();
$$;

create function sign_out(p_token text) returns void language plpgsql as $$
declare
  v_user uuid;
begin
  update user_sessions set ended_at = now()
  where token_hash = session_token_hash(p_token) and ended_at is null
  returning user_id into v_user;
  if v_user is not null then
    perform log_event(null, v_user, 'signed_out', '{}');
  end if;
end $$;

do $$
declare
  f record;
  has_roles boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('session_token_hash', 'sign_in', 'session_user_for', 'sign_out')
  loop
    execute format('revoke all on function %s from public', f.sig);
    if has_roles then
      execute format('revoke all on function %s from anon, authenticated', f.sig);
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
  if has_roles then
    execute 'grant usage on schema extensions to service_role';
    execute 'revoke all on user_sessions, login_attempts from anon, authenticated';
    execute 'grant select, insert, update on user_sessions to service_role';
    execute 'grant select, insert on login_attempts to service_role';
  end if;
end $$;
