-- ============================================================================
-- pgTAP 177 — migration 228: the losers bracket (spec v2.16.123 §11.5;
-- PROGRESS D854; F212). The REAL jobs at literal instants on the 2026
-- calendar 066 uses (week w opens Wed 04:00Z, rolls over Tue 04:00Z, its
-- corrections close Thu 10:00Z), each scoped to the league it drives.
--
-- Every league's regular season is weeks 3–6. Team i of n plays team n+1−i
-- each week and scores 200 − 10·i, so the final table is simply 1, 2, … n —
-- except A's teams 6 and 7, whose last game a correction flips (C below).
--   A  12 teams, 6 make the playoffs, 1-week rounds (weeks 7–9), reseeded:
--      the full run — byes, a correction across the playoff line, a tie, a
--      winner — beside a title bracket that never notices.
--   B  10 teams, 4 make it: six are out but two playoff weeks fit only four.
--   C  8 teams, 4 make it, 2-week rounds (7–8, 9–10), a FIXED bracket.
--   D  A's shape with the setting OFF; switched on after week 7 is over
--      (Chris's own league, 2026-12-21).
--   E  8 teams, 6 make it, two are out: one game, and it is over a round
--      before the playoffs are. F: 6 of 7 make it — one team is out, no
--      bracket. G: playoff_teams 0 — nobody is out.
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(69);

-- ---------------------------------------------------------------------------
-- A. Form
-- ---------------------------------------------------------------------------
select is(
  (select string_agg(format('%s:%s:%s:%s:%s:%s', p.proname, p.prosecdef, p.provolatile, array_to_string(p.proconfig, ','),
                            has_function_privilege('anon', p.oid, 'EXECUTE'), has_function_privilege('authenticated', p.oid, 'EXECUTE')), ' ' order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and (p.proname like 'losers\_bracket%' or p.proname = 'bracket_round_games_internal')),
  'bracket_round_games_internal:f:s:search_path="":f:f losers_bracket_state_internal:f:s:search_path="":f:f losers_bracket_sync_internal:f:v:search_path="":f:f losers_bracket_sync_report_internal:f:v:search_path="":f:f',
  'A1 four plain helpers, search_path '''', executable by no API role');
select is(
  (select string_agg(p.proname || '=' || (length(p.prosrc) - length(replace(p.prosrc, '-- 228 / F212', ''))) / length('-- 228 / F212'), ' ' order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc like '%-- 228 / F212%'),
  'finalize_matchups=5 league_playoff_bracket=1 league_week_advance=5 score_bracket_resync=1',
  'A2 exactly the four callers carry 228 lines');
select is(
  (select string_agg(p.proname, ' ' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc ~ 'INSERT INTO public\.matchups' and p.prosrc ~ '''consolation'''),
  'losers_bracket_sync_internal', 'A3 one writer of consolation rows');

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('17700000-0000-4000-8000-00000000000' || i)::uuid, 'authenticated', 'authenticated',
       'pgtap-lb' || i || '@fieldscout.local', 'x', now(), '{"provider": "email", "providers": ["email"]}', json_build_object('username', 'lb_user' || i)::jsonb, now(), now()
from generate_series(1, 2) i;

delete from nfl_games where season = 2026;
update nfl_weeks set first_kickoff_at = null, last_game_ends_at = null where season = 2026;
update nfl_weeks w
set starts_at = '2026-09-23 04:00:00+00'::timestamptz + (w.week - 3) * interval '7 days',
    last_game_ends_at = '2026-09-29 04:00:00+00'::timestamptz + (w.week - 3) * interval '7 days',
    correction_window_ends_at = '2026-10-01 10:00:00+00'::timestamptz + (w.week - 3) * interval '7 days'
where w.season = 2026 and w.week between 3 and 10;
insert into nfl_games (id, season, week, home_team, away_team, kickoff_at, status)
select 'lb-w' || w, 2026, w, 'BUF', 'KC', (select starts_at + interval '2 days' from nfl_weeks where season = 2026 and week = w), 'final' from generate_series(3, 10) w;

create function pg_temp.lg(p text) returns uuid language sql immutable as $$ select ('17700000-0000-4000-9000-0000000000' || lpad(to_hex(ascii(p)), 2, '0'))::uuid $$;
create function pg_temp.tm(p text, i int) returns uuid language sql immutable as $$ select ('17700000-0000-4000-a000-00000000' || lpad(to_hex(ascii(p)), 2, '0') || lpad(i::text, 2, '0'))::uuid $$;

create function pg_temp.mk(p text, n int, pt int, settings jsonb, weeks int) returns void language plpgsql as $$
begin
  insert into leagues (id, owner_id, name, season, status, team_count, regular_season_weeks, playoff_teams, playoff_start_week,
                       scoring_system_id, scoring_rules_snapshot, lineup_lock, settings, roster_settings)
  select pg_temp.lg(p), '17700000-0000-4000-8000-000000000001', 'pgtap-lb-' || p, 2026, 'in_season', case when n < 8 then 8 else n end, 4, pt, 5, s.id, s.rules, 'per_player_kickoff',
         '{"schedule_mode": "h2h", "median_game": false, "second_opponent": false, "schedule_seed": 1, "playoff_weeks_per_round": 1, "playoff_reseed": true}'::jsonb || settings,
         '{"starting_slots": [{"key": "qb", "label": "QB", "eligible": ["QB"], "count": 1}], "bench": 3, "ir_slots": [], "swap_spots": 0}'
  from scoring_systems s where s.is_template and s.name = 'ESPN Standard';
  insert into teams (id, owner_id, name, league_id) select pg_temp.tm(p, i), '17700000-0000-4000-8000-000000000001', p || i, pg_temp.lg(p) from generate_series(1, n) i;
  insert into league_members (league_id, user_id, team_id, role) values (pg_temp.lg(p), '17700000-0000-4000-8000-000000000001', pg_temp.tm(p, 1), 'commissioner');
  insert into league_weeks (league_id, season, week) select pg_temp.lg(p), 2026, g from generate_series(3, 6 + weeks) g;
  insert into matchups (league_id, season, week, round_type, home_team_id, away_team_id, home_score, away_score, status)
  select pg_temp.lg(p), 2026, w, 'regular', pg_temp.tm(p, i), case when n + 1 - i <> i then pg_temp.tm(p, n + 1 - i) end, 200 - 10 * i,
         case when n + 1 - i <> i then 200 - 10 * (n + 1 - i) end, 'live'
  from generate_series(3, 6) w, generate_series(1, (n + 1) / 2) i;
  update league_weeks set status = 'live' where league_id = pg_temp.lg(p) and week between 3 and 6;
  update league_weeks set status = 'correction_window' where league_id = pg_temp.lg(p) and week between 3 and 5;
end $$;

-- The two jobs, in the order the hour runs them, and what they reported about this league's brackets.
create function pg_temp.run(p text, t timestamptz) returns void language plpgsql as $$
declare a jsonb; f jsonb;
begin
  a := public.league_week_advance(t, pg_temp.lg(p));
  f := public.finalize_matchups(t, pg_temp.lg(p));
  perform set_config('pgtap.a', a::text, true), set_config('pgtap.f', f::text, true);
end $$;
-- `title built 1 · losers built 1`, or what stopped it.
create function pg_temp.said(k text) returns text language sql as $$
  select coalesce(string_agg(coalesce(x ->> 'bracket', 'title') || ' ' || coalesce(x ->> 'action', x ->> 'reason', x ->> 'error') || coalesce(' ' || (x ->> 'round'), ''), ' · ' order by l.o, e.o), '')
  from unnest(array['brackets', 'bracket_blocked', 'bracket_waiting', 'bracket_failures']) with ordinality l(n, o),
       jsonb_array_elements(current_setting('pgtap.' || k)::jsonb -> l.n) with ordinality e(x, o)
$$;
-- One week's games of a round type, best seed first: `7vbye,9v12`.
create function pg_temp.g(p text, w int, rt text default 'consolation') returns text language sql as $$
  select coalesce(string_agg(m.home_seed || 'v' || coalesce(m.away_seed::text, 'bye'), ',' order by m.home_seed), '')
  from matchups m where m.league_id = pg_temp.lg(p) and m.week = w and m.round_type = rt
$$;
-- Team i's score in one game.
create function pg_temp.sc(p text, w int, rt text, i int, s numeric) returns void language plpgsql as $$
begin
  update matchups set home_score = s where league_id = pg_temp.lg(p) and week = w and round_type = rt and home_team_id = pg_temp.tm(p, i);
  if not found then
    update matchups set away_score = s where league_id = pg_temp.lg(p) and week = w and round_type = rt and away_team_id = pg_temp.tm(p, i);
    if not found then raise exception 'fixture: % team % has no % game in week %', p, i, rt, w; end if;
  end if;
end $$;
-- Everybody else's score for the week: better seed, more points.
create function pg_temp.rest(p text, w int) returns void language sql as $$
  update matchups set home_score = coalesce(home_score, 150 - home_seed), away_score = case when away_team_id is not null then coalesce(away_score, 150 - away_seed) end
  where league_id = pg_temp.lg(p) and week = w and round_type <> 'regular'
$$;
create function pg_temp.st(p text) returns jsonb language sql as $$ select public.losers_bracket_state_internal(pg_temp.lg(p), public.playoff_bracket_state_internal(pg_temp.lg(p))) $$;
create function pg_temp.regular(p text) returns text language sql as $$
  select md5(string_agg(to_jsonb(r)::text, '|' order by r.week, r.team_id)) from team_week_results r where r.league_id = pg_temp.lg(p) and r.week <= 6
$$;

select pg_temp.mk('A', 12, 6, '{"consolation_bracket": true}', 3);
select pg_temp.mk('B', 10, 4, '{}', 2);                                                     -- no key at all: on
select pg_temp.mk('C', 8, 4, '{"consolation_bracket": true, "playoff_weeks_per_round": 2, "playoff_reseed": false}', 4);
select pg_temp.mk('D', 12, 6, '{"consolation_bracket": false}', 3);
select pg_temp.mk('E', 8, 6, '{"consolation_bracket": true}', 3);
select pg_temp.mk('F', 7, 6, '{"consolation_bracket": true}', 3);
select pg_temp.mk('G', 8, 0, '{"consolation_bracket": true}', 0);
-- A: 7 beat 6 in week 5 with a big score; week 6 stands 6 by 140 to 130 until the correction makes 7 the winner.
update matchups set away_score = 170 where league_id = pg_temp.lg('A') and week = 5 and home_team_id = pg_temp.tm('A', 6);

-- ---------------------------------------------------------------------------
-- B. Before the playoffs: the projected losers bracket; nothing written
-- ---------------------------------------------------------------------------
select is((select string_agg((x -> 'home' ->> 'seed') || 'v' || coalesce(x -> 'away' ->> 'seed', 'bye'), ',' order by o)
           from jsonb_array_elements(pg_temp.st('A') -> 'projected_round_1') with ordinality e(x, o)),
  '7vbye,8vbye,9v12,10v11', 'B1 A mid-season: the losers bracket if the season ended today — the two best finishers rest');
select is(pg_temp.st('D') ->> 'enabled', 'false', 'B2 switched off: said, and nothing projected');
select is(pg_temp.st('G'), null, 'B3 a league with no playoffs has no losers bracket');
select is(pg_temp.st('F') ->> 'reason', 'too_few_teams', 'B4 one team out is no bracket');
select pg_temp.run('A', '2026-10-20 03:59:59+00');
select is(pg_temp.said('a') || pg_temp.g('A', 7), '', 'B5 a second before the last regular-season game ends, nothing is written');

-- ---------------------------------------------------------------------------
-- C. A: the full run
-- ---------------------------------------------------------------------------
select pg_temp.run('A', '2026-10-20 04:00:00+00');
select is(pg_temp.said('a'), 'title built 1 · losers built 1', 'C1 the rollover builds both brackets in one run');
select is(pg_temp.g('A', 7, 'playoff') || ' | ' || pg_temp.g('A', 7), '1vbye,2vbye,3v6,4v5 | 7vbye,8vbye,9v12,10v11', 'C2 the six that made it, and the six that did not');
select is((select count(*)::int || ':' || count(distinct t)::int from matchups m, unnest(array[m.home_team_id, m.away_team_id]) t where m.league_id = pg_temp.lg('A') and m.week = 7 and t is not null), '12:12',
  'C3 every team is in week 7 exactly once');
select is((select string_agg(distinct status || ':' || coalesce(home_score::text, '-'), ',') from matchups where league_id = pg_temp.lg('A') and week = 7), 'scheduled:-', 'C4 rows wait for the week, unscored');
select pg_temp.run('A', '2026-10-20 05:00:00+00');
select is(pg_temp.said('a'), '', 'C5 the next hour changes nothing');
select pg_temp.run('A', '2026-10-21 04:00:00+00');
select is((select string_agg(distinct status, ',') from matchups where league_id = pg_temp.lg('A') and week = 7), 'live', 'C6 the week opens for the losers games too');
-- The correction, across the playoff line.
update matchups set away_score = 141 where league_id = pg_temp.lg('A') and week = 6 and home_team_id = pg_temp.tm('A', 6);
select set_config('pgtap.f', public.finalize_matchups('2026-10-22 10:00:00+00', pg_temp.lg('A'))::text, true);
select is(pg_temp.said('f'), 'title rebuilt 1 · losers rebuilt 1', 'C7 a correction puts team 7 into the playoffs and team 6 out: both brackets are re-paired');
select is((select string_agg(m.round_type || m.week || ' ' || case when m.home_team_id = pg_temp.tm('A', 6) then '6' else '7' end, ', ' order by m.round_type)
           from matchups m where m.league_id = pg_temp.lg('A') and m.week = 7 and (pg_temp.tm('A', 6) in (m.home_team_id, m.away_team_id) or pg_temp.tm('A', 7) in (m.home_team_id, m.away_team_id))),
  'consolation7 6, playoff7 7', 'C8 …team 6 now has the losers bye, team 7 the last playoff place, neither in both');
select set_config('pgtap.reg', pg_temp.regular('A'), true);
select set_config('pgtap.table', public.league_standings_internal(pg_temp.lg('A'), false)::text, true);
-- Week 7: 9 beats 12, 11 upsets 10.
select pg_temp.sc('A', 7, 'consolation', 11, 180);
select pg_temp.rest('A', 7);
select pg_temp.run('A', '2026-10-27 04:00:00+00');
select is(pg_temp.said('a'), 'title built 2 · losers built 2', 'C9 round 2 of both at the next rollover');
select is(pg_temp.g('A', 8), '7v11,8v9', 'C10 winners advance; the best seed left meets the worst (reseeded)');
select is((select count(*)::int from matchups m where m.league_id = pg_temp.lg('A') and m.week = 8 and m.round_type = 'consolation'
             and (pg_temp.tm('A', 10) in (m.home_team_id, m.away_team_id) or pg_temp.tm('A', 12) in (m.home_team_id, m.away_team_id))), 0, 'C11 the two that lost are out');
select is((select count(*)::int from matchups m join matchups t on t.league_id = m.league_id and t.round_type = 'playoff' and t.week = 7 and (t.home_team_id in (m.home_team_id, m.away_team_id) or t.away_team_id in (m.home_team_id, m.away_team_id))
           where m.league_id = pg_temp.lg('A') and m.round_type = 'consolation'), 0, 'C12 no team knocked out of the playoffs drops in');
select pg_temp.run('A', '2026-10-28 04:00:00+00');
select pg_temp.run('A', '2026-10-29 10:00:00+00');
select is(pg_temp.said('a') || pg_temp.said('f') || (select status from league_weeks where league_id = pg_temp.lg('A') and week = 7), 'final', 'C13 week 7 closes with both brackets standing');
-- Week 8: 7-seed (team 6) ties 11 → the higher seed goes on; 9 beats 8.
select pg_temp.sc('A', 8, 'consolation', 6, 120), pg_temp.sc('A', 8, 'consolation', 11, 120), pg_temp.sc('A', 8, 'consolation', 9, 175);
select pg_temp.rest('A', 8);
select pg_temp.run('A', '2026-11-03 04:00:00+00');
select is(pg_temp.g('A', 9), '7v9', 'C14 a tie goes to the higher seed; the final is set');
select is(pg_temp.st('A') -> 'round_list' -> 1 -> 'games' -> 0 ->> 'decided_by', 'higher_seed', 'C15 …and says so');
select pg_temp.run('A', '2026-11-04 04:00:00+00');
select pg_temp.run('A', '2026-11-05 10:00:00+00');
select is((select result from matchups where league_id = pg_temp.lg('A') and week = 8 and round_type = 'consolation' and home_seed = 7), 'tie', 'C16 the week''s own row still reads as the tie it was');
select pg_temp.sc('A', 9, 'consolation', 9, 160);
select pg_temp.rest('A', 9);
select pg_temp.run('A', '2026-11-10 04:00:00+00');
select is(pg_temp.st('A') ->> 'winner_team_id', null, 'C17 no winner before the scores are final');
select pg_temp.run('A', '2026-11-12 10:00:00+00');
select is(pg_temp.said('f'), 'title complete', 'C18 the season ends on the title game');
select is((pg_temp.st('A') ->> 'winner_team_id')::uuid, pg_temp.tm('A', 9), 'C19 team 9 won the losers bracket');
select is((select status || ':' || right(champion_team_id::text, 2) from leagues where id = pg_temp.lg('A')), 'complete:01', 'C20 …and the champion is the champion');
select is(pg_temp.regular('A'), current_setting('pgtap.reg'), 'C21 not one regular-season result moved');
select is(public.league_standings_internal(pg_temp.lg('A'), false)::text, current_setting('pgtap.table'), 'C22 nor the final standings');
-- The two readings of a round agree on the same rows (134's and 228's).
select is((select jsonb_agg(public.bracket_round_games_internal(pg_temp.lg('A'), 2026, 6 + r, 6 + r, 'playoff') -> 'games' order by r) from generate_series(1, 3) r),
  (select jsonb_agg(x -> 'games' order by o) from jsonb_array_elements(public.playoff_bracket_state_internal(pg_temp.lg('A')) -> 'round_list') with ordinality e(x, o)),
  'C23 228 reads a round exactly as the title bracket''s own reader does (games)');
select is((select jsonb_agg(public.bracket_round_games_internal(pg_temp.lg('A'), 2026, 6 + r, 6 + r, 'playoff') -> 'survivors' order by r) from generate_series(1, 3) r),
  (select jsonb_agg(x -> 'survivors' order by o) from jsonb_array_elements(public.playoff_bracket_state_internal(pg_temp.lg('A')) -> 'round_list') with ordinality e(x, o)),
  'C24 …and its survivors');

-- ---------------------------------------------------------------------------
-- D. B: more teams out than the weeks can hold
-- ---------------------------------------------------------------------------
select pg_temp.run('B', '2026-10-20 04:00:00+00');
select is(pg_temp.g('B', 7), '5v8,6v7', 'D1 four play the two weeks there are (the setting''s missing key reads as on)');
select is((select string_agg(right(x #>> '{}', 2), ',' order by o) from jsonb_array_elements(pg_temp.st('B') -> 'left_out') with ordinality e(x, o)), '09,10', 'D2 the two lowest finishers are named as having no game');
select is(pg_temp.st('B') ->> 'eliminated_teams', '6', 'D3 six missed the playoffs');

-- ---------------------------------------------------------------------------
-- E. C: two-week rounds, a fixed bracket
-- ---------------------------------------------------------------------------
select pg_temp.run('C', '2026-10-20 04:00:00+00');
select is(pg_temp.g('C', 7) || ' | ' || pg_temp.g('C', 8), '5v8,6v7 | 5v8,6v7', 'E1 one pairing over both weeks');
select pg_temp.run('C', '2026-10-21 04:00:00+00');
select pg_temp.sc('C', 7, 'consolation', 5, 100), pg_temp.sc('C', 7, 'consolation', 8, 90);
select pg_temp.rest('C', 7);
select pg_temp.run('C', '2026-10-27 04:00:00+00');
select is(pg_temp.g('C', 9), '', 'E2 nothing advances after one week of two');
select pg_temp.run('C', '2026-10-28 04:00:00+00');
select pg_temp.run('C', '2026-10-29 10:00:00+00');
select pg_temp.sc('C', 8, 'consolation', 5, 100), pg_temp.sc('C', 8, 'consolation', 8, 120);
select pg_temp.rest('C', 8);
select pg_temp.run('C', '2026-11-03 04:00:00+00');
select is(pg_temp.g('C', 9) || ' | ' || pg_temp.g('C', 10), '8v6 | 8v6', 'E3 the two weeks are added up: 8 (210) puts out 5 (200) and takes 5''s line in the fixed bracket');

-- ---------------------------------------------------------------------------
-- F. D: off, then switched on part-way through the playoffs
-- ---------------------------------------------------------------------------
select pg_temp.run('D', '2026-10-20 04:00:00+00');
select is(pg_temp.said('a') || ' / ' || pg_temp.g('D', 7), 'title built 1 / ', 'F1 off: the playoffs alone');
select pg_temp.run('D', '2026-10-21 04:00:00+00');
select pg_temp.rest('D', 7);
select pg_temp.run('D', '2026-10-27 04:00:00+00');
select is(pg_temp.said('a'), 'title built 2', 'F2 still off');
update leagues set settings = jsonb_set(settings, '{consolation_bracket}', 'true') where id = pg_temp.lg('D');
select pg_temp.run('D', '2026-10-27 05:00:00+00');
select is(pg_temp.said('a'), 'losers built 1', 'F3 switched on: its first round goes into the next playoff week');
select is(pg_temp.g('D', 7) || ' | ' || pg_temp.g('D', 8), ' | 7v10,8v9', 'F4 the played week is left alone; the best four play the two weeks left');
select is((select string_agg(right(x #>> '{}', 2), ',' order by o) from jsonb_array_elements(pg_temp.st('D') -> 'left_out') with ordinality e(x, o)), '11,12', 'F5 11th and 12th have no game');
select pg_temp.run('D', '2026-10-28 04:00:00+00');
select pg_temp.run('D', '2026-10-29 10:00:00+00');
select pg_temp.rest('D', 8);
select pg_temp.run('D', '2026-11-03 04:00:00+00');
select is(pg_temp.g('D', 9), '7v8', 'F6 …and its final is championship week');

-- ---------------------------------------------------------------------------
-- G. E / F / G: two out, one out, none out
-- ---------------------------------------------------------------------------
select pg_temp.run('E', '2026-10-20 04:00:00+00');
select is(pg_temp.g('E', 7), '7v8', 'G1 two teams out: one game');
select pg_temp.run('E', '2026-10-21 04:00:00+00');
select pg_temp.rest('E', 7);
select pg_temp.run('E', '2026-10-27 04:00:00+00');
select is(pg_temp.said('a') || ' / ' || pg_temp.g('E', 8), 'title built 2 / ', 'G2 …and it ends before the playoffs do');
select pg_temp.run('E', '2026-10-29 10:00:00+00');
select is((pg_temp.st('E') ->> 'winner_team_id')::uuid, pg_temp.tm('E', 7), 'G3 …won by the 7th-place team');
select pg_temp.run('F', '2026-10-20 04:00:00+00');
select is(pg_temp.said('a') || ' / ' || pg_temp.g('F', 7), 'title built 1 / ', 'G4 one team out: no game');
select pg_temp.run('G', '2026-10-20 04:00:00+00');
select is(pg_temp.said('a'), '', 'G5 no playoffs: nothing, and no failure');

-- ---------------------------------------------------------------------------
-- H. A losers-bracket problem is reported and holds up nobody else
-- ---------------------------------------------------------------------------
select pg_temp.run('B', '2026-10-21 04:00:00+00');
select pg_temp.rest('B', 7);
savepoint clean;
-- H1–H3: the writer itself broken.
create or replace function public.losers_bracket_state_internal(p_league_id uuid, p_title jsonb) returns jsonb language plpgsql stable set search_path = '' as $$ begin raise exception 'broken on purpose'; end $$;
select pg_temp.run('B', '2026-10-27 04:00:00+00');
select is(pg_temp.said('a'), 'title built 2 · losers broken on purpose', 'H1 the title bracket goes on; the failure is in the job''s report');
select is(pg_temp.g('B', 8, 'playoff'), '1v2', 'H2 …with its rows written');
select is(current_setting('pgtap.a')::jsonb -> 'failures', '[]'::jsonb, 'H3 …and the week itself did not fail');
rollback to savepoint clean;
-- H4: a score still missing — the next round waits for it, by name.
update matchups set home_score = null where league_id = pg_temp.lg('B') and week = 7 and round_type = 'consolation' and home_seed = 5;
select pg_temp.run('B', '2026-10-27 04:00:00+00');
select is(pg_temp.g('B', 8), '', 'H4 no round is paired from a score that is not in');
select ok(pg_temp.said('a') like '%bracket_waiting%', 'H5 …and the wait is reported');
select is(pg_temp.g('B', 8, 'playoff'), '', 'H5a …the title''s next round waits for it too: a losers game is a game of the week (R1862)');
rollback to savepoint clean;
-- H5b: the same wait when the title bracket is already past it.
select pg_temp.run('B', '2026-10-27 04:00:00+00');
delete from matchups where league_id = pg_temp.lg('B') and week = 8 and round_type = 'consolation';
update matchups set home_score = null where league_id = pg_temp.lg('B') and week = 7 and round_type = 'consolation' and home_seed = 5;
select is(public.losers_bracket_sync_internal(pg_temp.lg('B'), '2026-10-27 05:00:00+00') ->> 'reason', 'bracket_waiting', 'H5b …by the losers bracket''s own check too');
rollback to savepoint clean;
-- H5c: a title round a commissioner must unblock — the losers round of that week waits, so the week never looks built without its playoff games.
insert into matchups (league_id, season, week, round_type, home_team_id, away_team_id, status) values (pg_temp.lg('B'), 2026, 8, 'playoff', pg_temp.tm('B', 1), pg_temp.tm('B', 2), 'scheduled');
select pg_temp.run('B', '2026-10-27 04:00:00+00');
select is(pg_temp.said('a'), 'title bracket_foreign_rows 2', 'H5c the title bracket is blocked');
select is(pg_temp.g('B', 8), '', 'H5d …and the losers round of the same week is not written ahead of it');
rollback to savepoint clean;
-- H6: a round already scored is not re-paired by a later change to the table.
update matchups set home_score = 1 where league_id = pg_temp.lg('B') and week = 6 and round_type = 'regular' and home_team_id = pg_temp.tm('B', 5);
update matchups set away_score = 199 where league_id = pg_temp.lg('B') and week in (5, 6) and round_type = 'regular' and away_team_id = pg_temp.tm('B', 7);
select set_config('pgtap.games', pg_temp.g('B', 7), true);
select pg_temp.run('B', '2026-10-22 10:00:00+00');
select is(pg_temp.g('B', 7), current_setting('pgtap.games'), 'H6 a played losers round stands');
select is((select count(*)::int from jsonb_array_elements_text(pg_temp.st('B') -> 'left_out') x join matchups m on x::uuid in (m.home_team_id, m.away_team_id)
           where m.league_id = pg_temp.lg('B') and m.week = 7 and m.round_type = 'consolation'), 0, 'H6a …and nobody in it is listed as having no game (R1864)');
select ok(pg_temp.said('f') like '%losers rebuild_refused_round_played 1%', 'H7 …and the refusal is reported by name');
rollback to savepoint clean;
-- H8: an open round holding a team the title bracket has taken in is re-paired even when scored.
delete from matchups where league_id = pg_temp.lg('B') and week = 7 and round_type = 'playoff';
insert into matchups (league_id, season, week, round_type, home_team_id, away_team_id, home_seed, away_seed, status)
values (pg_temp.lg('B'), 2026, 7, 'playoff', pg_temp.tm('B', 1), pg_temp.tm('B', 5), 1, 4, 'live'), (pg_temp.lg('B'), 2026, 7, 'playoff', pg_temp.tm('B', 2), pg_temp.tm('B', 3), 2, 3, 'live');
select is(public.losers_bracket_sync_internal(pg_temp.lg('B'), '2026-10-21 05:00:00+00') ->> 'action', 'rebuilt', 'H8 no team is left in both brackets');
select is((select count(*)::int from matchups where league_id = pg_temp.lg('B') and week = 7 and round_type = 'consolation' and pg_temp.tm('B', 5) in (home_team_id, away_team_id)), 0, 'H9 …the team is in the playoffs only');
rollback to savepoint clean;
-- H9b: a commissioner's score fix on a losers game, and the next round follows it.
select pg_temp.run('B', '2026-10-27 04:00:00+00');
select set_config('pgtap.before', pg_temp.g('B', 8), true);
select set_config('request.jwt.claims', '{"sub": "17700000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok(format('select public.commish_matchup_override_internal(p_league_id => %L, p_matchup_id => %L, p_home => 1, p_away => 300, p_winner => null, p_action_id => %L, p_at => %L, p_reason => %L, p_verb => %L)',
  pg_temp.lg('B'), (select id from matchups where league_id = pg_temp.lg('B') and week = 7 and round_type = 'consolation' and home_seed = 5), '17700000-0000-4000-b000-000000000001', '2026-10-27 05:00:00+00', 'pgtap', 'commish_edit_score'),
  'H9b a commissioner can fix a losers game''s score');
select set_config('request.jwt.claims', '', true);
select pg_temp.run('B', '2026-10-27 06:00:00+00');
select is(current_setting('pgtap.before') || ' → ' || pg_temp.g('B', 8), '5v6 → 6v8', 'H9c …and the unplayed final is re-paired from it');
rollback to savepoint clean;
-- H10: a losers row nobody seeded is named and never touched.
insert into matchups (league_id, season, week, round_type, home_team_id, away_team_id, status) values (pg_temp.lg('B'), 2026, 8, 'consolation', pg_temp.tm('B', 9), pg_temp.tm('B', 10), 'scheduled');
select is(public.losers_bracket_sync_internal(pg_temp.lg('B'), '2026-10-27 05:00:00+00') ->> 'reason', 'bracket_foreign_rows', 'H10 a row without seeds is reported, not built over');
rollback to savepoint clean;

-- ---------------------------------------------------------------------------
-- I. Who may read it, and the setting
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "17700000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.league_playoff_bracket(pg_temp.lg('A')) -> 'losers_bracket' ->> 'winner_team_id', pg_temp.tm('A', 9)::text, 'I1 a member reads it inside the bracket document');
select set_config('request.jwt.claims', '{"sub": "17700000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok(format('select public.league_playoff_bracket(%L)', pg_temp.lg('A')), '42501', null, 'I2 a non-member is refused');
select set_config('request.jwt.claims', '', true);
select is(public.commish_setting_policy('consolation_bracket') ->> 'class', 'bracket', 'I3 the switch still closes when the playoffs start');

select * from finish();
rollback;
