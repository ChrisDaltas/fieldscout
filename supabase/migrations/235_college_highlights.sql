-- ============================================================================
-- 235 — HIGHLIGHTS: rookies' college videos
-- (docs/specs/tasks-highlights.md §3b, HL.9a).
--
-- Additive to 232 (234 belongs to another open pull request):
--   * video_sources.kind may be 'college': a conference, school or broadcaster
--     channel, which has no NFL team;
--   * videos.college marks a rookie's college video. It belongs to no NFL
--     season, week or game, and it is never a Short.
--
-- WHO SEES WHAT and WRITES are 232's, unchanged: its policies are per row, so
-- they already cover the new column and the new kind. The writer is
-- `npm run ingest:college`, by hand, as service_role.
--
-- DEPLOYED CODE keeps working between this push and the new code: every stored
-- clip reads college = false, and an insert that does not name the column gets
-- false. Load no college video before the new code is live.
--
-- ROLLBACK, once the new code is off:
--   DELETE FROM public.videos WHERE college;
--   DELETE FROM public.video_sources WHERE kind = 'college';
--   ALTER TABLE public.videos DROP COLUMN college;  -- its check goes with it
--   then put 232's two video_sources checks back.
-- ============================================================================

ALTER TABLE public.video_sources
  DROP CONSTRAINT video_sources_kind_check,
  DROP CONSTRAINT video_sources_team_check,
  ADD CONSTRAINT video_sources_kind_check CHECK (kind IN ('nfl', 'network', 'team', 'college')),
  -- The IS NOT NULL matters: NULL IN (...) is NULL, which a CHECK lets pass.
  ADD CONSTRAINT video_sources_team_check CHECK (
    (kind IN ('nfl', 'network', 'college') AND nfl_team IS NULL)
    OR (kind = 'team' AND nfl_team IS NOT NULL AND nfl_team IN (
      'BUF', 'MIA', 'NE', 'NYJ', 'BAL', 'CIN', 'CLE', 'PIT',
      'HOU', 'IND', 'JAX', 'TEN', 'DEN', 'KC', 'LV', 'LAC',
      'DAL', 'NYG', 'PHI', 'WAS', 'CHI', 'DET', 'GB', 'MIN',
      'ATL', 'CAR', 'NO', 'TB', 'ARI', 'LAR', 'SF', 'SEA'))
  );

ALTER TABLE public.videos
  ADD COLUMN college BOOLEAN NOT NULL DEFAULT FALSE,
  ADD CONSTRAINT videos_college_check CHECK (
    NOT college
    OR (season IS NULL AND week IS NULL AND game_id IS NULL AND NOT is_short AND type = 'player_highlights')
  );

COMMENT ON COLUMN public.videos.college IS
  'A rookie''s college video (235): no season, week or game, never a Short. Written only by scripts/ingest-college.ts as service_role.';
