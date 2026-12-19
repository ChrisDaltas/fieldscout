-- ============================================================================
-- 176 — the lineup-lock job does its work only around games (migration 227)
-- ============================================================================
-- Chris 2026-12-19, verbatim: "It should know when the games are starting and
-- just lock them when that time occurs. It doesn't need to run a thing every
-- minute to know that a game scheduled for 10 a.m. is going to start at
-- 10 a.m."
--
-- What this file proves, in one rolled-back transaction:
--   §A  WHEN: lineup_lock_due_reason names game_window from kickoff − 15 min
--       until the game is final, week_release for the 10 minutes after a
--       week's lock release (its last game's end, or the Wednesday ceiling
--       when no end was recorded), sweep once every 15 minutes otherwise —
--       each boundary on both sides (D146). A game of a season the live poll
--       is NOT in opens the window too: the tick serves every league.
--   §B  THE JOB BODY: cron_lineup_lock runs lineup_lock_tick when a reason is
--       named and does NOT run it otherwise. The tick refuses a signed-in
--       caller (42501), so with a user's claims set a due call raises and a
--       not-due call returns — the tick was reached in one and not the other.
--       Every run records itself (lineup_lock_ran); the sweep stamp is
--       written outside a game window only.
--       NOT PROVEN HERE: that an incomplete run (a league under failures[],
--       or one skipped for a row lock) leaves the sweep stamp alone — it
--       needs a second session or a league built to fail.
--   §C  THE CATALOG: one cron row calling the body every minute; both new
--       functions closed to every API role; lineup_lock_tick untouched.
--
-- The lock itself is not this file's subject: 060 / 064 §D / 066 pin that a
-- player locks at his kickoff from nfl_games at the moment of the action.
-- ============================================================================

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
set local time zone 'UTC';

select plan(44);

-- Week 1 of a season of this file's own. Its lock-release ceiling (153) is
-- 2093-09-09 07:00Z, clear of every instant below until §A sets its end.
insert into nfl_weeks (season, week, starts_at) values
  (2093, 1, '2093-09-02 04:00:00+00');
delete from system_flags where key in ('lineup_lock_sweep', 'lineup_lock_ran');

create function pg_temp.stamp(p_at timestamptz) returns void language sql as $$
  insert into public.system_flags (key, value, updated_at)
  values ('lineup_lock_sweep', jsonb_build_object('ran_at', p_at, 'reason', 'test'), p_at)
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
$$;

-- ---------------------------------------------------------------------------
-- A. When the tick is due
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.lineup_lock_due_reason(null) $$, '22023',
  'lineup_lock_due_reason: p_now is required (the injected instant, D291)',
  'A1 p_now is required');

select is(public.live_poll_season('2093-09-05 12:00:00+00'), 2093,
  'A2 the fixture season is the one in play at these instants');
select is(public.lineup_lock_due_reason('2093-09-05 12:00:00+00'), 'sweep',
  'A3 never swept ⇒ due (a missing stamp is not "nothing to do")');

select pg_temp.stamp('2093-09-05 12:00:00+00');
select is(public.lineup_lock_due_reason('2093-09-05 12:01:00+00'), null,
  'A4 a minute after a sweep, no game near ⇒ NOT due — the every-minute run is gone');
select is(public.lineup_lock_due_reason('2093-09-05 12:14:44.999999+00'), null,
  'A5 14 min 45 s minus a microsecond after the sweep: not due…');
select is(public.lineup_lock_due_reason('2093-09-05 12:14:45+00'), 'sweep',
  'A6 …and due at 14 min 45 s — so the run at minute 15 always takes it, whatever pg_cron''s start jitter (224''s R1824 lesson)');
select is(public.lineup_lock_due_reason('2093-09-05 11:59:00+00'), 'sweep',
  'A7 a stamp AHEAD of the clock never silences the job');

insert into nfl_games (id, season, week, home_team, away_team, kickoff_at, status) values
  ('q176-g1', 2093, 1, 'SEA', 'NE', '2093-09-06 00:20:00+00', 'scheduled');
select pg_temp.stamp('2093-09-06 00:00:00+00');
select is(public.lineup_lock_due_reason('2093-09-06 00:04:59.999999+00'), null,
  'A8 one microsecond before kickoff − 15 minutes: not due (the sweep is fresh)');
select is(public.lineup_lock_due_reason('2093-09-06 00:05:00+00'), 'game_window',
  'A9 due from kickoff − 15 minutes — a team with no manager gets its lineup before the game');
select is(public.lineup_lock_due_reason('2093-09-06 00:20:00+00'), 'game_window',
  'A10 due AT the kickoff — the lock marks land the minute the game starts');

update nfl_games set status = 'live' where id = 'q176-g1';
select pg_temp.stamp('2093-09-06 03:15:00+00');
select is(public.lineup_lock_due_reason('2093-09-06 03:20:00+00'), 'game_window',
  'A11 due every minute while the game is under way (a fresh sweep does not switch it off)');

update nfl_games set status = 'final' where id = 'q176-g1';
select is(public.lineup_lock_due_reason('2093-09-06 03:21:00+00'), null,
  'A12 the game is final and nothing else is near ⇒ not due');

-- The week's last game ended: its lock release is that instant (153).
update nfl_weeks set last_game_ends_at = '2093-09-06 03:30:00+00' where season = 2093 and week = 1;
select is(public.week_lock_release_internal('2093-09-06 03:30:00+00', '2093-09-02 04:00:00+00'),
  '2093-09-06 03:30:00+00'::timestamptz,
  'A13 the fixture week releases its locks at its last game''s end');
select pg_temp.stamp('2093-09-06 03:29:00+00');
select is(public.lineup_lock_due_reason('2093-09-06 03:29:59.999999+00'), null,
  'A14 one microsecond before the release: not due');
select is(public.lineup_lock_due_reason('2093-09-06 03:30:00+00'), 'week_release',
  'A15 due AT the release — free agents come unlocked on screen when the week''s last game ends');
select pg_temp.stamp('2093-09-06 03:39:30+00');
select is(public.lineup_lock_due_reason('2093-09-06 03:39:59.999999+00'), 'week_release',
  'A16 …and every minute for the 10 minutes after it (a release recorded late is still caught)');
select is(public.lineup_lock_due_reason('2093-09-06 03:40:00+00'), null,
  'A17 at release + 10 minutes the tail is over');

-- A game of a season the live poll is NOT in (an older season here): the
-- tick serves leagues of every season, so its window counts too (R1841).
insert into nfl_weeks (season, week, starts_at) values (2090, 1, '2090-09-02 04:00:00+00');
insert into nfl_games (id, season, week, home_team, away_team, kickoff_at, status) values
  ('q176-other', 2090, 1, 'DAL', 'NYG', '2093-09-06 05:00:00+00', 'scheduled');
select pg_temp.stamp('2093-09-06 04:45:00+00');
select is(public.live_game_window_open('2093-09-06 04:50:00+00'), false,
  'A18 the live poll''s own season (2093) has no open game at this instant…');
select is(public.lineup_lock_due_reason('2093-09-06 04:50:00+00'), 'game_window',
  'A19 …but another season''s game is 10 minutes from kickoff ⇒ due');
delete from nfl_games where id = 'q176-other';

-- A week whose end was never recorded releases at its ceiling (153).
insert into nfl_weeks (season, week, starts_at) values (2093, 2, '2093-09-09 04:00:00+00');
select pg_temp.stamp('2093-09-16 06:59:00+00');
select is(public.lineup_lock_due_reason('2093-09-16 06:59:59.999999+00'), null,
  'A20 one microsecond before week 2''s ceiling (2093-09-16 07:00Z, no end recorded): not due');
select is(public.lineup_lock_due_reason('2093-09-16 07:00:00+00'), 'week_release',
  'A21 due AT the ceiling — a week with no recorded end still releases on time');

-- ---------------------------------------------------------------------------
-- B. The job body
-- ---------------------------------------------------------------------------
select pg_temp.stamp('2093-09-07 12:00:00+00');

-- A signed-in caller: lineup_lock_tick refuses one (42501), which makes the
-- tick's being reached visible.
select set_config('request.jwt.claims', '{"sub": "99176000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.cron_lineup_lock('2093-09-07 12:01:00+00'),
  '{"ran": false, "reason": null, "at": "2093-09-07T12:01:00+00:00"}'::jsonb,
  'B1 not due ⇒ {ran: false}, and the tick was NOT reached (it would have refused this caller)');
select throws_like($$ select public.cron_lineup_lock('2093-09-07 12:15:00+00') $$,
  'lineup_lock_tick: a job RPC is run by pg_cron or the service role%',
  'B2 due ⇒ the tick IS reached (its own refusal of a signed-in caller surfaces)');
select is((select updated_at from system_flags where key = 'lineup_lock_sweep'), '2093-09-07 12:00:00+00'::timestamptz,
  'B3 a tick that raises leaves no stamp — the next minute tries again');
select set_config('request.jwt.claims', '', true);

create temp table r176 (tag text primary key, r jsonb) on commit drop;
insert into r176 select 'sweep', public.cron_lineup_lock('2093-09-07 12:15:00+00');
select is((select r - 'tick' from r176 where tag = 'sweep'),
  '{"ran": true, "reason": "sweep", "at": "2093-09-07T12:15:00+00:00", "complete": true}'::jsonb,
  'B4 the sweep runs, and served every league');
select is((select (r -> 'tick' ->> 'at')::timestamptz from r176 where tag = 'sweep'), '2093-09-07 12:15:00+00'::timestamptz,
  'B5 …carrying lineup_lock_tick''s own report, run at the injected instant');
select ok((select r -> 'tick' ?& array['leagues', 'pool_updates', 'lineup_updates', 'failures'] from r176 where tag = 'sweep'),
  'B6 …whole (leagues, pool_updates, lineup_updates, failures)');
select is((select updated_at from system_flags where key = 'lineup_lock_sweep'), '2093-09-07 12:15:00+00'::timestamptz,
  'B7 the sweep stamps its instant…');
select is((select value from system_flags where key = 'lineup_lock_sweep'),
  '{"ran_at": "2093-09-07T12:15:00+00:00", "reason": "sweep"}'::jsonb,
  'B8 …and its reason');
select is((select (value ->> 'reason') || ' @ ' || updated_at::text from system_flags where key = 'lineup_lock_ran'),
  'sweep @ 2093-09-07 12:15:00+00',
  'B8a every run records itself (lineup_lock_ran) — pg_cron discards the job body''s return value');
select is(public.cron_lineup_lock('2093-09-07 12:16:00+00'),
  '{"ran": false, "reason": null, "at": "2093-09-07T12:16:00+00:00"}'::jsonb,
  'B9 the next minute does nothing');
select is((select updated_at from system_flags where key = 'lineup_lock_sweep'), '2093-09-07 12:15:00+00'::timestamptz,
  'B10 …and writes nothing');

-- A game window: the tick runs every minute and the sweep stamp is left alone.
insert into nfl_games (id, season, week, home_team, away_team, kickoff_at, status) values
  ('q176-g2', 2093, 1, 'KC', 'BAL', '2093-09-07 13:00:00+00', 'scheduled');
insert into r176 select 'window', public.cron_lineup_lock('2093-09-07 12:50:00+00');
select is((select r - 'tick' from r176 where tag = 'window'),
  '{"ran": true, "reason": "game_window", "at": "2093-09-07T12:50:00+00:00", "complete": true}'::jsonb,
  'B11 inside a game window the tick runs (here the 15-minute sweep was also due — the window names the reason)');
select is((select updated_at from system_flags where key = 'lineup_lock_sweep'), '2093-09-07 12:15:00+00'::timestamptz,
  'B12 a game-window run does not write the sweep stamp');
select is((select (value ->> 'reason') || ' @ ' || updated_at::text from system_flags where key = 'lineup_lock_ran'),
  'game_window @ 2093-09-07 12:50:00+00',
  'B12a …but records that it ran');
update nfl_games set status = 'final' where id = 'q176-g2';
insert into r176 select 'after', public.cron_lineup_lock('2093-09-07 16:30:00+00');
select is((select r ->> 'reason' from r176 where tag = 'after'), 'sweep',
  'B13 the first minute after the window closes sweeps at once…');
select is((select updated_at from system_flags where key = 'lineup_lock_sweep'), '2093-09-07 16:30:00+00'::timestamptz,
  'B14 …and stamps');

-- A release run times the sweep too.
insert into r176 select 'release', public.cron_lineup_lock('2093-09-16 07:00:00+00');
select is((select r ->> 'reason' from r176 where tag = 'release'), 'week_release',
  'B15 at a week''s release the job runs for that reason (the 15-minute sweep was also due — the release names it)');
select is((select value from system_flags where key = 'lineup_lock_sweep'),
  '{"ran_at": "2093-09-16T07:00:00+00:00", "reason": "week_release"}'::jsonb,
  'B16 …and a release run stamps the sweep');

-- ---------------------------------------------------------------------------
-- C. The catalog
-- ---------------------------------------------------------------------------
select is((select schedule || ' | ' || command from cron.job where jobname = 'lineup-lock'),
  '* * * * * | SELECT public.cron_lineup_lock()',
  'C1 cron: lineup-lock looks at the clock every minute through the job body, no arguments (D291)');
select is((select count(*)::int from cron.job where jobname = 'lineup-lock'), 1,
  'C2 exactly one lineup-lock row (§22.3)');
select ok(
  (select bool_and(not p.prosecdef and array_to_string(p.proconfig, ',') = 'search_path=""')
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('cron_lineup_lock', 'lineup_lock_due_reason')),
  'C3 both new functions are SECURITY INVOKER with search_path=''''');
select ok(
  not has_function_privilege('anon', 'public.cron_lineup_lock(timestamptz)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.cron_lineup_lock(timestamptz)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.cron_lineup_lock(timestamptz)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.lineup_lock_due_reason(timestamptz)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.lineup_lock_due_reason(timestamptz)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.lineup_lock_due_reason(timestamptz)', 'EXECUTE'),
  'C4 no API role can call the job body or its reason');
select ok(
  has_function_privilege('service_role', 'public.lineup_lock_tick(timestamptz,uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.lineup_lock_tick(timestamptz,uuid)', 'EXECUTE'),
  'C5 lineup_lock_tick keeps its own door: the service role (harness, run-now) yes, a signed-in user no');

select * from finish();
rollback;
