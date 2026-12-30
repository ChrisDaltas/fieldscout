-- ============================================================================
-- 234 — adding a manager: tell them, and keep a team's invite link alive
-- (spec §7.2, §7.2.1; League Import stage 2)
--
-- Chris 2026-12-29 ("yes to both"): a commissioner who adds someone by search
-- puts them on the team RIGHT AWAY; they get a notification and may leave.
--   1. assign_manager — notifies the person seated (they were never told).
--   2. remove_manager — a takeover notifies the successor the same way.
--   3. league_invites.expires_at defaults to 365 days (was 14): a league may
--      be set up months before its season. A link can still be revoked at any
--      time. Invites already out keep the date they were given.
--
-- Both bodies are 199's FILE TEXT (the newest definition of each) plus the
-- marked "234" hunks. Same signatures and results, so CREATE OR REPLACE keeps
-- every grant. App code works on either side of this migration.
-- ============================================================================

ALTER TABLE league_invites
  ALTER COLUMN expires_at SET DEFAULT NOW() + INTERVAL '365 days';

CREATE OR REPLACE FUNCTION assign_manager(
  p_league_id UUID,
  p_team_id UUID,
  p_user_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_league RECORD;
  v_actor_role TEXT;
  v_team RECORD;
  v_open_stint UUID;
  v_existing RECORD;
  v_member_id UUID;
  v_actor_name TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'assign_manager: must be signed in'
      USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_league_commish(p_league_id) THEN
    RAISE EXCEPTION 'assign_manager: not a commissioner of this league'
      USING ERRCODE = '42501';
  END IF;

  SELECT l.id, l.name, l.faab_budget INTO v_league
  FROM public.leagues l
  WHERE l.id = p_league_id AND l.deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'assign_manager: league % not found', p_league_id
      USING ERRCODE = 'P0002';
  END IF;

  -- RE-GATE UNDER THE LOCK (R93) — see add_placeholder_seat.
  SELECT lm.role INTO v_actor_role
  FROM public.league_members lm
  WHERE lm.league_id = p_league_id AND lm.user_id = v_uid;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('commissioner', 'co_commissioner') THEN
    RAISE EXCEPTION 'assign_manager: not a commissioner of this league'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'assign_manager: user_id is required'
      USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM public.profiles p WHERE p.id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'assign_manager: no such FieldScout account'
      USING ERRCODE = 'P0001';
  END IF;

  -- teams AFTER leagues (lock order), scoped to this league (R86).
  SELECT t.id, t.name, t.status INTO v_team
  FROM public.teams t
  WHERE t.id = p_team_id AND t.league_id = p_league_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'assign_manager: that franchise is not part of this league'
      USING ERRCODE = 'P0001';
  END IF;

  -- Already seated somewhere in this league? UNIQUE(league_id, user_id)
  -- would otherwise surface as an opaque 23505.
  SELECT lm.id, lm.team_id INTO v_existing
  FROM public.league_members lm
  WHERE lm.league_id = p_league_id AND lm.user_id = p_user_id;
  IF FOUND THEN
    IF v_existing.team_id = p_team_id THEN
      -- Idempotent (D63): already this franchise's manager.
      RETURN jsonb_build_object(
        'member_id', v_existing.id, 'team_id', p_team_id, 'already_seated', true);
    END IF;
    RAISE EXCEPTION 'assign_manager: that manager already has a team in this league — remove them from it first'
      USING ERRCODE = 'P0001';
  END IF;

  -- An occupied seat is never silently taken over: that would close the
  -- incumbent's stint with no outcome category and no notification.
  SELECT tm.id INTO v_open_stint
  FROM public.team_managers tm
  WHERE tm.team_id = p_team_id AND tm.ended_at IS NULL;
  IF FOUND THEN
    RAISE EXCEPTION 'assign_manager: that franchise already has a manager — remove them first (§7.2.1 takeover/vacate)'
      USING ERRCODE = 'P0001';
  END IF;

  BEGIN
    -- The ONE seating implementation (062, p_team_id path): stint first,
    -- placeholder FILL, owner_id + orphan resolution, faab re-seeded from
    -- the CURRENT budget.
    PERFORM public.seat_league_member_internal(
      p_league_id, p_user_id, v_league.faab_budget, p_team_id);
  EXCEPTION WHEN unique_violation THEN
    -- Lost the race against an in-flight claim on the same franchise (I6):
    -- friendly, never a raw 23505 → 500.
    RAISE EXCEPTION 'assign_manager: that seat was just claimed by someone else — refresh and try again'
      USING ERRCODE = 'P0001';
  END;

  SELECT lm.id INTO v_member_id
  FROM public.league_members lm
  WHERE lm.league_id = p_league_id AND lm.user_id = p_user_id;

  -- 169/L.E1.30 (F32) — THE RECEIPT: who now manages the franchise. `before`
  -- is the seat as the checks above proved it (no open stint — no manager).
  PERFORM public.draft_commish_receipt_internal(
    p_league_id, FALSE, 'assign_manager', 'assign_manager', 'team',
    p_team_id::text, NULL,
    jsonb_build_object('manager_user_id', NULL, 'team_status', v_team.status),
    jsonb_build_object('manager_user_id', p_user_id,
                       'team_status', (SELECT t.status FROM public.teams t WHERE t.id = p_team_id)),
    jsonb_build_object('member_id', v_member_id,
                       'team_name', (SELECT t.name FROM public.teams t WHERE t.id = p_team_id),
                       'affected_team_ids', jsonb_build_array(p_team_id)));

  -- 234 — the added manager is TOLD (Chris 2026-12-29: added right away, with
  -- a notification, free to leave). After the idempotent return above, so a
  -- retry never tells them twice; guarded, so it can never undo the seating.
  IF p_user_id <> v_uid THEN
    SELECT p.username INTO v_actor_name FROM public.profiles p WHERE p.id = v_uid;
    PERFORM public.notify_league_member_internal(
      p_user_id,
      'league_member',
      'You''re in ' || v_league.name,
      '@' || v_actor_name || ' added you as the manager of ' || v_team.name
        || '. If it''s not for you, you can leave the league.',
      jsonb_build_object(
        'league_id', p_league_id,
        'team_id', p_team_id,
        'event', 'added'));
  END IF;

  RETURN jsonb_build_object(
    'member_id', v_member_id, 'team_id', p_team_id, 'already_seated', false);
END;
$$;

CREATE OR REPLACE FUNCTION remove_manager(
  p_league_id UUID,
  p_member_id UUID,
  p_mode TEXT,
  p_successor_user_id UUID DEFAULT NULL,
  p_reason TEXT DEFAULT NULL,
  p_action_id UUID DEFAULT NULL      -- 199: unused (it was the retire arm's stamp); kept so the signature and every caller stay
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_league RECORD;
  v_target RECORD;
  v_actor_role TEXT;
  v_team RECORD;
  v_removed_user UUID;
  v_team_name TEXT;
  v_actor_name TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'remove_manager: must be signed in'
      USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_league_commish(p_league_id) THEN
    RAISE EXCEPTION 'remove_manager: not a commissioner of this league'
      USING ERRCODE = '42501';
  END IF;

  SELECT l.id, l.name, l.owner_id, l.faab_budget, l.status, l.season INTO v_league
  FROM public.leagues l
  WHERE l.id = p_league_id AND l.deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'remove_manager: league % not found', p_league_id
      USING ERRCODE = 'P0002';
  END IF;

  -- RE-GATE UNDER THE LOCK (R93) — see add_placeholder_seat. Also the ACTOR's
  -- exact role, which the creator anti-coup guard below keys on: a stale
  -- actor reading 'manager' would sail past a guard written for
  -- 'co_commissioner'.
  SELECT lm.role INTO v_actor_role
  FROM public.league_members lm
  WHERE lm.league_id = p_league_id AND lm.user_id = v_uid;
  IF v_actor_role IS NULL OR v_actor_role NOT IN ('commissioner', 'co_commissioner') THEN
    RAISE EXCEPTION 'remove_manager: not a commissioner of this league'
      USING ERRCODE = '42501';
  END IF;

  IF p_mode IS NULL OR p_mode NOT IN ('takeover', 'vacate') THEN
    RAISE EXCEPTION 'remove_manager: mode must be takeover or vacate (§7.2.1)'
      USING ERRCODE = '22023';
  END IF;

  SELECT lm.id, lm.user_id, lm.team_id, lm.role INTO v_target
  FROM public.league_members lm
  WHERE lm.id = p_member_id AND lm.league_id = p_league_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'remove_manager: no such member in this league'
      USING ERRCODE = '42501';
  END IF;

  -- §7.2 anti-coup (keyed on the CREATOR, not on role).
  IF v_actor_role = 'co_commissioner'
     AND v_target.user_id IS NOT NULL
     AND v_target.user_id = v_league.owner_id THEN
    RAISE EXCEPTION 'remove_manager: only the commissioner can remove the league creator (§7.2)'
      USING ERRCODE = '42501';
  END IF;

  -- Never leave the league headless (§7.2 "Exactly one commissioner").
  IF v_target.role = 'commissioner' THEN
    RAISE EXCEPTION 'remove_manager: transfer the commissioner role to another member before removing this manager (§7.2)'
      USING ERRCODE = 'P0001';
  END IF;

  -- 120 (R855): an UNMANAGED seat refuses takeover here as 063 wrote it and
  -- vacate stays idempotent.
  IF v_target.user_id IS NULL THEN
    IF p_mode = 'vacate' THEN
      -- Idempotent (D63): the seat is already an open placeholder.
      RETURN jsonb_build_object(
        'ok', true, 'mode', p_mode, 'member_id', v_target.id,
        'team_id', v_target.team_id, 'already_vacant', true);
    END IF;
    RAISE EXCEPTION 'remove_manager: that seat has no manager — use assign-manager to seat someone on it'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_target.team_id IS NULL THEN
    RAISE EXCEPTION 'remove_manager: that membership has no franchise to act on'
      USING ERRCODE = 'P0001';
  END IF;

  -- teams AFTER leagues (lock order).
  SELECT t.id, t.name, t.status INTO v_team
  FROM public.teams t
  WHERE t.id = v_target.team_id AND t.league_id = p_league_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'remove_manager: that membership has no franchise to act on'
      USING ERRCODE = 'P0001';
  END IF;

  v_removed_user := v_target.user_id;
  v_team_name := v_team.name;

  IF p_mode = 'takeover' THEN
    IF p_successor_user_id IS NULL THEN
      RAISE EXCEPTION 'remove_manager: takeover requires successor_user_id (§15.1)'
        USING ERRCODE = '22023';
    END IF;
    IF p_successor_user_id = v_removed_user THEN
      RAISE EXCEPTION 'remove_manager: the successor must be a different manager — use vacate to open the seat'
        USING ERRCODE = 'P0001';
    END IF;
    PERFORM 1 FROM public.profiles p WHERE p.id = p_successor_user_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'remove_manager: no such FieldScout account for the successor'
        USING ERRCODE = 'P0001';
    END IF;
    PERFORM 1 FROM public.league_members lm
    WHERE lm.league_id = p_league_id AND lm.user_id = p_successor_user_id;
    IF FOUND THEN
      RAISE EXCEPTION 'remove_manager: the successor already has a team in this league'
        USING ERRCODE = 'P0001';
    END IF;

    -- CLOSE BEFORE OPEN, same txn (F3). A missing open stint is a no-op,
    -- not an error (D63 — a retry after a partially-observed removal).
    UPDATE public.team_managers
    SET ended_at = now(),
        ended_week = NULL,            -- preseason (§12.22)
        end_reason = 'replaced',
        ended_by = v_uid
    WHERE team_id = v_team.id AND ended_at IS NULL;

    -- The cache row is UPDATEd IN PLACE — one league_members row per seat,
    -- always (§12.2). 146 (L.D2.6 / C72): faab re-seeded from the CURRENT
    -- budget only BEFORE the draft starts (v2.8.7 — balances track the
    -- budget until then); from `drafting` on the balance belongs to the
    -- franchise and the successor inherits it (§7.2.1(a) "inherits the
    -- franchise whole: … FAAB balance").
    UPDATE public.league_members
    SET user_id = p_successor_user_id,
        is_placeholder = FALSE,
        role = 'manager',             -- powers never inherit with a seat
        faab_balance = CASE WHEN v_league.status IN ('setup', 'scheduled')
                            THEN v_league.faab_budget ELSE faab_balance END
    WHERE id = v_target.id;

    -- Successor's stint (clock_timestamp — F3: never reuses a started_at).
    INSERT INTO public.team_managers (league_id, team_id, user_id, role, started_at)
    VALUES (p_league_id, v_team.id, p_successor_user_id, 'manager', clock_timestamp());

    UPDATE public.teams
    SET owner_id = p_successor_user_id,
        status = CASE WHEN status = 'orphaned' THEN 'active' ELSE status END,
        updated_at = now()
    WHERE id = v_team.id;
  ELSE
    -- vacate (§7.2.1(c)) — the stint closes with no successor.
    UPDATE public.team_managers
    SET ended_at = now(),
        ended_week = NULL,
        end_reason = 'kicked',
        ended_by = v_uid
    WHERE team_id = v_team.id AND ended_at IS NULL;

    -- 146 (L.D2.6 / C72): the open seat keeps the franchise's balance once
    -- the draft has started (the next manager inherits it through the seat
    -- fill); before the draft it re-seeds from the CURRENT budget (v2.8.7).
    UPDATE public.league_members
    SET user_id = NULL,
        is_placeholder = TRUE,        -- back to an open seat, team_id KEPT
        role = 'manager',
        faab_balance = CASE WHEN v_league.status IN ('setup', 'scheduled')
                            THEN v_league.faab_budget ELSE faab_balance END
    WHERE id = v_target.id;

    -- 'orphaned': the team lives on with no manager.
    -- owner_id moves to the acting commissioner (NOT NULL; leaving it on the
    -- removed user would let their profile deletion CASCADE the franchise).
    UPDATE public.teams
    SET status = 'orphaned',
        owner_id = v_uid,
        updated_at = now()
    WHERE id = v_team.id;

    -- 150 / F411 — §7.2.1(c): "pending waiver claims cancel". The removed
    -- manager's claims do not wait for whoever fills the seat next; the
    -- commissioner (who runs the orphaned team) can place new ones.
    -- (063's seven-key result is pinned byte for byte by pgTAP 068 I1/I3 —
    -- the cancellations are recorded on the claim rows, not in the result.)
    UPDATE public.waiver_claims c
    SET status = 'cancelled', result_reason = 'seat_vacated', cancelled_at = now(), cancelled_by = v_uid
    WHERE c.team_id = v_team.id AND c.status = 'pending';
  END IF;

  -- BOTH arms (R90): the removed user may own OTHER franchises in this league
  -- — every placeholder seat they minted while holding a commissioner role
  -- carries `owner_id = <them>` (add_placeholder_seat, item 3), as does every
  -- franchise they orphaned by vacating someone. Moving only THEIR OWN seat
  -- above would leave those owned by a proven non-member on
  -- `teams.owner_id REFERENCES profiles(id) ON DELETE CASCADE` (001:495):
  -- deleting that account would destroy the franchises outright AND — because
  -- `league_members.team_id` is ON DELETE SET NULL (052:67) — leave their
  -- cache rows with `team_id` NULL, a seat with no franchise, invisible to
  -- EVERY capacity count in the build. That is the exact shape the S2 policy
  -- removal / erratum v2.8.8 / D74(3) exists to make unrepresentable. The
  -- acting commissioner is the same recipient the vacate arm already uses.
  UPDATE public.teams
  SET owner_id = v_uid,
      updated_at = now()
  WHERE league_id = p_league_id
    AND owner_id = v_removed_user
    AND id <> v_team.id;

  -- 169/L.E1.30 (F32) — THE RECEIPT, one per removal, the outcome NAMED
  -- (§7.2.1: takeover / vacate). before / after are the seat as it stood
  -- and as it stands now (read back, never inferred).
  PERFORM public.draft_commish_receipt_internal(
    p_league_id, FALSE, 'remove_manager',
    CASE p_mode WHEN 'takeover' THEN 'replace_manager'
                ELSE 'vacate_seat' END,
    'team', v_team.id::text, p_reason,
    jsonb_build_object('manager_user_id', v_removed_user, 'team_status', v_team.status),
    jsonb_build_object(
      'manager_user_id', (SELECT lm.user_id FROM public.league_members lm WHERE lm.id = v_target.id),
      'team_status',     (SELECT t.status FROM public.teams t WHERE t.id = v_team.id)),
    jsonb_build_object('mode', p_mode, 'member_id', v_target.id, 'team_name', v_team_name,
                       'affected_team_ids', jsonb_build_array(v_team.id)));

  -- §7.2.1:190 — the removed user is notified with the outcome category.
  -- Takeover and vacate always carry a user here (refused above otherwise).
  IF v_removed_user IS NOT NULL THEN
  PERFORM public.notify_league_member_internal(
    v_removed_user,
    'league_member',
    'You were removed from ' || v_league.name,
    CASE WHEN p_mode = 'takeover'
      THEN v_team_name || ' has a new manager. Your record with the franchise stays in its history.'
      ELSE 'Your seat in ' || v_league.name || ' (' || v_team_name || ') was closed by the commissioner.'
    END,
    jsonb_build_object(
      'league_id', p_league_id,
      'team_id', v_team.id,
      'event', CASE WHEN p_mode = 'takeover' THEN 'replaced' ELSE 'removed' END));
  END IF;

  -- 234 — and so is the manager who takes the team over (as assign_manager).
  IF p_mode = 'takeover' AND p_successor_user_id <> v_uid THEN
    SELECT p.username INTO v_actor_name FROM public.profiles p WHERE p.id = v_uid;
    PERFORM public.notify_league_member_internal(
      p_successor_user_id,
      'league_member',
      'You''re in ' || v_league.name,
      '@' || v_actor_name || ' added you as the manager of ' || v_team_name
        || '. If it''s not for you, you can leave the league.',
      jsonb_build_object(
        'league_id', p_league_id,
        'team_id', v_team.id,
        'event', 'added'));
  END IF;

  RETURN jsonb_build_object(
    'ok', true, 'mode', p_mode, 'member_id', v_target.id,
    'team_id', v_team.id, 'removed_user_id', v_removed_user,
    'successor_user_id', CASE WHEN p_mode = 'takeover' THEN p_successor_user_id ELSE NULL END,
    'already_vacant', false);
END;
$$;
