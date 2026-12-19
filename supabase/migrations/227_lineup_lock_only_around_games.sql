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
--     game_window   a game of the season is within 15 minutes of kickoff or
--                   under way (224's `live_game_window_open`) — every minute,
--                   exactly as before this file;
--     week_release  a week's lock release (`week_lock_release_internal`) fell
--                   in the last 10 minutes — every minute for that tail, so
--                   free agents come unlocked on screen when the week's last
--                   game ends, as before;
--     sweep         otherwise once every 15 minutes — a rescheduled game, a
--                   roster change on a team with no manager, the week turning
--                   over.
--   `lineup_lock_tick` is NOT touched: same body, same signature, same
--   grants, so every lock test (064 §D and the rest) holds unchanged.
--
-- THE SWEEP'S STAMP
--   `system_flags.lineup_lock_sweep` {ran_at, reason} is written by a run
--   OUTSIDE a game window (week_release or sweep). Runs inside a game window
--   do not write it — nothing reads it there — so the first minute after a
--   window closes is a sweep at once. A stamp ahead of the clock never
--   silences the job (it reads as due).
--
-- FAILURE
--   A tick that raises aborts the job's transaction: no stamp, the run shows
--   failed in cron.job_run_details, and the next minute tries again — today's
--   behaviour. A league the tick reports under `failures[]` or skipped for a
--   row lock is retried at the next run (the next minute in a game window or
--   release tail, at most 15 minutes otherwise).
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
  c_sweep        CONSTANT INTERVAL := interval '15 minutes';
  c_release_tail CONSTANT INTERVAL := interval '10 minutes';
  v_last         TIMESTAMPTZ;
BEGIN
  IF p_now IS NULL THEN
    RAISE EXCEPTION 'lineup_lock_due_reason: p_now is required (the injected instant, D291)'
      USING ERRCODE = '22023';
  END IF;

  IF public.live_game_window_open(p_now) THEN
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
  'Migration 227: why lineup_lock_tick should run at p_now, or NULL. game_window — live_game_window_open(p_now) (a game of the season within 15 minutes of kickoff or under way; 224). week_release — some nfl_weeks row''s week_lock_release_internal(last_game_ends_at, starts_at) lies in (p_now − 10 min, p_now]. sweep — system_flags.lineup_lock_sweep is absent, at least 15 minutes old, or ahead of p_now. Read-only; decides only WHEN the bookkeeping pass runs — the lock itself is judged from nfl_games at the moment of each action and never reads this.';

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
  v_reason TEXT := public.lineup_lock_due_reason(p_now);
  v_tick   JSONB;
BEGIN
  IF v_reason IS NULL THEN
    RETURN jsonb_build_object('ran', FALSE, 'reason', NULL, 'at', p_now);
  END IF;

  v_tick := public.lineup_lock_tick(p_now);

  IF v_reason <> 'game_window' THEN
    INSERT INTO public.system_flags (key, value, updated_at)
    VALUES ('lineup_lock_sweep', jsonb_build_object('ran_at', p_now, 'reason', v_reason), p_now)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at;
  END IF;

  RETURN jsonb_build_object('ran', TRUE, 'reason', v_reason, 'at', p_now, 'tick', v_tick);
END;
$fn$;

COMMENT ON FUNCTION public.cron_lineup_lock(TIMESTAMPTZ) IS
  'Migration 227: the lineup-lock job body (every minute). Runs lineup_lock_tick(p_now) ONLY when lineup_lock_due_reason(p_now) names a reason (game_window / week_release / sweep); otherwise returns {ran: false} having read the clock and nothing else. A run outside a game window stamps system_flags.lineup_lock_sweep {ran_at, reason}. Returns {ran, reason, at, tick}. A tick that raises propagates: no stamp, and the next minute tries again. SECURITY INVOKER (the caller is pg_cron''s postgres); EXECUTE revoked from every API role.';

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
