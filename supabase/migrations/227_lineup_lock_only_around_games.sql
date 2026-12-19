-- ============================================================================
-- 227 — the lineup-lock job does its work only around games
-- ============================================================================
-- Chris 2026-12-19, verbatim: "Why would it need to run that every minute? It
-- should just lock the players based on the game times. It should know when
-- the games are starting and just lock them when that time occurs. It doesn't
-- need to run a thing every minute to know that a game scheduled for 10 a.m.
-- is going to start at 10 a.m."
--
-- WHAT WAS TRUE BEFORE THIS FILE, AND STAYS TRUE
--   The lock itself already follows the game time and never waited on a job:
--   `set_lineup_internal` refuses a move the instant the player's
--   `nfl_games.kickoff_at` has passed, and adds, drops, waivers and trades ask
--   `pool_game_lock_player_internal` at the moment of the action. No function,
--   view or policy reads `league_player_pool.locked_until`, the
--   `locked_in_game` state or `team_lineups.locked_at` to decide anything
--   (§14: "the pool view of the same games table, never the decider").
--
--   ONE THING THE TICK WRITES IS READ BY A DECIDER (review R1840): the
--   kickoff recorded on each starter (`team_lineups.starters[].kickoff_at`).
--   `lineup_played_internal` (200) reads it — "he started in a game that
--   kicked off" — and that feeds the add / drop / waiver / trade lock and
--   `lineup_kept_starter_internal`. The cadence below is still safe for it:
--   a record only counts once it holds a real kickoff that has passed, and
--   the tick never rewrites one of those; a record left stale BEFORE kickoff
--   (a flexed game, a player who changed NFL team) is refreshed by the sweep
--   and then every minute from kickoff − 15 minutes, which is where it stood
--   under the every-minute job for any change made a minute or more before
--   kickoff; and every decider also reads the player's own team's kickoff
--   from `nfl_games`, so a stale record cannot unlock a player whose game
--   has started.
--
-- WHAT THE JOB IS FOR
--   `lineup_lock_tick` is bookkeeping around that lock: the "in a game" mark
--   on free agents, the kickoff recorded on each starter, a lineup for a team
--   with no manager (autopilot), and one realtime message so open pages
--   update. It ran every minute of every day — measured in production on
--   2026-12-19 at ~280 ms a run with ONE league (13,804 runs), a cost that
--   grows with every league, almost all of it spent when no game is near.
--
-- WHAT CHANGES
--   pg_cron still looks at the clock each minute (it has no "at kickoff"
--   alarm that follows a schedule change), but the look is one small read.
--   The tick itself runs only when `lineup_lock_due_reason` names a reason:
--     game_window   a game is within 15 minutes of kickoff or under way
--                   (224's `live_game_window_open`, asked for EVERY season on
--                   the calendar — the tick serves leagues of any season, not
--                   only the one the live poll is in; review R1841) — every
--                   minute, exactly as before this file;
--     week_release  a week's lock release (`week_lock_release_internal`) fell
--                   in the last 10 minutes — every minute for that tail, so
--                   free agents come unlocked on screen when the week's last
--                   game ends, as before;
--     sweep         otherwise once every 15 minutes — a rescheduled game, a
--                   roster change on a team with no manager, the week turning
--                   over. Due 14 min 45 s after the last one, so pg_cron's
--                   start-time jitter cannot push it to the 16th minute
--                   (224's R1824 lesson).
--   `lineup_lock_tick` is NOT touched: same body, same signature, same
--   grants, so every lock test (064 §D and the rest) holds unchanged.
--
-- THE TWO STAMPS
--   `system_flags.lineup_lock_ran` {ran_at, reason, leagues, failures} is
--   written by EVERY run of the tick — the record that it ran, and why
--   (pg_cron discards the job body's return value). Nothing decides from it.
--   `system_flags.lineup_lock_sweep` {ran_at, reason} times the sweep. It is
--   written by a run OUTSIDE a game window (week_release or sweep) that
--   served every league: a run inside a game window does not write it, so
--   the first minute after a window closes is a sweep at once; and a run
--   that reported a league under `failures[]`, or visited fewer leagues than
--   are in season (one was row-locked and skipped), does not write it, so
--   the next minute tries again as it did before this file. A stamp ahead of
--   the clock never silences the job (it reads as due).
--
-- FAILURE
--   A tick that raises aborts the job's transaction: no stamp, the run shows
--   failed in cron.job_run_details, and the next minute tries again — today's
--   behaviour. A league the tick reports under `failures[]` or skipped for a
--   row lock is retried the next minute (see the stamps above).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Why the tick should run now, or NULL
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lineup_lock_due_reason(p_now TIMESTAMPTZ)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $fn$
DECLARE
  c_sweep        CONSTANT INTERVAL := interval '14 minutes 45 seconds';
  c_release_tail CONSTANT INTERVAL := interval '10 minutes';
  v_last         TIMESTAMPTZ;
BEGIN
  IF p_now IS NULL THEN
    RAISE EXCEPTION 'lineup_lock_due_reason: p_now is required (the injected instant, D291)'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM (SELECT DISTINCT w.season FROM public.nfl_weeks w) s
     WHERE public.live_game_window_open(p_now, s.season)
  ) THEN
    RETURN 'game_window';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM (SELECT public.week_lock_release_internal(w.last_game_ends_at, w.starts_at) AS released_at
              FROM public.nfl_weeks w) r
     WHERE r.released_at <= p_now
       AND r.released_at >  p_now - c_release_tail
  ) THEN
    RETURN 'week_release';
  END IF;

  SELECT f.updated_at INTO v_last
    FROM public.system_flags f
   WHERE f.key = 'lineup_lock_sweep';
  IF v_last IS NULL OR v_last <= p_now - c_sweep OR v_last > p_now THEN
    RETURN 'sweep';
  END IF;

  RETURN NULL;
END;
$fn$;

COMMENT ON FUNCTION public.lineup_lock_due_reason(TIMESTAMPTZ) IS
  'Migration 227: why lineup_lock_tick should run at p_now, or NULL. game_window — live_game_window_open(p_now, season) for some season in nfl_weeks (a game within 15 minutes of kickoff or under way; 224''s rule, asked per season because the tick serves leagues of any season). week_release — some nfl_weeks row''s week_lock_release_internal(last_game_ends_at, starts_at) lies in (p_now − 10 min, p_now]. sweep — system_flags.lineup_lock_sweep is absent, at least 14 min 45 s old, or ahead of p_now. Read-only; decides only WHEN the bookkeeping pass runs — the lock itself is judged from nfl_games at the moment of each action and never reads this.';

REVOKE EXECUTE ON FUNCTION public.lineup_lock_due_reason(TIMESTAMPTZ)
  FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. The job body
-- ---------------------------------------------------------------------------
-- SECURITY INVOKER like 224's cron_wake_* bodies: the caller is pg_cron's
-- postgres, which owns lineup_lock_tick and system_flags. EXECUTE is revoked
-- from every API role — the harness and the operator's run-now keep calling
-- lineup_lock_tick itself (D291, 183).
CREATE OR REPLACE FUNCTION public.cron_lineup_lock(p_now TIMESTAMPTZ DEFAULT now())
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $fn$
DECLARE
  v_reason   TEXT := public.lineup_lock_due_reason(p_now);
  v_tick     JSONB;
  v_expected INTEGER;
  v_complete BOOLEAN;
BEGIN
  IF v_reason IS NULL THEN
    RETURN jsonb_build_object('ran', FALSE, 'reason', NULL, 'at', p_now);
  END IF;

  -- The leagues the tick is for (its own selection, 181), counted BEFORE it
  -- runs: one it could not row-lock is skipped silently, and shows only as a
  -- visited count below this.
  SELECT count(*)::int INTO v_expected
    FROM public.leagues l
   WHERE l.status IN ('in_season', 'playoffs')
     AND l.deleted_at IS NULL;

  v_tick := public.lineup_lock_tick(p_now);

  v_complete := jsonb_array_length(COALESCE(v_tick -> 'failures', '[]'::jsonb)) = 0
            AND COALESCE((v_tick ->> 'leagues')::int, 0) >= v_expected;

  INSERT INTO public.system_flags (key, value, updated_at)
  VALUES ('lineup_lock_ran',
          jsonb_build_object('ran_at', p_now, 'reason', v_reason,
                             'leagues', v_tick -> 'leagues',
                             'failures', jsonb_array_length(COALESCE(v_tick -> 'failures', '[]'::jsonb))),
          p_now)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at;

  IF v_reason <> 'game_window' AND v_complete THEN
    INSERT INTO public.system_flags (key, value, updated_at)
    VALUES ('lineup_lock_sweep', jsonb_build_object('ran_at', p_now, 'reason', v_reason), p_now)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at;
  END IF;

  RETURN jsonb_build_object('ran', TRUE, 'reason', v_reason, 'at', p_now,
                            'complete', v_complete, 'tick', v_tick);
END;
$fn$;

COMMENT ON FUNCTION public.cron_lineup_lock(TIMESTAMPTZ) IS
  'Migration 227: the lineup-lock job body (every minute). Runs lineup_lock_tick(p_now) ONLY when lineup_lock_due_reason(p_now) names a reason (game_window / week_release / sweep); otherwise returns {ran: false} having read the clock and nothing else. Every run stamps system_flags.lineup_lock_ran {ran_at, reason, leagues, failures}; a run outside a game window that served every league (no failures[], visited >= the in-season count) also stamps system_flags.lineup_lock_sweep {ran_at, reason}, which times the next sweep. Returns {ran, reason, at, complete, tick}. A tick that raises propagates: no stamp, and the next minute tries again. SECURITY INVOKER (the caller is pg_cron''s postgres); EXECUTE revoked from every API role.';

REVOKE EXECUTE ON FUNCTION public.cron_lineup_lock(TIMESTAMPTZ)
  FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. The job — unschedule-first (124 / 068), idempotent
-- ---------------------------------------------------------------------------
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'lineup-lock') THEN
    PERFORM cron.unschedule('lineup-lock');
  END IF;
  PERFORM cron.schedule('lineup-lock', '* * * * *',
    'SELECT public.cron_lineup_lock()');
END;
$do$;
