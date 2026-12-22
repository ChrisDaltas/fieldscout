'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { PROJ_TEXT } from '@/components/players/projected-points'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTeamProjectionsByWeek } from '@/hooks/use-team-week-projections'
import type { StandingsRow } from '@/lib/leagues/api/standings-service'
import type { BracketGame, BracketRound, PlayoffBracket as PlayoffBracketDoc, ProjectedPair } from '@/lib/leagues/api/playoffs-service'
import { cn } from '@/lib/utils'
import { useOverrideMode } from '@/stores/commish-override-store'

import { commishEntryHref, commishMatchupHref } from './activity-page-ops'
import { HAND_PICKED_BADGE, HAND_PICK_OPEN_LABEL, gameHandPickable, gameHandPicked } from './bracket-hand-pick-ops'
import { BracketHandPickTools } from './bracket-hand-pick-panel'
import { Crest, TeamNameLink } from './league-cells'
import { CHAMPION_UNRECORDED_COPY } from './league-home-season-ops'
import {
  AWAITING_BUILD_COPY,
  BUILT_TITLE,
  LOSERS_BRACKET_COPY,
  PROJECTED_TITLE,
  SEEDED_BEFORE_CORRECTION_COPY,
  SEEDED_BEFORE_CORRECTION_TITLE,
  TBD_LABEL,
  bracketShape,
  commishResultLinks,
  correctionsCloseDisplay,
  foreignRowsCopy,
  foreignRowsOf,
  bracketProjectionWeeks,
  bracketTotalCell,
  bracketWeekCells,
  gamePlayed,
  losersBracketOf,
  losersLeftOutCopy,
  losersRoundLabel,
  pointsRaceCopy,
  projectionBasisCopy,
  rolloverDisplay,
  roundBadge,
  roundLabel,
  roundWeekStatus,
  seededBeforeCorrection,
  sourceLabel,
  tbdSlots,
  teamName,
  verdictCopy,
  type BracketProjectedOf,
  type ResultLink,
  type WeekStatusOf,
} from './playoff-bracket-ops'
import { LOSERS_BRACKET_LABEL, type ScoreCell } from './matchup-view-ops'

/**
 * PlayoffBracket (§16.2 `playoff-bracket`: "seeds, byes, reseed; commish
 * edit affordances (seeds/results) routed through commish-action-modal;
 * all season the PROJECTED bracket ('if the playoffs started today') with
 * the ONE instant the real one materialises rendered in the viewer's
 * timezone — never 'midnight' as copy" — v2.16.25, Q39 (E); §11.5; M4 task
 * L.D5.5; PROGRESS D318, D326).
 *
 * ONE component over 118's document, in 118's words. Hosted as the
 * "Playoffs" tab of the standings page (`standings-page.tsx`) and embedded
 * in the league home's `playoffs` hero (`league-home-season.tsx`) — the
 * same mount, `compact` trims the chrome. The document decides the shape
 * (`bracketShape`): the season-long PROJECTION (round 1 from the projected
 * standings, the basis named, later rounds TBD — F256(c)); the STORED
 * rounds once built (seeds frozen on the rows, each week's row, the
 * two-week totals, `decided_by` — Q39 (A)/(B) — and `final`); the no-
 * bracket kinds (Q39 (C)/(D): the standings ARE the playoff) with the
 * stored champion; the rolled-but-unwritten season, said honestly.
 *
 * **The client computes nothing** (CLAUDE.md; §23.3 / F226): no seed, no
 * total, no tiebreak, no instant — `home_total` is 118's sum and
 * `winner_team_id` 118's verdict; the rollover is a stored `timestamptz`
 * formatted for the viewer with the league zone on hover (§16.4). The one
 * derivation is R846's label (a round whose frozen seeds differ from the
 * FINAL standings), which compares two stored documents.
 *
 * States (§16.5.4) are the HOST'S: this component renders a document.
 * Elevation: cards rest flat under the 1px ink border; the winner and the
 * viewer's own franchise are FILLS (`bg-accent-soft`), never shadows.
 *
 * **The commissioner's hand-pick (M6A L.E1.16, §11.5 "Bracket is
 * commissioner-editable").** For a commissioner on the full mount (not the
 * hero's `compact` trim) the bracket carries `BracketHandPickTools` — the
 * one override-mode switch over the shared store — and, while the mode is
 * on, every built game 134 would accept (`gameHandPickable`: not final, no
 * written score / result / override) shows a "Change pairing" door that
 * opens that game's panel under the bracket. A hand-picked round's games
 * carry the ✸ hand-picked badge (118's `hand_picked_action_id`).
 *
 * **"Edit a result" is a LINK (M6A L.E1.23, PROGRESS F377(c)).** For a
 * commissioner on the full mount, every built game with an opponent links
 * to its matchup page — one link per stored week row — where L.E1.12's
 * override control lives. A manager, the hero's trim and a bye get none.
 */
export function PlayoffBracket({
  doc,
  teamNames,
  leagueTimeZone,
  myRole,
  myTeamId,
  finalStandings,
  irSlots,
  compact = false,
}: {
  doc: PlayoffBracketDoc
  /** `teams.id → name` from the league detail (F256(g): the payload carries ids). */
  teamNames: ReadonlyMap<string, string>
  /** `settings.draft.time_zone` — the league's reference zone for hover (§16.4). */
  leagueTimeZone: string | null
  myRole: string | null
  myTeamId: string | null
  /** The FINAL standings (117's document), for R846's label; null = not loaded. */
  finalStandings: readonly Pick<StandingsRow, 'rank' | 'team_id'>[] | null
  /** `settings.roster_settings.ir_slots` — an IR spot is not a starter in a
   *  team's projected total (D845 / F907: an unscored side shows "Proj N"). */
  irSlots: ReadonlyArray<{ key: string }>
  /** The hero's trim: no commissioner links, no correction-close line. */
  compact?: boolean
}) {
  const shape = bracketShape(doc)
  const rollover = rolloverDisplay(doc, leagueTimeZone)
  const close = correctionsCloseDisplay(doc, leagueTimeZone)
  const foreign = foreignRowsCopy(foreignRowsOf(doc))
  const handPick = !compact && myRole === 'commissioner' && doc.kind === 'bracket'
  const overrideMode = useOverrideMode(doc.league_id)
  // D845 / F907: a side with no score in a started week shows its projected
  // total — the scoreboard's own rule and projections (`teamScoreCell`).
  const projectionWeeks = useMemo(() => bracketProjectionWeeks(doc), [doc])
  const projectedOf = useTeamProjectionsByWeek({ leagueId: doc.league_id, season: doc.season, weeks: projectionWeeks, irSlots })
  // The game whose panel is open, by its first row's id — the document is
  // re-read after a save, so the game is looked up fresh on every render.
  const [pickingId, setPickingId] = useState<string | null>(null)
  const picking =
    handPick && pickingId
      ? (() => {
          for (const round of doc.round_list) {
            const game = round.games.find((g) => g.weeks[0]?.matchup_id === pickingId)
            if (game) return { round, game }
          }
          return null
        })()
      : null

  if (doc.kind !== 'bracket') {
    return (
      <section className="flex flex-col gap-3" data-playoff-bracket={shape} data-compact={compact ? '' : undefined}>
        <p role="status" className="rounded-2xl bg-surface-sunken px-[15px] py-3 text-[11px] font-medium text-n-2">
          {pointsRaceCopy(doc.kind)}
        </p>
        <ChampionLine doc={doc} teamNames={teamNames} />
        {doc.status === 'in_season' && (
          <RolloverLine label="Regular season ends" display={rollover} />
        )}
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-3" data-playoff-bracket={shape} data-compact={compact ? '' : undefined}>
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="text-[15px] font-bold tracking-[-0.02em] text-ink">{shape === 'projected' ? PROJECTED_TITLE : BUILT_TITLE}</h3>
        {shape === 'projected' && (
          <Badge variant="stroke-purple" data-bracket-badge="projected">
            Projected
          </Badge>
        )}
        <span className="text-[10px] font-semibold text-n-6">
          <span className="fs-num">{doc.playoff_teams}</span> teams · <span className="fs-num">{doc.bracket_size}</span>-team bracket ·{' '}
          <span className="fs-num">{doc.rounds}</span> round{doc.rounds === 1 ? '' : 's'}
          {doc.weeks_per_round === 2 ? ' · two weeks per round' : ''} · {doc.reseed ? 'reseeded each round' : 'fixed bracket'}
        </span>
      </header>

      {shape === 'projected' && (
        <p className="text-[11px] font-medium text-n-3" data-projection-basis>
          {projectionBasisCopy(doc.projection_basis, doc.playoff_teams)}
        </p>
      )}
      {shape === 'awaiting_build' && (
        <p role="status" className="rounded-2xl bg-surface-sunken px-[15px] py-3 text-[11px] font-medium text-n-2" data-awaiting-build>
          {AWAITING_BUILD_COPY}
        </p>
      )}
      {foreign && (
        <p role="status" className="rounded-2xl bg-negative-soft px-[15px] py-3 text-[11px] font-semibold text-ink" data-foreign-rows>
          {foreign}
        </p>
      )}

      {(shape === 'projected' || shape === 'awaiting_build') && (
        <RolloverLine label={shape === 'projected' ? 'The real bracket is built' : 'The regular season rolled over'} display={rollover} />
      )}
      {/* R911 (#272): `corrections_close_at` is the LAST REGULAR-SEASON week's close — the
          instant the SEEDS become final. Once `regular_season_final` it is a past instant, and
          each round carries its own week's close in its badge; showing it here presented a
          stale "pending" close under a final bracket. */}
      {!compact && shape === 'bracket' && close && !doc.regular_season_final && doc.status !== 'complete' && (
        <RolloverLine label="Seeds final when corrections close" display={close} marker="corrections-close" />
      )}

      <ChampionLine doc={doc} teamNames={teamNames} />

      <div className="flex flex-col gap-4 md:flex-row md:items-stretch md:overflow-x-auto md:pb-1" data-rounds>
        {shape === 'projected'
          ? projectedRounds(doc).map((round) => (
              <RoundColumn key={round.round} label={roundLabel(round.round, doc.rounds)} badge={null} note={null} correction={false} connect={round.round < doc.rounds}>
                {round.pairs
                  ? round.pairs.map((pair, i) => (
                      <ProjectedGame key={i} leagueId={doc.league_id} pair={pair} teamNames={teamNames} myTeamId={myTeamId} />
                    ))
                  : Array.from({ length: round.slots }, (_, i) => <TbdGame key={i} />)}
              </RoundColumn>
            ))
          : doc.round_list.map((round) => {
              const badge = roundBadge(round)
              return (
                <RoundColumn
                  key={round.round}
                  label={roundLabel(round.round, doc.rounds)}
                  badge={badge}
                  note={sourceLabel(round)}
                  correction={seededBeforeCorrection(doc, round, finalStandings)}
                  round={round.round}
                  connect={round.round < doc.rounds}
                >
                  {round.built
                    ? round.games.map((game, i) => (
                        <BuiltGame
                          key={i}
                          leagueId={doc.league_id}
                          game={game}
                          teamNames={teamNames}
                          myTeamId={myTeamId}
                          onPick={handPick && overrideMode && gameHandPickable(game) ? () => setPickingId(game.weeks[0]?.matchup_id ?? null) : null}
                          resultLinks={compact || !overrideMode ? [] : commishResultLinks(myRole, doc.league_id, game)}
                          picking={picking?.game === game}
                          weekStatusOf={roundWeekStatus(round)}
                          projectedOf={projectedOf}
                        />
                      ))
                    : Array.from({ length: tbdSlots(round) }, (_, i) => <TbdGame key={i} />)}
                </RoundColumn>
              )
            })}
      </div>

      <LosersBracket
        doc={doc}
        teamNames={teamNames}
        myTeamId={myTeamId}
        finalStandings={finalStandings}
        projectedOf={projectedOf}
        resultLinksOf={(game) => (compact || !overrideMode ? [] : commishResultLinks(myRole, doc.league_id, game))}
      />

      {handPick && (
        <BracketHandPickTools leagueId={doc.league_id} round={picking?.round ?? null} game={picking?.game ?? null} teamNames={teamNames} onClose={() => setPickingId(null)} />
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/**
 * The losers bracket under the title bracket (§11.5, v2.16.123): the same
 * columns and game cards over the same document. No hand-pick door — the
 * commissioner's pairing tool is the title bracket's — but a score is
 * corrected from the game's matchup page like any other.
 */
function LosersBracket({
  doc,
  teamNames,
  myTeamId,
  finalStandings,
  projectedOf,
  resultLinksOf,
}: {
  doc: Extract<PlayoffBracketDoc, { kind: 'bracket' }>
  teamNames: ReadonlyMap<string, string>
  myTeamId: string | null
  finalStandings: readonly Pick<StandingsRow, 'rank' | 'team_id'>[] | null
  projectedOf: BracketProjectedOf
  resultLinksOf: (game: BracketGame) => ResultLink[]
}) {
  const losers = losersBracketOf(doc)
  if (!losers) return null
  const leftOut = losersLeftOutCopy(losers.left_out.map((id) => teamName(teamNames, id)))
  return (
    <section className="mt-2 flex flex-col gap-3 border-t border-n-4 pt-4" aria-label={LOSERS_BRACKET_LABEL} data-losers-bracket>
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="text-[15px] font-bold tracking-[-0.02em] text-ink">{LOSERS_BRACKET_LABEL}</h3>
        {losers.projected_round_1 && <Badge variant="stroke-purple">Projected</Badge>}
        <span className="text-[10px] font-semibold text-n-6">{LOSERS_BRACKET_COPY}</span>
      </header>
      {leftOut && (
        <p className="text-[11px] font-medium text-n-3" data-losers-left-out>
          {leftOut}
        </p>
      )}
      {losers.winner_team_id && (
        <p className="rounded-2xl bg-surface-sunken px-[15px] py-3 text-[12px] font-bold text-ink" data-losers-winner={losers.winner_team_id}>
          Losers bracket winner ·{' '}
          <TeamNameLink name={teamName(teamNames, losers.winner_team_id)} leagueId={doc.league_id} teamId={losers.winner_team_id} />
        </p>
      )}
      <div className="flex flex-col gap-4 md:flex-row md:items-stretch md:overflow-x-auto md:pb-1">
        {losers.round_list.map((round) => (
          <RoundColumn
            key={round.round}
            label={losersRoundLabel(round.round, losers.rounds)}
            badge={roundBadge(round)}
            note={sourceLabel(round)}
            correction={seededBeforeCorrection(doc, round, finalStandings)}
            round={round.round}
            connect={round.round < losers.rounds}
          >
            {round.built
              ? round.games.map((game, i) => (
                  <BuiltGame
                    key={i}
                    leagueId={doc.league_id}
                    game={game}
                    teamNames={teamNames}
                    myTeamId={myTeamId}
                    resultLinks={resultLinksOf(game)}
                    weekStatusOf={roundWeekStatus(round)}
                    projectedOf={projectedOf}
                  />
                ))
              : round.round === 1 && losers.projected_round_1
                ? losers.projected_round_1.map((pair, i) => (
                    <ProjectedGame key={i} leagueId={doc.league_id} pair={pair} teamNames={teamNames} myTeamId={myTeamId} />
                  ))
                : Array.from({ length: tbdSlots(round) }, (_, i) => <TbdGame key={i} />)}
          </RoundColumn>
        ))}
      </div>
    </section>
  )
}

/** The projected surface: round 1 from `projected_round_1` (or a TBD row
 *  of `bracket_size / 2` when the basis cannot seed it), every later round
 *  `bracket_size / 2^r` TBD slots — F256(c). */
function projectedRounds(doc: Extract<PlayoffBracketDoc, { kind: 'bracket' }>): Array<{ round: number; pairs: ProjectedPair[] | null; slots: number }> {
  return Array.from({ length: doc.rounds }, (_, i) => {
    const round = i + 1
    const slots = doc.bracket_size / 2 ** round
    return { round, pairs: round === 1 ? doc.projected_round_1 : null, slots }
  })
}

function RoundColumn({
  label,
  badge,
  note,
  correction,
  round,
  connect = false,
  children,
}: {
  label: string
  badge: ReturnType<typeof roundBadge>
  note: string | null
  correction: boolean
  round?: number
  /** Draw the hairline connector from each game to the next round (md+). */
  connect?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2 md:min-w-[220px]" data-round={round ?? label}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] font-bold tracking-[-0.01em] text-ink">{label}</span>
        {badge && (
          <Badge variant={badge.variant} title={badge.title} data-round-badge={badge.state}>
            {badge.label}
          </Badge>
        )}
      </div>
      {note && <p className="text-[10px] font-medium text-n-6">{note}</p>}
      {correction && (
        <p className="text-[10px] font-semibold text-caution-strong" title={SEEDED_BEFORE_CORRECTION_TITLE} data-seeded-before-correction>
          {SEEDED_BEFORE_CORRECTION_COPY}
        </p>
      )}
      {/* The games spread over the column's height so later rounds sit
          between the games that feed them; a 1px hairline runs from each game
          across the gap to the next round. */}
      <div
        className={cn(
          'flex flex-col gap-2 md:flex-1 md:justify-around',
          connect && "md:[&>*]:relative md:[&>*]:after:absolute md:[&>*]:after:left-full md:[&>*]:after:top-1/2 md:[&>*]:after:w-4 md:[&>*]:after:border-t md:[&>*]:after:border-n-4 md:[&>*]:after:content-['']",
        )}
      >
        {children}
      </div>
    </div>
  )
}

function TeamLine({
  seed,
  name,
  leagueId,
  teamId,
  mine,
  winner,
  decided = false,
  cells,
  total,
}: {
  seed: number | null
  name: string
  leagueId: string
  /** The slot's franchise, or null for a TBD slot the projection cannot
   *  name yet — a slot with no team gets no door. */
  teamId: string | null
  mine: boolean
  winner: boolean
  /** The game has a stored winner — the other side reads as the trailer. */
  decided?: boolean
  cells?: string[]
  total?: ScoreCell
}) {
  const trailing = decided && !winner
  return (
    // The viewer's own team is a resting FILL; the winner is carried by ink
    // weight and the trailer by grey (v7) — never a shadow.
    <div className={cn('flex min-h-[34px] items-center gap-2 px-3 py-1.5', mine && 'bg-accent-soft')} data-team-line data-winner={winner ? '' : undefined}>
      <span className="fs-num w-4 shrink-0 text-right text-[10px] font-bold text-n-6">{seed ?? '—'}</span>
      <Crest name={name} src={null} className="h-5 w-5 rounded" fallbackClassName="text-[8px]" />
      <TeamNameLink
        name={name}
        leagueId={leagueId}
        teamId={teamId}
        className={cn('min-w-0 flex-1 truncate text-[12px]', winner ? 'font-bold text-ink' : trailing ? 'font-medium text-n-3' : 'font-semibold text-ink')}
      />
      {mine && (
        <Badge variant="stroke-purple" className="h-4 px-1.5 text-[9px]">
          You
        </Badge>
      )}
      {total !== undefined && (
        <span className="flex shrink-0 flex-col items-end">
          <span
            className={cn('fs-num text-[13px] font-bold tracking-[-0.01em]', total.projected ? PROJ_TEXT : trailing ? 'text-n-3' : 'text-ink')}
            title={total.title ?? undefined}
            data-projected={total.projected || undefined}
          >
            {total.text}
          </span>
          {cells && cells.length > 1 && (
            <span className="fs-num text-[9px] font-medium text-n-6" data-week-cells>
              {cells.join(' + ')}
            </span>
          )}
        </span>
      )}
    </div>
  )
}

function ProjectedGame({ leagueId, pair, teamNames, myTeamId }: { leagueId: string; pair: ProjectedPair; teamNames: ReadonlyMap<string, string>; myTeamId: string | null }) {
  return (
    <div className="divide-y divide-n-4 overflow-hidden rounded-xl border border-n-4 bg-white" data-game="projected">
      <TeamLine seed={pair.home.seed} name={teamName(teamNames, pair.home.team_id)} leagueId={leagueId} teamId={pair.home.team_id} mine={pair.home.team_id === myTeamId} winner={false} />
      {pair.away ? (
        <TeamLine seed={pair.away.seed} name={teamName(teamNames, pair.away.team_id)} leagueId={leagueId} teamId={pair.away.team_id} mine={pair.away.team_id === myTeamId} winner={false} />
      ) : (
        <p className="flex min-h-[34px] items-center px-3 py-1.5 text-[11px] font-medium text-n-6" data-bye>
          Bye
        </p>
      )}
    </div>
  )
}

function BuiltGame({
  leagueId,
  game,
  teamNames,
  myTeamId,
  onPick = null,
  resultLinks = [],
  picking = false,
  weekStatusOf,
  projectedOf,
}: {
  leagueId: string
  game: BracketGame
  teamNames: ReadonlyMap<string, string>
  myTeamId: string | null
  /** The commissioner's door, present only while override mode is on and
   *  134 would accept the game (a scored game gets none — rule (h)). */
  onPick?: (() => void) | null
  /** The commissioner's links to this game's matchup page(s) — where a
   *  result is edited (L.E1.12); empty for everyone else. */
  resultLinks?: ResultLink[]
  /** This game's panel is the open one — a resting state, carried by fill. */
  picking?: boolean
  /** The round's week statuses (`roundWeekStatus`). */
  weekStatusOf: WeekStatusOf
  /** D845 / F907: each team's projected total per week. */
  projectedOf: BracketProjectedOf
}) {
  const verdict = verdictCopy(game)
  const played = gamePlayed(game)
  const homeCells = bracketWeekCells(game, 'home', weekStatusOf, projectedOf).map((c) => c.text)
  const awayCells = bracketWeekCells(game, 'away', weekStatusOf, projectedOf).map((c) => c.text)
  const bye = game.away_team_id === null
  const total = (side: 'home' | 'away'): ScoreCell =>
    played ? bracketTotalCell(game, side, weekStatusOf, projectedOf) : { text: '—', title: null, pending: false }
  const decided = !bye && played && game.winner_team_id != null
  return (
    <div
      className={cn('overflow-hidden rounded-xl border bg-white', picking ? 'border-accent' : 'border-n-4')}
      data-game={game.decided_by}
      data-final={game.final ? '' : undefined}
      data-played={played ? '' : undefined}
      data-hand-picked={gameHandPicked(game) ? '' : undefined}
      data-picking={picking ? '' : undefined}
    >
      <div className="divide-y divide-n-4">
        <TeamLine
          seed={game.home_seed}
          name={teamName(teamNames, game.home_team_id)}
          leagueId={leagueId}
          teamId={game.home_team_id}
          mine={game.home_team_id === myTeamId}
          winner={!bye && played && game.winner_team_id === game.home_team_id}
          decided={decided}
          cells={bye ? undefined : homeCells}
          total={bye ? undefined : total('home')}
        />
        {bye ? (
          <p className="flex min-h-[34px] items-center px-3 py-1.5 text-[11px] font-medium text-n-6" data-bye>
            Bye
          </p>
        ) : (
          <TeamLine
            seed={game.away_seed}
            name={teamName(teamNames, game.away_team_id)}
            leagueId={leagueId}
            teamId={game.away_team_id}
            mine={game.away_team_id === myTeamId}
            winner={played && game.winner_team_id === game.away_team_id}
            decided={decided}
            cells={awayCells}
            total={total('away')}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 border-t border-n-4 px-3 py-1.5">
        {played || bye ? (
          <Badge variant={game.final ? 'green' : 'stroke'} title={verdict.title} data-verdict={game.decided_by}>
            {verdict.label}
          </Badge>
        ) : (
          <span className="text-[10px] font-medium text-n-6" data-not-played>
            Not played yet
          </span>
        )}
        {/* §10.3 / F233(d): each ✸ badge lands on the commissioner's log — the
            adjusted week for this game's teams; the hand-pick on its own entry. */}
        {game.weeks.some((w) => w.is_overridden) && (
          <Link
            href={commishMatchupHref(leagueId, game.weeks.find((w) => w.is_overridden)?.week ?? null, game.home_team_id)}
            className="rounded-pill focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent"
            data-overridden-link
          >
            <Badge variant="stroke-purple" className="hover:bg-surface-selected">
              ✸ commissioner-adjusted
            </Badge>
          </Link>
        )}
        {gameHandPicked(game) && (
          <Link
            href={commishEntryHref(leagueId, game.weeks.find((w) => w.hand_picked_action_id != null)?.hand_picked_action_id ?? '')}
            className="rounded-pill focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent"
            data-hand-picked-link
          >
            <Badge variant="stroke-purple" className="hover:bg-surface-selected" data-hand-picked-badge>
              {HAND_PICKED_BADGE}
            </Badge>
          </Link>
        )}
        {onPick && (
          <Button variant="stroke" size="sm" className="ml-auto" onClick={onPick} aria-pressed={picking} data-hand-pick-open>
            {HAND_PICK_OPEN_LABEL}
          </Button>
        )}
        {resultLinks.length > 0 && (
          <span className={cn('flex flex-wrap items-center gap-1.5', !onPick && 'ml-auto')} data-result-links>
            {resultLinks.map((link) => (
              <Button key={link.matchupId} variant="stroke" size="sm" asChild>
                <Link href={link.href} data-result-link={link.matchupId}>
                  {link.label}
                </Link>
              </Button>
            ))}
          </span>
        )}
        {game.weeks.length > 1 && (
          <span className="text-[10px] font-medium text-n-6">
            Weeks <span className="fs-num">{game.weeks.map((w) => w.week).join(' + ')}</span>
          </span>
        )}
      </div>
    </div>
  )
}

function TbdGame() {
  return (
    <div className="divide-y divide-n-4 rounded-xl border border-dashed border-n-7 bg-white" data-game="tbd">
      <p className="flex min-h-[34px] items-center px-3 py-1.5 text-[11px] font-medium text-n-6">{TBD_LABEL}</p>
      <p className="flex min-h-[34px] items-center px-3 py-1.5 text-[11px] font-medium text-n-6">{TBD_LABEL}</p>
    </div>
  )
}

function RolloverLine({ label, display, marker }: { label: string; display: ReturnType<typeof rolloverDisplay>; marker?: string }) {
  return (
    <p className="text-[11px] font-medium text-n-3" data-rollover={display.kind} data-rollover-line={marker ?? 'rollover'}>
      {label} ·{' '}
      <span className="fs-num font-semibold text-ink" title={display.title ?? undefined}>
        {display.text}
      </span>
      {display.kind === 'instant' && <span> (your time{display.title ? '; league time on hover' : ''})</span>}
    </p>
  )
}

function ChampionLine({ doc, teamNames }: { doc: PlayoffBracketDoc; teamNames: ReadonlyMap<string, string> }) {
  if (doc.status !== 'complete') return null
  const id = doc.champion_team_id ?? (doc.kind === 'bracket' ? doc.bracket_champion_team_id : null)
  return (
    <p className="flex items-center gap-2.5 rounded-2xl bg-brand-soft px-[15px] py-3 text-[13px] font-bold tracking-[-0.01em] text-ink" data-champion={id ?? 'none'}>
      {id ? (
        <>
          <Crest name={teamName(teamNames, id)} src={null} className="h-[31px] w-[31px] bg-white" fallbackClassName="bg-white text-[10px]" />
          {/* ONE flex item so the crest gap stays the only gap — the anchor
              wraps the NAME, never the "Champion · " prefix. */}
          <span>
            Champion · <TeamNameLink name={teamName(teamNames, id)} leagueId={doc.league_id} teamId={id} />
          </span>
        </>
      ) : (
        CHAMPION_UNRECORDED_COPY
      )}
    </p>
  )
}

export type { BracketRound }
