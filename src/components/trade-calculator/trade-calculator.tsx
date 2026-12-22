'use client'

import { useMemo, useState } from 'react'

import { PlayerRow } from '@/components/players/player-row'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Segment, SegmentItem } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { ValueBasis } from '@/lib/trade-calculator/load-players'
import {
  computeValues,
  DEFAULT_SETTINGS,
  evaluateTrade,
  isEven,
  MAX_TEAMS_IN_TRADE,
  PPR_OPTIONS,
  TEAM_COUNT_OPTIONS,
  type PlayerValue,
  type PprSetting,
  type TeamCount,
  type TeamResult,
  type TradeAsset,
  type TradePlayer,
} from '@/lib/trade-calculator/values'
import { playerNameMatches } from '@/lib/players/name-search'
import { cn } from '@/lib/utils'

const TEAM_NAMES = ['Team A', 'Team B', 'Team C', 'Team D']
const SEARCH_RESULTS = 8

function fmt(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

function signed(n: number): string {
  const r = Math.round(n)
  return r > 0 ? `+${fmt(r)}` : fmt(r)
}

function basisLine(basis: ValueBasis): string {
  if (basis.kind === 'rest_of_season') {
    const weeks =
      basis.fromWeek === basis.toWeek
        ? `week ${basis.toWeek}`
        : `weeks ${basis.fromWeek}–${basis.toWeek}`
    return `Values are rest-of-season projected points (${weeks}) over a waiver pickup at the same position.`
  }
  return `Values are ${basis.season} season projected points over a waiver pickup at the same position.`
}

interface TradeCalculatorProps {
  players: TradePlayer[]
  basis: ValueBasis
}

/**
 * The redraft trade calculator (docs/specs/spec-trade-calculator.md): pick
 * the league's PPR setting and size, add 2–4 teams and the players each one
 * sends, and every team gets its own result. All pricing runs in the browser
 * on the shared formula, so changing a setting re-prices instantly.
 */
export function TradeCalculator({ players, basis }: TradeCalculatorProps) {
  const [ppr, setPpr] = useState<PprSetting>(DEFAULT_SETTINGS.ppr)
  const [leagueSize, setLeagueSize] = useState<TeamCount>(DEFAULT_SETTINGS.teams)
  const [teamCount, setTeamCount] = useState(2)
  const [assets, setAssets] = useState<TradeAsset[]>([])

  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players])
  const values = useMemo(
    () => computeValues(players, { ppr, teams: leagueSize }),
    [players, ppr, leagueSize],
  )
  const results = useMemo(
    () => evaluateTrade(teamCount, assets, values),
    [teamCount, assets, values],
  )
  const inTrade = useMemo(() => new Set(assets.map((a) => a.playerId)), [assets])

  function addPlayer(from: number, playerId: string) {
    setAssets((prev) => [...prev, { playerId, from, to: (from + 1) % teamCount }])
  }

  function removePlayer(playerId: string) {
    setAssets((prev) => prev.filter((a) => a.playerId !== playerId))
  }

  function sendTo(playerId: string, to: number) {
    setAssets((prev) => prev.map((a) => (a.playerId === playerId ? { ...a, to } : a)))
  }

  function addTeam() {
    if (teamCount >= MAX_TEAMS_IN_TRADE) return
    setTeamCount(teamCount + 1)
  }

  /** Drops a team and every player it sends or receives; later teams move up. */
  function removeTeam(index: number) {
    const next = teamCount - 1
    setAssets((prev) =>
      prev
        .filter((a) => a.from !== index && a.to !== index)
        .map((a) => {
          const from = a.from > index ? a.from - 1 : a.from
          let to = a.to > index ? a.to - 1 : a.to
          // Two teams left: whatever one sends goes to the other.
          if (next === 2) to = 1 - from
          return { ...a, from, to }
        }),
    )
    setTeamCount(next)
  }

  const hasPlayers = assets.length > 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold">Scoring</span>
          <Segment aria-label="PPR setting" className="w-fit">
            {PPR_OPTIONS.map((o) => (
              <SegmentItem key={o.value} active={ppr === o.value} onClick={() => setPpr(o.value)}>
                {o.label}
              </SegmentItem>
            ))}
          </Segment>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold">Teams in your league</span>
          <Select
            value={String(leagueSize)}
            onValueChange={(v) => setLeagueSize(Number(v) as TeamCount)}
          >
            <SelectTrigger className="h-btn-md w-28" aria-label="Teams in your league">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TEAM_COUNT_OPTIONS.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n} teams
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="ml-auto flex gap-2">
          {teamCount < MAX_TEAMS_IN_TRADE && (
            <Button variant="stroke" size="md" onClick={addTeam}>
              <Icon name="plus" className="h-3 w-3" />
              Add team
            </Button>
          )}
          {hasPlayers && (
            <Button variant="ghost" size="md" onClick={() => setAssets([])}>
              Clear
            </Button>
          )}
        </div>
      </div>

      <div
        className={cn(
          'grid grid-cols-1 gap-3 md:grid-cols-2',
          teamCount >= 3 && 'xl:grid-cols-3',
          teamCount === 4 && '2xl:grid-cols-4',
        )}
      >
        {Array.from({ length: teamCount }, (_, i) => (
          <TeamPanel
            key={i}
            index={i}
            teamCount={teamCount}
            players={players}
            playersById={playersById}
            values={values}
            assets={assets.filter((a) => a.from === i)}
            inTrade={inTrade}
            result={results[i] ?? { gave: 0, got: 0, net: 0 }}
            showNet={hasPlayers}
            onAdd={(id) => addPlayer(i, id)}
            onRemove={removePlayer}
            onSendTo={sendTo}
            onRemoveTeam={teamCount > 2 ? () => removeTeam(i) : undefined}
          />
        ))}
      </div>

      {hasPlayers && <Results results={results} />}

      <p className="text-[10px] font-medium text-n-6">{basisLine(basis)}</p>
    </div>
  )
}

interface TeamPanelProps {
  index: number
  teamCount: number
  players: TradePlayer[]
  playersById: Map<string, TradePlayer>
  values: Map<string, PlayerValue>
  assets: TradeAsset[]
  inTrade: Set<string>
  result: TeamResult
  showNet: boolean
  onAdd: (playerId: string) => void
  onRemove: (playerId: string) => void
  onSendTo: (playerId: string, to: number) => void
  onRemoveTeam?: () => void
}

function TeamPanel({
  index,
  teamCount,
  players,
  playersById,
  values,
  assets,
  inTrade,
  result,
  showNet,
  onAdd,
  onRemove,
  onSendTo,
  onRemoveTeam,
}: TeamPanelProps) {
  const name = TEAM_NAMES[index]
  const sends = assets.reduce((s, a) => s + (values.get(a.playerId)?.value ?? 0), 0)

  return (
    <section
      aria-label={`${name} sends`}
      className="flex flex-col gap-2 rounded-2xl border border-n-4 bg-white p-3"
    >
      <div className="flex items-center gap-2">
        <h2 className="text-h5 font-bold">{name} sends</h2>
        {showNet && <NetBadge result={result} />}
        {onRemoveTeam && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto"
            onClick={onRemoveTeam}
            aria-label={`Remove ${name}`}
          >
            <Icon name="close" className="h-3 w-3" />
          </Button>
        )}
      </div>

      <PlayerSearch players={players} values={values} exclude={inTrade} onPick={onAdd} />

      {assets.length > 0 && (
        <div className="flex flex-col">
          {assets.map((a) => {
            const p = playersById.get(a.playerId)
            if (!p) return null
            return (
              <PlayerRow
                key={a.playerId}
                rank={0}
                showRank={false}
                density="compact"
                player={p}
                className="px-1"
                trailing={<ValueCell value={values.get(p.id)?.value ?? 0} />}
                onRemove={() => onRemove(p.id)}
                note={
                  teamCount > 2 ? (
                    <SendToSelect
                      from={index}
                      to={a.to}
                      teamCount={teamCount}
                      playerName={p.full_name}
                      onChange={(to) => onSendTo(p.id, to)}
                    />
                  ) : undefined
                }
              />
            )
          })}
          <div className="mt-1 flex justify-between border-t border-n-4 px-1 pt-2 text-[11px] font-semibold">
            <span>Total sent</span>
            <span className="fs-num">{fmt(sends)}</span>
          </div>
        </div>
      )}
    </section>
  )
}

function SendToSelect({
  from,
  to,
  teamCount,
  playerName,
  onChange,
}: {
  from: number
  to: number
  teamCount: number
  playerName: string
  onChange: (to: number) => void
}) {
  return (
    <div className="flex items-center gap-1.5 text-[10px] font-medium text-n-6">
      <span>Sends to</span>
      <Select value={String(to)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger className="h-6 w-24 text-[10px]" aria-label={`Where ${playerName} goes`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TEAM_NAMES.slice(0, teamCount).map((n, i) =>
            i === from ? null : (
              <SelectItem key={n} value={String(i)}>
                {n}
              </SelectItem>
            ),
          )}
        </SelectContent>
      </Select>
    </div>
  )
}

function PlayerSearch({
  players,
  values,
  exclude,
  onPick,
}: {
  players: TradePlayer[]
  values: Map<string, PlayerValue>
  exclude: Set<string>
  onPick: (playerId: string) => void
}) {
  const [query, setQuery] = useState('')
  const term = query.trim()

  const matches = useMemo(() => {
    if (!term) return []
    return players
      .filter((p) => !exclude.has(p.id) && playerNameMatches(p, term))
      .sort((a, b) => (values.get(b.id)?.value ?? 0) - (values.get(a.id)?.value ?? 0))
      .slice(0, SEARCH_RESULTS)
  }, [players, values, exclude, term])

  return (
    <div className="relative">
      <Input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Add a player…"
        aria-label="Search players to add"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && matches[0]) {
            onPick(matches[0].id)
            setQuery('')
          }
          if (e.key === 'Escape') setQuery('')
        }}
      />
      {term && (
        // A suggestion menu floats over the page, so it keeps a resting
        // shadow (CLAUDE.md elevation rule's overlay exception).
        <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-xl border border-n-4 bg-white py-1 shadow-hard-4">
          {matches.length === 0 ? (
            <p className="px-3 py-2 text-[11px] font-medium text-n-6">No players match “{term}”.</p>
          ) : (
            matches.map((p) => (
              <button
                key={p.id}
                type="button"
                className="block w-full text-left"
                onClick={() => {
                  onPick(p.id)
                  setQuery('')
                }}
              >
                <PlayerRow
                  rank={0}
                  showRank={false}
                  density="compact"
                  player={p}
                  className="pointer-events-none"
                  trailing={<ValueCell value={values.get(p.id)?.value ?? 0} />}
                />
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

/** The player's value — in the row's trailing slot because PlayerRow's stat
 *  columns hide below `sm`, and on a phone the value is the whole point. */
function ValueCell({ value }: { value: number }) {
  return (
    <div className="flex shrink-0 flex-col items-end leading-tight">
      <span className="fs-num text-[12px] font-bold text-ink">{fmt(value)}</span>
      <span className="text-[9px] font-medium text-n-6">Value</span>
    </div>
  )
}

function NetBadge({ result }: { result: TeamResult }) {
  const { net } = result
  const even = isEven(result)
  return (
    <span
      className={cn(
        'fs-num rounded-pill px-2 py-0.5 text-[10px] font-bold',
        even
          ? 'bg-surface-control text-n-6'
          : net > 0
            ? 'bg-positive-soft text-positive-strong'
            : 'bg-negative-soft text-negative-strong',
      )}
    >
      {even ? 'Even' : signed(net)}
    </span>
  )
}

function Results({ results }: { results: TeamResult[] }) {
  return (
    <section aria-label="Result" className="rounded-2xl border border-n-4 bg-white p-3">
      <h2 className="mb-2 text-h5 font-bold">Result</h2>
      <ul className="flex flex-col gap-1.5">
        {results.map((r, i) => {
          const even = isEven(r)
          return (
            <li key={TEAM_NAMES[i]} className="flex flex-wrap items-center gap-x-2 text-[11px] font-medium">
              <span className="w-14 font-bold">{TEAM_NAMES[i]}</span>
              <span className="fs-num text-n-6">
                gets {fmt(r.got)} · gives {fmt(r.gave)}
              </span>
              <span
                className={cn(
                  'font-semibold',
                  even ? 'text-ink' : r.net > 0 ? 'text-positive-strong' : 'text-negative-strong',
                )}
              >
                {even
                  ? 'about even'
                  : r.net > 0
                    ? `comes out ahead by ${fmt(r.net)}`
                    : `gives up ${fmt(-r.net)} more than it gets`}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
