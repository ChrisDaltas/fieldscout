-- 231: find the latest change to a player or a stat line without reading the
-- whole table.
--
-- Every stats table and player card first asks "have the stats changed?"
-- (src/lib/players/stats-cache.ts: the newest updated_at in each table). With
-- no index that read all of player_stats (12 MB) each time. Warm it is
-- milliseconds; after the site had been quiet it took 1.4-1.9 s (measured on
-- production, 2026-12-23), so most visitors to a quiet site waited on it.
--
-- NULLS LAST matches the query, so the answer is the index's first entry.
-- Additive: nothing depends on these but speed.
CREATE INDEX IF NOT EXISTS idx_player_stats_updated_at ON public.player_stats (updated_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_players_updated_at ON public.players (updated_at DESC NULLS LAST);
