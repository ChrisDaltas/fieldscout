/** `usePlayerStats`' key. Apart from the hook, which is client-only, so a
 *  server that seeds the cache can use it. */
export const playerStatsKeys = {
  detail: (id: string) => ['players', 'stats', id] as const,
}
