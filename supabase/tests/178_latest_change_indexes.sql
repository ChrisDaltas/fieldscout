-- ============================================================================
-- 178 — the latest change is one index entry away (migration 231)
-- ============================================================================
-- The stats version check (src/lib/players/stats-cache.ts) runs before every
-- stats table and player card. Pinned by what the planner does with the query
-- as sent, NULLS LAST included: an index in another order would exist and not
-- be used. Sequential scans are priced out so a small test table can't choose
-- one on size.
-- ============================================================================
BEGIN;
SELECT plan(2);
SET LOCAL enable_seqscan = off;
SET LOCAL enable_sort = off;

CREATE FUNCTION pg_temp.plan_of(q text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE l text; o text := '';
BEGIN
  FOR l IN EXECUTE 'EXPLAIN ' || q LOOP o := o || l || E'\n'; END LOOP;
  RETURN o;
END $$;

SELECT matches(
  pg_temp.plan_of('SELECT updated_at FROM public.player_stats ORDER BY updated_at DESC NULLS LAST LIMIT 1'),
  'idx_player_stats_updated_at', 'the newest stat line comes from its index');
SELECT matches(
  pg_temp.plan_of('SELECT updated_at FROM public.players ORDER BY updated_at DESC NULLS LAST LIMIT 1'),
  'idx_players_updated_at', 'the newest player change comes from its index');

SELECT * FROM finish();
ROLLBACK;
