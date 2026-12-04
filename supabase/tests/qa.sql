-- Senior QA samples, run as service_role after migrations and seed. "expect" lines say what should happen.
\set ON_ERROR_STOP 0
\set maya '''00000000-0000-4000-8000-000000000001'''
\set jordan '''00000000-0000-4000-8000-000000000003'''
\set priya '''00000000-0000-4000-8000-000000000004'''
set role service_role;
select new_submission_id as s from submit_ad(:maya, 'QA test', 'personal_loan', 'display', 'in_house', null, current_date + 10,
  'See what ClearPath can do for you at clearpath.example/rate.') \gset
insert into qa_samples (submission_id) values (:'s') returning id as q \gset
\echo == a reviewer cannot complete QA (expect error: senior reviewers)
select complete_qa_sample(:jordan, :'q', 'confirmed');
\echo == a defect needs notes (expect error: say what the defect is)
select complete_qa_sample(:priya, :'q', 'defect', '  ');
\echo == a senior confirms (expect ok, outcome confirmed)
select complete_qa_sample(:priya, :'q', 'confirmed');
select outcome, reviewer_id = :priya as by_priya, completed_at is not null as completed from qa_samples where id = :'q';
\echo == completing it again (expect error: already been completed; outcome still confirmed)
select complete_qa_sample(:priya, :'q', 'defect', 'changed my mind');
select outcome from qa_samples where id = :'q';
\echo == the audit log has one QA event (expect 1)
select count(*) from audit_events where submission_id = :'s' and action like 'qa_%';
