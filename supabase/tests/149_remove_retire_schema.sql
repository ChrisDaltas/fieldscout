-- ============================================================================
-- 149 — the retire schema is removed, and more league refusals in plain words
--       (migration 199; F562; F569 part 3; PROGRESS D560–D561)
-- ============================================================================
-- What this file proves, in one rolled-back transaction:
--   §A  FORM and D137 — the 29 bodies 199 replaced keep their security,
--       search_path '' and client EXECUTE exactly (a stored literal measured
--       before and after the migration — identical); their live prosrc md5s
--       are stored literals; with 199's 81 hunks reversed (pg_temp.un199)
--       each md5 is its newest definer's FILE TEXT over 001–198 (stored
--       literals = the md5s the older suites pin); un199 is an identity on
--       every other body; every one of the 29 carries a hunk.
--   §B  THE SCHEMA — teams.retired_at_week / successor_team_id (and the FK
--       and not-self CHECK) are gone; teams.status is active | orphaned;
--       a stint ends kicked | left | replaced; a 'retired' team and a
--       'seat_retired' stint are refused by the CHECKs; no live function
--       body names a dropped column, and none of the 29 still tests for a
--       retired team (the waiver resolver pair's input flag is the one kept
--       arm — F671).
--   §C  THE READS THAT LOST THEIR LINEAGE — the standings internal and the
--       pending check read 118's / 117's plain team join; the teams
--       broadcast diffs name / status only and carries {id, name, status};
--       remove_manager knows two modes and no replay.
--   §D  THE WORDS (F569 part 3) — trade_check_internal's refusals raised
--       over a real fixture, character for character; none of its
--       sentences carries a `§`, a ledger code, a setting / column name or a
--       player id any more; each other reworded sentence is in its body.
--   §E  THE BROADCAST ON THE WIRE (R1605; 067 / 068's realtime harness) — an
--       updated_at-only statement and a takeover of a managed team emit no
--       teams event; a real vacate emits exactly one, whose record row is
--       exactly {id, name, status}.
-- Break probes (§4.3), shown in the PR and reverted: put "(E36)" back on
-- trade_check's overflow sentence ⇒ A2, A3, D5 and D14 red, and 096 C13 / E5;
-- let the broadcast diff owner_id too (R1605) ⇒ E2 and E3 red (with A2, A3,
-- A5 and C4 — the body moved).
-- ============================================================================
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(42);

-- pg_temp.un234 — migration 234's hunks reversed for assign_manager and
-- remove_manager (the person added is told). An identity on every body without
-- the "234 —" marker. Applied INNERMOST.
create function pg_temp.un234(s text) returns text language plpgsql as $un234$
begin
  if strpos(s, '-- 234 — ') = 0 then return s; end if;
  s := replace(s, E'  v_actor_name TEXT;\n', '');
  s := replace(s, 'SELECT l.id, l.name, l.faab_budget INTO v_league', 'SELECT l.id, l.faab_budget INTO v_league');
  if strpos(s, '-- 234 — the added manager') > 0 then   -- assign_manager only: remove_manager always read the name
    s := replace(s, 'SELECT t.id, t.name, t.status INTO v_team', 'SELECT t.id, t.status INTO v_team');
  end if;
  s := replace(s, $h234$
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
$h234$, '');
  s := replace(s, $h234$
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
$h234$, '');
  return s;
end;
$un234$;

-- pg_temp.un201 — migration 201's pairs reversed (derive_201.py; pgTAP 151
-- pins it). RE-PINNED BY D591 ("Allow illegal lineups" retired:
-- set_lineup_internal, commish_edit_lineup_internal, lineup_autopilot_internal
-- and commish_setting_policy changed; an identity on every other body —
-- additive, R992). Applied INNERMOST.
create function pg_temp.un201(s text) returns text language plpgsql as $un201$
begin
  -- set_lineup_internal
  s := replace(s, $n201$      -- The bye / OUT refusal that stood here is RETIRED with the setting: a bye or   -- 201 / D591
      -- injured starter, or an empty slot, never refuses a save. He keeps his flag (above)   -- 201 / D591
      -- and scores what he scores — 0 if he does not play. What still refuses a lineup:   -- 201 / D591
      -- the position fit (8), the kickoff locks (7), one start per week, and IR (9).   -- 201 / D591
$n201$,
                 $o201$      -- §7.3.6 allow_illegal_lineups = FALSE: a bye/OUT starter in an
      -- UNLOCKED slot blocks the submit by name.
      -- (a locked slot's bye/OUT player is not the manager's to change:
      --  exempt when the stored player's own game has kicked off, R739.)
      IF NOT v_allow AND jsonb_array_length(v_pflags) > 0
         AND NOT ((v_kick -> v_pid ->> 'kickoff_at') IS NOT NULL
                  AND (v_kick -> v_pid ->> 'kickoff_at')::timestamptz <= p_at
                  AND (v_stored ->> v_key) = v_pid)
         AND NOT (v_gone_kick ? v_pid) THEN   -- 154 / F445: a kept off-roster starter is not the manager's to change
        RAISE EXCEPTION
          'set_lineup: % is % for week % and allow_illegal_lineups is off — slot "%" is blocked at submit (§7.3.6); bench him or start someone who plays',
          v_p ->> 'name', CASE WHEN v_pflags ? 'bye' THEN 'on bye' ELSE 'OUT (' || (v_p ->> 'designation') || ')' END,
          p_week, v_key
          USING ERRCODE = 'P0001';
      END IF;
$o201$);
  s := replace(s, $n201$  -- "Allow illegal lineups" is RETIRED (§7.3.6; Chris 2026-10-20: "That shouldn't be blocking   -- 201 / D591
  -- anyone from doing anything."): the stored value is ignored, and the result's   -- 201 / D591
  -- allow_illegal_lineups key stays for its readers, always TRUE.   -- 201 / D591
  v_allow := TRUE;   -- 201 / D591
$n201$,
                 $o201$  v_allow := COALESCE((v_league.settings ->> 'allow_illegal_lineups')::boolean, TRUE);
$o201$);
  -- commish_edit_lineup_internal
  s := replace(s, $n201$      -- The bye / OUT refusal that stood here is RETIRED with the setting (it refused the   -- 201 / D591
      -- commissioner too — spec §7.3.6 / §11.1 said he is never refused): a bye or injured   -- 201 / D591
      -- starter, or an empty slot, never refuses a save. He keeps his flag (above) and   -- 201 / D591
      -- scores what he scores. The position fit (8) and one start per week still bind.   -- 201 / D591
$n201$,
                 $o201$      -- §7.3.6 allow_illegal_lineups = FALSE. KEPT (see WHAT IS NOT LIFTED).
      -- 166 / F500: R739's exemption, carried exactly as set_lineup_internal
      -- step (10) has it (157): a STORED starter whose own game has kicked
      -- off (his per-player datum, step (6)) and who stays at his stored key
      -- is not blocked — his game is under way or over, so keeping him where
      -- he stands is the week as it happened, not a submit. 123 dropped the
      -- clause as meaningless for a verb with no lock; without it a starter
      -- who played Thursday and was put on IR before Sunday refused every
      -- commissioner fix to that week unless he benched him (changing the
      -- score) — a save the manager may make: a TIMING refusal of the
      -- commissioner (standing rule (g)). Putting a bye / OUT player at any
      -- key he is not stored at (moving him, or starting one from the
      -- bench) is still refused by name, as it is for the manager. The
      -- stored-occupant test is spelled NULL-SAFE here: set_lineup's `=`
      -- yields NULL for a key that was empty, which cannot reach its gate
      -- (step (7b) refuses a kicked-off player entering a slot first) but
      -- would reach this one (no lock) and let a moved OUT starter through.
      -- The kept-start clause below (154 / F441) is spelled the same way
      -- (F503): its `=` let a kept OFF-ROSTER starter, now OUT, be moved
      -- into an empty key without the refusal.
      IF NOT v_allow AND jsonb_array_length(v_pflags) > 0
         AND NOT ((v_kick -> v_pid ->> 'kickoff_at') IS NOT NULL
                  AND (v_kick -> v_pid ->> 'kickoff_at')::timestamptz <= p_at
                  AND (v_stored ->> v_key) IS NOT DISTINCT FROM v_pid)   -- 166 / F500: R739, as set_lineup (null-safe)
         AND NOT (v_gone_kick ? v_pid AND (v_stored ->> v_key) IS NOT DISTINCT FROM v_pid) THEN   -- 154 / F441: a kept start where it stands is the week's record, not a submit (166 / F503: null-safe too — an empty key must not exempt a moved kept start)
        RAISE EXCEPTION
          'commish_edit_lineup: % is % for week % and this league doesn''t allow illegal lineups — slot "%" can''t be saved like this; bench him, start someone who plays, or turn on illegal lineups in the league settings',
          v_p ->> 'name', CASE WHEN v_pflags ? 'bye' THEN 'on bye' ELSE 'OUT (' || (v_p ->> 'designation') || ')' END,
          p_week, v_key
          USING ERRCODE = 'P0001';
      END IF;
$o201$);
  s := replace(s, $n201$  -- "Allow illegal lineups" is RETIRED (§7.3.6; Chris 2026-10-20: "That shouldn't be blocking   -- 201 / D591
  -- anyone from doing anything."): the stored value is ignored, and the result's   -- 201 / D591
  -- allow_illegal_lineups key stays for its readers, always TRUE.   -- 201 / D591
  v_allow := TRUE;   -- 201 / D591
$n201$,
                 $o201$  v_allow := COALESCE((v_league.settings ->> 'allow_illegal_lineups')::boolean, TRUE);
$o201$);
  -- lineup_autopilot_internal
  s := replace(s, $n201$  -- `v_tail`. An IR-held man, a seated (fixed) starter and a locked man are   -- 201 / D591
  -- never ordered by this pass, so they   -- 201 / D591
$n201$,
                 $o201$  -- `v_tail`. An IR-held man, a seated (fixed) starter, a locked man and one
  -- the allow = FALSE filter refused are never ordered by this pass, so they
$o201$);
  s := replace(s, $n201$          -- (the "league forbids illegal lineups" reason is retired with the setting)   -- 201 / D591
$n201$,
                 $o201$          WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(v_filtered) x WHERE v_elig ? (x ->> 'position'))
            THEN 'no healthy eligible player at ' || upper(v_e ->> 'slot') || '; league forbids illegal lineups'
$o201$);
  s := replace(s, $n201$  -- remaining slots are offered to the unhealthy tail — the Doubtful men first, then   -- 201 / D591
  -- the blocked men — so a slot any unlocked eligible man could take is filled.   -- 201 / D591
$n201$,
                 $o201$  -- remaining slots are offered to the unhealthy tail — which, when the
  -- league forbids illegal lineups, holds only the Doubtful men (138), so a
  -- slot only a BLOCKED man could take stays `unfillable`.
$o201$);
  s := replace(s, $n201$      ELSE   -- a blocked man is always the tail: the allow = FALSE hard filter is retired   -- 201 / D591
        -- A PREFERENCE, not a filter: seated LAST, never left out, because an
        -- empty slot is the zero this task exists to remove (item 4c).
        v_tail := v_tail || jsonb_build_object(
          'player_id', v_pid, 'position', v_e ->> 'position', 'wanted', NULL, 'fixed', FALSE);
      END IF;
$n201$,
                 $o201$      ELSIF v_allow THEN
        -- A PREFERENCE, not a filter: seated LAST, never left out, because an
        -- empty slot is the zero this task exists to remove (item 4c).
        v_tail := v_tail || jsonb_build_object(
          'player_id', v_pid, 'position', v_e ->> 'position', 'wanted', NULL, 'fixed', FALSE);
      ELSE
        v_filtered := v_filtered || jsonb_build_object(
          'player_id', v_pid, 'position', v_e ->> 'position');
      END IF;
$o201$);
  s := replace(s, $n201$  -- §7.3.6's "Allow illegal lineups" is RETIRED (Chris 2026-10-20): the stored value is   -- 201 / D591
  -- ignored. A blocked man (bye / OUT / IR / PUP / NFI / Suspended) is always the TAIL —   -- 201 / D591
  -- seated LAST, behind every healthy and Doubtful candidate, never filtered out — and   -- 201 / D591
  -- the result's allow_illegal_lineups key stays for its readers, always TRUE.   -- 201 / D591
  v_allow := TRUE;   -- 201 / D591
$n201$,
                 $o201$  -- §7.3.6's per-league setting, read the way `set_lineup` reads it
  -- (`114:307`): absent ⇒ TRUE.
  v_allow := COALESCE((v_league.settings ->> 'allow_illegal_lineups')::boolean, TRUE);
$o201$);
  s := replace(s, $n201$  v_locked_out  JSONB := '[]'::jsonb;        -- skipped_locked[]
  -- (v_filtered — the allow = FALSE hard filter's refusals — is gone with the setting)   -- 201 / D591
$n201$,
                 $o201$  v_locked_out  JSONB := '[]'::jsonb;        -- skipped_locked[]
  v_filtered    JSONB := '[]'::jsonb;        -- refused by the allow = FALSE hard filter
$o201$);
  -- commish_setting_policy
  s := replace(s, $n201$                                  'This setting has been retired: a waiver claim always fails if the player you''d drop has already played this week, just like a regular drop.')
    -- Chris 2026-10-20: "You can always start a player on a buy [bye]. … That shouldn't be blocking anyone   -- 201 / D591
    -- from doing anything." A lineup save is never refused over a bye or injured starter, or an empty   -- 201 / D591
    -- slot; a value already stored is simply ignored (no data rewrite, no CHECK).   -- 201 / D591
    WHEN p_key IN ('allow_illegal_lineups') THEN jsonb_build_object('storage', 'blob', 'class', 'refused', 'refused_why',   -- 201 / D591
                                  'This setting has been retired: a lineup always saves, even with a player who is on a bye or injured — he scores only if he plays.')   -- 201 / D591
$n201$,
                 $o201$                                  'This setting has been retired: a waiver claim always fails if the player you''d drop has already played this week, just like a regular drop.')
$o201$);
  s := replace(s, $n201$         'auto_sub_inactives', 'stat_correction_window',   -- 201 / D591: allow_illegal_lineups is retired, refused below
$n201$,
                 $o201$         'allow_illegal_lineups', 'auto_sub_inactives', 'stat_correction_window',
$o201$);
  return s;
end
$un201$;

-- pg_temp.un205 — migration 205's inserted lines removed (each ends
-- `-- 205 / D593`; 205 changes no line of 199's text); an identity on every
-- other body (pgTAP 155 A5). RE-PINNED by D593: applied INNERMOST in the cells
-- that fingerprint roster_add_drop / waiver_claim_submit / process_waivers /
-- waiver_claim_notify, so they pin exactly what they pinned (additive, R992).
-- pg_temp.un216 — migration 216's hunks reversed: its marked inserted lines removed, and the one
-- replaced predicate of playoff_bracket_sync_internal (F257(a)) put back.
create function pg_temp.un216(p_src text) returns text language sql as $un216$
  select regexp_replace(
    regexp_replace(p_src,
      E'        AND \\(m\\.home_score IS NOT NULL OR m\\.away_score IS NOT NULL\\);   -- 216 / F863[^\\n]*\\n',
      E'        AND (   (m.home_score IS NOT NULL AND m.home_score <> 0)\n             OR (m.away_score IS NOT NULL AND m.away_score <> 0));\n'),
    E'[^\\n]*-- 216 / F863[^\\n]*\\n', '', 'g');
$un216$;
-- pg_temp.un212 — migration 212's inserted job lines removed (each ends
-- `-- 212 / F716…`; F716, the archive freeze — pgTAP 162 A9 pins them); an
-- identity on every body without them.
create function pg_temp.un212(p_src text) returns text language sql as $un212$
  select regexp_replace(p_src, E'\n[^\n]*-- 212 / F716[^\n]*', '', 'g')
$un212$;
create function pg_temp.un205(p_src text) returns text language sql as $un205$
  select regexp_replace(p_src, E'\n[^\n]*   -- 205 / D593', '', 'g')
$un205$;
-- pg_temp.un199 — migration 199's hunks reversed for every body it replaced
-- (81 of 199's 81; generated by gen_un199.py from derive_199.py's pairs — each
-- replacement text occurs once across every live body, so this is an identity
-- on every other body). Applied INNERMOST.
create function pg_temp.un199(s text) returns text language plpgsql as $un199$
begin
  s := replace(s, $n199$      AND (c.name              IS DISTINCT FROM o.name
        OR c.status            IS DISTINCT FROM o.status)
    GROUP BY c.league_id$n199$,
                 $o199$      AND (c.name              IS DISTINCT FROM o.name
        OR c.status            IS DISTINCT FROM o.status
        OR c.retired_at_week   IS DISTINCT FROM o.retired_at_week
        OR c.successor_team_id IS DISTINCT FROM o.successor_team_id)
    GROUP BY c.league_id$o199$);
  s := replace(s, $n199$    'name',              t.name,
    'status',            t.status);
$n199$,
                 $o199$    'name',              t.name,
    'status',            t.status,
    'retired_at_week',   t.retired_at_week,
    'successor_team_id', t.successor_team_id);
$o199$);
  s := replace(s, $n199$  seated AS (
    SELECT t.id, t.name FROM public.teams t WHERE t.league_id = p_league_id
  ),$n199$,
                 $o199$  seated AS (
    SELECT t.id, t.name FROM public.teams t WHERE t.league_id = p_league_id AND t.status <> 'retired'
  ),
  -- 120 (L.D1.10 / §7.2.1(b)): the LINEAGE — every seated franchise plus
  -- the retired predecessors whose successor chain leads to it, walked
  -- BACKWARD over `successor_team_id` (bounded; the retire RPC refuses a
  -- cyclic chain — F1). A successor's standings line folds its
  -- predecessors' rows for SEEDING (W/L/T, PF, PA, weeks); the
  -- head-to-head entry below stays keyed on the LIVE ids — the successor's
  -- H2H history does NOT inherit (both sides pinned, 068 D). A league
  -- with no retired franchise reads exactly 117/118's rows.
  lineage AS (
    SELECT s.id AS root_id, s.id AS team_id, 0 AS depth FROM seated s
    UNION ALL
    SELECT l.root_id, p.id, l.depth + 1
    FROM lineage l JOIN public.teams p ON p.successor_team_id = l.team_id AND p.status = 'retired'
    WHERE l.depth < 64
  ),$o199$);
  s := replace(s, $n199$    FROM seated s
    LEFT JOIN rows_ r ON r.team_id = s.id
    LEFT JOIN rows_ o ON o.team_id = r.opponent_team_id AND o.week = r.week$n199$,
                 $o199$    FROM seated s
    LEFT JOIN rows_ r ON r.team_id IN (SELECT lg.team_id FROM lineage lg WHERE lg.root_id = s.id)   -- 120: the lineage fold (seeding)
    LEFT JOIN rows_ o ON o.team_id = r.opponent_team_id AND o.week = r.week$o199$);
  s := replace(s, $n199$  FROM public.teams t
  WHERE t.league_id = p_league_id
    AND NOT EXISTS ($n199$,
                 $o199$  FROM public.teams t
  WHERE t.league_id = p_league_id AND t.status <> 'retired'
    AND NOT EXISTS ($o199$);
  s := replace(s, $n199$      WHERE r.league_id = p_league_id AND r.season = p_season AND r.week = p_week
        AND r.team_id = t.id);
  IF jsonb_array_length(v_missing) > 0 THEN$n199$,
                 $o199$      WHERE r.league_id = p_league_id AND r.season = p_season AND r.week = p_week
        -- 120 (L.D1.10 / §7.2.1(b)): the seated franchise OR a retired
        -- predecessor in its lineage — a week the predecessor played is
        -- covered by the predecessor's own row (its book); the successor's
        -- opens at retired_at_week. Without this a total_points league
        -- would hold its correction_window week forever after a retirement
        -- (068 G; probe 5).
        AND r.team_id IN (
          WITH RECURSIVE lineage AS (
            SELECT t.id AS team_id, 0 AS depth
            UNION ALL
            SELECT p.id, l.depth + 1
            FROM lineage l JOIN public.teams p ON p.successor_team_id = l.team_id AND p.status = 'retired'
            WHERE l.depth < 64)
          SELECT lg.team_id FROM lineage lg));
  IF jsonb_array_length(v_missing) > 0 THEN$o199$);
  s := replace(s, $n199$  END IF;

  -- (7) THE SEAT — the balance's home (TD2), re-read and locked. A franchise
  --     with no seat row has no balance at all: refused BY NAME, and
  --     nothing is minted.
  SELECT m.* INTO v_seat$n199$,
                 $o199$  END IF;

  -- (7) THE SEAT — the balance's home (TD2), re-read and locked. A retired
  --     franchise's seat moved to its successor (120:560-569); a franchise
  --     with no seat row has no balance at all. Both refuse BY NAME, and
  --     nothing is minted.
  SELECT m.* INTO v_seat$o199$);
  s := replace(s, $n199$  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION
      'commish_edit_faab: team % has no seat in league % — a FAAB balance lives on the team''s seat (league_members), and this team has none, so there is no balance to edit',$n199$,
                 $o199$  FOR UPDATE;
  IF NOT FOUND THEN
    IF v_team.status = 'retired' THEN
      RAISE EXCEPTION
        'commish_edit_faab: franchise % is RETIRED — its seat, and the FAAB balance with it, carried to its successor (%) (§7.2.1(b)); edit that team''s balance instead',
        p_team_id, COALESCE(v_team.successor_team_id::text, 'none recorded')
        USING ERRCODE = 'P0001';
    END IF;
    RAISE EXCEPTION
      'commish_edit_faab: team % has no seat in league % — a FAAB balance lives on the team''s seat (league_members), and this team has none, so there is no balance to edit',$o199$);
  s := replace(s, $n199$  END IF;
  v_old_name := v_team.name;

  -- (7) THE COLLISION REPORT — measured, never a refusal. There is no UNIQUE$n199$,
                 $o199$  END IF;
  v_old_name := v_team.name;

  -- (6) THE ONE REFUSAL, AND IT IS THE SPEC'S OWN (`spec:183`, §7.2.1(b)):
  --     a retired franchise is SEALED and its "name/record frozen". A
  --     LEGALITY gate, not a timing one, so PROGRESS standing rule (i) binds
  --     the commissioner too — the sealed franchise IS the record History
  --     Mode shows under its last manager's name, and renaming it changes
  --     what the league's history says rather than fixing what went wrong.
  --     The message names F354 instead of a remedy nobody built (R1020's
  --     lesson from 127): NO verb un-retires a franchise today.
  IF v_team.status = 'retired' THEN
    RAISE EXCEPTION
      'commish_rename_team: franchise % is RETIRED — its name is FROZEN, because a sealed franchise is the record History Mode shows under its last manager (spec:183, §7.2.1(b)). This is a legality gate and it binds the commissioner too (PROGRESS standing rule (i)). NO VERB UN-RETIRES A FRANCHISE TODAY (F354), so there is no "un-retire first" to offer; rename the SUCCESSOR franchise (%) instead',
      p_team_id, COALESCE(v_team.successor_team_id::text, 'none recorded')
      USING ERRCODE = 'P0001';
  END IF;

  -- (7) THE COLLISION REPORT — measured, never a refusal. There is no UNIQUE$o199$);
  s := replace(s, $n199$    -- is EXPLAINED rather than left to be guessed at (§4 rule 15).
    'bypassed',               '[]'::jsonb,
    'bypassed_why',           'nothing to bypass — a franchise name is not gated by the per-player kickoff lock (114:449-476), the week status, or the scoring snapshot',
    'propagation', jsonb_build_object(
      -- Item 4's finding, in the document as well as the banner.$n199$,
                 $o199$    -- is EXPLAINED rather than left to be guessed at (§4 rule 15).
    'bypassed',               '[]'::jsonb,
    'bypassed_why',           'nothing to bypass — a franchise name is not gated by the per-player kickoff lock (114:449-476), the week status, or the scoring snapshot; the only gate on it is the sealed-franchise refusal above, which is a LEGALITY gate and binds the commissioner too (standing rule (i))',
    'propagation', jsonb_build_object(
      -- Item 4's finding, in the document as well as the banner.$o199$);
  s := replace(s, $n199$
  -- (7) ON: TWO REFUSALS, EACH BY NAME. OFF has none (see the banner).
  IF p_on THEN
    IF v_seat = 'managed' THEN$n199$,
                 $o199$
  -- (7) ON: THREE REFUSALS, EACH BY NAME. OFF has none (see the banner).
  IF p_on THEN
    IF v_team.status = 'retired' THEN
      RAISE EXCEPTION
        'commish_set_autopilot: franchise % is RETIRED — a sealed franchise plays no more weeks (spec:183, §7.2.1(b)) and autopilot never runs for it; put its successor (%) on autopilot instead',
        p_team_id, COALESCE(v_team.successor_team_id::text, 'none recorded')
        USING ERRCODE = 'P0001';
    END IF;
    IF v_seat = 'managed' THEN$o199$);
  s := replace(s, $n199$      RAISE EXCEPTION
        'commish_set_autopilot: team % has no seat in this league, so autopilot can''t be sure nobody manages it — seat it first',
        p_team_id$n199$,
                 $o199$      RAISE EXCEPTION
        'commish_set_autopilot: team % has no league_members row — it is not proven unmanaged, and autopilot declines such a seat rather than risk seizing a human''s team (D339); seat it first',
        p_team_id$o199$);
  s := replace(s, $n199$  --     league id and the house lock order (rule 8) is `leagues` FIRST — so
  --     this read exists only to learn WHICH league row to lock, and to route
  --     a standalone team. NOTHING BELOW IS DECIDED ON THIS ROW: every gate
  --     (auth) reads the locked re-read at step (3) — R1036/R1037.
  --     A team that does not exist is answered with the SAME no-leak 42501 as
  --     one the caller does not manage.
  SELECT t.* INTO v_team FROM public.teams t WHERE t.id = p_team_id;$n199$,
                 $o199$  --     league id and the house lock order (rule 8) is `leagues` FIRST — so
  --     this read exists only to learn WHICH league row to lock, and to route
  --     a standalone team. NOTHING BELOW IS DECIDED ON THIS ROW: every gate
  --     (auth, retired) reads the locked re-read at step (3) — R1036/R1037.
  --     A team that does not exist is answered with the SAME no-leak 42501 as
  --     one the caller does not manage.
  SELECT t.* INTO v_team FROM public.teams t WHERE t.id = p_team_id;$o199$);
  s := replace(s, $n199$  --     owner first so a stranger still gets the no-leak 42501 and learns
  --     nothing about which teams exist. (`teams.league_id` has NO writer
  --     anywhere in 001-128 — the eleven `UPDATE … teams` statements in the
  --     banner write only `owner_id` / `status` / `updated_at` (and two
  --     columns 199 dropped) — so the league this row names
  --     cannot change between this read and the lock below.)
  IF v_team.league_id IS NULL THEN
    IF v_team.owner_id IS DISTINCT FROM auth.uid() THEN$n199$,
                 $o199$  --     owner first so a stranger still gets the no-leak 42501 and learns
  --     nothing about which teams exist. (`teams.league_id` has NO writer
  --     anywhere in 001-128 — the eleven `UPDATE … teams` statements in the
  --     banner write only `owner_id` / `status` / `retired_at_week` /
  --     `successor_team_id` / `updated_at` — so the league this row names
  --     cannot change between this read and the lock below.)
  IF v_team.league_id IS NULL THEN
    IF v_team.owner_id IS DISTINCT FROM auth.uid() THEN$o199$);
  s := replace(s, $n199$        USING ERRCODE = '42501';
    END IF;
    RAISE EXCEPTION
      'rename_own_team: team % is not a league team, so it is not renamed here', p_team_id
      USING ERRCODE = 'P0001';
  END IF;
$n199$,
                 $o199$        USING ERRCODE = '42501';
    END IF;
    RAISE EXCEPTION
      'rename_own_team: team % is a STANDALONE team, not a league franchise — rename it with a direct UPDATE, which its own RLS policy already allows (095:636-639, USING (auth.uid() = owner_id AND league_id IS NULL)). This verb exists because a LEAGUE franchise matches no UPDATE policy at all (F338)', p_team_id
      USING ERRCODE = 'P0001';
  END IF;
$o199$);
  s := replace(s, $n199$  -- (4) AUTH — the exact complement of `set_lineup_internal`'s own manager
  --     check (`114:240-243`, under the F35 doctrine comment at `114:237`:
  --     league_members' cache column, NEVER a stint). One no-leak 42501
  --     covering "no such team" and "not your seat" alike. Evaluated UNDER
  --     the league lock (step 3), never on the pre-lock read — R1037.
  IF NOT EXISTS (
    SELECT 1 FROM public.league_members m
    WHERE m.team_id = p_team_id AND m.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'rename_own_team: not the manager of this team'
      USING ERRCODE = '42501';
  END IF;

  -- (6) THE NAME, through the SAME shared gate the commissioner's verb uses$n199$,
                 $o199$  -- (4) AUTH — the exact complement of `set_lineup_internal`'s own manager
  --     check (`114:240-243`, under the F35 doctrine comment at `114:237`:
  --     league_members' cache column, NEVER a stint). One no-leak 42501
  --     covering "no such team" and "not your seat" alike. Auth runs BEFORE
  --     the retired guard below, so a stranger probing a sealed franchise
  --     still learns nothing (pgTAP 076 F7). Evaluated UNDER the league lock
  --     (step 3), never on the pre-lock read — R1037.
  IF NOT EXISTS (
    SELECT 1 FROM public.league_members m
    WHERE m.team_id = p_team_id AND m.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'rename_own_team: not the manager of this team'
      USING ERRCODE = '42501';
  END IF;

  -- (5) THE SEALED FRANCHISE — the same refusal the commissioner arm makes
  --     at its step (6), because `spec:183` freezes the name FOR EVERYONE.
  --     Added in the R1029 fix round: the first cut omitted it on the claim
  --     that `120:565-570` made a seated retired franchise structurally
  --     unreachable — it does not (see THE MANAGER PATH in the banner:
  --     `077:428-437`'s fallback INSERT seats whatever team id it is handed,
  --     and only three OTHER verbs' guards keep a retired one out). One
  --     message shape for both doors, so a reader finds one truth. Reads the
  --     LOCKED row from step (3), not the pre-lock read — R1036.
  IF v_team.status = 'retired' THEN
    RAISE EXCEPTION
      'rename_own_team: franchise % is RETIRED — its name is FROZEN, because a sealed franchise is the record History Mode shows under its last manager (spec:183, §7.2.1(b)). This is a legality gate and it binds everyone, commissioner and manager alike. NO VERB UN-RETIRES A FRANCHISE TODAY (F354), so there is no "un-retire first" to offer; the seat now lives on the SUCCESSOR franchise (%)',
      p_team_id, COALESCE(v_team.successor_team_id::text, 'none recorded')
      USING ERRCODE = 'P0001';
  END IF;

  -- (6) THE NAME, through the SAME shared gate the commissioner's verb uses$o199$);
  s := replace(s, $n199$  v_live        public.teams;
  v_claim       public.waiver_claims;$n199$,
                 $o199$  v_live        public.teams;
  v_depth       INTEGER;
  v_claim       public.waiver_claims;$o199$);
  s := replace(s, $n199$  -- The round-1 order as drafted (draft_order is the resolved order for
  -- every draft type — 098's draft_start writes it for an auction too).
  SELECT d.draft_order INTO v_draft_raw$n199$,
                 $o199$  -- The round-1 order as drafted (draft_order is the resolved order for
  -- every draft type — 098's draft_start writes it for an auction too),
  -- each franchise mapped to the live one its successor chain leads to.
  SELECT d.draft_order INTO v_draft_raw$o199$);
  s := replace(s, $n199$    SELECT t.* INTO v_live FROM public.teams t WHERE t.id = (v_x #>> '{}')::uuid;
    v_draft := v_draft || jsonb_build_array(COALESCE(v_live.id::text, v_x #>> '{}'));$n199$,
                 $o199$    SELECT t.* INTO v_live FROM public.teams t WHERE t.id = (v_x #>> '{}')::uuid;
    v_depth := 0;
    WHILE FOUND AND v_live.status = 'retired' AND v_live.successor_team_id IS NOT NULL AND v_depth < 64 LOOP
      SELECT t.* INTO v_live FROM public.teams t WHERE t.id = v_live.successor_team_id;
      v_depth := v_depth + 1;
    END LOOP;
    v_draft := v_draft || jsonb_build_array(COALESCE(v_live.id::text, v_x #>> '{}'));$o199$);
  s := replace(s, $n199$  v_live      public.teams;
  v_user      UUID;$n199$,
                 $o199$  v_live      public.teams;
  v_depth     INTEGER := 0;
  v_user      UUID;$o199$);
  s := replace(s, $n199$  v_live := v_team;
  SELECT m.user_id INTO v_user$n199$,
                 $o199$  v_live := v_team;
  WHILE v_live.status = 'retired' AND v_live.successor_team_id IS NOT NULL AND v_depth < 64 LOOP
    SELECT t.* INTO v_live FROM public.teams t WHERE t.id = v_live.successor_team_id;
    v_depth := v_depth + 1;
  END LOOP;
  SELECT m.user_id INTO v_user$o199$);
  s := replace(s, $n199$  WHERE m.league_id = p_league.id AND m.team_id = v_live.id AND m.user_id IS NOT NULL;
  IF v_user IS NULL THEN
    RETURN NULL;$n199$,
                 $o199$  WHERE m.league_id = p_league.id AND m.team_id = v_live.id AND m.user_id IS NOT NULL;
  IF v_user IS NULL OR v_live.status = 'retired' THEN
    RETURN NULL;$o199$);
  s := replace(s, $n199$  v_live      public.teams;
  v_mapped    TEXT[] := '{}';$n199$,
                 $o199$  v_live      public.teams;
  v_depth     INTEGER;
  v_mapped    TEXT[] := '{}';$o199$);
  s := replace(s, $n199$    SELECT t.* INTO v_live FROM public.teams t WHERE t.id = (v_x #>> '{}')::uuid;
    v_mapped := v_mapped || COALESCE(v_live.id::text, v_x #>> '{}');$n199$,
                 $o199$    SELECT t.* INTO v_live FROM public.teams t WHERE t.id = (v_x #>> '{}')::uuid;
    v_depth := 0;
    WHILE FOUND AND v_live.status = 'retired' AND v_live.successor_team_id IS NOT NULL AND v_depth < 64 LOOP
      SELECT t.* INTO v_live FROM public.teams t WHERE t.id = v_live.successor_team_id;
      v_depth := v_depth + 1;
    END LOOP;
    v_mapped := v_mapped || COALESCE(v_live.id::text, v_x #>> '{}');$o199$);
  s := replace(s, $n199$  SELECT COALESCE(array_agg(t.id::text ORDER BY t.id::text COLLATE "C"), '{}') INTO v_active
  FROM public.teams t WHERE t.league_id = p_league_id;
  IF cardinality(v_order) <> (SELECT count(DISTINCT u) FROM unnest(v_order) u)$n199$,
                 $o199$  SELECT COALESCE(array_agg(t.id::text ORDER BY t.id::text COLLATE "C"), '{}') INTO v_active
  FROM public.teams t WHERE t.league_id = p_league_id AND t.status <> 'retired';
  IF cardinality(v_order) <> (SELECT count(DISTINCT u) FROM unnest(v_order) u)$o199$);
  s := replace(s, $n199$  v_removed_user UUID;
  v_team_name TEXT;
BEGIN
  v_uid := auth.uid();$n199$,
                 $o199$  v_removed_user UUID;
  v_team_name TEXT;
  -- 120 (L.D1.10): the retire arm.
  v_reason TEXT;
  v_replay RECORD;
  v_cycle RECORD;
  v_week INTEGER;
  v_franchises INTEGER;
  v_successor_id UUID;
  v_successor_name TEXT;
  v_n INTEGER;
  v_n_rosters INTEGER := 0;
  v_n_lineups INTEGER := 0;
  v_n_matchups INTEGER := 0;
  v_n_results INTEGER := 0;
  v_message TEXT;
  v_result JSONB;
BEGIN
  v_uid := auth.uid();$o199$);
  s := replace(s, $n199$  END IF;

  IF p_mode IS NULL OR p_mode NOT IN ('takeover', 'vacate') THEN
    RAISE EXCEPTION 'remove_manager: mode must be takeover or vacate (§7.2.1)'
      USING ERRCODE = '22023';$n199$,
                 $o199$  END IF;

  IF p_mode IS NULL OR p_mode NOT IN ('takeover', 'retire', 'vacate') THEN
    RAISE EXCEPTION 'remove_manager: mode must be takeover or vacate (§7.2.1)'
      USING ERRCODE = '22023';$o199$);
  s := replace(s, $n199$    RAISE EXCEPTION 'remove_manager: no such member in this league'
      USING ERRCODE = '42501';
  END IF;
$n199$,
                 $o199$    RAISE EXCEPTION 'remove_manager: no such member in this league'
      USING ERRCODE = '42501';
  END IF;

  -- 176 (L.E1.42 — Chris 2026-10-01): a team is NEVER retired. "you can't
  -- simply retire a Team, you can change the manager but the Team lives."
  -- When a manager goes there are two outcomes: takeover (a new manager
  -- inherits the team whole) or vacate (the team stays; the commissioner
  -- runs it). 'retire' stays a NAMED mode so it is refused in plain words,
  -- in every league state. The refusal sits AFTER the replay (L.D3.16's
  -- shape): a retry of a retirement committed before 176 still returns its
  -- stored payload byte-identical (none exist in production — measured
  -- 2026-10-01). Nothing below this block can see p_mode = 'retire'.
  IF p_mode = 'retire' THEN
    IF p_action_id IS NOT NULL THEN
      SELECT t.type, t.payload INTO v_replay
      FROM public.transactions t
      WHERE t.league_id = p_league_id AND t.action_id = p_action_id;
      IF FOUND
         AND v_replay.type = 'commissioner_move'
         AND v_replay.payload ->> 'verb' = 'retire_franchise'
         AND (v_replay.payload ->> 'member_id')::uuid = p_member_id THEN
        RETURN v_replay.payload;
      END IF;
    END IF;
    RAISE EXCEPTION 'remove_manager: a team can''t be retired — seat a new manager or leave it vacant (§7.2.1)'
      USING ERRCODE = 'P0001';
  END IF;
$o199$);
  s := replace(s, $n199$
  -- 120 (R855): an UNMANAGED seat refuses takeover here as 063 wrote it and
  -- vacate stays idempotent.
  IF v_target.user_id IS NULL THEN
    IF p_mode = 'vacate' THEN
      -- Idempotent (D63): the seat is already an open placeholder.$n199$,
                 $o199$
  -- 120 (R855): an UNMANAGED seat refuses takeover here as 063 wrote it and
  -- vacate stays idempotent; RETIRE passes through — §7.2.1(c) is LAW
  -- ("Orphaned is a holding state that resolves into (a) or (b)") and the
  -- retire arm's (d′) decides, by the franchise's stint history, whether
  -- there is a manager to seal it under.
  IF v_target.user_id IS NULL AND p_mode <> 'retire' THEN
    IF p_mode = 'vacate' THEN
      -- Idempotent (D63): the seat is already an open placeholder.$o199$);
  s := replace(s, $n199$
  -- teams AFTER leagues (lock order).
  SELECT t.id, t.name, t.status INTO v_team
  FROM public.teams t
  WHERE t.id = v_target.team_id AND t.league_id = p_league_id$n199$,
                 $o199$
  -- teams AFTER leagues (lock order).
  SELECT t.id, t.name, t.status, t.successor_team_id INTO v_team
  FROM public.teams t
  WHERE t.id = v_target.team_id AND t.league_id = p_league_id$o199$);
  s := replace(s, $n199$    WHERE id = v_target.id;

    -- 'orphaned': the team lives on with no manager.
    -- owner_id moves to the acting commissioner (NOT NULL; leaving it on the
    -- removed user would let their profile deletion CASCADE the franchise).$n199$,
                 $o199$    WHERE id = v_target.id;

    -- 'orphaned', never 'retired': every capacity count is
    -- `status <> 'retired'`, so retiring would silently free a seat.
    -- owner_id moves to the acting commissioner (NOT NULL; leaving it on the
    -- removed user would let their profile deletion CASCADE the franchise).$o199$);
  s := replace(s, $n199$
  -- 169/L.E1.30 (F32) — THE RECEIPT, one per removal, the outcome NAMED
  -- (§7.2.1: takeover / vacate). before / after are the seat as it stood
  -- and as it stands now (read back, never inferred).
  PERFORM public.draft_commish_receipt_internal(
    p_league_id, FALSE, 'remove_manager',
    CASE p_mode WHEN 'takeover' THEN 'replace_manager'
                ELSE 'vacate_seat' END,
    'team', v_team.id::text, p_reason,$n199$,
                 $o199$
  -- 169/L.E1.30 (F32) — THE RECEIPT, one per removal, the outcome NAMED
  -- (§7.2.1: takeover / retire / vacate). before / after are the seat as
  -- it stood and as it stands now (read back, never inferred).
  PERFORM public.draft_commish_receipt_internal(
    p_league_id, FALSE, 'remove_manager',
    CASE p_mode WHEN 'takeover' THEN 'replace_manager'
                WHEN 'retire'   THEN 'retire_franchise'
                ELSE 'vacate_seat' END,
    'team', v_team.id::text, p_reason,$o199$);
  s := replace(s, $n199$    jsonb_build_object(
      'manager_user_id', (SELECT lm.user_id FROM public.league_members lm WHERE lm.id = v_target.id),
      'team_status',     (SELECT t.status FROM public.teams t WHERE t.id = v_team.id)),
    jsonb_build_object('mode', p_mode, 'member_id', v_target.id, 'team_name', v_team_name,
                       'affected_team_ids', jsonb_build_array(v_team.id)));

  -- §7.2.1:190 — the removed user is notified with the outcome category.
  -- Takeover and vacate always carry a user here (refused above otherwise).
  IF v_removed_user IS NOT NULL THEN
  PERFORM public.notify_league_member_internal($n199$,
                 $o199$    jsonb_build_object(
      'manager_user_id', (SELECT lm.user_id FROM public.league_members lm WHERE lm.id = v_target.id),
      'team_status',     (SELECT t.status FROM public.teams t WHERE t.id = v_team.id))
    || CASE WHEN p_mode = 'retire' THEN jsonb_build_object(
         'successor_team_id', v_successor_id, 'successor_team_name', v_successor_name,
         'retired_at_week', v_week) ELSE '{}'::jsonb END,
    jsonb_build_object('mode', p_mode, 'member_id', v_target.id, 'team_name', v_team_name,
                       'affected_team_ids', CASE WHEN p_mode = 'retire'
                                                 THEN jsonb_build_array(v_team.id, v_successor_id)
                                                 ELSE jsonb_build_array(v_team.id) END)
    || CASE WHEN p_mode = 'retire' THEN jsonb_build_object(
         'action_id', p_action_id, 'repointed', v_result -> 'repointed') ELSE '{}'::jsonb END);

  -- §7.2.1:190 — the removed user is notified with the outcome category.
  -- 120 (R855): an unmanaged seat's retirement has no one to notify (its
  -- last manager was notified when the seat closed — vacate / leave);
  -- takeover and vacate always carry a user here (refused above otherwise).
  IF v_removed_user IS NOT NULL THEN
  PERFORM public.notify_league_member_internal($o199$);
  s := replace(s, $n199$    CASE WHEN p_mode = 'takeover'
      THEN v_team_name || ' has a new manager. Your record with the franchise stays in its history.'
      ELSE 'Your seat in ' || v_league.name || ' (' || v_team_name || ') was closed by the commissioner.'
    END,$n199$,
                 $o199$    CASE WHEN p_mode = 'takeover'
      THEN v_team_name || ' has a new manager. Your record with the franchise stays in its history.'
      WHEN p_mode = 'retire'
      THEN v_team_name || ' was retired by the commissioner. The franchise is sealed under your name — its record and history stay yours.'
      ELSE 'Your seat in ' || v_league.name || ' (' || v_team_name || ') was closed by the commissioner.'
    END,$o199$);
  s := replace(s, $n199$      'league_id', p_league_id,
      'team_id', v_team.id,
      'event', CASE WHEN p_mode = 'takeover' THEN 'replaced' ELSE 'removed' END));
  END IF;
$n199$,
                 $o199$      'league_id', p_league_id,
      'team_id', v_team.id,
      'event', CASE WHEN p_mode = 'takeover' THEN 'replaced' WHEN p_mode = 'retire' THEN 'retired' ELSE 'removed' END));
  END IF;

  IF p_mode = 'retire' THEN
    RETURN v_result;
  END IF;
$o199$);
  s := replace(s, $n199$    RAISE EXCEPTION 'assign_manager: that franchise is not part of this league'
      USING ERRCODE = 'P0001';$n199$,
                 $o199$    RAISE EXCEPTION 'assign_manager: that franchise is not part of this league'
      USING ERRCODE = 'P0001';
  END IF;
  IF v_team.status = 'retired' THEN
    RAISE EXCEPTION 'assign_manager: that franchise is retired — its seat is sealed (§7.2.1)'
      USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$      USING ERRCODE = 'P0001';
  END IF;

  v_current := public.lineup_current_week_internal(p_league_id, p_at);
  IF v_current IS NULL THEN
    RAISE EXCEPTION
      'commish_edit_lineup: league % has no season schedule yet, so there is no week to set a lineup in',
      p_league_id
      USING ERRCODE = 'P0001';$n199$,
                 $o199$      USING ERRCODE = 'P0001';
  END IF;
  IF v_team.status = 'retired' THEN
    RAISE EXCEPTION 'commish_edit_lineup: team % is retired — a sealed franchise has no lineup to set (§7.2.1)', p_team_id
      USING ERRCODE = 'P0001';
  END IF;

  v_current := public.lineup_current_week_internal(p_league_id, p_at);
  IF v_current IS NULL THEN
    RAISE EXCEPTION
      'commish_edit_lineup: league % has no league_weeks rows — no season calendar to set a lineup against (§12.17)',
      p_league_id
      USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$  IF NOT FOUND THEN
    RAISE EXCEPTION
      'commish_edit_lineup: week % is not on league %''s schedule for season % (it runs weeks %–%)',
      p_week, p_league_id, v_league.season,
      (SELECT min(week) FROM public.league_weeks WHERE league_id = p_league_id),$n199$,
                 $o199$  IF NOT FOUND THEN
    RAISE EXCEPTION
      'commish_edit_lineup: week % is not on league %''s calendar (season %; league_weeks holds weeks %–%)',
      p_week, p_league_id, v_league.season,
      (SELECT min(week) FROM public.league_weeks WHERE league_id = p_league_id),$o199$);
  s := replace(s, $n199$         AND NOT (v_gone_kick ? v_pid AND (v_stored ->> v_key) IS NOT DISTINCT FROM v_pid) THEN   -- 154 / F441: a kept start where it stands is the week's record, not a submit (166 / F503: null-safe too — an empty key must not exempt a moved kept start)
        RAISE EXCEPTION
          'commish_edit_lineup: % is % for week % and this league doesn''t allow illegal lineups — slot "%" can''t be saved like this; bench him, start someone who plays, or turn on illegal lineups in the league settings',
          v_p ->> 'name', CASE WHEN v_pflags ? 'bye' THEN 'on bye' ELSE 'OUT (' || (v_p ->> 'designation') || ')' END,
          p_week, v_key$n199$,
                 $o199$         AND NOT (v_gone_kick ? v_pid AND (v_stored ->> v_key) IS NOT DISTINCT FROM v_pid) THEN   -- 154 / F441: a kept start where it stands is the week's record, not a submit (166 / F503: null-safe too — an empty key must not exempt a moved kept start)
        RAISE EXCEPTION
          'commish_edit_lineup: % is % for week % and allow_illegal_lineups is off — slot "%" is blocked at submit (§7.3.6); bench him, start someone who plays, or turn the setting on',
          v_p ->> 'name', CASE WHEN v_pflags ? 'bye' THEN 'on bye' ELSE 'OUT (' || (v_p ->> 'designation') || ')' END,
          p_week, v_key$o199$);
  s := replace(s, $n199$    END IF;
  END IF;
  v_current := public.lineup_current_week_internal(p_league_id, p_at);
  IF v_current IS NULL THEN
    RAISE EXCEPTION
      '%: league % has no season schedule yet, so there is no week to place the move in', p_verb, p_league_id
      USING ERRCODE = 'P0001';
  END IF;$n199$,
                 $o199$    END IF;
  END IF;
  -- A `retired` franchise is SEALED (spec:183 — "name/record frozen";
  -- §7.2.1). Under standing rule (i) this is a LEGALITY gate, not a timing
  -- one: a sealed franchise is not a place a roster move can land. F352.
  --
  -- R1020 — THE MESSAGE NAMES A DOOR THAT EXISTS, OR IT SAYS THAT NONE DOES.
  -- The first cut said *"Un-retire the franchise first"*. Measured by
  -- exhausting every `UPDATE … teams` in migrations 001-127 (eleven of them,
  -- `grep -n 'UPDATE public\.teams'`): the column's CHECK is
  -- `('active','orphaned','retired')`; **four statements across two functions
  -- write `'active'` and all four are guarded by the same
  -- `CASE WHEN status = 'orphaned' THEN 'active' ELSE status END`** — `seat_league_member_internal` (`062:282-285`, newest
  -- body `077:442-445`) and `remove_manager`'s successor arm (`063:903-906`,
  -- newest body `120:454-457`). **NOT ONE SITE READS `'retired'` AND WRITES
  -- ANYTHING ELSE.** So an ORPHANED franchise can be re-activated by a new
  -- owner claiming the seat, and a RETIRED one cannot be un-retired by any
  -- verb that exists — the remedy the first message named was a route to
  -- nowhere, which is the F351 posture ("route it, don't leave it") failing in
  -- its worst direction. The message now says the capability is missing rather
  -- than implying it exists, and offers the route that DOES exist. **F354**
  -- owns the gap; building the verb is not this task's scope.
  IF v_team_a.status = 'retired'
     OR (v_is_move AND v_team_b.status = 'retired') THEN
    RAISE EXCEPTION
      '%: a retired franchise is sealed — its roster and record are frozen (§7.2.1, spec:183). This is a legality gate and it binds the commissioner too (PROGRESS standing rule (i), F352). The franchise would have to be un-retired first, and NO VERB DOES THAT TODAY — every site that writes teams.status = active is guarded "WHEN status = orphaned", so nothing un-retires a franchise (F354). Until one exists, move these players to another franchise instead', p_verb
      USING ERRCODE = 'P0001';
  END IF;

  v_current := public.lineup_current_week_internal(p_league_id, p_at);
  IF v_current IS NULL THEN
    RAISE EXCEPTION
      '%: league % has no league_weeks rows — no season calendar to place the move on (§12.17)', p_verb, p_league_id
      USING ERRCODE = 'P0001';
  END IF;$o199$);
  s := replace(s, $n199$    -- whole scoring arm below fall through both its IFs and report nothing.
    RAISE EXCEPTION
      '%: league % has no schedule row for season % week % — the schedule changed while this move was being made; try again', p_verb, p_league_id, v_league.season, v_current
      USING ERRCODE = 'P0001';
  END IF;$n199$,
                 $o199$    -- whole scoring arm below fall through both its IFs and report nothing.
    RAISE EXCEPTION
      '%: league % has no league_weeks row for season % week % — the calendar moved under this transaction (§12.17)', p_verb, p_league_id, v_league.season, v_current
      USING ERRCODE = 'P0001';
  END IF;$o199$);
  s := replace(s, $n199$    IF NOT FOUND THEN
      RAISE EXCEPTION
        '%: % isn''t on any roster in this league — a move needs a team to move him from; to bring in a free agent, add him to a roster instead',
        p_verb, v_lose_p.full_name
        USING ERRCODE = 'P0001';
    END IF;$n199$,
                 $o199$    IF NOT FOUND THEN
      RAISE EXCEPTION
        '%: % (%) is on no roster in league % — a move needs a source roster; to bring a free agent in, use commish_force_add_drop (§15.4:1695)',
        p_verb, v_lose_p.full_name, p_player_id, p_league_id
        USING ERRCODE = 'P0001';
    END IF;$o199$);
  s := replace(s, $n199$          SELECT t.* INTO v_owner_team FROM public.teams t WHERE t.id = v_lose_row.team_id;
          RAISE EXCEPTION
            '%: % is on %''s roster, not %''s — pick the team he is actually on, or move him from there',
            p_verb, v_lose_p.full_name, v_owner_team.name, v_team_a.name
            USING ERRCODE = 'P0001';
        END IF;$n199$,
                 $o199$          SELECT t.* INTO v_owner_team FROM public.teams t WHERE t.id = v_lose_row.team_id;
          RAISE EXCEPTION
            '%: % (%) is on %''s roster, not %''s — name the roster he is actually on, or move him with commish_move_player (§15.4:1694)',
            p_verb, v_lose_p.full_name, p_drop, v_owner_team.name, v_team_a.name
            USING ERRCODE = 'P0001';
        END IF;$o199$);
  s := replace(s, $n199$      IF FOUND AND v_owner_team.id <> p_team_id THEN
        RAISE EXCEPTION
          '%: % is already on %''s roster — a player can be on only one team in a league, and that applies to the commissioner too. To take him off % and put him on %, move him instead',
          p_verb, v_gain_p.full_name, v_owner_team.name, v_owner_team.name, v_team_a.name
          USING ERRCODE = 'P0001';
      END IF;$n199$,
                 $o199$      IF FOUND AND v_owner_team.id <> p_team_id THEN
        RAISE EXCEPTION
          '%: % (%) is already on %''s roster in this league — a player is on ONE roster per league (player exclusivity, §12.7 / CLAUDE.md rule 7), and that binds a commissioner too: it is the shape of the game, not its timing (PROGRESS standing rule (i)). To take him off % and put him on %, use commish_move_player (§15.4:1694)',
          p_verb, v_gain_p.full_name, p_add, v_owner_team.name, v_owner_team.name, v_team_a.name
          USING ERRCODE = 'P0001';
      END IF;$o199$);
  s := replace(s, $n199$      IF v_exp_b > v_roster_size THEN
        RAISE EXCEPTION
          '%: %''s roster is full (% of %) — drop a player from it first. A roster can''t go over the league''s roster size, and that applies to the commissioner too',
          p_verb, v_team_b.name, v_count_b, v_roster_size
          USING ERRCODE = 'P0001';$n199$,
                 $o199$      IF v_exp_b > v_roster_size THEN
        RAISE EXCEPTION
          '%: %''s roster is full (% of % — §7.3.2 roster_size) — free a spot with commish_force_add_drop first. A roster over its own league''s size is a shape the rules do not have, so this gate binds the commissioner too (PROGRESS standing rule (i))',
          p_verb, v_team_b.name, v_count_b, v_roster_size
          USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$    IF v_exp_a > v_roster_size THEN
      RAISE EXCEPTION
        '%: %''s roster is full (% of %) — include a drop in the same move. A roster can''t go over the league''s roster size, and that applies to the commissioner too',
        p_verb, v_team_a.name, v_count_a, v_roster_size
        USING ERRCODE = 'P0001';$n199$,
                 $o199$    IF v_exp_a > v_roster_size THEN
      RAISE EXCEPTION
        '%: %''s roster is full (% of % — §7.3.2 roster_size) — include a drop in the same move (§13.1). A roster over its own league''s size is a shape the rules do not have, so this gate binds the commissioner too (PROGRESS standing rule (i))',
        p_verb, v_team_a.name, v_count_a, v_roster_size
        USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$  IF p_max_uses > 1 AND (p_invited_email IS NOT NULL OR p_invited_username IS NOT NULL) THEN
    RAISE EXCEPTION 'create_league_invite: an invite for a named person or email can be used once — set its uses to 1'
      USING ERRCODE = 'P0001';$n199$,
                 $o199$  IF p_max_uses > 1 AND (p_invited_email IS NOT NULL OR p_invited_username IS NOT NULL) THEN
    RAISE EXCEPTION 'create_league_invite: identity-restricted invites are single-use — max_uses must be 1 (§7.2)'
      USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$  IF p_invited_email IS NOT NULL AND position('@' IN p_invited_email) <= 1 THEN
    RAISE EXCEPTION 'create_league_invite: that email address doesn''t look right'
      USING ERRCODE = 'P0001';$n199$,
                 $o199$  IF p_invited_email IS NOT NULL AND position('@' IN p_invited_email) <= 1 THEN
    RAISE EXCEPTION 'create_league_invite: invited_email must be a valid email address'
      USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$
  -- Seat-targeted: the team must be one of THIS league's franchises.
  IF p_target_team_id IS NOT NULL THEN$n199$,
                 $o199$
  -- Seat-targeted: the team must be one of THIS league's franchises and not
  -- a sealed (retired) one.
  IF p_target_team_id IS NOT NULL THEN$o199$);
  s := replace(s, $n199$    IF NOT FOUND THEN
      RAISE EXCEPTION 'create_league_invite: that team isn''t in this league'
        USING ERRCODE = 'P0001';$n199$,
                 $o199$    IF NOT FOUND THEN
      RAISE EXCEPTION 'create_league_invite: target_team_id is not a franchise of this league'
        USING ERRCODE = 'P0001';
    END IF;
    IF v_team.status = 'retired' THEN
      RAISE EXCEPTION 'create_league_invite: that franchise is retired — its seat is sealed and cannot be invited (§7.2.1)'
        USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$  -- The membership guard uses the SAME team set the invariant checks —
  -- the league's franchises. A team outside it has no budget, and
  -- answering a plausible full one would be exactly the "nothing happened
  -- means it worked" trap this family raises on everywhere else: the
  -- answer is unknown, so it is LOUD (R321).
  -- 095/MP.3 — a STANDALONE mock has no league, so "active franchise of the$n199$,
                 $o199$  -- The membership guard uses the SAME team set the invariant checks —
  -- active franchises only. A RETIRED seat is deliberately outside
  -- draft_auction_solvent's sweep (§7.2/D96's capacity/order set), so
  -- answering a plausible full budget for one would be exactly the
  -- "nothing happened means it worked" trap this family raises on
  -- everywhere else: the answer is unknown, so it is LOUD (R321).
  -- 095/MP.3 — a STANDALONE mock has no league, so "active franchise of the$o199$);
  s := replace(s, $n199$      AND t.league_id = v_draft.league_id
  ) THEN
    RAISE EXCEPTION
      'draft_team_budget: team % is not a team in draft %''s league',
      p_team_id, p_draft_id$n199$,
                 $o199$      AND t.league_id = v_draft.league_id
      AND t.status <> 'retired'
  ) THEN
    RAISE EXCEPTION
      'draft_team_budget: team % is not an ACTIVE franchise in draft %''s league (retired seats are outside the §8.6.8 team set)',
      p_team_id, p_draft_id$o199$);
  s := replace(s, $n199$      IF v_n <> v_pt THEN
        RAISE EXCEPTION 'playoff_bracket_sync_internal: league % has % ranked teams for % playoff spots — the playoff bracket can''t be set (there can''t be more playoff teams than teams)', p_league_id, v_n, v_pt
          USING ERRCODE = 'P0001';$n199$,
                 $o199$      IF v_n <> v_pt THEN
        RAISE EXCEPTION 'playoff_bracket_sync_internal: league % seats % ranked teams for % playoff spots — a bracket cannot be seeded (§7.3.1 playoff_teams ≤ team_count; a retired seat is never seeded)', p_league_id, v_n, v_pt
          USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$      USING ERRCODE = 'P0001';
  END IF;
  v_current := public.lineup_current_week_internal(p_league_id, p_at);
  IF v_current IS NULL THEN
    RAISE EXCEPTION
      'roster_add_drop: league % has no season schedule yet, so there is no week to check game-day locks and pickup limits against',
      p_league_id
      USING ERRCODE = 'P0001';$n199$,
                 $o199$      USING ERRCODE = 'P0001';
  END IF;
  IF v_team.status = 'retired' THEN
    RAISE EXCEPTION 'roster_add_drop: team % is retired — a sealed franchise makes no moves (§7.2.1)', p_team_id
      USING ERRCODE = 'P0001';
  END IF;
  v_current := public.lineup_current_week_internal(p_league_id, p_at);
  IF v_current IS NULL THEN
    RAISE EXCEPTION
      'roster_add_drop: league % has no league_weeks rows — no season calendar to evaluate locks and caps against (§12.17)',
      p_league_id
      USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$      USING ERRCODE = 'P0001';
  END IF;

  v_current := public.lineup_current_week_internal(p_league_id, p_at);
  IF v_current IS NULL THEN
    RAISE EXCEPTION
      'set_lineup: league % has no season schedule yet, so there is no week to set a lineup in',
      p_league_id
      USING ERRCODE = 'P0001';$n199$,
                 $o199$      USING ERRCODE = 'P0001';
  END IF;
  IF v_team.status = 'retired' THEN
    RAISE EXCEPTION 'set_lineup: team % is retired — a sealed franchise has no lineup to set (§7.2.1)', p_team_id
      USING ERRCODE = 'P0001';
  END IF;

  v_current := public.lineup_current_week_internal(p_league_id, p_at);
  IF v_current IS NULL THEN
    RAISE EXCEPTION
      'set_lineup: league % has no league_weeks rows — no season calendar to set a lineup against (§12.17)',
      p_league_id
      USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$  IF NOT FOUND THEN
    RAISE EXCEPTION
      'set_lineup: week % is not on league %''s schedule for season % (it runs weeks %–%)',
      p_week, p_league_id, v_league.season,
      (SELECT min(week) FROM public.league_weeks WHERE league_id = p_league_id),$n199$,
                 $o199$  IF NOT FOUND THEN
    RAISE EXCEPTION
      'set_lineup: week % is not on league %''s calendar (season %; league_weeks holds weeks %–%)',
      p_week, p_league_id, v_league.season,
      (SELECT min(week) FROM public.league_weeks WHERE league_id = p_league_id),$o199$);
  s := replace(s, $n199$        CASE WHEN v_league.deleted_at IS NOT NULL THEN 'deleted' WHEN v_league.status = 'complete' THEN 'over for the season' ELSE 'not in its season' END
        USING ERRCODE = 'P0001';$n199$,
                 $o199$        CASE WHEN v_league.deleted_at IS NOT NULL THEN 'deleted' WHEN v_league.status = 'complete' THEN 'over for the season' ELSE 'not in its season' END
        USING ERRCODE = 'P0001';
    END IF;
    IF v_proposer.status = 'retired' OR v_recipient.status = 'retired' THEN
      RAISE EXCEPTION 'trade_execute: % is retired and can''t make trades',
        CASE WHEN v_proposer.status = 'retired' THEN v_proposer.name ELSE v_recipient.name END
        USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$
  -- (4) THE GATES THE VERBS REFUSE BY FIRST — the season, the deadline.$n199$,
                 $o199$
  -- (3) A RETIRED TEAM makes no trades (148's core / 151's accept arm).
  IF v_refusal IS NULL AND (v_from.status = 'retired' OR v_to.status = 'retired') THEN
    v_refusal := format('trade_preview: %s is retired — a sealed franchise makes no trades (§7.2.1)',
                        CASE WHEN v_from.status = 'retired' THEN v_from.name ELSE v_to.name END);
  END IF;

  -- (4) THE GATES THE VERBS REFUSE BY FIRST — the season, the deadline.$o199$);
  s := replace(s, $n199$    RAISE EXCEPTION '%: % cannot trade with itself — a trade is between two different teams', p_verb, v_from.name
      USING ERRCODE = 'P0001';$n199$,
                 $o199$    RAISE EXCEPTION '%: % cannot trade with itself — a trade is between two different teams', p_verb, v_from.name
      USING ERRCODE = 'P0001';
  END IF;
  IF v_from.status = 'retired' OR v_to.status = 'retired' THEN
    RAISE EXCEPTION '%: % is retired — a sealed franchise makes no trades (§7.2.1)', p_verb,
      CASE WHEN v_from.status = 'retired' THEN v_from.name ELSE v_to.name END
      USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$  IF p_op = 'accept' THEN
    -- RE-VALIDATE EVERYTHING under the lock, the receiving team's drops$n199$,
                 $o199$  IF p_op = 'accept' THEN
    IF v_proposer.status = 'retired' OR v_recipient.status = 'retired' THEN
      RAISE EXCEPTION 'trade_respond: % is retired — a sealed franchise makes no trades (§7.2.1)',
        CASE WHEN v_proposer.status = 'retired' THEN v_proposer.name ELSE v_recipient.name END
        USING ERRCODE = 'P0001';
    END IF;
    -- RE-VALIDATE EVERYTHING under the lock, the receiving team's drops$o199$);
  s := replace(s, $n199$    -- answered. Refused BY NAME before any write — D339's predicate, as
    -- trade_propose's; the offer itself can still be turned down.
    IF NOT EXISTS (SELECT 1 FROM public.league_members m
                       WHERE m.league_id = p_league_id AND m.team_id = v_proposer.id AND m.user_id IS NOT NULL) THEN$n199$,
                 $o199$    -- answered. Refused BY NAME before any write — D339's predicate, as
    -- trade_propose's; the offer itself can still be turned down. A retired
    -- proposer falls through to the core's own sentence.
    IF v_proposer.status <> 'retired'
       AND NOT EXISTS (SELECT 1 FROM public.league_members m
                       WHERE m.league_id = p_league_id AND m.team_id = v_proposer.id AND m.user_id IS NOT NULL) THEN$o199$);
  s := replace(s, $n199$        ELSE
          SELECT tm.name || ' can no longer give $' || i.faab_amount || ' of FAAB — its balance is '
                 || COALESCE('$' || m.faab_balance, 'not set')
          INTO v_reason
          FROM public.trade_items i
          JOIN public.teams tm ON tm.id = i.from_team_id
          LEFT JOIN public.league_members m ON m.league_id = v_league.id AND m.team_id = i.from_team_id
          WHERE i.trade_id = v_t.id AND i.faab_amount IS NOT NULL
            AND (m.faab_balance IS NULL OR m.faab_balance < i.faab_amount)
          ORDER BY tm.name LIMIT 1;
        END IF;$n199$,
                 $o199$        ELSE
          SELECT tm.name || ' is retired and can''t make trades' INTO v_reason
          FROM public.teams tm
          WHERE tm.id IN (v_t.proposer_team_id, v_t.recipient_team_id) AND tm.status = 'retired'
          ORDER BY tm.name LIMIT 1;
          IF v_reason IS NULL THEN
            SELECT tm.name || ' can no longer give $' || i.faab_amount || ' of FAAB — its balance is '
                   || COALESCE('$' || m.faab_balance, 'not set')
            INTO v_reason
            FROM public.trade_items i
            JOIN public.teams tm ON tm.id = i.from_team_id
            LEFT JOIN public.league_members m ON m.league_id = v_league.id AND m.team_id = i.from_team_id
            WHERE i.trade_id = v_t.id AND i.faab_amount IS NOT NULL
              AND (m.faab_balance IS NULL OR m.faab_balance < i.faab_amount)
            ORDER BY tm.name LIMIT 1;
          END IF;
        END IF;$o199$);
  s := replace(s, $n199$  v_is_member BOOLEAN := FALSE;
  v_trade     public.trades;
  v_ledger    public.trade_actions;
  v_zone      TEXT;$n199$,
                 $o199$  v_is_member BOOLEAN := FALSE;
  v_trade     public.trades;
  v_team      public.teams;
  v_ledger    public.trade_actions;
  v_zone      TEXT;$o199$);
  s := replace(s, $n199$      USING ERRCODE = 'P0001';
  END IF;

  -- (7) STATE: the league reviews trades by vote, the trade is in review,$n199$,
                 $o199$      USING ERRCODE = 'P0001';
  END IF;
  SELECT tm.* INTO v_team FROM public.teams tm WHERE tm.id = v_member.team_id;
  IF v_team.status = 'retired' THEN
    RAISE EXCEPTION 'trade_vote: % is retired — a sealed franchise does not vote (§7.2.1)', v_team.name
      USING ERRCODE = 'P0001';
  END IF;

  -- (7) STATE: the league reviews trades by vote, the trade is in review,$o199$);
  s := replace(s, $n199$  END IF;
  v_waiver_type := COALESCE(v_league.waiver_type, 'faab');$n199$,
                 $o199$  END IF;
  IF v_team.status = 'retired' THEN
    RAISE EXCEPTION 'waiver_claim_edit: % is retired — a sealed franchise makes no claims (§7.2.1)', v_team.name
      USING ERRCODE = 'P0001';
  END IF;
  v_waiver_type := COALESCE(v_league.waiver_type, 'faab');$o199$);
  s := replace(s, $n199$      RAISE EXCEPTION
        'waiver_claim_edit: % has no FAAB balance on record, so it can''t bid — ask the commissioner to set the team''s FAAB',
        v_team.name
        USING ERRCODE = 'P0001';$n199$,
                 $o199$      RAISE EXCEPTION
        'waiver_claim_edit: % has no FAAB balance on record (its league_members seat %) — refusing to accept a bid against money that is not recorded (§12.2)',
        v_team.name, CASE WHEN v_has_seat IS NULL THEN 'is missing' ELSE 'holds NULL' END
        USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$      USING ERRCODE = 'P0001';
  END IF;

  v_waiver_type := COALESCE(v_league.waiver_type, 'faab');$n199$,
                 $o199$      USING ERRCODE = 'P0001';
  END IF;
  IF v_team.status = 'retired' THEN
    RAISE EXCEPTION 'waiver_claim_submit: % is retired — a sealed franchise makes no claims (§7.2.1)', v_team.name
      USING ERRCODE = 'P0001';
  END IF;

  v_waiver_type := COALESCE(v_league.waiver_type, 'faab');$o199$);
  s := replace(s, $n199$  IF v_current IS NULL THEN
    RAISE EXCEPTION
      'waiver_claim_submit: league % has no season schedule yet, so there is no week to check the game-day lock against',
      p_league_id
      USING ERRCODE = 'P0001';$n199$,
                 $o199$  IF v_current IS NULL THEN
    RAISE EXCEPTION
      'waiver_claim_submit: league % has no league_weeks rows — no season calendar to evaluate the game-day lock against (§12.17)',
      p_league_id
      USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$    IF v_has_seat IS NULL OR v_balance IS NULL THEN
      RAISE EXCEPTION
        'waiver_claim_submit: % has no FAAB balance on record, so it can''t bid — ask the commissioner to set the team''s FAAB',
        v_team.name
        USING ERRCODE = 'P0001';
    END IF;$n199$,
                 $o199$    IF v_has_seat IS NULL OR v_balance IS NULL THEN
      RAISE EXCEPTION
        'waiver_claim_submit: % has no FAAB balance on record (its league_members seat %) — refusing to accept a bid against money that is not recorded (§12.2)',
        v_team.name, CASE WHEN v_has_seat IS NULL THEN 'is missing' ELSE 'holds NULL' END
        USING ERRCODE = 'P0001';
    END IF;$o199$);
  s := replace(s, $n199$      RAISE EXCEPTION
        '%: % isn''t on any team in this league — only a player on a roster can be traded',
        p_verb, v_player.full_name
        USING ERRCODE = 'P0001';$n199$,
                 $o199$      RAISE EXCEPTION
        '%: % (%) is not on any roster in this league — only a rostered player can be traded (§13.3)',
        p_verb, v_player.full_name, v_item.player_id
        USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$      RAISE EXCEPTION
        '%: % is on %''s roster, not %''s — a trade can only move a player from the team that has him',
        p_verb, v_player.full_name, v_holder_team.name,
        CASE WHEN v_item.from_team_id = p_proposer.id THEN p_proposer.name ELSE p_recipient.name END$n199$,
                 $o199$      RAISE EXCEPTION
        '%: % (%) is on %''s roster, not %''s — a trade can only move a player from the team that has him (player exclusivity, §13.3 / CLAUDE.md rule 7)',
        p_verb, v_player.full_name, v_item.player_id, v_holder_team.name,
        CASE WHEN v_item.from_team_id = p_proposer.id THEN p_proposer.name ELSE p_recipient.name END$o199$);
  s := replace(s, $n199$    RAISE EXCEPTION
      '%: % gives nothing in this trade — this league doesn''t allow future considerations, so each team gives at least one player or FAAB',
      p_verb, CASE WHEN v_gives_p = 0 THEN p_proposer.name ELSE p_recipient.name END$n199$,
                 $o199$    RAISE EXCEPTION
      '%: % gives nothing in this trade — this league does not allow future considerations (allow_future_considerations is off, §7.3.5), so each team gives at least one player or FAAB',
      p_verb, CASE WHEN v_gives_p = 0 THEN p_proposer.name ELSE p_recipient.name END$o199$);
  s := replace(s, $n199$    IF NOT v_allow_faab THEN
      RAISE EXCEPTION '%: FAAB can''t be traded in this league', p_verb
        USING ERRCODE = 'P0001';$n199$,
                 $o199$    IF NOT v_allow_faab THEN
      RAISE EXCEPTION '%: FAAB cannot be traded in this league (allow_faab_in_trades is off, §7.3.5)', p_verb
        USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$      RAISE EXCEPTION
        '%: this league doesn''t use FAAB for waivers, so there is no FAAB to trade',
        p_verb
        USING ERRCODE = 'P0001';$n199$,
                 $o199$      RAISE EXCEPTION
        '%: this league decides waivers by priority (%), not FAAB — there is no FAAB to trade (§7.3.4)',
        p_verb, p_league.waiver_type
        USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$      RAISE EXCEPTION
        '%: % has no FAAB balance on record, so it can''t trade FAAB',
        p_verb, CASE WHEN v_item.from_team_id = p_proposer.id THEN p_proposer.name ELSE p_recipient.name END
        USING ERRCODE = 'P0001';$n199$,
                 $o199$      RAISE EXCEPTION
        '%: % has no FAAB balance on record (its league_members seat %) — refusing to trade money that is not recorded (§12.2)',
        p_verb, CASE WHEN v_item.from_team_id = p_proposer.id THEN p_proposer.name ELSE p_recipient.name END,
        CASE WHEN v_has_seat IS NULL THEN 'is missing' ELSE 'holds NULL' END
        USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$    IF v_item.faab_amount > v_balance THEN
      RAISE EXCEPTION '%: % cannot give $% of FAAB — its balance is $%',
        p_verb, CASE WHEN v_item.from_team_id = p_proposer.id THEN p_proposer.name ELSE p_recipient.name END,$n199$,
                 $o199$    IF v_item.faab_amount > v_balance THEN
      RAISE EXCEPTION '%: % cannot give $% of FAAB — its balance is $% (§13.3)',
        p_verb, CASE WHEN v_item.from_team_id = p_proposer.id THEN p_proposer.name ELSE p_recipient.name END,$o199$);
  s := replace(s, $n199$        RAISE EXCEPTION
          '%: % is not on %''s roster — a team can only drop its own players to make room',
          p_verb, v_player.full_name, v_side.team_name
          USING ERRCODE = 'P0001';$n199$,
                 $o199$        RAISE EXCEPTION
          '%: % (%) is not on %''s roster — a team can only drop its own players to make room (E36)',
          p_verb, v_player.full_name, v_drop, v_side.team_name
          USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$        RAISE EXCEPTION
          '%: % is already leaving % in this trade, so he can''t also be one of its drops',
          p_verb, v_player.full_name, v_side.team_name
          USING ERRCODE = 'P0001';$n199$,
                 $o199$        RAISE EXCEPTION
          '%: % (%) is already leaving % in this trade — he cannot also be one of its drops',
          p_verb, v_player.full_name, v_drop, v_side.team_name
          USING ERRCODE = 'P0001';$o199$);
  s := replace(s, $n199$        RAISE EXCEPTION
          '%: %''s roster would hold % players after this trade — % more than its % spots: it has added players since the trade was agreed, so the trade can''t go through as agreed',
          p_verb, v_side.team_name, v_after, v_after - v_roster_size, v_roster_size$n199$,
                 $o199$        RAISE EXCEPTION
          '%: %''s roster would hold % players after this trade — % more than its % spots (§7.3.2 roster_size): it has added players since the trade was agreed, so the trade cannot go through as agreed (E36)',
          p_verb, v_side.team_name, v_after, v_after - v_roster_size, v_roster_size$o199$);
  s := replace(s, $n199$        RAISE EXCEPTION
          '%: %''s roster no longer fits this offer — it would hold % players after the trade, % more than its % spots, because it has added players since proposing; only % can fix that, so ask them to cancel and send it again with drops',
          p_verb, v_side.team_name, v_after, v_after - v_roster_size, v_roster_size, v_side.team_name$n199$,
                 $o199$        RAISE EXCEPTION
          '%: %''s roster no longer fits this offer — it would hold % players after the trade, % more than its % spots (§7.3.2 roster_size), because it has added players since proposing; only % can fix that, so ask them to cancel and re-propose with drops (E36)',
          p_verb, v_side.team_name, v_after, v_after - v_roster_size, v_roster_size, v_side.team_name$o199$);
  s := replace(s, $n199$      RAISE EXCEPTION
        '%: %''s roster would hold % players after this trade — % more than its % spots: name % more drop(s) as part of the trade',
        p_verb, v_side.team_name, v_after, v_after - v_roster_size, v_roster_size, v_after - v_roster_size$n199$,
                 $o199$      RAISE EXCEPTION
        '%: %''s roster would hold % players after this trade — % more than its % spots (§7.3.2 roster_size): name % more drop(s) as part of the trade (E36)',
        p_verb, v_side.team_name, v_after, v_after - v_roster_size, v_roster_size, v_after - v_roster_size$o199$);
  return s;
end
$un199$;

create function pg_temp.names() returns text[] language sql as $n$
  select string_to_array('assign_manager broadcast_teams_statement commish_edit_faab_internal commish_edit_lineup_internal commish_rename_team_internal commish_roster_override_internal commish_set_autopilot_internal create_league_invite draft_team_budget league_standings_internal playoff_bracket_sync_internal process_waivers_internal remove_manager rename_own_team_internal roster_add_drop_internal set_lineup_internal team_broadcast_payload trade_check_internal trade_execute_internal trade_preview_internal trade_propose_core_internal trade_respond_internal trade_tick trade_vote_internal waiver_claim_edit_internal waiver_claim_notify_internal waiver_claim_submit_internal waiver_priority_seed_internal week_results_pending_internal', ' ')
$n$;

-- ---------------------------------------------------------------------------
-- A. Form and D137
-- ---------------------------------------------------------------------------
select is(
  (select string_agg(format('%s:%s:%s:%s:%s', p.proname, p.prosecdef, array_to_string(p.proconfig, ','),
                            has_function_privilege('anon', p.oid, 'EXECUTE'), has_function_privilege('authenticated', p.oid, 'EXECUTE')), ' ' order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = any (pg_temp.names())),
  'assign_manager:t:search_path="":f:t broadcast_teams_statement:t:search_path="":f:f commish_edit_faab_internal:f:search_path="":f:f commish_edit_lineup_internal:f:search_path="":f:f commish_rename_team_internal:f:search_path="":f:f commish_roster_override_internal:f:search_path="":f:f commish_set_autopilot_internal:f:search_path="":f:f create_league_invite:t:search_path="":f:t draft_team_budget:f:search_path="":f:f league_standings_internal:f:search_path="":f:f playoff_bracket_sync_internal:f:search_path="":f:f process_waivers_internal:f:search_path="":f:f remove_manager:t:search_path="":f:t rename_own_team_internal:f:search_path="":f:f roster_add_drop_internal:f:search_path="":f:f set_lineup_internal:f:search_path="":f:f team_broadcast_payload:f:search_path="":f:f trade_check_internal:f:search_path="":f:f trade_execute_internal:f:search_path="":f:f trade_preview_internal:f:search_path="":f:f trade_propose_core_internal:f:search_path="":f:f trade_respond_internal:f:search_path="":f:f trade_tick:f:search_path="":f:f trade_vote_internal:f:search_path="":f:f waiver_claim_edit_internal:f:search_path="":f:f waiver_claim_notify_internal:f:search_path="":f:f waiver_claim_submit_internal:f:search_path="":f:f waiver_priority_seed_internal:f:search_path="":f:f week_results_pending_internal:f:search_path="":f:f',
  'A1 form unchanged on all 29 (security definer or not, search_path '''', anon / authenticated EXECUTE) — the same literal measured on the 198 chain');
select is(
  (select string_agg(p.proname || '=' || md5(pg_temp.un201(pg_temp.un205(pg_temp.un212(pg_temp.un216(pg_temp.un234(p.prosrc)))))), ' ' order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = any (pg_temp.names())),
  'assign_manager=b32ffb89edf58906ea85d0522d4fa759 broadcast_teams_statement=54403ebc12ba60df59dfee338dae4ba3 commish_edit_faab_internal=dfa47f9ec223f95d9e31102150f95b9b commish_edit_lineup_internal=6d14b2b4a69e79c503057df16bae3923 commish_rename_team_internal=cbf48c293bf73ce6cf923fb5fffcfdea commish_roster_override_internal=0ae0a8bae6b3be892cb69f03679747c1 commish_set_autopilot_internal=23b7b547915b281c39b42f0ea80858d5 create_league_invite=dda2e06123ea85dd025c71091c318c5b draft_team_budget=5321bdae1833c851f0554c0d418be8d4 league_standings_internal=04a0eb62879a62c1d95a46c166cb1e2e playoff_bracket_sync_internal=fe665fd5aa5fdaaec1733927853fa81e process_waivers_internal=9e3aecda62b60c7bdc124f8efcd9cc62 remove_manager=4b2ad7483f7136357526225faed6f995 rename_own_team_internal=0af4c6cac5905bf6fa098196a87ea357 roster_add_drop_internal=635060c519df0e420fc4cb7c64c9052f set_lineup_internal=ebac166d791be2e0817389219549ad43 team_broadcast_payload=d05cef5e95544265b90150de494c72d8 trade_check_internal=930114e70910a37a23845239dc3d714d trade_execute_internal=1a2d2252ef48d397a2b95398441c2d92 trade_preview_internal=d1716d3874ed7d5d972066a09e3b662c trade_propose_core_internal=343453514dd2131108be3e5eaf9c2bf2 trade_respond_internal=cb4a13d67ff7d7843a28c87390ed14c4 trade_tick=6ad1184263167e6ebb1d013550bb171c trade_vote_internal=7ce75c4eb2b06c6d5c79d6440b83f67f waiver_claim_edit_internal=fc19ecf3bd16a38208a2f213bd9fc7f8 waiver_claim_notify_internal=75f0fb9a57bee9eb2ba47a460f0aec26 waiver_claim_submit_internal=382e6aec7b528c14a80370ff18b794a3 waiver_priority_seed_internal=eeadc2bf3a56fc267a07302012ba189e week_results_pending_internal=9a96eb0708d1740e6912d4716c109185',
  'A2 the 29 live prosrc md5s — 199 as written (stored literals)');
select is(
  (select string_agg(p.proname || '=' || md5(pg_temp.un199(pg_temp.un201(pg_temp.un205(pg_temp.un212(pg_temp.un216(pg_temp.un234(p.prosrc))))))), ' ' order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = any (pg_temp.names())),
  'assign_manager=ddb16f4993b36011d348ce001a94705a broadcast_teams_statement=c2c9eb53d100d39f36ead53a47271ed2 commish_edit_faab_internal=d7a276f8aba3f47c90ba815edb38b79d commish_edit_lineup_internal=dfef11dc37d1770ef64f1b876185e39c commish_rename_team_internal=5248f36bd9f29217c7775d3d24fe9776 commish_roster_override_internal=c5ccb46010badc722cd77c356cd0bd15 commish_set_autopilot_internal=15897ccf4956f5bc8e0731fcb152603e create_league_invite=082f56743aaecc386b0110d81de2f19f draft_team_budget=243d56a08493209fb9fea38020ae3136 league_standings_internal=684489c20f6048c348f1c31c830b2aec playoff_bracket_sync_internal=6ea667003195c7b2d45eb5e4e40ca9c4 process_waivers_internal=18723b8cd3309b483b5765e6c841c786 remove_manager=0f820d233905ba8b23ced962622916fb rename_own_team_internal=e10380ff924ab1ae7f74cb2b82bf391b roster_add_drop_internal=d0e6afde7fdd872cb0d9576de91bcf7e set_lineup_internal=36a62aed801182faf52dcd3f58f1a723 team_broadcast_payload=7649f417fffe1485de444633d19ae74a trade_check_internal=d8205b78b07a0db6c3608e53a887545b trade_execute_internal=dae3b9d576251356c39932bd7649177f trade_preview_internal=2d014d50db99cc56ef538c3af545389f trade_propose_core_internal=e0ab7797205e5bc1c34aab739d21871e trade_respond_internal=ff54aa5c668978125755de39d60905c3 trade_tick=c45ab31cf5c172eadc4e4566d7dd18b0 trade_vote_internal=75b4a41cdaae7ef42358014dc7b408a0 waiver_claim_edit_internal=8b609c5e9c36b5a9463c6f4328fbe24d waiver_claim_notify_internal=642960f7fd823cdcb782be82ac79217e waiver_claim_submit_internal=5822e363acddfb8f781dc3ea6fb7e448 waiver_priority_seed_internal=89048e60991d90b0aebdca7727d650f3 week_results_pending_internal=65bf0042e554ebe36f947fa5365c3366',
  'A3 D137: with 199''s 81 hunks reversed each body is its newest definer''s FILE TEXT over 001–198 (stored literals)');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname <> all (pg_temp.names())
     and pg_temp.un199(p.prosrc) <> p.prosrc),
  0,
  'A4 un199 is an identity on every other body — the older suites that apply it innermost pin exactly what they pinned (additive, R992)');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = any (pg_temp.names())
     and pg_temp.un199(p.prosrc) <> p.prosrc),
  29,
  'A5 …and every one of the 29 carries at least one of 199''s hunks (one overload each)');

-- ---------------------------------------------------------------------------
-- B. The schema
-- ---------------------------------------------------------------------------
select hasnt_column('public', 'teams', 'retired_at_week', 'B1 teams.retired_at_week is gone');
select hasnt_column('public', 'teams', 'successor_team_id', 'B2 teams.successor_team_id is gone');
select is(
  (select count(*)::int from pg_constraint
   where conrelid = 'public.teams'::regclass and (conname in ('teams_successor_not_self', 'teams_successor_team_id_fkey'))),
  0, 'B3 …with its self-FK and its not-self CHECK');
select is((select pg_get_constraintdef(oid) from pg_constraint where conname = 'teams_status_valid'),
  'CHECK ((status = ANY (ARRAY[''active''::text, ''orphaned''::text])))',
  'B4 a team is active or orphaned — never retired (Chris 2026-10-01: the team lives on)');
select is((select pg_get_constraintdef(oid) from pg_constraint where conname = 'team_managers_end_reason_valid'),
  'CHECK (((end_reason IS NULL) OR (end_reason = ANY (ARRAY[''kicked''::text, ''left''::text, ''replaced''::text]))))',
  'B5 a stint ends kicked, left or replaced — never seat_retired');

insert into auth.users
  (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('91490000-0000-4000-8000-00000000000' || i)::uuid,
  'authenticated', 'authenticated', 'pgtap-x149-' || i || '@fieldscout.local', 'x', now(),
  '{"provider": "email", "providers": ["email"]}', json_build_object('username', 'x149_user' || i)::jsonb, now(), now()
from generate_series(1, 3) i;

insert into leagues (id, owner_id, name, season, status, team_count, regular_season_weeks, playoff_teams, playoff_start_week,
                     scoring_system_id, scoring_rules_snapshot, lineup_lock, waiver_type, faab_budget, settings, roster_settings)
select l.id, '91490000-0000-4000-8000-000000000001', l.nm, 2026, 'in_season', 8, 6, 0, 7,
       (select id from scoring_systems where is_template and name = 'ESPN Standard'),
       (select rules from scoring_systems where is_template and name = 'ESPN Standard'),
       'per_player_kickoff', l.wt, 100, l.st,
       '{"starting_slots": [{"key": "qb", "label": "QB", "eligible": ["QB"], "count": 1}],
         "bench": 2, "ir_slots": [], "swap_spots": 0}'::jsonb
from (values
 ('b1490000-0000-4000-8000-000000000001'::uuid, 'pgtap-x149-LA', 'faab',             '{"allow_faab_in_trades": true}'::jsonb),
 ('b1490000-0000-4000-8000-000000000002'::uuid, 'pgtap-x149-LB', 'faab',             '{}'::jsonb),
 ('b1490000-0000-4000-8000-000000000003'::uuid, 'pgtap-x149-LC', 'rolling_priority', '{"allow_faab_in_trades": true}'::jsonb)
) as l(id, nm, wt, st);

insert into teams (id, owner_id, name, league_id, status) values
 ('c1490000-0000-4000-8000-000000000001', '91490000-0000-4000-8000-000000000001', 'X149 Alpha',   'b1490000-0000-4000-8000-000000000001', 'active'),
 ('c1490000-0000-4000-8000-000000000002', '91490000-0000-4000-8000-000000000002', 'X149 Bravo',   'b1490000-0000-4000-8000-000000000001', 'active'),
 ('c1490000-0000-4000-8000-000000000003', '91490000-0000-4000-8000-000000000001', 'X149 Charlie', 'b1490000-0000-4000-8000-000000000001', 'orphaned');
insert into league_members (league_id, user_id, team_id, role, is_placeholder, faab_balance) values
 ('b1490000-0000-4000-8000-000000000001', '91490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'commissioner', false, 100),
 ('b1490000-0000-4000-8000-000000000001', '91490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000002', 'manager',      false, 10);
insert into players (id, full_name, position, team, status) values
 ('x149-a1', 'X149 A One', 'QB', 'XAA', 'Active'), ('x149-a2', 'X149 A Two', 'QB', 'XAA', 'Active'), ('x149-a3', 'X149 A Three', 'QB', 'XAA', 'Active'),
 ('x149-b1', 'X149 B One', 'QB', 'XBB', 'Active'), ('x149-b2', 'X149 B Two', 'QB', 'XBB', 'Active'), ('x149-b3', 'X149 B Three', 'QB', 'XBB', 'Active'),
 ('x149-f1', 'X149 Free', 'QB', 'XFF', 'Active');
insert into league_rosters (league_id, team_id, player_id, slot_key) values
 ('b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'x149-a1', 'bn'),
 ('b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'x149-a2', 'bn'),
 ('b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'x149-a3', 'bn'),
 ('b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002', 'x149-b1', 'bn'),
 ('b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002', 'x149-b2', 'bn'),
 ('b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002', 'x149-b3', 'bn');

select throws_ok(
  $$ update teams set status = 'retired' where id = 'c1490000-0000-4000-8000-000000000003' $$,
  '23514', null, 'B6 a team cannot be made RETIRED — the CHECK refuses it (the fixture state 068 / 076 / 098 / 103 used to build)');
select throws_ok(
  $$ insert into team_managers (league_id, team_id, user_id, role, started_at, ended_at, end_reason)
     values ('b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000003', '91490000-0000-4000-8000-000000000003',
             'manager', now() - interval '2 days', now() - interval '1 day', 'seat_retired') $$,
  '23514', null, 'B7 …and no stint can end seat_retired');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc ~ '(retired_at_week|successor_team_id)'),
  0, 'B8 NO live function body names a dropped column (199 §3 asserts it at apply time too)');
select is(
  (select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = any (pg_temp.names())
     and p.prosrc ~ '''retired?''' ),
  'process_waivers_internal',
  'B9 of the 29 only the waiver processor still names ''retired'' — the resolver pair''s input flag (F671, always false now); no guard, filter, mode or message is left');

-- ---------------------------------------------------------------------------
-- C. The reads that lost their lineage
-- ---------------------------------------------------------------------------
select ok(
  (select p.prosrc like '%LEFT JOIN rows_ r ON r.team_id = s.id%' and p.prosrc not like '%lineage%'
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'league_standings_internal'),
  'C1 the standings read each seated team''s own rows (118''s join) — no lineage fold');
select ok(
  (select p.prosrc like '%AND r.team_id = t.id);%' and p.prosrc not like '%lineage%'
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'week_results_pending_internal'),
  'C2 the pending check reads each seated team''s own row (117''s join) — no lineage walk');
select is(
  (select array_to_string(array(select jsonb_object_keys(public.team_broadcast_payload(t)) order by 1), ',')
   from teams t where t.id = 'c1490000-0000-4000-8000-000000000001'),
  'id,name,status',
  'C3 the teams broadcast record is {id, name, status} (the two lineage keys are gone; the client reads no key of it)');
select ok(
  (select p.prosrc like '%c.name              IS DISTINCT FROM o.name%' and p.prosrc like '%OR c.status            IS DISTINCT FROM o.status)%'
          and p.prosrc not like '%retired%' and p.prosrc not like '%successor%'
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'broadcast_teams_statement'),
  'C4 …and it fires on a name or status change only');
select ok(
  (select p.prosrc like '%p_mode NOT IN (''takeover'', ''vacate'')%' and p.prosrc not like '%''retire''%'
          and p.prosrc not like '%retire_franchise%' and p.prosrc not like '%v_replay%'
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'remove_manager'),
  'C5 remove_manager knows two modes — takeover and vacate — and replays no stored retirement (pgTAP 124 / 121 refuse it over real calls)');
select is(
  (select pg_get_function_arguments(p.oid) from pg_proc p where p.oid = 'public.remove_manager(uuid,uuid,text,uuid,text,uuid)'::regprocedure),
  'p_league_id uuid, p_member_id uuid, p_mode text, p_successor_user_id uuid DEFAULT NULL::uuid, p_reason text DEFAULT NULL::text, p_action_id uuid DEFAULT NULL::uuid',
  'C6 …with the same six arguments, so no caller moved (p_action_id unused since 199)');

-- ---------------------------------------------------------------------------
-- D. The words (F569 part 3) — trade_check_internal over a real fixture
-- ---------------------------------------------------------------------------
create function pg_temp.chk(p_verb text, p_league uuid, p_from uuid, p_to uuid, p_items jsonb, p_pdrops text[], p_rdrops text[])
returns jsonb language sql as $c$
  select public.trade_check_internal(p_verb, (select l from public.leagues l where l.id = p_league),
           (select t from public.teams t where t.id = p_from), (select t from public.teams t where t.id = p_to),
           p_items, p_pdrops, p_rdrops)
$c$;
create function pg_temp.leg(p text, f uuid, t uuid) returns jsonb language sql as $l$
  select jsonb_build_object('player_id', p, 'from_team_id', f, 'to_team_id', t)
$l$;
create function pg_temp.cash(n int, f uuid, t uuid) returns jsonb language sql as $l$
  select jsonb_build_object('faab_amount', n, 'from_team_id', f, 'to_team_id', t)
$l$;

select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-b1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002')), null, null) $$,
  'P0001', 'trade_propose: X149 B One is on X149 Bravo''s roster, not X149 Alpha''s — a trade can only move a player from the team that has him',
  'D1 exclusivity: a player is offered by a team that does not have him');
select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-f1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002')), null, null) $$,
  'P0001', 'trade_propose: X149 Free isn''t on any team in this league — only a player on a roster can be traded',
  'D2 a free agent cannot be traded');
select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-a1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002')), null, null) $$,
  'P0001', 'trade_propose: X149 Bravo gives nothing in this trade — this league doesn''t allow future considerations, so each team gives at least one player or FAAB',
  'D3 a one-sided trade without future considerations');
select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.cash(5, 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002'),
                         pg_temp.cash(5, 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001')), null, null) $$,
  'P0001', 'trade_propose: FAAB can''t be traded in this league',
  'D4 FAAB in a league that does not allow it in trades');
select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-a1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002'),
                         pg_temp.leg('x149-b1', 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001'),
                         pg_temp.leg('x149-b2', 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001')), null, null) $$,
  'P0001', 'trade_propose: X149 Alpha''s roster would hold 4 players after this trade — 1 more than its 3 spots: name 1 more drop(s) as part of the trade',
  'D5 a 2-for-1 into a full roster names the drops it needs — still the shape the trade screen''s dropsNeeded reads');
select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-a1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002'),
                         pg_temp.leg('x149-b1', 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001')), array['x149-b2'], null) $$,
  'P0001', 'trade_propose: X149 B Two is not on X149 Alpha''s roster — a team can only drop its own players to make room',
  'D6 a drop of another team''s player');
select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-a1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002'),
                         pg_temp.leg('x149-b1', 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001')), array['x149-a1'], null) $$,
  'P0001', 'trade_propose: X149 A One is already leaving X149 Alpha in this trade, so he can''t also be one of its drops',
  'D7 a player leaving in the trade cannot also be a drop');
select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000003', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.cash(5, 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002'),
                         pg_temp.cash(5, 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001')), null, null) $$,
  'P0001', 'trade_propose: this league doesn''t use FAAB for waivers, so there is no FAAB to trade',
  'D8 FAAB in a priority-waiver league');
select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-a1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002'),
                         pg_temp.cash(20, 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001')), null, null) $$,
  'P0001', 'trade_propose: X149 Bravo cannot give $20 of FAAB — its balance is $10',
  'D9 FAAB above the giver''s balance (and $10 is the BOUNDARY — see D10)');
select lives_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-a1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002'),
                         pg_temp.cash(10, 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001')), null, null) $$,
  'D10 …while exactly the balance passes the check (the boundary twin of D9)');
select throws_ok(
  $$ select pg_temp.chk('trade_propose', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000003', 'c1490000-0000-4000-8000-000000000001',
       jsonb_build_array(pg_temp.cash(5, 'c1490000-0000-4000-8000-000000000003', 'c1490000-0000-4000-8000-000000000001'),
                         pg_temp.leg('x149-a1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000003')), null, null) $$,
  'P0001', 'trade_propose: X149 Charlie has no FAAB balance on record, so it can''t trade FAAB',
  'D11 FAAB from a team with no seat — loud, never read as $0');
select throws_ok(
  $$ select pg_temp.chk('trade_execute', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-a1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002'),
                         pg_temp.leg('x149-b1', 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001'),
                         pg_temp.leg('x149-b2', 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001')), null, array[]::text[]) $$,
  'P0001', 'trade_execute: X149 Alpha''s roster would hold 4 players after this trade — 1 more than its 3 spots: it has added players since the trade was agreed, so the trade can''t go through as agreed',
  'D12 at execution the overflow is told as the trade it is — the executor stores this after "the trade could not go through: " (pgTAP 099)');
select throws_ok(
  $$ select pg_temp.chk('trade_respond', 'b1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002',
       jsonb_build_array(pg_temp.leg('x149-a1', 'c1490000-0000-4000-8000-000000000001', 'c1490000-0000-4000-8000-000000000002'),
                         pg_temp.leg('x149-b1', 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001'),
                         pg_temp.leg('x149-b2', 'c1490000-0000-4000-8000-000000000002', 'c1490000-0000-4000-8000-000000000001')), null, array[]::text[]) $$,
  'P0001', 'trade_respond: X149 Alpha''s roster no longer fits this offer — it would hold 4 players after the trade, 1 more than its 3 spots, because it has added players since proposing; only X149 Alpha can fix that, so ask them to cancel and send it again with drops',
  'D13 at acceptance the proposer''s overflow names who can fix it');
select is(
  (select count(*)::int from regexp_matches(
     (select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'trade_check_internal'),
     E'RAISE EXCEPTION\\s+''[^\\n]*(§|\\(E\\d+\\)|allow_faab_in_trades|allow_future_considerations|roster_size\\)|league_members seat|% \\(%\\))', 'g')),
  0,
  'D14 no trade_check sentence carries a § mark, a ledger code, a setting / column name or a player id');
select is(
  (select string_agg(x.fn || ':' || (strpos(p.prosrc, x.s) > 0)::text, ' ' order by x.fn, x.s)
   from (values
     ('commish_edit_lineup_internal', 'has no season schedule yet, so there is no week to set a lineup in'),
     ('commish_roster_override_internal', 'has no season schedule yet, so there is no week to place the move in'),
     ('commish_set_autopilot_internal', 'has no seat in this league, so autopilot can''''t be sure nobody manages it — seat it first'),
     ('rename_own_team_internal', 'is not a league team, so it is not renamed here'),
     ('roster_add_drop_internal', 'has no season schedule yet, so there is no week to check game-day locks and pickup limits against'),
     ('set_lineup_internal', 'has no season schedule yet, so there is no week to set a lineup in'),
     ('waiver_claim_submit_internal', 'has no season schedule yet, so there is no week to check the game-day lock against')
   ) as x(fn, s)
   join pg_proc p on p.proname = x.fn join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'),
  'commish_edit_lineup_internal:true commish_roster_override_internal:true commish_set_autopilot_internal:true rename_own_team_internal:true roster_add_drop_internal:true set_lineup_internal:true waiver_claim_submit_internal:true',
  'D15 each reworded sentence no other suite raises is in its body (the rest are raised by 016 / 060 / 075 / 093 / 099 / 113 / 114)');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = any (pg_temp.names()) and p.proname <> 'process_waivers_internal'
     and p.prosrc ~ E'RAISE EXCEPTION\\s+''[^\\n]*(league_weeks holds weeks|no season calendar|not proven unmanaged|STANDALONE team|max_uses must be 1|invited_email must be|target_team_id is not|commish_force_add_drop \\(§|commish_move_player \\(§|PROGRESS standing rule \\(i\\)\\)|a sealed franchise)'),
  0,
  'D16 …and none of the 29 still raises the old builder''s wording 199 replaced (the waiver processor is the tick''s, never a member''s — its job errors are left, F672)');

-- ---------------------------------------------------------------------------
-- E. The teams broadcast over the wire (R1605 — 067 / 068's realtime harness)
-- ---------------------------------------------------------------------------
-- Today's + tomorrow's realtime.messages partitions (024's post-reset race
-- guard); THIS transaction's messages only (`inserted_at >= now()`).
do $part$
declare
  d date;
  part_name text;
begin
  foreach d in array array[current_date, current_date + 1] loop
    part_name := 'messages_' || to_char(d, 'YYYY_MM_DD');
    if not exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'realtime' and c.relname = part_name
    ) then
      execute format(
        'create table realtime.%I partition of realtime.messages for values from (%L) to (%L)',
        part_name, d::timestamp, (d + 1)::timestamp);
    end if;
  end loop;
end
$part$;
create temp view rs_msgs as
  select m.cmin::text::bigint as cmd, m.ctid as tid, m.topic, m.event, m.payload
  from realtime.messages m
  where m.topic = 'league:b1490000-0000-4000-8000-000000000001'
    and m.inserted_at >= now();
create function pg_temp.rs_teams_events() returns bigint language sql as $$
  select count(*) from rs_msgs where event = 'teams'
$$;
create function pg_temp.rs_last_teams() returns jsonb language sql as $$
  select payload from rs_msgs where event = 'teams' order by cmd desc, tid desc limit 1
$$;

update teams set updated_at = now() where league_id = 'b1490000-0000-4000-8000-000000000001';
select is(pg_temp.rs_teams_events(), 0::bigint,
  'E1 an updated_at-only statement over every LA team emits NO teams event (neither rendered column changed)');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "91490000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(
  (select public.remove_manager('b1490000-0000-4000-8000-000000000001',
     (select m.id from public.league_members m where m.team_id = 'c1490000-0000-4000-8000-000000000002'),
     'takeover', '91490000-0000-4000-8000-000000000003') ->> 'mode'),
  'takeover', 'E2a premise: a real takeover of the MANAGED X149 Bravo (u2 → u3) lands');
reset role;
select is(pg_temp.rs_teams_events(), 0::bigint,
  'E2 …and emits NO teams event — the takeover changed owner_id, never a rendered column (status stays active)');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "91490000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(
  (select public.remove_manager('b1490000-0000-4000-8000-000000000001',
     (select m.id from public.league_members m where m.team_id = 'c1490000-0000-4000-8000-000000000002'),
     'vacate') ->> 'mode'),
  'vacate', 'E3a premise: a real vacate of X149 Bravo lands');
reset role;
select is(pg_temp.rs_teams_events(), 1::bigint,
  'E3 …and emits exactly ONE teams event (active → orphaned)');
select is(
  (select array_to_string(array(select jsonb_object_keys(pg_temp.rs_last_teams() -> 'record' -> 'teams' -> 0) order by 1), ',')
     || '|' || (pg_temp.rs_last_teams() #>> '{record,count}')
     || '|' || (pg_temp.rs_last_teams() #>> '{record,teams,0,name}')
     || '|' || (pg_temp.rs_last_teams() #>> '{record,teams,0,status}')),
  'id,name,status|1|X149 Bravo|orphaned',
  'E4 its record carries exactly {id, name, status} for the one changed team — no lineage key on the wire');

select * from finish();
rollback;
