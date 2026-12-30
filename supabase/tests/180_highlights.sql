-- ============================================================================
-- pgTAP 180 — migration 232: the Highlights index.
--   A. What each CHECK, key and unique index refuses.
--   B. Which clips a reader sees, at the edges of the rule.
--   C. Every client role × every table: reads the visible rows, writes nothing.
--   D. service_role, the ingest, can write all five.
--   E. The Tuesday ping.
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(111);

-- Rows from a local ingest would change the counts below.
delete from videos;
delete from video_sources;
delete from highlight_waiver_adds;

insert into players (id, full_name, position, team) values
  ('hl178-a', 'HL178 Alpha', 'WR', 'DEN'), ('hl178-b', 'HL178 Bravo', 'QB', 'DEN');
insert into nfl_games (id, season, week, home_team, away_team, kickoff_at)
values ('hl178-game', 2026, 15, 'DEN', 'KC', '2026-12-20T18:00:00Z');

insert into video_sources (key, youtube_channel_id, uploads_playlist_id, kind, nfl_team, label, is_active) values
  ('nfl',      'UC' || repeat('n', 22), 'UU' || repeat('n', 22), 'nfl',  null,  'NFL', true),
  ('team-den', 'UC' || repeat('d', 22), 'UU' || repeat('d', 22), 'team', 'DEN', 'Denver Broncos', true),
  ('team-kc',  'UC' || repeat('k', 22), 'UU' || repeat('k', 22), 'team', 'KC',  'Kansas City Chiefs', false);

-- One clip per visibility case, each tied to a player and a team.
insert into videos (youtube_id, source_key, title, type, thumbnail_url, published_at, season, week, game_id, last_checked_at, removed_at, hidden_at)
select c.id, 'nfl', c.id, 'player_highlights', 'https://i.ytimg.com/vi/x/hqdefault.jpg', '2026-12-22T05:00:00Z', 2026, 15, 'hl178-game',
       now() - c.age, c.removed, c.hidden
from (values
  ('hl178fresh_', interval '0',                 null::timestamptz, null::timestamptz),
  ('hl178edgein', interval '27 days 23 hours',  null,              null),
  ('hl178edgeou', interval '28 days 1 hour',    null,              null),
  ('hl178remove', interval '0',                 now(),             null),
  ('hl178hidden', interval '0',                 null,              now())
) c(id, age, removed, hidden);
insert into video_players (video_id, player_id, focus, confidence, rule)
select youtube_id, 'hl178-a', 'featured', 0.9, 'title_name' from videos;
insert into video_teams (video_id, nfl_team) select youtube_id, 'DEN' from videos;
insert into highlight_waiver_adds values (2026, 15, 'hl178-a', 900, 1, now());

-- ---------------------------------------------------------------------------
-- A. Constraints. try_* insert a good row with one value changed.
-- ---------------------------------------------------------------------------
create function pg_temp.try_source(p jsonb) returns void language sql as $$
  insert into video_sources (key, youtube_channel_id, uploads_playlist_id, kind, nfl_team, label)
  select r.key, r.youtube_channel_id, r.uploads_playlist_id, r.kind, r.nfl_team, r.label
  from jsonb_populate_record(null::video_sources, jsonb_build_object('key', 'team-buf', 'youtube_channel_id', 'UC' || repeat('b', 22),
    'uploads_playlist_id', 'UU' || repeat('b', 22), 'kind', 'team', 'nfl_team', 'BUF', 'label', 'Buffalo Bills') || p) r
$$;
create function pg_temp.try_video(p jsonb) returns void language sql as $$
  insert into videos
  select * from jsonb_populate_record(null::videos, jsonb_build_object('youtube_id', 'hl178try-_A', 'source_key', 'nfl', 'title', 'Try',
    'type', 'top_plays', 'thumbnail_url', 'https://i.ytimg.com/vi/x/hqdefault.jpg', 'is_short', false, 'college', false,
    'published_at', '2026-12-22T05:00:00Z', 'last_checked_at', now()) || p)
$$;

select throws_ok($$ select pg_temp.try_source('{"key": "nfl"}') $$, '23505', null, 'A a source key is used once');
select throws_ok($$ select pg_temp.try_source(jsonb_build_object('youtube_channel_id', 'UC' || repeat('n', 22))) $$, '23505', null, 'A a channel is listed once');
select throws_ok($$ select pg_temp.try_source('{"key": "Team DEN"}') $$, '23514', null, 'A a source key is lower-case with dashes');
select throws_ok($$ select pg_temp.try_source('{"youtube_channel_id": "@broncos"}') $$, '23514', null, 'A a handle is not a channel id');
select throws_ok($$ select pg_temp.try_source(jsonb_build_object('uploads_playlist_id', 'PL' || repeat('b', 22))) $$, '23514', null, 'A only an uploads playlist is accepted');
select throws_ok($$ select pg_temp.try_source('{"kind": "fan"}') $$, '23514', null, 'A an unknown kind is refused');
select throws_ok($$ select pg_temp.try_source('{"nfl_team": null}') $$, '23514', null, 'A a team channel needs its team');
select throws_ok($$ select pg_temp.try_source('{"nfl_team": "OAK"}') $$, '23514', null, 'A … one of the 32');
select throws_ok($$ select pg_temp.try_source('{"kind": "nfl"}') $$, '23514', null, 'A the NFL channel has no team');
select throws_ok($$ select pg_temp.try_source('{"kind": "network"}') $$, '23514', null, 'A NFL Network has no team either');
select lives_ok($$ select pg_temp.try_source(jsonb_build_object('key', 'x-network', 'kind', 'network', 'nfl_team', null,
  'youtube_channel_id', 'UC' || repeat('w', 22))) $$, 'A NFL Network is accepted without one');
select throws_ok($$ select pg_temp.try_source('{"label": ""}') $$, '23514', null, 'A an empty label is refused');
select lives_ok($$ select pg_temp.try_source('{}') $$, 'A the unchanged source row is accepted');

select throws_ok($$ select pg_temp.try_video('{"youtube_id": "hl178fresh_"}') $$, '23505', null, 'A a video is stored once');
select throws_ok($$ select pg_temp.try_video('{"youtube_id": "short"}') $$, '23514', null, 'A a video id has 11 characters');
select throws_ok($$ select pg_temp.try_video('{"youtube_id": "hl178try/<A"}') $$, '23514', null, 'A … and only the characters YouTube uses');
select throws_ok($$ select pg_temp.try_video('{"source_key": "nobody"}') $$, '23503', null, 'A a video needs a known source');
select throws_ok($$ select pg_temp.try_video('{"title": ""}') $$, '23514', null, 'A an empty title is refused');
select throws_ok($$ select pg_temp.try_video(jsonb_build_object('title', repeat('x', 201))) $$, '23514', null, 'A a title over 200 characters is refused');
select throws_ok($$ select pg_temp.try_video('{"type": "press_conference"}') $$, '23514', null, 'A only the three highlight types are stored');
select throws_ok($$ select pg_temp.try_video('{"thumbnail_url": "http://i.ytimg.com/x.jpg"}') $$, '23514', null, 'A a thumbnail is https');
select throws_ok($$ select pg_temp.try_video('{"duration_s": -1}') $$, '23514', null, 'A a negative duration is refused');
select throws_ok($$ select pg_temp.try_video('{"season": 2026, "week": 0}') $$, '23514', null, 'A week 0 is refused');
select throws_ok($$ select pg_temp.try_video('{"season": 2026, "week": 23}') $$, '23514', null, 'A week 23 is refused');
select throws_ok($$ select pg_temp.try_video('{"week": 15}') $$, '23514', null, 'A a week without a season is refused');
select throws_ok($$ select pg_temp.try_video('{"game_id": "no-such-game"}') $$, '23503', null, 'A a game must exist');
select throws_ok($$ select pg_temp.try_video('{"last_checked_at": null}') $$, '23502', null, 'A a video always says when it was last checked');
select lives_ok($$ select pg_temp.try_video('{}') $$, 'A the unchanged video row is accepted (no duration, week or game)');

select throws_ok($$ insert into video_players values ('hl178fresh_', 'hl178-a', 'appears', 1, 'r') $$, '23505', 'duplicate key value violates unique constraint "video_players_pkey"', 'A a player is tied to a video once');
select throws_ok($$ insert into video_players values ('hl178fresh_', 'hl178-b', 'featured', 1, 'r') $$, '23505', 'duplicate key value violates unique constraint "video_players_one_featured_idx"', 'A a second featured player is refused');
select lives_ok($$ insert into video_players values ('hl178try-_A', 'hl178-a', 'appears', 0, 'r'), ('hl178try-_A', 'hl178-b', 'appears', 1, 'r') $$, 'A several players can appear; confidence 0 and 1 are both allowed');
select throws_ok($$ insert into video_players values ('hl178fresh_', 'hl178-b', 'star', 1, 'r') $$, '23514', null, 'A an unknown focus is refused');
select throws_ok($$ insert into video_players values ('hl178fresh_', 'hl178-b', 'appears', 1.01, 'r') $$, '23514', null, 'A confidence above 1 is refused');
select throws_ok($$ insert into video_players values ('hl178fresh_', 'hl178-b', 'appears', -0.01, 'r') $$, '23514', null, 'A confidence below 0 is refused');
select throws_ok($$ insert into video_players values ('hl178fresh_', 'hl178-b', 'appears', 1, '') $$, '23514', null, 'A an empty rule is refused');
select throws_ok($$ insert into video_players values ('hl178fresh_', 'nobody', 'appears', 1, 'r') $$, '23503', null, 'A an unknown player is refused');

select throws_ok($$ insert into video_teams values ('hl178fresh_', 'DEN') $$, '23505', null, 'A a team is tied to a video once');
select throws_ok($$ insert into video_teams values ('hl178fresh_', 'STL') $$, '23514', null, 'A only the 32 teams are accepted');
-- src/lib/nfl-teams.ts, NFL_TEAMS.
select lives_ok($$ insert into video_teams select 'hl178try-_A', t from unnest(string_to_array(
  'BUF MIA NE NYJ BAL CIN CLE PIT HOU IND JAX TEN DEN KC LV LAC DAL NYG PHI WAS CHI DET GB MIN ATL CAR NO TB ARI LAR SF SEA', ' ')) t $$,
  'A … and all 32 are, on a clip');
select lives_ok($$ select pg_temp.try_source(jsonb_build_object('key', 'x-' || lower(t), 'nfl_team', t,
    'youtube_channel_id', 'UC' || rpad(t, 22, 'x'))) from unnest(string_to_array(
  'BUF MIA NE NYJ BAL CIN CLE PIT HOU IND JAX TEN DEN KC LV LAC DAL NYG PHI WAS CHI DET GB MIN ATL CAR NO TB ARI LAR SF SEA', ' ')) t $$,
  'A … and on a channel');

select throws_ok($$ insert into highlight_waiver_adds values (2026, 15, 'hl178-a', 5, 2, now()) $$, '23505', null, 'A a player is listed once a week');
select throws_ok($$ insert into highlight_waiver_adds values (2026, 15, 'hl178-b', 0, 2, now()) $$, '23514', null, 'A nobody is listed with no adds');
select throws_ok($$ insert into highlight_waiver_adds values (2026, 15, 'hl178-b', 5, 0, now()) $$, '23514', null, 'A ranks start at 1');
select throws_ok($$ insert into highlight_waiver_adds values (2026, 23, 'hl178-b', 5, 2, now()) $$, '23514', null, 'A waiver adds are for a real week');
select throws_ok($$ insert into highlight_waiver_adds values (2026, 15, 'nobody', 5, 2, now()) $$, '23503', null, 'A … and a player we hold');
select lives_ok($$ insert into highlight_waiver_adds values (2026, 14, 'hl178-a', 5, 1, now()) $$, 'A the same player can be listed in another week');

-- A deleted clip takes its links along; a deleted game only unties its clips.
delete from videos where youtube_id = 'hl178try-_A';
select is((select count(*)::int from video_players where video_id = 'hl178try-_A') + (select count(*)::int from video_teams where video_id = 'hl178try-_A'), 0,
  'A deleting a clip deletes its player and team links');
delete from nfl_games where id = 'hl178-game';
select is((select count(*) || ' ' || count(game_id) from videos), '5 0', 'A deleting a game keeps its clips, untied');
delete from video_sources where key like 'x-%' or key = 'team-buf';

-- ---------------------------------------------------------------------------
-- B + C. The same checks as anon and as authenticated.
-- ---------------------------------------------------------------------------
create function pg_temp.client_checks(who text) returns setof text language plpgsql as $$
declare
  v_visible constant text := 'hl178edgein hl178fresh_';
begin
  return next is((select string_agg(youtube_id, ' ' order by youtube_id) from videos), v_visible,
    who || ' sees the fresh clip and the one checked 27 d 23 h ago; not 28 d 1 h, removed or hidden');
  return next is((select string_agg(video_id, ' ' order by video_id) from video_players), v_visible, who || ' sees player links of those clips only');
  return next is((select string_agg(video_id, ' ' order by video_id) from video_teams), v_visible, who || ' sees team links of those clips only');
  return next is((select string_agg(key, ' ' order by key) from video_sources), 'nfl team-den', who || ' sees active channels only');
  return next is((select string_agg(week || ':' || adds, ' ' order by week) from highlight_waiver_adds), '14:5 15:900', who || ' sees the waiver adds');

  return next throws_ok($q$ insert into video_sources (key, youtube_channel_id, uploads_playlist_id, kind, label)
    values ('mine', 'UC' || repeat('z', 22), 'UU' || repeat('z', 22), 'nfl', 'Mine') $q$, '42501', null, who || ' INSERT video_sources refused');
  return next throws_ok($q$ insert into videos (youtube_id, source_key, title, type, thumbnail_url, published_at, last_checked_at)
    values ('hl178client', 'nfl', 'x', 'top_plays', 'https://x.test/x.jpg', now(), now()) $q$, '42501', null, who || ' INSERT videos refused');
  return next throws_ok($q$ insert into video_players values ('hl178fresh_', 'hl178-b', 'appears', 1, 'r') $q$, '42501', null, who || ' INSERT video_players refused');
  return next throws_ok($q$ insert into video_teams values ('hl178fresh_', 'KC') $q$, '42501', null, who || ' INSERT video_teams refused');
  return next throws_ok($q$ insert into highlight_waiver_adds values (2026, 15, 'hl178-b', 5, 2, now()) $q$, '42501', null, who || ' INSERT highlight_waiver_adds refused');

  return next results_eq($q$ with w as (update video_sources set label = 'x' returning 1) select count(*)::int from w $q$, array[0], who || ' UPDATE video_sources: 0 rows');
  return next results_eq($q$ with w as (update videos set title = 'x' returning 1) select count(*)::int from w $q$, array[0], who || ' UPDATE videos: 0 rows');
  return next results_eq($q$ with w as (update video_players set confidence = 0 returning 1) select count(*)::int from w $q$, array[0], who || ' UPDATE video_players: 0 rows');
  return next results_eq($q$ with w as (update video_teams set nfl_team = 'KC' returning 1) select count(*)::int from w $q$, array[0], who || ' UPDATE video_teams: 0 rows');
  return next results_eq($q$ with w as (update highlight_waiver_adds set adds = 1 returning 1) select count(*)::int from w $q$, array[0], who || ' UPDATE highlight_waiver_adds: 0 rows');

  return next results_eq($q$ with w as (delete from video_teams returning 1) select count(*)::int from w $q$, array[0], who || ' DELETE video_teams: 0 rows');
  return next results_eq($q$ with w as (delete from video_players returning 1) select count(*)::int from w $q$, array[0], who || ' DELETE video_players: 0 rows');
  return next results_eq($q$ with w as (delete from videos returning 1) select count(*)::int from w $q$, array[0], who || ' DELETE videos: 0 rows');
  return next results_eq($q$ with w as (delete from video_sources returning 1) select count(*)::int from w $q$, array[0], who || ' DELETE video_sources: 0 rows');
  return next results_eq($q$ with w as (delete from highlight_waiver_adds returning 1) select count(*)::int from w $q$, array[0], who || ' DELETE highlight_waiver_adds: 0 rows');

  return next throws_ok('truncate video_sources cascade', '42501', null, who || ' TRUNCATE video_sources refused');
  return next throws_ok('truncate videos cascade', '42501', null, who || ' TRUNCATE videos refused');
  return next throws_ok('truncate video_players', '42501', null, who || ' TRUNCATE video_players refused');
  return next throws_ok('truncate video_teams', '42501', null, who || ' TRUNCATE video_teams refused');
  return next throws_ok('truncate highlight_waiver_adds', '42501', null, who || ' TRUNCATE highlight_waiver_adds refused');
end;
$$;

set local role anon;
select * from pg_temp.client_checks('anon');
reset role;
set local role authenticated;
select * from pg_temp.client_checks('authenticated');
reset role;

select is((select count(*)::int from videos where title = youtube_id), 5, 'C every clip is unchanged after the client attempts');
select is((select string_agg(tablename || ' ' || cmd || ' ' || array_to_string(roles, ','), '; ' order by tablename) from pg_policies
           where schemaname = 'public' and tablename in ('video_sources', 'videos', 'video_players', 'video_teams', 'highlight_waiver_adds')),
  'highlight_waiver_adds SELECT anon,authenticated; video_players SELECT anon,authenticated; video_sources SELECT anon,authenticated; video_teams SELECT anon,authenticated; videos SELECT anon,authenticated',
  'C one SELECT policy per table and no write policy');
select is((select count(*)::int from pg_class where relrowsecurity
           and oid in ('video_sources'::regclass, 'videos'::regclass, 'video_players'::regclass, 'video_teams'::regclass, 'highlight_waiver_adds'::regclass)), 5, 'C RLS is on for all five');

-- ---------------------------------------------------------------------------
-- D. The ingest's role
-- ---------------------------------------------------------------------------
set local role service_role;
select is((select count(*)::int from videos), 5, 'D service_role sees every clip, visible or not');
select lives_ok($$ insert into video_sources (key, youtube_channel_id, uploads_playlist_id, kind, nfl_team, label)
  values ('team-buf', 'UC' || repeat('b', 22), 'UU' || repeat('b', 22), 'team', 'BUF', 'Buffalo Bills') $$, 'D service_role adds a channel');
select lives_ok($$ insert into videos (youtube_id, source_key, title, type, thumbnail_url, published_at, last_checked_at)
  values ('hl178ingest', 'team-buf', 'x', 'top_plays', 'https://x.test/x.jpg', now(), now()) $$, 'D … a clip');
select lives_ok($$ insert into video_players values ('hl178ingest', 'hl178-b', 'featured', 1, 'r') $$, 'D … its player');
select lives_ok($$ insert into video_teams values ('hl178ingest', 'BUF') $$, 'D … its team');
select results_eq($$ with w as (update videos set last_checked_at = now() returning 1) select count(*)::int from w $$, array[6], 'D … and re-checks every clip');
select results_eq($$ with w as (delete from videos where youtube_id = 'hl178ingest' returning 1) select count(*)::int from w $$, array[1], 'D … and deletes one');
select lives_ok($$ insert into highlight_waiver_adds values (2026, 15, 'hl178-b', 40, 7, now()) $$, 'D service_role adds a waiver row');
select results_eq($$ with w as (delete from highlight_waiver_adds where week = 15 returning 1) select count(*)::int from w $$, array[2], 'D … and clears a week');
reset role;

-- ---------------------------------------------------------------------------
-- E. Schedule
-- ---------------------------------------------------------------------------
select is((select string_agg(jobname || ' | ' || schedule || ' | ' || command || ' | ' || active, E'\n') from cron.job where command like '%ingest-highlights%'),
  'ingest-highlights-ping | 0 15 * * 2 | SELECT public.cron_ping_route(''/api/cron/ingest-highlights'') | true',
  'E one ping a week, Tuesday 15:00Z');

select * from finish();
rollback;
