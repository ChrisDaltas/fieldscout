-- ============================================================================
-- 228 — THE LOSERS BRACKET (spec v2.16.123 §11.5 / §7.3.1; PROGRESS D854;
-- F212, pulled forward by Chris 2026-12-21).
--
-- Chris 2026-12-21: "eliminated teams play in a losers bracket" — "Winners
-- advance" — a league setting, ON by default.
--
-- The rules (spec §11.5 "Losers bracket"):
--   * The teams that missed the playoffs play it. A team knocked out of the
--     playoffs does not drop in, and no team is ever in both.
--   * It is played in the playoff weeks, under the playoffs' own rules: the
--     better regular-season finish is the higher seed; top seeds get the
--     byes; winners advance; a tie goes to the higher seed; a two-week round
--     is one summed score; `playoff_reseed` decides the later pairings.
--   * It has to finish inside the playoff weeks, so it holds at most
--     2^(playoff rounds it can use) teams: the best finishers play and the
--     rest have no game. With fewer teams than that it simply ends earlier.
--   * It never changes the regular-season table, the title bracket's
--     pairings, or the champion. Its games are games of the week, though: a
--     losers game with a score still missing holds that week's close and the
--     next round of BOTH brackets, exactly as a playoff game does (R1862).
--
-- What this file adds:
--   1. bracket_round_games_internal  — one round's games, winners, finality.
--   2. losers_bracket_state_internal — the read model (the title document's
--      own week windows; same per-round shape, so one screen draws both).
--   3. losers_bracket_sync_internal  — the ONE writer of `consolation` rows.
--   4. losers_bracket_sync_report_internal — 3 behind its own exception
--      block, sorted into the jobs' payload lanes: a losers-bracket problem
--      is loud and retried, and an error in it never rolls back the title's.
--   5. The three callers of the title sync call 4 right after it, and
--      league_playoff_bracket carries 2. Four bodies, each its newest FILE
--      TEXT + the lines marked `228 / F212` (D137), not one other byte.
--   6. The setting turned on for every league that is not finished: `false`
--      there was the default of a feature that did not exist, never a choice.
--
-- `matchups.round_type = 'consolation'` and its seeds are 109's / 118's own;
-- no table, column, policy, trigger or cron job changes. Nothing here is
-- callable by a signed-in user. No typegen (no public signature changes).
-- Safe against the app that is live when this lands: the document gains one
-- key, and the rows are bracket rows every screen already lists.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Not in the middle of a playoff week (R1863). A losers bracket starts in
--    the first playoff round with no closed week, so landing while a playoff
--    week is being played would pair teams into games already over. Refuse,
--    loudly; push again once the week has closed.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_busy TEXT;
BEGIN
  SELECT string_agg(format('%s week %s', l.id, lw.week), ', ') INTO v_busy
  FROM public.leagues l
  JOIN public.league_weeks lw ON lw.league_id = l.id AND lw.season = l.season AND lw.status = 'live'
  WHERE l.deleted_at IS NULL AND l.status = 'playoffs'
    AND EXISTS (SELECT 1 FROM public.nfl_games g
                WHERE g.season = lw.season AND g.week = lw.week AND g.kickoff_at <= now());
  IF v_busy IS NOT NULL THEN
    RAISE EXCEPTION '228: a playoff week is being played (%) — push this once it has closed', v_busy;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. bracket_round_games_internal — a round's games read off its rows, by the
--    title bracket's own rules (134:1376-1436): the SUM of the round's weeks,
--    equal ⇒ the higher seed, a bye ⇒ the home side. pgTAP 177 pins the two
--    readings equal on the same rows.
-- ---------------------------------------------------------------------------
CREATE FUNCTION bracket_round_games_internal(
  p_league_id  UUID,
  p_season     INTEGER,
  p_wk_first   INTEGER,
  p_wk_last    INTEGER,
  p_round_type TEXT
) RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH pair AS (
    SELECT m.home_team_id, m.away_team_id, m.home_seed, m.away_seed,
           jsonb_agg(jsonb_build_object(
             'week', m.week, 'matchup_id', m.id,
             'home_score', m.home_score, 'away_score', m.away_score,
             'status', m.status, 'result', m.result, 'is_overridden', m.is_overridden,
             'hand_picked_action_id', m.pairing_set_by_action_id)
             ORDER BY m.week) AS weeks,
           sum(round(COALESCE(m.home_score, 0), 2)) AS home_total,
           sum(round(COALESCE(m.away_score, 0), 2)) AS away_total,
           bool_and(m.status = 'final') AND count(*) = p_wk_last - p_wk_first + 1 AS final
    FROM public.matchups m
    WHERE m.league_id = p_league_id AND m.season = p_season
      AND m.week >= p_wk_first AND m.week <= p_wk_last
      AND m.round_type = p_round_type AND m.home_seed IS NOT NULL
    GROUP BY m.home_team_id, m.away_team_id, m.home_seed, m.away_seed
  ), verdict AS (
    SELECT p.*,
           (p.away_team_id IS NULL OR p.home_total > p.away_total
            OR (p.home_total = p.away_total AND p.home_seed < p.away_seed)) AS home_wins,
           CASE WHEN p.away_team_id IS NULL THEN 'bye'
                WHEN p.home_total <> p.away_total THEN 'points'
                ELSE 'higher_seed' END AS decided_by
    FROM pair p
  )
  SELECT jsonb_build_object(
    'games', COALESCE(jsonb_agg(jsonb_build_object(
        'home_team_id',   v.home_team_id,
        'home_seed',      v.home_seed,
        'away_team_id',   v.away_team_id,
        'away_seed',      v.away_seed,
        'weeks',          v.weeks,
        'home_total',     v.home_total,
        'away_total',     v.away_total,
        'winner_team_id', CASE WHEN v.home_wins THEN v.home_team_id ELSE v.away_team_id END,
        'decided_by',     v.decided_by,
        'final',          v.final)
        ORDER BY v.home_seed, v.away_seed NULLS FIRST), '[]'::jsonb),
    'survivors', COALESCE(jsonb_agg(jsonb_build_object(
        'team_id', CASE WHEN v.home_wins THEN v.home_team_id ELSE v.away_team_id END,
        'seed',    CASE WHEN v.home_wins THEN v.home_seed ELSE v.away_seed END,
        'line',    LEAST(v.home_seed, COALESCE(v.away_seed, v.home_seed)))
        ORDER BY v.home_seed, v.away_seed NULLS FIRST), '[]'::jsonb),
    'final', COALESCE(bool_and(v.final), FALSE))
  FROM verdict v;
$$;
REVOKE EXECUTE ON FUNCTION bracket_round_games_internal(UUID, INTEGER, INTEGER, INTEGER, TEXT)
  FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION bracket_round_games_internal(UUID, INTEGER, INTEGER, INTEGER, TEXT) IS
  'Migration 228 (F212): the games, survivors and finality of one bracket round of a round_type, read off its seeded matchups rows by the title bracket''s rules (summed weeks; equal ⇒ higher seed; bye ⇒ home).';

-- ---------------------------------------------------------------------------
-- 2. losers_bracket_state_internal — the read model. `p_title` is the title
--    bracket's document (playoff_bracket_state_internal): its rounds ARE the
--    weeks this one is played in, so the calendar is never derived twice.
-- ---------------------------------------------------------------------------
CREATE FUNCTION losers_bracket_state_internal(p_league_id UUID, p_title JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_league    public.leagues;
  v_settings  JSONB;
  v_enabled   BOOLEAN;
  v_pt        INTEGER;
  v_wpr       INTEGER;
  v_pstart    INTEGER;
  v_title_rounds INTEGER;
  v_row_week  INTEGER;
  v_foreign   INTEGER;
  v_start     INTEGER := NULL;
  v_all       JSONB;
  v_out       INTEGER;
  v_teams     INTEGER := 0;
  v_rounds    INTEGER := 0;
  v_reason    TEXT := NULL;
  v_title     JSONB;
  v_read      JSONB;
  v_built     BOOLEAN;
  v_final     BOOLEAN;
  v_wk_first  INTEGER;
  v_prev_rolled BOOLEAN;
  v_prev_final  BOOLEAN;
  v_next      INTEGER := NULL;
  v_winner    UUID := NULL;
  v_list      JSONB := '[]'::jsonb;
  k           INTEGER;
BEGIN
  IF p_title ->> 'kind' IS DISTINCT FROM 'bracket' THEN
    RETURN NULL;   -- no playoffs, or a points race: nobody is eliminated
  END IF;
  SELECT l.* INTO v_league FROM public.leagues l WHERE l.id = p_league_id AND l.deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'losers_bracket_state_internal: league % not found', p_league_id
      USING ERRCODE = 'P0002';
  END IF;
  v_settings := COALESCE(v_league.settings, '{}'::jsonb);
  v_enabled  := COALESCE((v_settings ->> 'consolation_bracket')::boolean, TRUE);
  v_pt       := (p_title ->> 'playoff_teams')::int;
  v_wpr      := (p_title ->> 'weeks_per_round')::int;
  v_pstart   := (p_title ->> 'playoff_start_week')::int;
  v_title_rounds := (p_title ->> 'rounds')::int;

  SELECT min(m.week) FILTER (WHERE m.home_seed IS NOT NULL), (count(*) FILTER (WHERE m.home_seed IS NULL))::int
    INTO v_row_week, v_foreign
  FROM public.matchups m
  WHERE m.league_id = p_league_id AND m.season = v_league.season AND m.round_type = 'consolation';
  IF NOT v_enabled AND v_row_week IS NULL THEN
    RETURN jsonb_build_object('enabled', FALSE, 'reason', 'off');
  END IF;

  -- Where it starts: where its rows say; before any row, the first playoff
  -- round none of whose weeks has closed (the first one, unless the bracket
  -- is switched on part-way through the playoffs).
  IF v_row_week IS NOT NULL THEN
    v_start := (v_row_week - v_pstart) / v_wpr + 1;
  ELSE
    SELECT min((r ->> 'round')::int) INTO v_start
    FROM jsonb_array_elements(p_title -> 'round_list') r
    WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r -> 'weeks') w
                      WHERE w ->> 'status' IN ('correction_window', 'final'));
  END IF;

  -- The eliminated teams, best finish first, each seeded by where it
  -- finished. Once the title bracket's first round is written its rows are
  -- what says who is in it (a correction may not re-seat a played round),
  -- so no team can be in both; before that, the projected table says.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'team_id', x ->> 'team_id', 'seed', (x ->> 'rank')::int, 'line', (x ->> 'rank')::int)
           ORDER BY (x ->> 'rank')::int), '[]'::jsonb), count(*)::int
    INTO v_all, v_out
  FROM jsonb_array_elements(
         public.league_standings_internal(p_league_id, NOT (p_title ->> 'regular_season_final')::boolean) -> 'standings') x
  WHERE CASE WHEN (p_title -> 'round_list' -> 0 ->> 'built')::boolean
             THEN NOT EXISTS (
               SELECT 1 FROM jsonb_array_elements(p_title -> 'round_list' -> 0 -> 'games') g
               WHERE x ->> 'team_id' IN (g ->> 'home_team_id', g ->> 'away_team_id'))
             ELSE (x ->> 'rank')::int > v_pt END;

  IF v_start IS NULL THEN
    v_reason := 'no_weeks_left';
  ELSE
    v_teams  := LEAST(v_out, (2 ^ (v_title_rounds - v_start + 1))::int);
    v_rounds := public.schedule_playoff_rounds(v_teams);
    IF v_rounds = 0 THEN
      v_reason := 'too_few_teams';
      v_teams  := 0;
    END IF;
  END IF;

  v_prev_rolled := (p_title ->> 'regular_season_rolled')::boolean;
  v_prev_final  := (p_title ->> 'regular_season_final')::boolean;
  FOR k IN 1 .. v_rounds LOOP
    v_title    := p_title -> 'round_list' -> (v_start + k - 2);
    v_wk_first := v_pstart + (v_start + k - 2) * v_wpr;
    v_read     := public.bracket_round_games_internal(p_league_id, v_league.season, v_wk_first, v_wk_first + v_wpr - 1, 'consolation');
    v_built    := jsonb_array_length(v_read -> 'games') > 0;
    v_final    := v_built AND (v_read ->> 'final')::boolean;
    IF v_next IS NULL AND NOT v_built THEN
      v_next := k;
    END IF;
    v_list := v_list || jsonb_build_object(
      'round',                k,
      'playoff_round',        v_start + k - 1,
      'weeks',                v_title -> 'weeks',
      'rollover_at',          v_title -> 'rollover_at',
      'corrections_close_at', v_title -> 'corrections_close_at',
      'rolled',               v_title -> 'rolled',
      'built',                v_built,
      'final',                v_final,
      'source',               CASE WHEN NOT v_built THEN NULL WHEN v_prev_final THEN 'final' ELSE 'provisional' END,
      'prior_stage_rolled',   v_prev_rolled,
      'prior_stage_final',    v_prev_final,
      'expected_games',       (2 ^ (v_rounds - k))::int,
      'foreign_rows',         0,
      'games',                v_read -> 'games',
      'survivors',            v_read -> 'survivors');
    IF k = v_rounds AND v_final AND jsonb_array_length(v_read -> 'games') = 1 THEN
      v_winner := (v_read -> 'games' -> 0 ->> 'winner_team_id')::uuid;
    END IF;
    v_prev_rolled := v_built AND (v_title ->> 'rolled')::boolean;
    v_prev_final  := v_final;
  END LOOP;

  RETURN jsonb_build_object(
    'enabled',          TRUE,
    'reason',           v_reason,
    'eliminated_teams', v_out,
    'teams',            v_teams,
    'left_out',         (SELECT COALESCE(jsonb_agg(e.t -> 'team_id' ORDER BY e.n), '[]'::jsonb)
                         FROM jsonb_array_elements(v_all) WITH ORDINALITY AS e(t, n)
                         WHERE CASE WHEN v_row_week IS NULL THEN e.n > v_teams
                               ELSE NOT EXISTS (   -- once paired, its rows say who plays (R1864)
                                 SELECT 1 FROM public.matchups m
                                 WHERE m.league_id = p_league_id AND m.season = v_league.season
                                   AND m.week = v_row_week AND m.round_type = 'consolation' AND m.home_seed IS NOT NULL
                                   AND (e.t ->> 'team_id')::uuid IN (m.home_team_id, m.away_team_id)) END),
    'entrants',         (SELECT COALESCE(jsonb_agg(e.t ORDER BY e.n), '[]'::jsonb)
                         FROM jsonb_array_elements(v_all) WITH ORDINALITY AS e(t, n) WHERE e.n <= v_teams),
    'bracket_size',     public.playoff_bracket_size_internal(v_teams),
    'rounds',           v_rounds,
    'start_round',      v_start,
    'start_week',       CASE WHEN v_start IS NOT NULL THEN v_pstart + (v_start - 1) * v_wpr END,
    'foreign_rows',     v_foreign,
    'projected_round_1', CASE WHEN v_rounds > 0 AND NOT (p_title -> 'round_list' -> 0 ->> 'built')::boolean AND v_row_week IS NULL
                              THEN public.playoff_round_pairs_internal(
                                     (SELECT jsonb_agg(e.t ORDER BY e.n) FROM jsonb_array_elements(v_all) WITH ORDINALITY AS e(t, n) WHERE e.n <= v_teams),
                                     public.playoff_bracket_size_internal(v_teams), 'seed') END,
    'round_list',       v_list,
    'next_round',       v_next,
    'winner_team_id',   v_winner);
END;
$$;
REVOKE EXECUTE ON FUNCTION losers_bracket_state_internal(UUID, JSONB) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION losers_bracket_state_internal(UUID, JSONB) IS
  'Migration 228 (F212, spec §11.5 "Losers bracket"): the losers bracket''s read model over the title bracket''s document — who is in it, where it starts, its rounds (the title rounds'' shape), its winner. NULL when the league has no playoff bracket; {enabled:false} when the setting is off.';

-- ---------------------------------------------------------------------------
-- 3. losers_bracket_sync_internal — the ONE writer of `consolation` rows.
--    The title sync's contract (216:793): idempotent; a round is built when
--    the stage before it has ROLLED and every score of that stage is in; it
--    is rewritten while unplayed when a correction moves the pairing; a
--    decided or played round is history. It writes a round only after the
--    TITLE bracket has written its own for the same weeks, so a playoff week
--    can never look built (216's `round_not_built`) on losers games alone.
-- ---------------------------------------------------------------------------
CREATE FUNCTION losers_bracket_sync_internal(p_league_id UUID, p_now TIMESTAMPTZ)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_league    public.leagues;
  v_title     JSONB;
  v_state     JSONB;
  v_round     JSONB;
  v_wpr       INTEGER;
  v_key       TEXT;
  v_rounds    INTEGER;
  v_start     INTEGER;
  v_wk_first  INTEGER;
  v_wk_last   INTEGER;
  v_from      INTEGER;
  v_to        INTEGER;
  v_prev_final BOOLEAN;
  v_entrants  JSONB;
  v_desired   JSONB;
  v_desired_txt TEXT;
  v_stored_txt  TEXT;
  v_pending   JSONB;
  v_cnt       INTEGER;
  v_expected  INTEGER;
  v_played    INTEGER;
  v_both      INTEGER;
  k           INTEGER;
BEGIN
  -- Rule 8: the league row first (the jobs hold it already — free).
  SELECT l.* INTO v_league FROM public.leagues l
  WHERE l.id = p_league_id AND l.deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'losers_bracket_sync_internal: league % not found', p_league_id
      USING ERRCODE = 'P0002';
  END IF;
  -- `playoffs` is the title sync's flip, made as it writes its first round.
  IF v_league.status <> 'playoffs' THEN
    RETURN jsonb_build_object('reason', 'not_in_playoffs', 'status', v_league.status);
  END IF;
  v_title := public.playoff_bracket_state_internal(p_league_id);
  v_state := public.losers_bracket_state_internal(p_league_id, v_title);
  IF v_state IS NULL THEN
    RETURN jsonb_build_object('reason', 'no_bracket');
  END IF;
  -- Off — including a league switched off with rounds already written: what
  -- is written stands, and nothing more is.
  IF NOT COALESCE((v_league.settings ->> 'consolation_bracket')::boolean, TRUE) THEN
    RETURN jsonb_build_object('reason', 'off');
  END IF;
  IF (v_state ->> 'foreign_rows')::int > 0 THEN
    RETURN jsonb_build_object('reason', 'bracket_foreign_rows', 'rows', (v_state ->> 'foreign_rows')::int);
  END IF;
  IF NOT (v_title -> 'round_list' -> 0 ->> 'built')::boolean THEN
    RETURN jsonb_build_object('reason', 'waiting_playoff_round', 'round', 1);
  END IF;
  v_rounds := (v_state ->> 'rounds')::int;
  IF v_rounds = 0 THEN
    RETURN jsonb_build_object('reason', v_state ->> 'reason', 'eliminated_teams', (v_state ->> 'eliminated_teams')::int);
  END IF;
  v_start := (v_state ->> 'start_round')::int;
  v_wpr   := (v_title ->> 'weeks_per_round')::int;
  v_key   := CASE WHEN (v_title ->> 'reseed')::boolean THEN 'seed' ELSE 'line' END;

  FOR k IN 1 .. v_rounds LOOP
    v_round    := v_state -> 'round_list' -> (k - 1);
    v_wk_first := (v_state ->> 'start_week')::int + (k - 1) * v_wpr;
    v_wk_last  := v_wk_first + v_wpr - 1;

    -- What this round is made from: the regular season for the first, the
    -- losers round before it after that.
    IF k = 1 THEN
      v_from       := (v_title -> 'regular_season' ->> 'first_week')::int;
      v_to         := (v_title -> 'regular_season' ->> 'last_week')::int;
      v_prev_final := (v_title ->> 'regular_season_final')::boolean;
      v_entrants   := v_state -> 'entrants';
    ELSE
      IF NOT (v_state -> 'round_list' -> (k - 2) ->> 'rolled')::boolean THEN
        RETURN jsonb_build_object('reason', 'waiting_round', 'round', k - 1);
      END IF;
      v_from       := v_wk_first - v_wpr;
      v_to         := v_wk_first - 1;
      v_prev_final := (v_state -> 'round_list' -> (k - 2) ->> 'final')::boolean;
      v_entrants   := v_state -> 'round_list' -> (k - 2) -> 'survivors';
    END IF;

    -- A decided round is history: its winners feed the next one.
    SELECT count(*)::int INTO v_cnt
    FROM public.matchups m
    WHERE m.league_id = p_league_id AND m.season = v_league.season
      AND m.week >= v_wk_first AND m.week <= v_wk_last
      AND m.round_type = 'consolation'
      AND (m.status = 'final' OR m.is_overridden OR m.result IS NOT NULL);
    CONTINUE WHEN v_cnt > 0;

    IF NOT (v_title -> 'round_list' -> (v_start + k - 2) ->> 'built')::boolean THEN
      RETURN jsonb_build_object('reason', 'waiting_playoff_round', 'round', v_start + k - 1);
    END IF;

    -- R840: never paired from a score that is not in yet.
    IF NOT v_prev_final THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object('week', p.week) || p.pend ORDER BY p.week), '[]'::jsonb) INTO v_pending
      FROM (SELECT lw.week, public.week_results_pending_internal(p_league_id, v_league.season, lw.week) AS pend
            FROM public.league_weeks lw
            WHERE lw.league_id = p_league_id AND lw.season = v_league.season
              AND lw.week >= v_from AND lw.week <= v_to AND lw.status <> 'final') p
      WHERE p.pend IS NOT NULL;
      IF jsonb_array_length(v_pending) > 0 THEN
        RETURN jsonb_build_object('reason', 'bracket_waiting', 'round', k, 'pending', v_pending);
      END IF;
    END IF;

    v_desired := public.playoff_round_pairs_internal(v_entrants, (2 ^ (v_rounds - k + 1))::int, v_key);
    SELECT string_agg(
             (g -> 'home' ->> 'seed') || ':' || (g -> 'home' ->> 'team_id') || 'v' ||
             COALESCE((g -> 'away' ->> 'seed') || ':' || (g -> 'away' ->> 'team_id'), 'bye'),
             ',' ORDER BY (g -> 'home' ->> 'seed')::int)
      INTO v_desired_txt
    FROM jsonb_array_elements(v_desired) g;
    SELECT string_agg(
             (g ->> 'home_seed') || ':' || (g ->> 'home_team_id') || 'v' ||
             COALESCE((g ->> 'away_seed') || ':' || (g ->> 'away_team_id'), 'bye'),
             ',' ORDER BY (g ->> 'home_seed')::int)
      INTO v_stored_txt
    FROM jsonb_array_elements(v_round -> 'games') g;

    IF v_stored_txt = v_desired_txt THEN
      IF NOT (v_round ->> 'rolled')::boolean THEN
        RETURN jsonb_build_object('reason', 'round_in_progress', 'round', k);
      END IF;
      CONTINUE;
    END IF;

    IF v_stored_txt IS NOT NULL THEN
      SELECT count(*) FILTER (WHERE m.home_score IS NOT NULL OR m.away_score IS NOT NULL)::int,
             count(*) FILTER (WHERE EXISTS (
               SELECT 1 FROM public.matchups t
               WHERE t.league_id = m.league_id AND t.season = m.season AND t.week = m.week AND t.round_type = 'playoff'
                 AND (t.home_team_id IN (m.home_team_id, m.away_team_id) OR t.away_team_id IN (m.home_team_id, m.away_team_id))))::int
        INTO v_played, v_both
      FROM public.matchups m
      WHERE m.league_id = p_league_id AND m.season = v_league.season
        AND m.week >= v_wk_first AND m.week <= v_wk_last
        AND m.round_type = 'consolation' AND m.home_seed IS NOT NULL;
      -- R839's rule: a played round stands. The one exception is an open
      -- round holding a team the title bracket has just taken in — a team
      -- cannot play two games in a week, so that round is re-paired (its
      -- scores are recomputed by the next pass, as any new row's are).
      IF (v_round ->> 'rolled')::boolean OR (v_played > 0 AND v_both = 0) THEN
        RETURN jsonb_build_object(
          'reason', 'rebuild_refused_round_played', 'round', k,
          'weeks', jsonb_build_array(v_wk_first, v_wk_last),
          'rolled', (v_round ->> 'rolled')::boolean, 'scored_rows', v_played,
          'stored', v_stored_txt, 'desired', v_desired_txt);
      END IF;
      DELETE FROM public.matchups m
      WHERE m.league_id = p_league_id AND m.season = v_league.season
        AND m.week >= v_wk_first AND m.week <= v_wk_last
        AND m.round_type = 'consolation' AND m.home_seed IS NOT NULL;
    END IF;

    INSERT INTO public.matchups
      (league_id, season, week, round_type, home_team_id, away_team_id, home_seed, away_seed, status, created_at, updated_at)
    SELECT p_league_id, v_league.season, lw.week, 'consolation',
           (g -> 'home' ->> 'team_id')::uuid,
           (g -> 'away' ->> 'team_id')::uuid,
           (g -> 'home' ->> 'seed')::smallint,
           (g -> 'away' ->> 'seed')::smallint,
           CASE WHEN lw.status = 'upcoming' THEN 'scheduled' ELSE 'live' END,
           p_now, p_now
    FROM jsonb_array_elements(v_desired) g
    CROSS JOIN public.league_weeks lw
    WHERE lw.league_id = p_league_id AND lw.season = v_league.season
      AND lw.week >= v_wk_first AND lw.week <= v_wk_last;
    GET DIAGNOSTICS v_cnt = ROW_COUNT;
    v_expected := jsonb_array_length(v_desired) * v_wpr;
    IF v_cnt <> v_expected OR v_cnt = 0 THEN
      RAISE EXCEPTION 'losers_bracket_sync_internal: league % round % wrote % rows, expected % (% pairings × % weeks)', p_league_id, k, v_cnt, v_expected, jsonb_array_length(v_desired), v_wpr
        USING ERRCODE = 'P0001';
    END IF;
    RETURN jsonb_build_object(
      'action',   CASE WHEN v_stored_txt IS NULL THEN 'built' ELSE 'rebuilt' END,
      'round',    k,
      'source',   CASE WHEN v_prev_final THEN 'final' ELSE 'provisional' END,
      'weeks',    jsonb_build_array(v_wk_first, v_wk_last),
      'rows',     v_expected,
      'games',    v_desired_txt,
      'replaced', v_stored_txt);
  END LOOP;

  RETURN jsonb_build_object('reason', CASE WHEN v_state ->> 'winner_team_id' IS NULL THEN 'awaiting_final_round' ELSE 'decided' END,
                            'round', v_rounds, 'winner_team_id', v_state ->> 'winner_team_id');
END;
$$;
REVOKE EXECUTE ON FUNCTION losers_bracket_sync_internal(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION losers_bracket_sync_internal(UUID, TIMESTAMPTZ) IS
  'Migration 228 (F212, spec §11.5 "Losers bracket"): the ONE writer of matchups rows with round_type consolation — idempotent, called right after every title-bracket sync, never touching a playoff row, the league status or the champion.';

-- ---------------------------------------------------------------------------
-- 4. losers_bracket_sync_report_internal — 3 in its own subtransaction, in
--    the jobs' four payload lanes.
-- ---------------------------------------------------------------------------
CREATE FUNCTION losers_bracket_sync_report_internal(p_league_id UUID, p_now TIMESTAMPTZ)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_out  JSONB := '{"brackets": [], "blocked": [], "waiting": [], "failures": []}'::jsonb;
  v_r    JSONB;
  v_row  JSONB;
BEGIN
  BEGIN
    v_r := public.losers_bracket_sync_internal(p_league_id, p_now);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'losers bracket sync failed for league %: % (%) — retried next run', p_league_id, SQLERRM, SQLSTATE;
    RETURN jsonb_set(v_out, '{failures}', jsonb_build_array(jsonb_build_object(
      'league_id', p_league_id, 'bracket', 'losers', 'sqlstate', SQLSTATE, 'error', SQLERRM)));
  END;
  v_row := jsonb_build_array(jsonb_build_object('league_id', p_league_id, 'bracket', 'losers') || v_r);
  IF v_r ? 'action' THEN
    RETURN jsonb_set(v_out, '{brackets}', v_row);
  ELSIF v_r ->> 'reason' IN ('bracket_foreign_rows', 'rebuild_refused_round_played') THEN
    RAISE WARNING 'league % losers bracket BLOCKED at round % — % (retried next run)', p_league_id, v_r ->> 'round', v_r ->> 'reason';
    RETURN jsonb_set(v_out, '{blocked}', v_row);
  ELSIF v_r ->> 'reason' = 'bracket_waiting' THEN
    RAISE WARNING 'league % losers bracket round % WAITING — the stage before it holds pending scores % (retried next run)', p_league_id, v_r ->> 'round', v_r -> 'pending';
    RETURN jsonb_set(v_out, '{waiting}', v_row);
  END IF;
  RETURN v_out;
END;
$$;
REVOKE EXECUTE ON FUNCTION losers_bracket_sync_report_internal(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION losers_bracket_sync_report_internal(UUID, TIMESTAMPTZ) IS
  'Migration 228 (F212): losers_bracket_sync_internal behind its own exception block, as {brackets, blocked, waiting, failures} — a losers-bracket problem is reported and retried, never a rollback of the title bracket or the week.';

-- ---------------------------------------------------------------------------
-- 5. D137 — the four replaced bodies, each its newest FILE TEXT + the lines
--    marked `228 / F212`
-- ---------------------------------------------------------------------------
-- league_week_advance — 183_job_knobs.sql:654 FILE TEXT, 1 hunk (+5 / -0).
CREATE OR REPLACE FUNCTION league_week_advance(
  p_now       TIMESTAMPTZ DEFAULT now(),
  p_league_id UUID        DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_batch     CONSTANT INTEGER := 25;
  c_max_loops CONSTANT INTEGER := 40;
  v_seen        UUID[] := '{}';
  v_loops       INTEGER := 0;
  v_pass        INTEGER;
  v_lg          RECORD;
  v_league      public.leagues;
  v_lw          RECORD;
  v_team        RECORD;
  v_carry       JSONB;
  v_cnt         INTEGER;
  v_leagues     INTEGER := 0;
  v_opened      INTEGER := 0;
  v_closed      INTEGER := 0;
  v_carried     INTEGER := 0;
  v_matchups    INTEGER := 0;
  v_unstamped   JSONB := '[]'::jsonb;
  v_carries     JSONB := '[]'::jsonb;
  v_failures    JSONB := '[]'::jsonb;
  v_weeks       INTEGER[];
  v_bracket     JSONB;
  v_brackets    JSONB := '[]'::jsonb;
  v_bracket_failures JSONB := '[]'::jsonb;
  v_bracket_blocked  JSONB := '[]'::jsonb;
  v_bracket_waiting  JSONB := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'league_week_advance: a job RPC is run by pg_cron or the service role, never by a signed-in user'
      USING ERRCODE = '42501';
  END IF;

  PERFORM public.job_pause_note_internal('week-advance', p_league_id, p_now);   -- 183 / L.G1.3 (TD4)

  LOOP
    v_loops := v_loops + 1;
    v_pass := 0;

    FOR v_lg IN
      SELECT l.id
      FROM public.leagues l
      WHERE l.status IN ('in_season', 'playoffs')
        AND l.deleted_at IS NULL
        AND (p_league_id IS NULL OR l.id = p_league_id)
        AND NOT (l.id = ANY (v_seen))
        AND NOT public.job_paused_internal('week-advance', l.id)   -- 183 / L.G1.3 (TD4)
      ORDER BY l.id
      LIMIT c_batch
      FOR UPDATE SKIP LOCKED
    LOOP
      v_pass := v_pass + 1;
      v_seen := v_seen || v_lg.id;
      v_leagues := v_leagues + 1;

      BEGIN
        SELECT l.* INTO v_league FROM public.leagues l WHERE l.id = v_lg.id;

        -- (a) upcoming → live at starts_at (the CURRENT-week boundary, 112).
        FOR v_lw IN
          SELECT lw.id, lw.week
          FROM public.league_weeks lw
          JOIN public.nfl_weeks w ON w.season = lw.season AND w.week = lw.week
          WHERE lw.league_id = v_lg.id
            AND lw.season = v_league.season
            AND lw.status = 'upcoming'
            AND w.starts_at <= p_now
          ORDER BY lw.week
          FOR UPDATE OF lw
        LOOP
          UPDATE public.league_weeks SET status = 'live' WHERE id = v_lw.id;   -- F4 guard: one legal step
          GET DIAGNOSTICS v_cnt = ROW_COUNT;
          IF v_cnt <> 1 THEN
            RAISE EXCEPTION 'league_week_advance: opening week % of league % touched % rows, expected 1', v_lw.week, v_lg.id, v_cnt
              USING ERRCODE = 'P0001';
          END IF;
          v_opened := v_opened + 1;

          UPDATE public.matchups m
          SET status = 'live', updated_at = p_now
          WHERE m.league_id = v_lg.id AND m.season = v_league.season AND m.week = v_lw.week
            AND m.status = 'scheduled';
          GET DIAGNOSTICS v_cnt = ROW_COUNT;
          v_matchups := v_matchups + v_cnt;

          -- AUTO-CARRY (D293): an explicit row for every seated franchise
          -- that has none for the week.
          FOR v_team IN
            SELECT t.id
            FROM public.teams t
            WHERE t.league_id = v_lg.id AND t.status <> 'retired'
              AND NOT EXISTS (
                SELECT 1 FROM public.team_lineups tl
                WHERE tl.team_id = t.id AND tl.season = v_league.season AND tl.week = v_lw.week)
            ORDER BY t.id
          LOOP
            v_carry := public.lineup_carry_internal(v_lg.id, v_team.id, v_league.season, v_lw.week, p_now);
            v_carried := v_carried + 1;
            v_carries := v_carries || jsonb_build_object(
              'league_id', v_lg.id,
              'team_id', v_team.id,
              'week', v_lw.week,
              'carried_from_week', v_carry -> 'carried_from_week',
              'dropped', v_carry -> 'dropped',
              'illegal', v_carry -> 'flags' -> 'illegal');
          END LOOP;
        END LOOP;

        -- (b) live → correction_window at last_game_ends_at (the games-over
        --     EVENT — the datum 115's lock releases on; NULL = not over).
        FOR v_lw IN
          SELECT lw.id, lw.week
          FROM public.league_weeks lw
          JOIN public.nfl_weeks w ON w.season = lw.season AND w.week = lw.week
          WHERE lw.league_id = v_lg.id
            AND lw.season = v_league.season
            AND lw.status = 'live'
            AND w.last_game_ends_at IS NOT NULL
            AND w.last_game_ends_at <= p_now
          ORDER BY lw.week
          FOR UPDATE OF lw
        LOOP
          UPDATE public.league_weeks SET status = 'correction_window' WHERE id = v_lw.id;   -- F4: one legal step
          GET DIAGNOSTICS v_cnt = ROW_COUNT;
          IF v_cnt <> 1 THEN
            RAISE EXCEPTION 'league_week_advance: closing week % of league % touched % rows, expected 1', v_lw.week, v_lg.id, v_cnt
              USING ERRCODE = 'P0001';
          END IF;
          v_closed := v_closed + 1;
        END LOOP;

        -- LOUD (F238): a live week whose correction window has passed but
        -- whose last game end is unrecorded is NAMED, never inferred.
        SELECT array_agg(lw.week ORDER BY lw.week) INTO v_weeks
        FROM public.league_weeks lw
        JOIN public.nfl_weeks w ON w.season = lw.season AND w.week = lw.week
        WHERE lw.league_id = v_lg.id AND lw.season = v_league.season
          AND lw.status = 'live'
          AND w.last_game_ends_at IS NULL
          AND w.correction_window_ends_at <= p_now;
        IF v_weeks IS NOT NULL THEN
          v_unstamped := v_unstamped || jsonb_build_object('league_id', v_lg.id, 'weeks', to_jsonb(v_weeks));
          RAISE WARNING 'league_week_advance: league % week(s) % are past their correction window but nfl_weeks.last_game_ends_at is NOT RECORDED — the week stays live until ingestion records the last game end (F238; §23.3)',
            v_lg.id, v_weeks;
        END IF;

        -- 118 (Q39 (E), the ROLLOVER): the bracket / champion consequences —
        -- every run, idempotent. A round becomes due the moment the prior
        -- stage's last week has CLOSED at `nfl_weeks.last_game_ends_at` (the
        -- (b) instant above — the same event Q34(B) ruled for the lock's
        -- release), provisional from that week's scores; finalize rebuilds it
        -- from the final results. Guarded so a bracket problem is LOUD
        -- (`bracket_failures` + WARNING) and RETRIED next run — never a
        -- block on the week machine.
        BEGIN
          v_bracket := public.playoff_bracket_sync_internal(v_lg.id, p_now);
          IF v_bracket ? 'action' THEN
            v_brackets := v_brackets || (jsonb_build_object('league_id', v_lg.id) || v_bracket);
          -- R841: a bracket a HUMAN must unblock (a seedless playoff row; a
          -- played round the prior verdict moved under — R839) is named on
          -- the hourly payload + WARNING; one WAITING on pending scores
          -- (R840, §23.2/E61) likewise — retried next run. The calendar
          -- `waiting_*` states (the prior stage not yet rolled) are the
          -- every-hour normal and stay out of the payload.
          ELSIF v_bracket ->> 'reason' IN ('bracket_foreign_rows', 'rebuild_refused_round_played') THEN
            v_bracket_blocked := v_bracket_blocked || (jsonb_build_object('league_id', v_lg.id) || v_bracket);
            RAISE WARNING 'league_week_advance: league % playoff bracket BLOCKED at round % — % (a commissioner must act — M6 §10; retried next run)', v_lg.id, v_bracket ->> 'round', v_bracket ->> 'reason';
          ELSIF v_bracket ->> 'reason' = 'bracket_waiting' THEN
            v_bracket_waiting := v_bracket_waiting || (jsonb_build_object('league_id', v_lg.id) || v_bracket);
            RAISE WARNING 'league_week_advance: league % playoff bracket round % WAITING — the prior stage holds pending scores % (§23.2/E61: never seeded from an absent score; retried next run)', v_lg.id, v_bracket ->> 'round', v_bracket -> 'pending';
          END IF;
        EXCEPTION WHEN OTHERS THEN
          v_bracket_failures := v_bracket_failures || jsonb_build_object(
            'league_id', v_lg.id, 'sqlstate', SQLSTATE, 'error', SQLERRM);
          RAISE WARNING 'league_week_advance: playoff bracket sync failed for league %: % (%) — retried next run', v_lg.id, SQLERRM, SQLSTATE;
        END;
        v_bracket := public.losers_bracket_sync_report_internal(v_lg.id, p_now);   -- 228 / F212: the losers bracket, after the title bracket and in its own guard
        v_brackets := v_brackets || (v_bracket -> 'brackets');   -- 228 / F212
        v_bracket_blocked := v_bracket_blocked || (v_bracket -> 'blocked');   -- 228 / F212
        v_bracket_waiting := v_bracket_waiting || (v_bracket -> 'waiting');   -- 228 / F212
        v_bracket_failures := v_bracket_failures || (v_bracket -> 'failures');   -- 228 / F212
      EXCEPTION WHEN OTHERS THEN
        v_failures := v_failures || jsonb_build_object(
          'league_id', v_lg.id, 'sqlstate', SQLSTATE, 'error', SQLERRM);
        RAISE WARNING 'league_week_advance failed for league %: % (%)', v_lg.id, SQLERRM, SQLSTATE;
      END;
    END LOOP;

    EXIT WHEN v_pass < c_batch OR v_loops >= c_max_loops;
  END LOOP;

  RETURN jsonb_build_object(
    'at',              p_now,
    'scope',           p_league_id,
    'leagues',         v_leagues,
    'opened',          v_opened,
    'closed',          v_closed,
    'matchups_live',   v_matchups,
    'carried',         v_carried,
    'carries',         v_carries,
    'unstamped_weeks', v_unstamped,
    'brackets',        v_brackets,
    'bracket_failures', v_bracket_failures,
    'bracket_blocked', v_bracket_blocked,
    'bracket_waiting', v_bracket_waiting,
    'failures',        v_failures,
    'loops',           v_loops,
    'reason', CASE
      WHEN v_leagues = 0 THEN 'no_in_season_leagues'
      WHEN v_opened + v_closed + jsonb_array_length(v_brackets) = 0 THEN 'nothing_due'
      ELSE NULL END);
END;
$$;
REVOKE EXECUTE ON FUNCTION league_week_advance(TIMESTAMPTZ, UUID)
  FROM PUBLIC, anon, authenticated;

-- finalize_matchups — 216_lost_scores.sql:504 FILE TEXT, 1 hunk (+5 / -0).
CREATE OR REPLACE FUNCTION finalize_matchups(
  p_now       TIMESTAMPTZ DEFAULT now(),
  p_league_id UUID        DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c_batch     CONSTANT INTEGER := 25;
  c_max_loops CONSTANT INTEGER := 40;
  v_seen         UUID[] := '{}';
  v_loops        INTEGER := 0;
  v_pass         INTEGER;
  v_lg           RECORD;
  v_league       public.leagues;
  v_settings     JSONB;
  v_mode         TEXT;
  v_lw           RECORD;
  v_g            RECORD;
  v_m            RECORD;
  v_res          TEXT;
  v_cnt          INTEGER;
  v_twr          INTEGER;
  v_median       NUMERIC;
  v_matchups     INTEGER;
  v_pend         JSONB;
  v_w            RECORD;
  v_finalized    INTEGER := 0;
  v_lg_finalized INTEGER := 0;
  v_lg_report    JSONB := '[]'::jsonb;
  v_leagues      INTEGER := 0;
  v_report       JSONB := '[]'::jsonb;
  v_skipped      JSONB := '[]'::jsonb;
  v_failures     JSONB := '[]'::jsonb;
  v_live_past    JSONB := '[]'::jsonb;
  v_weeks        INTEGER[];
  v_bracket      JSONB;
  v_brackets     JSONB := '[]'::jsonb;
  v_bracket_failures JSONB := '[]'::jsonb;
  v_bracket_blocked  JSONB := '[]'::jsonb;
  v_bracket_waiting  JSONB := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'finalize_matchups: a job RPC is run by pg_cron or the service role, never by a signed-in user'
      USING ERRCODE = '42501';
  END IF;

  PERFORM public.job_pause_note_internal('week-finalize', p_league_id, p_now);   -- 183 / L.G1.3 (TD4)

  LOOP
    v_loops := v_loops + 1;
    v_pass := 0;

    -- Claim LEAGUES with a due week (rule 8: the league row first).
    FOR v_lg IN
      SELECT l.id
      FROM public.leagues l
      WHERE l.status IN ('in_season', 'playoffs')
        AND l.deleted_at IS NULL
        AND (p_league_id IS NULL OR l.id = p_league_id)
        AND NOT (l.id = ANY (v_seen))
        AND NOT public.job_paused_internal('week-finalize', l.id)   -- 183 / L.G1.3 (TD4)
        AND EXISTS (
          SELECT 1
          FROM public.league_weeks lw
          JOIN public.nfl_weeks w ON w.season = lw.season AND w.week = lw.week
          WHERE lw.league_id = l.id AND lw.season = l.season
            AND (   (lw.status = 'correction_window' AND w.correction_window_ends_at <= p_now)
                 OR (lw.status = 'live'              AND w.last_game_ends_at IS NULL
                                                    AND w.correction_window_ends_at <= p_now)))
      ORDER BY l.id
      LIMIT c_batch
      FOR UPDATE SKIP LOCKED
    LOOP
      v_pass := v_pass + 1;
      v_seen := v_seen || v_lg.id;
      v_leagues := v_leagues + 1;

      -- F244: the league's count/report accumulate in LOCALS and merge only
      -- after the subtransaction COMMITS (a later week's raise rolls the
      -- league's writes back; PL/pgSQL keeps variables — the report must not).
      v_lg_finalized := 0;
      v_lg_report := '[]'::jsonb;
      BEGIN
        SELECT l.* INTO v_league FROM public.leagues l WHERE l.id = v_lg.id;
        v_settings  := COALESCE(v_league.settings, '{}'::jsonb);
        v_mode      := COALESCE(v_settings ->> 'schedule_mode', 'h2h');

        -- LOUD (F238, the other side): live weeks past their window are not
        -- finalizable — the advance job could not close them.
        SELECT array_agg(lw.week ORDER BY lw.week) INTO v_weeks
        FROM public.league_weeks lw
        JOIN public.nfl_weeks w ON w.season = lw.season AND w.week = lw.week
        WHERE lw.league_id = v_lg.id AND lw.season = v_league.season
          AND lw.status = 'live' AND w.last_game_ends_at IS NULL
          AND w.correction_window_ends_at <= p_now;
        IF v_weeks IS NOT NULL THEN
          v_live_past := v_live_past || jsonb_build_object('league_id', v_lg.id, 'weeks', to_jsonb(v_weeks));
        END IF;

        FOR v_lw IN
          SELECT lw.id, lw.week, w.correction_window_ends_at
          FROM public.league_weeks lw
          JOIN public.nfl_weeks w ON w.season = lw.season AND w.week = lw.week
          WHERE lw.league_id = v_lg.id
            AND lw.season = v_league.season
            AND lw.status = 'correction_window'
            AND w.correction_window_ends_at <= p_now
          ORDER BY lw.week
          FOR UPDATE OF lw
        LOOP
          -- (a) §23.2: every non-postponed game of the week final, at run time.
          SELECT * INTO v_g FROM public.week_games_state_internal(v_league.season, v_lw.week);
          IF NOT v_g.all_final THEN
            v_skipped := v_skipped || jsonb_build_object(
              'league_id', v_lg.id, 'week', v_lw.week, 'reason', 'games_not_final',
              'total', v_g.total_games, 'final', v_g.final_games,
              'postponed', v_g.postponed_games, 'open', v_g.open_games);
            RAISE NOTICE 'finalize_matchups: league % week % not finalized — % of % in-week games final (% postponed, % open); no league state advances on partial data (§23.2)',
              v_lg.id, v_lw.week, v_g.final_games, v_g.total_games - v_g.postponed_games, v_g.postponed_games, v_g.open_games;
            CONTINUE;
          END IF;
          IF public.league_restore_hold_internal(v_lg.id, p_now) IS NOT NULL THEN   -- 212 / F716 (R1755): the RESTORE WINDOW — a league restored in the last 30 minutes waits, so its scoring catch-up lands first
            v_skipped := v_skipped || jsonb_build_object('league_id', v_lg.id, 'week', v_lw.week, 'reason', 'recently_restored', 'restored_at', v_league.restored_at, 'remaining_seconds', public.league_restore_hold_internal(v_lg.id, p_now));   -- 212 / F716 (R1755)
            RAISE NOTICE 'finalize_matchups: league % week % not finalized — the league was restored at % and waits out the 30-minute restore window (% s left), so the restore''s scoring catch-up lands first (R1755)', v_lg.id, v_lw.week, v_league.restored_at, public.league_restore_hold_internal(v_lg.id, p_now);   -- 212 / F716 (R1755)
            CONTINUE;   -- 212 / F716 (R1755)
          END IF;   -- 212 / F716 (R1755)

          v_matchups := 0;

          -- (b)/(c) THE PENDING SHAPES, BY NAME — 117's
          --     `week_results_pending_internal` (D137: ONE reading of
          --     "pending" for finalization AND the rebuild; called, never
          --     copied): h2h — a NULL score on ANY matchup, overridden or
          --     not (E61, R792); total_points — ANY seated team without a
          --     result row (R788). The week is SKIPPED BY NAME and stays
          --     `correction_window`; nothing is coerced to 0.00.
          v_pend := public.week_results_pending_internal(v_lg.id, v_league.season, v_lw.week);
          IF v_pend IS NOT NULL THEN
            v_skipped := v_skipped || (jsonb_build_object('league_id', v_lg.id, 'week', v_lw.week) || v_pend);
            RAISE NOTICE 'finalize_matchups: league % week % not finalized — % (pending; absence is not a score — E61/§23.2; never coerced to 0.00)',
              v_lg.id, v_lw.week, v_pend ->> 'reason';
            CONTINUE;
          END IF;
          v_pend := public.week_scores_owed_internal(v_lg.id, v_league.season, v_lw.week);   -- 216 / F863 (F859 / F860 / F256(b)): the week's lines moved since its scores were last closed
          IF v_pend IS NOT NULL THEN   -- 216 / F863
            v_skipped := v_skipped || (jsonb_build_object('league_id', v_lg.id, 'week', v_lw.week) || v_pend);   -- 216 / F863
            RAISE WARNING 'finalize_matchups: league % week % not finalized — a score is still owed (%): the close-of-week pass has not scored the lines as they stand; retried next run', v_lg.id, v_lw.week, v_pend ->> 'reason';   -- 216 / F863
            CONTINUE;   -- 216 / F863
          END IF;   -- 216 / F863

          IF v_mode = 'h2h' THEN
            -- Results per matchup (E38: two decimals, ties are ties — 117's
            -- `matchup_result_internal` is the ONE derivation, shared with
            -- the rebuild's drift check); an overridden cell is never
            -- touched (§22.2).
            FOR v_m IN
              SELECT m.* FROM public.matchups m
              WHERE m.league_id = v_lg.id AND m.season = v_league.season AND m.week = v_lw.week
              ORDER BY m.round_type, m.id
              FOR UPDATE
            LOOP
              v_res := public.matchup_result_internal(v_m.home_score, v_m.away_score, v_m.away_team_id);
              IF v_m.is_overridden THEN
                -- The cell stands: scores untouched, an overridden result
                -- untouched; a NULL result is read from the overridden scores.
                UPDATE public.matchups
                SET status = 'final', result = COALESCE(v_m.result, v_res), updated_at = p_now
                WHERE id = v_m.id;
              ELSE
                UPDATE public.matchups
                SET status = 'final', result = v_res, updated_at = p_now
                WHERE id = v_m.id;
              END IF;
              v_matchups := v_matchups + 1;
            END LOOP;
          END IF;

          -- (c)/(d) THE RESULTS MATH — 117's `week_results_write_internal`
          --     (D137: the ONE writer of `team_week_results` for a closed
          --     week; `rebuild_team_week_results` calls the same helper and
          --     pgTAP 065 pins the two byte-identical): the h2h rows from the
          --     now-final matchups (PF once; the primary + the `secondary`
          --     row; the shape guards), the total_points rows flipped
          --     `is_final`, the EXACT median (E39) compared and its cells
          --     written. `median` is NULL when median_game is off or the
          --     week is a playoff week.
          SELECT * INTO v_w FROM public.week_results_write_internal(v_lg.id, v_league.season, v_lw.week);
          v_twr := v_w.results;
          v_median := v_w.median;

          -- (e) the week → final (F4's last legal step).
          UPDATE public.league_weeks
          SET status = 'final', finalized_at = p_now, median_score = v_median
          WHERE id = v_lw.id;
          GET DIAGNOSTICS v_cnt = ROW_COUNT;
          IF v_cnt <> 1 THEN
            RAISE EXCEPTION 'finalize_matchups: finalizing week % of league % touched % rows, expected 1', v_lw.week, v_lg.id, v_cnt
              USING ERRCODE = 'P0001';
          END IF;

          -- E43: the system note when a postponed game was excluded.
          IF v_g.postponed_games > 0 THEN
            INSERT INTO public.league_chat (league_id, user_id, message, context, is_system)
            VALUES (v_lg.id, NULL,
              'Week ' || v_lw.week || ' is final without the postponed game' ||
              CASE WHEN v_g.postponed_games > 1 THEN 's ' ELSE ' ' END || v_g.postponed_list ||
              ' — players in a game moved out of the week score 0 for the week. The commissioner can change a result.',
              'league', TRUE);
          END IF;

          v_lg_finalized := v_lg_finalized + 1;
          v_lg_report := v_lg_report || jsonb_build_object(
            'league_id', v_lg.id, 'week', v_lw.week, 'schedule_mode', v_mode,
            'matchups_final', v_matchups, 'results', v_twr,
            'median_score', v_median,
            'postponed_excluded', v_g.postponed_games);
        END LOOP;

        -- 118 (Q39 (D)/(E), the CORRECTION CLOSE): the bracket / champion
        -- consequences after this league's weeks — every claim, idempotent:
        -- the round rebuilt from FINAL results when a correction moved a
        -- seed; the champion + `complete` at the last week's final (rank 1
        -- through the full chain when there is no bracket — (C)/(D)). Guarded
        -- so a bracket problem is LOUD (`bracket_failures` + WARNING) and
        -- RETRIED next run — never a rollback of the week's finalization.
        BEGIN
          v_bracket := public.playoff_bracket_sync_internal(v_lg.id, p_now);
          IF v_bracket ? 'action' THEN
            v_brackets := v_brackets || (jsonb_build_object('league_id', v_lg.id) || v_bracket);
          -- R841: a bracket a HUMAN must unblock (a seedless playoff row; a
          -- played round the prior verdict moved under — R839) is named on
          -- the hourly payload + WARNING; one WAITING on pending scores
          -- (R840, §23.2/E61) likewise — retried next run. The calendar
          -- `waiting_*` states (the prior stage not yet rolled) are the
          -- every-hour normal and stay out of the payload.
          ELSIF v_bracket ->> 'reason' IN ('bracket_foreign_rows', 'rebuild_refused_round_played') THEN
            v_bracket_blocked := v_bracket_blocked || (jsonb_build_object('league_id', v_lg.id) || v_bracket);
            RAISE WARNING 'finalize_matchups: league % playoff bracket BLOCKED at round % — % (a commissioner must act — M6 §10; retried next run)', v_lg.id, v_bracket ->> 'round', v_bracket ->> 'reason';
          ELSIF v_bracket ->> 'reason' = 'bracket_waiting' THEN
            v_bracket_waiting := v_bracket_waiting || (jsonb_build_object('league_id', v_lg.id) || v_bracket);
            RAISE WARNING 'finalize_matchups: league % playoff bracket round % WAITING — the prior stage holds pending scores % (§23.2/E61: never seeded from an absent score; retried next run)', v_lg.id, v_bracket ->> 'round', v_bracket -> 'pending';
          END IF;
        EXCEPTION WHEN OTHERS THEN
          v_bracket_failures := v_bracket_failures || jsonb_build_object(
            'league_id', v_lg.id, 'sqlstate', SQLSTATE, 'error', SQLERRM);
          RAISE WARNING 'finalize_matchups: playoff bracket sync failed for league %: % (%) — retried next run', v_lg.id, SQLERRM, SQLSTATE;
        END;
        v_bracket := public.losers_bracket_sync_report_internal(v_lg.id, p_now);   -- 228 / F212: the losers bracket, after the title bracket and in its own guard
        v_brackets := v_brackets || (v_bracket -> 'brackets');   -- 228 / F212
        v_bracket_blocked := v_bracket_blocked || (v_bracket -> 'blocked');   -- 228 / F212
        v_bracket_waiting := v_bracket_waiting || (v_bracket -> 'waiting');   -- 228 / F212
        v_bracket_failures := v_bracket_failures || (v_bracket -> 'failures');   -- 228 / F212
      EXCEPTION WHEN OTHERS THEN
        v_failures := v_failures || jsonb_build_object(
          'league_id', v_lg.id, 'sqlstate', SQLSTATE, 'error', SQLERRM);
        RAISE WARNING 'finalize_matchups failed for league %: % (%)', v_lg.id, SQLERRM, SQLSTATE;
        -- F244: everything this league reported ROLLED BACK with it.
        v_lg_finalized := 0;
        v_lg_report := '[]'::jsonb;
      END;
      -- F244: merge only what COMMITTED.
      v_finalized := v_finalized + v_lg_finalized;
      v_report := v_report || v_lg_report;
    END LOOP;

    EXIT WHEN v_pass < c_batch OR v_loops >= c_max_loops;
  END LOOP;

  RETURN jsonb_build_object(
    'at',               p_now,
    'scope',            p_league_id,
    'leagues',          v_leagues,
    'finalized',        v_finalized,
    'weeks',            v_report,
    'skipped',          v_skipped,
    'live_past_window', v_live_past,
    'brackets',         v_brackets,
    'bracket_failures', v_bracket_failures,
    'bracket_blocked',  v_bracket_blocked,
    'bracket_waiting',  v_bracket_waiting,
    'failures',         v_failures,
    'loops',            v_loops,
    'reason', CASE
      WHEN v_leagues = 0 THEN 'nothing_due'
      WHEN v_finalized = 0 AND jsonb_array_length(v_brackets) = 0 THEN 'nothing_finalized'
      ELSE NULL END);
END;
$$;
REVOKE EXECUTE ON FUNCTION finalize_matchups(TIMESTAMPTZ, UUID)
  FROM PUBLIC, anon, authenticated;

-- score_bracket_resync — 172_league_stat_corrections.sql:1070 FILE TEXT, 1 hunk (+2 / -1).
CREATE OR REPLACE FUNCTION score_bracket_resync(
  p_league_id UUID,
  p_now       TIMESTAMPTZ
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_league public.leagues;
BEGIN
  IF auth.uid() IS NOT NULL OR coalesce(auth.role(), '') IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'score_bracket_resync: the score worker''s door (service role), never a signed-in or anonymous caller''s'
      USING ERRCODE = '42501';
  END IF;
  IF p_league_id IS NULL OR p_now IS NULL THEN
    RAISE EXCEPTION 'score_bracket_resync: p_league_id and p_now are required'
      USING ERRCODE = '22023';
  END IF;
  -- Rule 8: the league row first — the same order the hourly jobs take.
  SELECT l.* INTO v_league FROM public.leagues l
  WHERE l.id = p_league_id AND l.deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'score_bracket_resync: league % not found', p_league_id
      USING ERRCODE = 'P0002';
  END IF;
  IF v_league.status NOT IN ('in_season', 'playoffs') THEN
    RETURN jsonb_build_object('league_id', p_league_id, 'reason', 'league_not_in_season', 'status', v_league.status);
  END IF;
  -- The ONE bracket writer (118 / 140), exactly as league_week_advance and
  -- finalize_matchups call it — idempotent; a played round is refused by
  -- name inside it (R839), never rewritten here.
  RETURN jsonb_build_object('league_id', p_league_id) || public.playoff_bracket_sync_internal(p_league_id, p_now)
         || jsonb_build_object('losers_bracket', public.losers_bracket_sync_report_internal(p_league_id, p_now));   -- 228 / F212
END;
$$;
REVOKE EXECUTE ON FUNCTION score_bracket_resync(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION score_bracket_resync(UUID, TIMESTAMPTZ) TO service_role;

-- league_playoff_bracket — 210_security_hardening_followups.sql:523 FILE TEXT, 1 hunk (+1 / -0).
CREATE OR REPLACE FUNCTION public.league_playoff_bracket(p_league_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_state    JSONB;
  v_st       JSONB;
  v_entrants JSONB;
  v_n        INTEGER;
  v_proj     JSONB := NULL;
  v_basis    JSONB := NULL;
  v_view     TEXT;
BEGIN
  IF (CASE WHEN auth.uid() IS NULL THEN NOT public.caller_is_server_internal()
           ELSE NOT public.is_league_member(p_league_id) END) THEN
    RAISE EXCEPTION 'league_playoff_bracket: only a member of the league may read its bracket'
      USING ERRCODE = '42501';
  END IF;
  v_state := public.playoff_bracket_state_internal(p_league_id);
  v_state := v_state || jsonb_build_object('losers_bracket', public.losers_bracket_state_internal(p_league_id, v_state));   -- 228 / F212

  IF v_state ->> 'kind' <> 'bracket' THEN
    RETURN v_state || jsonb_build_object('view', v_state ->> 'kind');
  END IF;

  IF (v_state ->> 'next_round')::int = 1 AND (v_state ->> 'status') = 'in_season' THEN
    v_st := public.league_standings_internal(p_league_id, TRUE);
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
             'team_id', x ->> 'team_id', 'seed', (x ->> 'rank')::int, 'line', (x ->> 'rank')::int)
             ORDER BY (x ->> 'rank')::int), '[]'::jsonb), count(*)::int
      INTO v_entrants, v_n
    FROM jsonb_array_elements(v_st -> 'standings') x
    WHERE (x ->> 'rank')::int <= (v_state ->> 'playoff_teams')::int;
    IF v_n = (v_state ->> 'playoff_teams')::int THEN
      v_proj := public.playoff_round_pairs_internal(v_entrants, (v_state ->> 'bracket_size')::int, 'seed');
    END IF;
    v_basis := jsonb_build_object(
      'projected',       TRUE,
      'weeks_final',     v_st -> 'weeks_final',
      'weeks_projected', v_st -> 'weeks_projected',
      'seeded',          v_n,
      'reason',          v_st -> 'reason');
    v_view := 'projected';
  ELSE
    v_view := 'bracket';
  END IF;

  RETURN v_state || jsonb_build_object(
    'view',              v_view,
    'projected_round_1', v_proj,
    'projection_basis',  v_basis);
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. The setting, on for every league still to be played (Chris 2026-12-21:
--    on by default, and his league switched on). `false` was written into
--    each league by the default of a switch that did nothing, so no choice
--    is overwritten; a missing key already reads as on. A finished league is
--    history and an archived one refuses every update (212) — neither is
--    touched.
-- ---------------------------------------------------------------------------
UPDATE public.leagues
SET settings = jsonb_set(settings, '{consolation_bracket}', 'true'::jsonb)
WHERE deleted_at IS NULL
  AND status <> 'complete'
  AND settings -> 'consolation_bracket' = 'false'::jsonb;
