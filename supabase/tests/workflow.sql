-- Exercises the workflow functions as service_role. Statements under "expect error" headings must fail.
\set ON_ERROR_STOP 0
\set maya '''00000000-0000-4000-8000-000000000001'''
\set jordan '''00000000-0000-4000-8000-000000000003'''
\set priya '''00000000-0000-4000-8000-000000000004'''
update routing_policies set qa_sample_rate = 1;   -- force sampling for the test
set role service_role;
\echo == submit as reviewer (expect error)
select * from submit_ad(:jordan, 't', 'personal_loan', 'display', 'in_house', null, null, 'Personal loans from ClearPath. Decisions in seconds.');
\echo == A: submit, prescreen with real + fake quote, llm unavailable, requested fast_lane
select new_submission_id as a_sub, new_version_id as a_ver from submit_ad(:maya, 'A', 'personal_loan', 'display', 'in_house', null, current_date + 10, 'Personal loans from ClearPath. Decisions in seconds. Check your rate.') \gset
select * from record_prescreen(:'a_ver', '[{"layer":"det"},{"layer":"llm","model":"claude-haiku-5-5","error":"timeout"}]',
  '[{"layer":"det","kind":"present","rule_id":"UDAAP-INSTANT","severity":"medium","quote":"Decisions in seconds","explanation":"x"},
    {"layer":"llm","kind":"present","rule_id":"UDAAP-GUARANTEE","severity":"high","quote":"approval guaranteed","explanation":"invented"},
    {"layer":"llm","kind":"missing","rule_id":"REGZ-CE-TRIGGER","severity":"medium","missing_element":"APR","quote":"not in ad","explanation":"anchor should be dropped"}]',
  'fast_lane', 20, '[]', 'unavailable');
select kind, rule_id, quote, missing_element, start_offset, verification from flags where version_id = :'a_ver' order by rule_id;
\echo == separation of duties: Maya reviews her own (expect error)
select start_review(:maya, :'a_sub');
\echo == Jordan reviews A
select start_review(:jordan, :'a_sub') is not null as session_started;
select * from decide_submission(:jordan, :'a_sub', 'approve');
\echo == dismiss without reason (expect error), then with reason
select set_flag_disposition(:jordan, (select id from flags where version_id = :'a_ver' and rule_id='UDAAP-INSTANT'), 'dismissed', null);
select set_flag_disposition(:jordan, (select id from flags where version_id = :'a_ver' and rule_id='UDAAP-INSTANT'), 'dismissed', 'Our decisions do take seconds for most applicants');
select set_flag_disposition(:jordan, (select id from flags where version_id = :'a_ver' and rule_id='REGZ-CE-TRIGGER'), 'dismissed', 'No trigger term present');
select * from decide_submission(:jordan, :'a_sub', 'approve');
\echo == B: high flag forces senior even if app asked for standard
select new_submission_id as b_sub, new_version_id as b_ver from submit_ad(:maya, 'B', 'personal_loan', 'sms', 'in_house', null, null, 'ClearPath approves everyone - no credit check! Text YES.') \gset
select final_route from record_prescreen(:'b_ver', '[{"layer":"det"},{"layer":"llm","model":"m"}]',
  '[{"layer":"det","kind":"present","rule_id":"UDAAP-GUARANTEE","severity":"high","quote":"ClearPath approves everyone","explanation":"x"},
    {"layer":"det","kind":"missing","rule_id":"SMS-TCPA","severity":"high","missing_element":"STOP opt-out","explanation":"x","verification":"absence_confirmed"}]',
  'standard', 55, '[]', 'ok');
\echo == Jordan on senior queue (expect error)
select start_review(:jordan, :'b_sub');
select start_review(:priya, :'b_sub') is not null as priya_started;
select set_flag_disposition(:priya, id, 'accepted') from flags where version_id = :'b_ver';
\echo == approve_with_changes with accepted high (expect error)
select * from decide_submission(:priya, :'b_sub', 'approve_with_changes', 'fix it');
select * from decide_submission(:priya, :'b_sub', 'request_changes', 'Remove approval and credit-check claims; add STOP.');
select resubmit_ad(:maya, :'b_sub', 'ClearPath: Check your rate in minutes. Reply STOP to opt out.') as b_v2 \gset
select current_version, status, route from submissions where id = :'b_sub';
\echo == C: clean fast lane approval gets QA-sampled; QA by approver blocked; Priya finds a defect
select new_submission_id as c_sub, new_version_id as c_ver from submit_ad(:maya, 'C', 'mortgage_prequal', 'display', 'in_house', null, null, 'See what you could prequalify for. ClearPath Home Lending · NMLS #1234567 · Equal Housing Opportunity') \gset
select final_route from record_prescreen(:'c_ver', '[{"layer":"det"},{"layer":"llm","model":"m"}]', '[]', 'fast_lane', 15, '[]', 'ok');
select * from decide_submission(:jordan, :'c_sub', 'approve');
select complete_qa_sample(:jordan, (select id from qa_samples where submission_id = :'c_sub'), 'confirmed');
select complete_qa_sample(:priya, (select id from qa_samples where submission_id = :'c_sub'), 'defect', 'Rate example missing on landing page link');
select * from submitter_stats(:maya);
\echo == audit log is append-only for service_role
update audit_events set action = 'tampered';
delete from audit_events;
truncate audit_events;
select action, count(*) from audit_events group by action order by action;
\echo == metrics view
select title, route, status, rounds, final_decision, first_pass, on_time, reviewer_minutes is not null as has_minutes from v_submission_metrics order by title;
reset role;
set role anon;
\echo == anon cannot read metrics or call functions (expect 2 errors)
select count(*) from v_submission_metrics;
select * from submitter_stats('00000000-0000-4000-8000-000000000001');
