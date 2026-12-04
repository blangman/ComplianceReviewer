-- Pre-screen storage, run as service_role after migrations and seed. "expect" lines say what should happen.
\set ON_ERROR_STOP 0
\set maya '''00000000-0000-4000-8000-000000000001'''
set role service_role;
select new_submission_id as s, new_version_id as v from submit_ad(:maya, 'Prescreen test', 'personal_loan', 'display', 'in_house', null, current_date + 10,
  'Personal loans from ClearPath — approval guaranteed. Interest rates from 8.5%.') \gset
\echo == rules-engine flags: a verbatim quote is kept, an invented one dropped, a missing flag with an anchor kept (expect kept 2, dropped 1, route senior)
select * from record_prescreen(:'v',
  '[{"layer":"det","rules_version":"test","latency_ms":1}]',
  '[{"layer":"det","kind":"present","rule_id":"UDAAP-GUARANTEE","severity":"high","quote":"approval guaranteed","explanation":"x"},
    {"layer":"det","kind":"present","rule_id":"UDAAP-INSTANT","severity":"medium","quote":"money in minutes","explanation":"not in the ad"},
    {"layer":"det","kind":"missing","rule_id":"REGZ-RATE-AS-APR","severity":"high","quote":"Interest rates from 8.5%","missing_element":"Rate stated as an APR","explanation":"x","verification":"absence_confirmed"}]',
  'standard', 55, '[]', 'skipped');
select rule_id, kind, quote, start_offset, verification from flags where version_id = :'v' order by rule_id;
\echo == a second pre-screen of the same version (expect error: already pre-screened; still 2 flags)
select * from record_prescreen(:'v', '[{"layer":"det"}]',
  '[{"layer":"det","kind":"present","rule_id":"UDAAP-GUARANTEE","severity":"high","quote":"approval guaranteed","explanation":"x"}]',
  'standard', 55, '[]', 'skipped');
select count(*) as flags from flags where version_id = :'v';
\echo == a clean ad with the AI skipped asks for the fast lane (expect standard)
select new_version_id as v2 from submit_ad(:maya, 'Clean test', 'personal_loan', 'display', 'in_house', null, current_date + 10,
  'See what ClearPath can do for you at clearpath.example/rate.') \gset
select final_route from record_prescreen(:'v2', '[{"layer":"det"}]', '[]', 'fast_lane', 10, '[]', 'skipped');
