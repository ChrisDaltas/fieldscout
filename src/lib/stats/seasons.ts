/**
 * The seasons the stats surfaces read, and how many games a full one has.
 * On their own so a module that only needs these numbers doesn't load the
 * scoring engine (K0).
 */
export const CURRENT_SEASON = 2026
export const LAST_SEASON = 2025
/** The oldest season `player_stats` holds. */
export const FIRST_STATS_SEASON = 2022
/** The last week a season total counts. `player_stats` also holds playoff
 *  weeks (19 to 22), which fantasy never plays. */
export const REGULAR_SEASON_WEEKS = 18
/** The games a team plays in a full season, which is what a stored preseason
 *  projection covers. NOT the games a player has left: that comes from the
 *  schedule (`season-projection.ts`, the only file that may use this). */
export const ASSUMED_TOTAL_GAMES = 17
