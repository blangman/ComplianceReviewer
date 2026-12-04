-- The pre-screen runs once per version: a retried request or a double submit can't add a
-- second set of flags. (Same function as 20261203213000, plus the guard after the version check.)
create or replace function record_prescreen(
  p_version_id uuid, p_runs jsonb, p_flags jsonb,
  p_route review_route, p_risk_score int, p_breakdown jsonb, p_llm_status text
) returns table (kept int, dropped int, final_route review_route)
language plpgsql as $$
declare
  v versions;
  s submissions;
  v_route review_route := p_route;
  v_kept int;
  v_total int := coalesce(jsonb_array_length(p_flags), 0);
begin
  select * into v from versions where id = p_version_id;
  if v.id is null then raise exception 'version not found' using errcode = 'P0002'; end if;
  select * into s from submissions where id = v.submission_id for update;
  if v.version_no <> s.current_version then
    raise exception 'pre-screen results are for an old version' using errcode = '22023';
  end if;
  if exists (select 1 from prescreen_runs where version_id = p_version_id) then
    raise exception 'this version has already been pre-screened' using errcode = '22023';
  end if;

  with runs as (
    insert into prescreen_runs (version_id, layer, model, prompt_hash, rules_version, tokens_in, tokens_out, cost_usd, latency_ms, error)
    select p_version_id, r.layer, r.model, r.prompt_hash, r.rules_version, r.tokens_in, r.tokens_out, r.cost_usd, r.latency_ms, r.error
    from jsonb_to_recordset(coalesce(p_runs, '[]')) as r(
      layer flag_layer, model text, prompt_hash text, rules_version text, tokens_in int, tokens_out int,
      cost_usd numeric, latency_ms int, error text)
    returning id, layer
  ), f as (
    select x.*, case when x.quote is not null and strpos(v.content, x.quote) > 0 then x.quote end as verified_quote
    from jsonb_to_recordset(coalesce(p_flags, '[]')) as x(
      layer flag_layer, kind flag_kind, rule_id text, severity severity, quote text, missing_element text,
      explanation text, suggested_fix text, confidence numeric, verification text)
  ), ins as (
    insert into flags (version_id, run_id, rule_id, severity, kind, quote, missing_element, start_offset, end_offset,
                       explanation, suggested_fix, layer, confidence, verification)
    select p_version_id, (select runs.id from runs where runs.layer = f.layer limit 1), f.rule_id, f.severity, f.kind,
           f.verified_quote, case when f.kind = 'missing' then f.missing_element end,
           case when f.verified_quote is not null then strpos(v.content, f.verified_quote) - 1 end,
           case when f.verified_quote is not null then strpos(v.content, f.verified_quote) - 1 + length(f.verified_quote) end,
           f.explanation, f.suggested_fix, f.layer, f.confidence,
           case when f.kind = 'present' then 'verbatim' else coalesce(f.verification, 'unverified') end
    from f
    where (f.kind = 'present' and f.verified_quote is not null)
       or (f.kind = 'missing' and f.missing_element is not null)
    returning 1
  ) select count(*) into v_kept from ins;

  if exists (select 1 from flags where version_id = p_version_id and severity = 'high') then
    v_route := 'senior';
  elsif coalesce(p_llm_status, 'unavailable') <> 'ok' and v_route = 'fast_lane' then
    v_route := 'standard';
  end if;

  update submissions
     set route = v_route, risk_score = p_risk_score, risk_breakdown = coalesce(p_breakdown, '[]'), llm_status = p_llm_status
   where id = s.id;
  perform log_event(s.id, null, 'prescreened', jsonb_build_object(
    'version_id', p_version_id, 'flags_kept', v_kept, 'flags_dropped', v_total - v_kept,
    'route', v_route, 'requested_route', p_route, 'risk_score', p_risk_score, 'llm_status', p_llm_status));
  return query select v_kept, v_total - v_kept, v_route;
end $$;
