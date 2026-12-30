-- ============================================================================
-- pgTAP 181 — migration 235: rookies' college videos.
--   A. What the new kind and the new column accept and refuse.
--   B. A college video is seen, and hidden, by 232's rule; clients write none.
--   C. service_role, the loader, can write one.
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(29);

-- Rows from a local ingest would change the counts below.
delete from videos;
delete from video_sources;

insert into players (id, full_name, position, team) values ('hl181-a', 'HL181 Alpha', 'WR', 'DEN');
insert into nfl_games (id, season, week, home_team, away_team, kickoff_at)
values ('hl181-game', 2026, 15, 'DEN', 'KC', '2026-12-20T18:00:00Z');

create function pg_temp.try_source(p jsonb) returns void language sql as $$
  insert into video_sources (key, youtube_channel_id, uploads_playlist_id, kind, nfl_team, label)
  select r.key, r.youtube_channel_id, r.uploads_playlist_id, r.kind, r.nfl_team, r.label
  from jsonb_populate_record(null::video_sources, jsonb_build_object('key', 'x-acc', 'youtube_channel_id', 'UC' || repeat('a', 22),
    'uploads_playlist_id', 'UU' || repeat('a', 22), 'kind', 'college', 'nfl_team', null, 'label', 'ACC') || p) r
$$;
create function pg_temp.try_video(p jsonb) returns void language sql as $$
  insert into videos
  select * from jsonb_populate_record(null::videos, jsonb_build_object('youtube_id', 'hl181try-_A', 'source_key', 'x-acc', 'title', 'Try',
    'type', 'player_highlights', 'thumbnail_url', 'https://i.ytimg.com/vi/x/hqdefault.jpg', 'is_short', false, 'college', true,
    'published_at', '2026-01-22T05:00:00Z', 'last_checked_at', now()) || p)
$$;

-- ---------------------------------------------------------------------------
-- A. Constraints
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.try_source('{}') $$, 'A a college channel is accepted, with no NFL team');
select throws_ok($$ select pg_temp.try_source(jsonb_build_object('key', 'x-2', 'youtube_channel_id', 'UC' || repeat('b', 22), 'nfl_team', 'DEN')) $$, '23514', null, 'A … and refused with one');
select throws_ok($$ select pg_temp.try_source(jsonb_build_object('key', 'x-2', 'youtube_channel_id', 'UC' || repeat('b', 22), 'kind', 'fan')) $$, '23514', null, 'A an unknown kind is still refused');
select throws_ok($$ select pg_temp.try_source(jsonb_build_object('key', 'x-2', 'youtube_channel_id', 'UC' || repeat('b', 22), 'kind', 'team')) $$, '23514', null, 'A a team channel still needs its team');
select throws_ok($$ select pg_temp.try_source(jsonb_build_object('key', 'x-2', 'youtube_channel_id', 'UC' || repeat('b', 22), 'kind', 'nfl', 'nfl_team', 'DEN')) $$, '23514', null, 'A the NFL channel still has none');
select lives_ok($$ select pg_temp.try_source(jsonb_build_object('key', 'x-den', 'youtube_channel_id', 'UC' || repeat('d', 22), 'kind', 'team', 'nfl_team', 'DEN')) $$, 'A a team channel is still accepted');

select throws_ok($$ select pg_temp.try_video('{"season": 2025}') $$, '23514', null, 'A a college video has no season');
select throws_ok($$ select pg_temp.try_video('{"season": 2025, "week": 3}') $$, '23514', null, 'A … no week');
select throws_ok($$ select pg_temp.try_video('{"game_id": "hl181-game"}') $$, '23514', null, 'A … no NFL game');
select throws_ok($$ select pg_temp.try_video('{"is_short": true}') $$, '23514', null, 'A … is never a Short');
select throws_ok($$ select pg_temp.try_video('{"type": "game_highlights"}') $$, '23514', null, 'A … and is one player''s highlights');
select throws_ok($$ select pg_temp.try_video('{"college": null}') $$, '23502', null, 'A college is always said');
select lives_ok($$ select pg_temp.try_video('{}') $$, 'A the unchanged college video is accepted');
select lives_ok($$ select pg_temp.try_video('{"youtube_id": "hl181team_A", "source_key": "x-den"}') $$, 'A … from an NFL team''s channel too');
select throws_ok($$ update videos set season = 2026, week = 15 where youtube_id = 'hl181try-_A' $$, '23514', null, 'A a stored one cannot be given a week');

-- What the code before 235 writes: it does not name the column.
select lives_ok($$ insert into videos (youtube_id, source_key, title, type, thumbnail_url, is_short, published_at, season, week, game_id, last_checked_at)
  values ('hl181nfl__A', 'x-den', 'x', 'game_highlights', 'https://x.test/x.jpg', true, now(), 2026, 15, 'hl181-game', now()) $$, 'A an NFL clip is stored as before');
select is((select college from videos where youtube_id = 'hl181nfl__A'), false, 'A … and is not a college video');

-- ---------------------------------------------------------------------------
-- B. The same checks as anon and as authenticated.
-- ---------------------------------------------------------------------------
insert into video_players values ('hl181try-_A', 'hl181-a', 'featured', 1, 'college_name'), ('hl181team_A', 'hl181-a', 'featured', 1, 'college_name');
update videos set hidden_at = now() where youtube_id = 'hl181team_A';

create function pg_temp.client_checks(who text) returns setof text language plpgsql as $$
begin
  return next is((select string_agg(youtube_id, ' ') from videos where college), 'hl181try-_A', who || ' sees the college video, not the hidden one');
  return next is((select string_agg(video_id, ' ') from video_players), 'hl181try-_A', who || ' sees its player link only');
  return next is((select string_agg(key, ' ') from video_sources where kind = 'college'), 'x-acc', who || ' sees the college channel');
  return next results_eq($q$ with w as (update videos set college = false returning 1) select count(*)::int from w $q$, array[0], who || ' UPDATE videos.college: 0 rows');
end;
$$;

set local role anon;
select * from pg_temp.client_checks('anon');
reset role;
set local role authenticated;
select * from pg_temp.client_checks('authenticated');
reset role;

-- ---------------------------------------------------------------------------
-- C. The loader's role
-- ---------------------------------------------------------------------------
set local role service_role;
select lives_ok($$ insert into video_sources (key, youtube_channel_id, uploads_playlist_id, kind, label)
  values ('x-sec', 'UC' || repeat('s', 22), 'UU' || repeat('s', 22), 'college', 'SEC') $$, 'C service_role adds a college channel');
select lives_ok($$ insert into videos (youtube_id, source_key, title, type, thumbnail_url, published_at, last_checked_at, college)
  values ('hl181load_A', 'x-sec', 'x', 'player_highlights', 'https://x.test/x.jpg', now(), now(), true) $$, 'C … and a college video');
select results_eq($$ with w as (update videos set last_checked_at = now() where college returning 1) select count(*)::int from w $$, array[3], 'C … and re-checks them all, the hidden one too');
select results_eq($$ with w as (delete from videos where college returning 1) select count(*)::int from w $$, array[3], 'C … and deletes them');
reset role;

select * from finish();
rollback;
