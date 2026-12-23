-- ============================================================================
-- 229 — HIGHLIGHTS: the index of official YouTube clips
-- (docs/specs/tasks-highlights.md, HL.1).
--
-- Five NEW tables and one pg_cron row. Nothing existing is altered or
-- replaced. (226 belongs to another open pull request.)
--
--   video_sources   one official channel: the NFL's, NFL Network's or a team's.
--   videos          one clip. Only what YouTube reports about it is stored;
--                   the video itself stays on YouTube, where a clip opens.
--   video_players   clip ↔ player. At most one player is 'featured'.
--   video_teams     clip ↔ team.
--   highlight_waiver_adds   a week's most-added players across Sleeper, for
--                   the "Waiver wire pickups" row. One week's rows are
--                   replaced whole by the Tuesday run.
--
-- WHO SEES WHAT. SELECT for anon AND authenticated, because player pages are
-- open to signed-out visitors (Chris 2026-12-22: "yes visible."). A clip shows
-- only while it is
--   * still on YouTube            (removed_at IS NULL),
--   * not taken out by us         (hidden_at IS NULL), and
--   * checked in the last 28 days — YouTube's API terms allow stored data to
--     go at most 30 days unchecked, so a stalled ingest empties the page
--     before it breaks the terms.
-- The rule is written once, on `videos`; the two link tables ask whether the
-- reader can see the clip. service_role bypasses RLS, so server code that
-- reads with it must apply the same three conditions itself.
--
-- WRITES. No write policy for any role, so RLS refuses every client write
-- (the default grants stay, 037). TRUNCATE, which RLS does not gate, is
-- revoked. The only writer is /api/cron/ingest-highlights as service_role.
--
-- SCHEDULE. One ping a week, Tuesday 15:00Z: the NFL posts its weekly
-- round-ups about 05:00Z Tuesday (Chris 2026-11-13: "i would check once on
-- Tuesday"; 2026-11-14: Vercel is woken only for games plus rare checks).
--
-- Rollback: unschedule 'ingest-highlights-ping', then drop the five tables.
-- ============================================================================

CREATE TABLE public.video_sources (
  key                  TEXT PRIMARY KEY CHECK (key ~ '^[a-z0-9-]{1,40}$'),
  youtube_channel_id   TEXT NOT NULL UNIQUE CHECK (youtube_channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  uploads_playlist_id  TEXT NOT NULL CHECK (uploads_playlist_id ~ '^UU[A-Za-z0-9_-]{22}$'),
  kind                 TEXT NOT NULL CHECK (kind IN ('nfl', 'network', 'team')),
  nfl_team             TEXT,
  label                TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 100),
  is_active            BOOLEAN NOT NULL DEFAULT TRUE,
  last_published_at    TIMESTAMPTZ,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- The IS NOT NULL matters: NULL IN (...) is NULL, which a CHECK lets pass.
  CONSTRAINT video_sources_team_check CHECK (
    (kind IN ('nfl', 'network') AND nfl_team IS NULL)
    OR (kind = 'team' AND nfl_team IS NOT NULL AND nfl_team IN (
      'BUF', 'MIA', 'NE', 'NYJ', 'BAL', 'CIN', 'CLE', 'PIT',
      'HOU', 'IND', 'JAX', 'TEN', 'DEN', 'KC', 'LV', 'LAC',
      'DAL', 'NYG', 'PHI', 'WAS', 'CHI', 'DET', 'GB', 'MIN',
      'ATL', 'CAR', 'NO', 'TB', 'ARI', 'LAR', 'SF', 'SEA'))
  )
);

CREATE TABLE public.videos (
  youtube_id       TEXT PRIMARY KEY CHECK (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  source_key       TEXT NOT NULL REFERENCES public.video_sources(key),
  title            TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  type             TEXT NOT NULL CHECK (type IN ('top_plays', 'game_highlights', 'player_highlights')),
  thumbnail_url    TEXT NOT NULL CHECK (thumbnail_url ~ '^https://' AND char_length(thumbnail_url) <= 500),
  duration_s       INTEGER CHECK (duration_s >= 0),
  is_short         BOOLEAN NOT NULL DEFAULT FALSE,
  published_at     TIMESTAMPTZ NOT NULL,
  season           INTEGER,
  week             INTEGER CHECK (week BETWEEN 1 AND 22),
  game_id          TEXT REFERENCES public.nfl_games(id) ON DELETE SET NULL,
  last_checked_at  TIMESTAMPTZ NOT NULL,
  removed_at       TIMESTAMPTZ,
  hidden_at        TIMESTAMPTZ,
  CONSTRAINT videos_week_has_season_check CHECK (week IS NULL OR season IS NOT NULL)
);

CREATE TABLE public.video_players (
  video_id    TEXT NOT NULL REFERENCES public.videos(youtube_id) ON DELETE CASCADE,
  player_id   TEXT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  focus       TEXT NOT NULL CHECK (focus IN ('featured', 'appears')),
  confidence  NUMERIC NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  rule        TEXT NOT NULL CHECK (char_length(rule) BETWEEN 1 AND 50),
  PRIMARY KEY (video_id, player_id)
);

CREATE TABLE public.video_teams (
  video_id  TEXT NOT NULL REFERENCES public.videos(youtube_id) ON DELETE CASCADE,
  nfl_team  TEXT NOT NULL CONSTRAINT video_teams_team_check CHECK (nfl_team IN (
    'BUF', 'MIA', 'NE', 'NYJ', 'BAL', 'CIN', 'CLE', 'PIT',
    'HOU', 'IND', 'JAX', 'TEN', 'DEN', 'KC', 'LV', 'LAC',
    'DAL', 'NYG', 'PHI', 'WAS', 'CHI', 'DET', 'GB', 'MIN',
    'ATL', 'CAR', 'NO', 'TB', 'ARI', 'LAR', 'SF', 'SEA')),
  PRIMARY KEY (video_id, nfl_team)
);

CREATE TABLE public.highlight_waiver_adds (
  season      INTEGER NOT NULL,
  week        INTEGER NOT NULL CHECK (week BETWEEN 1 AND 22),
  player_id   TEXT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  adds        INTEGER NOT NULL CHECK (adds > 0),
  -- His place on Sleeper's list, players we do not hold included.
  rank        INTEGER NOT NULL CHECK (rank >= 1),
  fetched_at  TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (season, week, player_id)
);

-- A week's live clips; every live clip newest first; a game's; a source's;
-- the longest-unchecked first.
CREATE INDEX videos_live_week_idx ON public.videos (season, week, published_at DESC, youtube_id DESC)
  WHERE removed_at IS NULL AND hidden_at IS NULL;
CREATE INDEX videos_live_newest_idx ON public.videos (published_at DESC, youtube_id DESC)
  WHERE removed_at IS NULL AND hidden_at IS NULL;
CREATE INDEX videos_game_idx ON public.videos (game_id, published_at DESC) WHERE game_id IS NOT NULL;
CREATE INDEX videos_source_idx ON public.videos (source_key, published_at DESC);
CREATE INDEX videos_last_checked_idx ON public.videos (last_checked_at);
CREATE INDEX video_players_player_idx ON public.video_players (player_id);
CREATE UNIQUE INDEX video_players_one_featured_idx ON public.video_players (video_id) WHERE focus = 'featured';
CREATE INDEX video_teams_team_idx ON public.video_teams (nfl_team);

ALTER TABLE public.video_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlight_waiver_adds ENABLE ROW LEVEL SECURITY;

CREATE POLICY video_sources_read ON public.video_sources
  FOR SELECT TO anon, authenticated USING (is_active);
CREATE POLICY videos_read ON public.videos
  FOR SELECT TO anon, authenticated
  USING (removed_at IS NULL AND hidden_at IS NULL AND last_checked_at > now() - INTERVAL '28 days');
-- The inner read of `videos` runs under the reader's own policy above.
CREATE POLICY video_players_read ON public.video_players
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.videos v WHERE v.youtube_id = video_players.video_id));
CREATE POLICY video_teams_read ON public.video_teams
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.videos v WHERE v.youtube_id = video_teams.video_id));
CREATE POLICY highlight_waiver_adds_read ON public.highlight_waiver_adds
  FOR SELECT TO anon, authenticated USING (true);

REVOKE TRUNCATE ON public.video_sources, public.videos, public.video_players, public.video_teams,
  public.highlight_waiver_adds FROM anon, authenticated;

COMMENT ON TABLE public.video_sources IS
  'Official YouTube channels Highlights reads (229). last_published_at = the newest upload already read. Active rows are public; service_role writes only.';
COMMENT ON TABLE public.videos IS
  'Highlight clips, linked out to YouTube (229). Public while not removed, not hidden and checked within 28 days. removed_at = gone from YouTube; hidden_at = taken out by an operator. Written only by /api/cron/ingest-highlights as service_role.';
COMMENT ON TABLE public.video_players IS
  'Clip ↔ player (229). focus = featured (the clip is about him, at most one) or appears; rule and confidence say how the title matcher tied them. Readable when the clip is.';
COMMENT ON TABLE public.video_teams IS
  'Clip ↔ NFL team (229). Readable when the clip is.';
COMMENT ON TABLE public.highlight_waiver_adds IS
  'The most-added players across Sleeper, by finished NFL week (229). Public. Written only by /api/cron/ingest-highlights as service_role, one week at a time.';

CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'ingest-highlights-ping') THEN
    PERFORM cron.unschedule('ingest-highlights-ping');
  END IF;
  PERFORM cron.schedule('ingest-highlights-ping', '0 15 * * 2',
    'SELECT public.cron_ping_route(''/api/cron/ingest-highlights'')');
END;
$do$;
