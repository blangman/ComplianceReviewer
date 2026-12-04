-- A QA sample is completed once: a second outcome would silently overwrite the first.
-- A defect must say what was wrong, so the escape is actionable.
create or replace function complete_qa_sample(p_reviewer_id uuid, p_sample_id uuid, p_outcome text, p_notes text default null)
returns void language plpgsql as $$
declare
  q qa_samples;
  v_approver uuid;
begin
  if actor_role(p_reviewer_id) is distinct from 'senior_reviewer' then
    raise exception 'QA samples are completed by senior reviewers' using errcode = '42501';
  end if;
  if p_outcome not in ('confirmed', 'defect') then
    raise exception 'outcome must be confirmed or defect' using errcode = '22023';
  end if;
  if p_outcome = 'defect' and nullif(btrim(coalesce(p_notes, '')), '') is null then
    raise exception 'say what the defect is' using errcode = '22023';
  end if;
  select * into q from qa_samples where id = p_sample_id for update;
  if q.id is null then raise exception 'sample not found' using errcode = 'P0002'; end if;
  if q.outcome <> 'pending' then
    raise exception 'this QA sample has already been completed' using errcode = '55000';
  end if;
  select reviewer_id into v_approver from decisions where submission_id = q.submission_id order by created_at desc limit 1;
  if v_approver = p_reviewer_id then
    raise exception 'separation of duties: QA must be done by someone other than the approver' using errcode = '42501';
  end if;
  update qa_samples set reviewer_id = p_reviewer_id, outcome = p_outcome, notes = p_notes, completed_at = now()
   where id = q.id;
  perform log_event(q.submission_id, p_reviewer_id, 'qa_' || p_outcome, jsonb_build_object('sample_id', q.id, 'notes', p_notes));
end $$;
