import { getTeamLogoUrl } from '@/lib/player-image'

/** A team's logo; its code when there is none. Named by whatever holds it. */
export function TeamLogo({ abbr, className }: { abbr: string; className: string }) {
  const src = getTeamLogoUrl(abbr)
  if (!src) return <span className="text-[11px] font-bold">{abbr}</span>
  // eslint-disable-next-line @next/next/no-img-element -- small CDN logo, loaded as every player image is
  return <img src={src} alt="" loading="lazy" className={className} />
}
