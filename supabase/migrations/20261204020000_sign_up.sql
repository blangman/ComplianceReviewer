-- Self-serve accounts. Anyone can create one, but it starts as a marketer: reviewer and senior
-- reviewer access is granted by an admin (set_user_role), so nobody can make themselves an
-- approver. The seeded demo accounts keep their roles so the demo can't be broken. No email
-- verification in this build (no mail service); production would use SSO instead.

-- Seeded demo accounts: roles can't be changed.
create function is_demo_account(p_user_id uuid) returns boolean language sql immutable as $$
  select p_user_id::text like '00000000-0000-4000-8000-00000000000_';
$$;

create function sign_up(p_name text, p_email text, p_password text)
returns table (session_token text, user_id uuid, expires_at timestamptz)
language plpgsql as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  if length(v_name) < 2 or length(v_name) > 80 then
    raise exception 'enter your name (2 to 80 characters)' using errcode = '22023';
  end if;
  if length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'enter a valid email address' using errcode = '22023';
  end if;
  if length(coalesce(p_password, '')) < 10 or length(p_password) > 200 then
    raise exception 'use a password of at least 10 characters' using errcode = '22023';
  end if;
  if exists (select 1 from app_users u where lower(u.email) = v_email) then
    raise exception 'an account with this email already exists; sign in instead' using errcode = '22023';
  end if;
  if (select count(*) from app_users u where u.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too many new accounts in the last hour; try again later' using errcode = '22023';
  end if;

  insert into app_users (name, email, role, password_hash)
  values (v_name, v_email, 'marketer', extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
  returning id into v_id;
  perform log_event(null, v_id, 'account_created', jsonb_build_object('role', 'marketer'));

  return query select * from sign_in(v_email, p_password);
end $$;

create function set_user_role(p_admin_id uuid, p_user_id uuid, p_role app_role) returns void
language plpgsql as $$
declare
  v_old app_role;
begin
  if actor_role(p_admin_id) is distinct from 'admin' then
    raise exception 'only admins can change roles' using errcode = '42501';
  end if;
  if p_admin_id = p_user_id then
    raise exception 'you can''t change your own role' using errcode = '42501';
  end if;
  if is_demo_account(p_user_id) then
    raise exception 'demo accounts keep their roles so the demo works for everyone' using errcode = '42501';
  end if;
  select role into v_old from app_users where id = p_user_id for update;
  if v_old is null then
    raise exception 'user not found' using errcode = '22023';
  end if;
  if v_old = p_role then
    return;
  end if;
  update app_users set role = p_role where id = p_user_id;
  perform log_event(null, p_admin_id, 'role_changed',
    jsonb_build_object('user_id', p_user_id, 'from', v_old, 'to', p_role));
end $$;

do $$
declare
  f record;
  has_roles boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('is_demo_account', 'sign_up', 'set_user_role')
  loop
    execute format('revoke all on function %s from public', f.sig);
    if has_roles then
      execute format('revoke all on function %s from anon, authenticated', f.sig);
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
end $$;
