-- Batch intake, run as service_role after migrations and seed. "expect" lines say what should happen.
\set ON_ERROR_STOP 0
\set maya '''00000000-0000-4000-8000-000000000001'''
\set jordan '''00000000-0000-4000-8000-000000000003'''
set role service_role;
\echo == three ads in one batch (expect 3 ids, each its own submitted ad with v1 and a submitted event)
select batch_id as b, array_length(submission_ids, 1) as n from submit_batch(:maya, 'Spring campaign', 'personal_loan', 'in_house', null, current_date + 10,
  '[{"title":"Spring email","channel":"email","content":"Subject: Spring cleaning for your budget. Personal loans from ClearPath."},
    {"title":"Spring SMS","channel":"sms","content":"ClearPath: personal loans for spring projects. Reply STOP to opt out."},
    {"title":"Spring social","channel":"social","content":"Fresh start this spring? See personal loan options at clearpath.example."}]') \gset
\echo :n
select title, channel, status, current_version, due_at is not null as has_due from submissions where batch_id = :'b' order by created_at, title;
select count(*) as submitted_events from audit_events a join submissions s on s.id = a.submission_id where s.batch_id = :'b' and a.action = 'submitted';
\echo == one bad ad: nothing is submitted, error names ad 2 (expect error, then 1 batch total)
select * from submit_batch(:maya, 'Bad batch', 'personal_loan', 'in_house', null, current_date + 10,
  '[{"title":"Fine","channel":"email","content":"Personal loans from ClearPath. Terms apply, see site."},
    {"title":"Too short","channel":"sms","content":"Loans!"}]');
select count(*) as batches from submission_batches;
\echo == bad channel and missing title (expect 2 errors naming the ad)
select * from submit_batch(:maya, 'Bad channel', 'personal_loan', 'in_house', null, null,
  '[{"title":"X ad","channel":"billboard","content":"Personal loans from ClearPath. Terms apply, see site."}]');
select * from submit_batch(:maya, 'No title', 'personal_loan', 'in_house', null, null,
  '[{"title":" ","channel":"email","content":"Personal loans from ClearPath. Terms apply, see site."}]');
\echo == affiliate batch without partner (expect error), empty and oversized batches (expect 2 errors)
select * from submit_batch(:maya, 'Affiliate', 'credit_card', 'affiliate', null, null,
  '[{"title":"Aff ad","channel":"affiliate_page","content":"The ClearPath card: see rates and terms at clearpath.example."}]');
select * from submit_batch(:maya, 'Empty', 'personal_loan', 'in_house', null, null, '[]');
select * from submit_batch(:maya, 'Huge', 'personal_loan', 'in_house', null, null,
  (select jsonb_agg(jsonb_build_object('title', 'Ad ' || g, 'channel', 'email', 'content', 'Personal loans from ClearPath. Terms apply.')) from generate_series(1, 26) g));
\echo == reviewer cannot submit a batch (expect error)
select * from submit_batch(:jordan, 'Nope', 'personal_loan', 'in_house', null, null,
  '[{"title":"R ad","channel":"email","content":"Personal loans from ClearPath. Terms apply, see site."}]');
\echo == ads in a batch are reviewed one by one (expect t)
select start_review(:jordan, (select id from submissions where batch_id = :'b' and channel = 'sms')) is not null as reviewing_one;
select count(*) filter (where status = 'in_review') as in_review, count(*) filter (where status = 'submitted') as waiting from submissions where batch_id = :'b';
\echo == anon (expect error)
reset role;
set role anon;
select count(*) from submission_batches;
reset role;
