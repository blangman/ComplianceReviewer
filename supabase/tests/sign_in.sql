-- Sign-in functions, run as service_role after migrations and seed. "expect" lines say what should happen.
\set ON_ERROR_STOP 0
set role service_role;
\echo == right password: one row with a 64-char token (expect t, t)
select length(session_token) = 64 as token_ok, user_id = '00000000-0000-4000-8000-000000000003' as is_jordan
from sign_in('Jordan.Ellis@clearpath.example ', 'clearpath-demo') \gset
\echo :token_ok :is_jordan
select session_token as tok from sign_in('jordan.ellis@clearpath.example', 'clearpath-demo') \gset
\echo == token resolves to Jordan, reviewer (expect Jordan Ellis | reviewer)
select name, role from session_user_for(:'tok');
\echo == only a hash is stored (expect 0 rows matching the raw token)
select count(*) as raw_tokens_stored from user_sessions where encode(token_hash, 'escape') = :'tok';
\echo == wrong password and unknown email: no rows (expect 0, 0)
select count(*) as wrong_pw from sign_in('jordan.ellis@clearpath.example', 'nope');
select count(*) as unknown from sign_in('nobody@clearpath.example', 'clearpath-demo');
\echo == unknown token: no user (expect 0)
select count(*) from session_user_for('not-a-token');
\echo == sign out ends the session (expect 0) and logs it (expect signed_in, signed_out present)
select sign_out(:'tok');
select count(*) as after_sign_out from session_user_for(:'tok');
select array_agg(distinct action order by action) from audit_events where action in ('signed_in', 'signed_out');
\echo == expired session: no user (expect 0)
select session_token as tok2 from sign_in('priya.raman@clearpath.example', 'clearpath-demo') \gset
reset role;
update user_sessions set expires_at = now() - interval '1 second' where token_hash = session_token_hash(:'tok2');
set role service_role;
select count(*) as expired from session_user_for(:'tok2');
\echo == lockout after 10 failures (expect error on the 11th try, even with the right password)
do $$ begin for i in 1..10 loop perform sign_in('maya.chen@clearpath.example', 'wrong'); end loop; end $$;
select count(*) as failures_logged from login_attempts where email = 'maya.chen@clearpath.example' and not succeeded;
select * from sign_in('maya.chen@clearpath.example', 'clearpath-demo');
\echo == other accounts unaffected (expect 1)
select count(*) from sign_in('leo.park@clearpath.example', 'clearpath-demo');
\echo == anon cannot sign in or read sessions (expect 2 errors)
reset role;
set role anon;
select * from sign_in('leo.park@clearpath.example', 'clearpath-demo');
select count(*) from user_sessions;
reset role;
