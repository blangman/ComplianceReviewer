-- Batch intake: a marketer submits several ads at once (a campaign's email, SMS and social copy,
-- say). Shared details (product, source, partner, launch date) are entered once. Each ad still
-- becomes its own submission with its own review, flags and decision; reviewers approve ads,
-- not batches, so one problem ad doesn't hold up the rest. All or nothing: if any ad is
-- invalid, none is submitted, and the error names the ad.

create table submission_batches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  submitter_id uuid not null references app_users (id),
  created_at timestamptz not null default now()
);
alter table submission_batches enable row level security;

alter table submissions add column batch_id uuid references submission_batches (id);
alter table submissions add column batch_position int;
create index submissions_batch_idx on submissions (batch_id) where batch_id is not null;

-- p_ads: [{title, channel, content}], 1 to 25 items, in display order.
create function submit_batch(
  p_submitter_id uuid, p_name text, p_product product, p_source source,
  p_partner_id uuid, p_launch_date date, p_ads jsonb
) returns table (batch_id uuid, submission_ids uuid[])
language plpgsql as $$
declare
  v_batch uuid;
  v_ids uuid[] := '{}';
  v_sub uuid;
  v_ad jsonb;
  v_i int := 0;
  v_n int := coalesce(jsonb_array_length(p_ads), 0);
begin
  if actor_role(p_submitter_id) is distinct from 'marketer' then
    raise exception 'only marketers can submit ads' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_name, ''))) < 3 then
    raise exception 'give the batch a name' using errcode = '22023';
  end if;
  if v_n < 1 or v_n > 25 then
    raise exception 'a batch holds 1 to 25 ads' using errcode = '22023';
  end if;
  if p_source = 'affiliate' and p_partner_id is null then
    raise exception 'affiliate ads need a partner' using errcode = '22023';
  end if;

  insert into submission_batches (name, submitter_id)
  values (btrim(p_name), p_submitter_id) returning id into v_batch;

  for v_ad in select * from jsonb_array_elements(p_ads) loop
    v_i := v_i + 1;
    begin
      if length(btrim(coalesce(v_ad->>'title', ''))) < 3 then
        raise exception 'give it a title' using errcode = '22023';
      end if;
      select s.new_submission_id into v_sub
      from submit_ad(p_submitter_id, btrim(v_ad->>'title'), p_product, (v_ad->>'channel')::channel,
                     p_source, p_partner_id, p_launch_date, v_ad->>'content') s;
    exception when others then
      raise exception 'ad %: %', v_i, sqlerrm using errcode = '22023';
    end;
    update submissions set batch_id = v_batch, batch_position = v_i where id = v_sub;
    v_ids := v_ids || v_sub;
  end loop;

  return query select v_batch, v_ids;
end $$;

do $$
declare
  f record;
  has_roles boolean := exists (select 1 from pg_roles where rolname = 'service_role');
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'submit_batch'
  loop
    execute format('revoke all on function %s from public', f.sig);
    if has_roles then
      execute format('revoke all on function %s from anon, authenticated', f.sig);
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
  if has_roles then
    execute 'revoke all on submission_batches from anon, authenticated';
    execute 'grant select, insert on submission_batches to service_role';
  end if;
end $$;
