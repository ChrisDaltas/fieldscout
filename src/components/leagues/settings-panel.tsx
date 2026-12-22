'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'

import { MIcon } from '@/components/mobile/ui/m-icon'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useCommishChangeSetting } from '@/hooks/use-commish-setting'
import { useCommishSettingPolicies } from '@/hooks/use-commish-setting-policy'
import { toast } from '@/hooks/use-toast'
import {
  LeaguePatchError,
  useForkScoringTemplate,
  useLeague,
  useLeagueProfile,
  useUpdateLeagueSettings,
  type LeagueDetail,
  type UpdateLeagueSettingsBody,
} from '@/hooks/use-league'
import { useScoringTemplates } from '@/hooks/use-scoring-templates'
import {
  PLAYOFF_TEAMS_OPTIONS,
  reconcileDerived,
} from '@/lib/leagues/settings/derived-settings'
import {
  validateLeagueSettings,
  type FieldIssue,
  type LeagueSettings,
  type RosterSettings,
  type Tiebreaker,
} from '@/lib/leagues/settings/league-settings'
import { cn } from '@/lib/utils'
import { useCommishOverrideStore, useOverrideMode } from '@/stores/commish-override-store'

import { commishConsoleHref } from './commish-console-ops'
import { STAT_FIX_RULE_COPY } from './corrections-view-ops'
import { LeagueDangerZone } from './league-archive'
import { Crest, LeaguePageTitle } from './league-cells'
import { DraftOrderEditor } from './draft-order-editor'
import { InvitePanel } from './invite-panel'
import { membersPageHref } from './invite-panel-ops'
import { OverrideModeBar } from './override-mode-bar'
import { RosterSlotBuilder } from './roster-slot-builder'
import { ScoringEditor } from './scoring-editor'
import { isCustomScoringReference } from './scoring-editor-ops'
import { ScoringTemplatePicker } from './scoring-template-picker'
import { WaiverScheduleFields } from './waiver-schedule-fields'
import {
  indexRows,
  leavesSettings,
  SECTION_TITLES,
  sectionErrors,
  settingsHref,
  type SettingsSection,
} from './settings-index-ops'
import {
  AuctionConfigFields,
  PickClockField,
  SnakeReversalField,
} from './draft-config-fields'
import {
  ChoiceSelect,
  clampInt,
  FieldRow,
  InlineIssue,
  NumberField,
  numOptions,
  SectionLabel,
  ToggleRow,
  useSettingsSkin,
} from './settings-form-controls'
import {
  RESCORE_TOGGLE_HINT,
  RESCORE_TOGGLE_LABEL,
  SCORING_SYSTEM_KEY,
  SETTINGS_OVERRIDE_BAR_OFF_COPY,
  SETTINGS_OVERRIDE_BAR_ON_COPY,
  SETTINGS_POLICY_LOADING_COPY,
  SETTINGS_POLICY_PROBLEM_COPY,
  divisionSelectOptions,
  inSeasonChangePlan,
  inSeasonRefusal,
  playoffTeamsControl,
  scheduleModePatch,
  settingOutcome,
  settingPolicyKeys,
  type InSeasonChange,
  type SettingPolicies,
  type SettingSaveResult,
} from './settings-panel-ops'

/**
 * League settings panel (M1 task L.A2.4; spec §16.2 settings-panel, §7.3
 * settings catalog, §7.1 edit-lock by status, §17 permissions, §16.5.4 states).
 *
 * The exhaustive grouped-forms surface over the FULL §7.3 catalog — the
 * counterpart to the create wizard (L.A2.1), which surfaces only the primary
 * decision per step. Both write the SAME `leagueSettingsSchema` contract via
 * the same L.A1.13 PATCH path (`update_league_settings`), and both reconcile
 * their working draft through the shared `derived-settings` module, so F27's
 * read-only `playoff_start_week` and R108's dependent re-clamps behave
 * identically here.
 *
 * Composition, never forks (CLAUDE.md): the roster group embeds the REAL
 * `RosterSlotBuilder` (L.A2.2); the scoring group embeds the REAL
 * `ScoringTemplatePicker` (L.A2.3). No mock data.
 *
 * Access (§17): editing is commissioner / co-commissioner only — a manager
 * sees the same grouped forms READ-ONLY. §7.1 edit-lock: all settings edit in
 * `setup`/`scheduled`; once past `scheduled` the structural surface locks.
 *
 * **IN-SEASON EDITING IS A FACE OF COMMISSIONER OVERRIDE MODE (M6A L.E1.13
 * item 3; PROGRESS §3 STANDING RULE (h); D347 / D360).** Past `scheduled` a
 * commissioner sees `OverrideModeBar` — THE SAME switch, over the same store,
 * the team and matchup pages mount; never a panel-local "override" toggle.
 * While it is on the form is editable again and Save goes through 129's
 * `commish_change_setting`, ONE KEY PER CALL (each its own receipt and §10.3
 * post), with NO reason input and none on the wire (Q66). Which controls are
 * open is 129's policy table, READ (`useCommishSettingPolicies`), never
 * mirrored: a key it marks refused-in-season is closed and shows 129's
 * refusal copy VERBATIM. Until that table has been read the form stays
 * closed, and a FAILED read says so by name — it is never rendered as "locked"
 * or as "everything is open". Each key's result renders through
 * `settingOutcome` (`no_changes` never says "saved";
 * `rescore_not_performed_why` FIRST among the success arms, never swallowed
 * — R971 / §4 rule 15) or as the verb's refusal verbatim. Not optimistic,
 * not retried: the form re-seeds from the re-read league after every call.
 *
 * Save is one atomic PATCH of the FULL reconciled settings (+ the scoring
 * template only when it changed). A whole-object save is deliberate: R108's
 * re-clamps span groups (shrinking `team_count` in Format clamps
 * `trade_deadline_week` in Trades), so persisting the reconciled WHOLE keeps
 * the result internally consistent — a full object merges to itself (D71), so
 * this is exactly the sanctioned round-trip the L.A1.13 suite drives.
 *
 * States (§16.5.4): skeleton on load, error-with-retry, per-field validation
 * (the contract's messages verbatim), save-pending, and the read-only / lock
 * banners above.
 */
export function SettingsPanel({ leagueId, section = null }: { leagueId: string; section?: SettingsSection | null }) {
  const { data, isPending, isError, refetch } = useLeague(leagueId)

  if (isPending) return <SettingsPanelSkeleton />

  if (isError || !data) {
    return (
      <PanelShell>
        <Card className="border-0 bg-negative-soft">
          <CardContent className="flex flex-col items-start gap-1.5">
            <p className="text-[13px] font-bold" role="alert">
              Couldn&apos;t load this league&apos;s settings.
            </p>
            <p className="mb-1.5 text-[11px] font-medium text-n-3">
              Check your connection and try again — nothing was changed.
            </p>
            <Button type="button" variant="stroke" size="sm" onClick={() => refetch()}>
              <Icon name="reset" size={13} /> Retry
            </Button>
          </CardContent>
        </Card>
      </PanelShell>
    )
  }

  return <SettingsPanelBody leagueId={leagueId} data={data} section={section} />
}

function SettingsPanelBody({ leagueId, data, section }: { leagueId: string; data: LeagueDetail; section: SettingsSection | null }) {
  const isCommish = data.my_role === 'commissioner' || data.my_role === 'co_commissioner'
  const status = data.league.status
  // §7.1: everything edits in setup/scheduled; past that the structural surface
  // is override-only — a face of COMMISSIONER OVERRIDE MODE (rule (h)).
  const pastScheduled = status !== 'setup' && status !== 'scheduled'
  // Only a commissioner can be IN the mode — the store is keyed by league,
  // and a member who is not one must never inherit it.
  const storeMode = useOverrideMode(leagueId)
  const enterOverride = useCommishOverrideStore((s) => s.enter)
  const exitOverride = useCommishOverrideStore((s) => s.exit)
  const inSeasonOverride = isCommish && pastScheduled && storeMode
  const policyKeys = useMemo(() => settingPolicyKeys(data.settings), [data.settings])
  const policies = useCommishSettingPolicies(policyKeys, inSeasonOverride)
  const { saving, results, setResults, saveInSeason } = useInSeasonSettingsSave(leagueId)
  const canEdit = isCommish && (!pastScheduled || (inSeasonOverride && policies.data !== undefined && !saving))

  // Re-seed the form from the persisted baseline whenever it changes — a
  // successful save invalidates the detail query, the refetched settings
  // become the new key, and the form remounts clean (the round-trip reset).
  const baselineKey = JSON.stringify({
    s: data.settings,
    sid: data.league.scoring_system_id,
    st: status,
  })

  return (
    <PanelShell leagueId={leagueId} section={section}>
      {!isCommish && (
        <InlineIssue
          tone="warning"
          message="You're viewing these settings — only the commissioner can change them."
        />
      )}
      {isCommish && pastScheduled && (
        <InSeasonOverrideBlock
          on={inSeasonOverride}
          saving={saving}
          policyState={!inSeasonOverride ? 'idle' : policies.isPending ? 'loading' : policies.isError ? 'error' : 'ready'}
          onRetryPolicies={() => void policies.refetch()}
          results={results}
          onToggle={(next) => {
            setResults([])
            if (next) enterOverride(leagueId)
            else exitOverride()
          }}
        />
      )}
      {/* League name + crest — cosmetic, commissioner-editable in EVERY
          status (unlike the §7.1 structural lock below). Lives in the
          "Season & playoffs" section. */}
      {section === 'league' && (
        <LeagueProfileCard
          key={data.league.name}
          leagueId={leagueId}
          detail={data}
          canEdit={isCommish}
        />
      )}
      {/* The form stays MOUNTED on every view (index and every section) so
          an edit in one section survives a trip back to the index — and the
          index shows the save bar while anything is unsaved. Each section
          renders only its own groups; Save is still ONE atomic PATCH of the
          whole reconciled settings object. */}
      <SettingsForm
        key={baselineKey}
        leagueId={leagueId}
        detail={data}
        canEdit={canEdit}
        section={section}
        inSeason={inSeasonOverride && policies.data !== undefined ? { policies: policies.data, saving, onSave: saveInSeason } : null}
        renderIndex={(errorSections) => (
          <SettingsIndex leagueId={leagueId} detail={data} isCommish={isCommish} errorSections={errorSections} />
        )}
      />
      {section === 'teams' && (
        <>
          <InvitePanel leagueId={leagueId} detail={data} />
          <Link href={membersPageHref(leagueId)} className="self-start px-[3px] text-[11px] font-semibold text-accent hover:underline" data-members-link>
            Open the Members page
          </Link>
        </>
      )}
      {/* §7.3.3.1 custom scoring editor (SE.7) + the member read-only view
          (SE.9 — the spec's access bullet routes member visibility through
          THIS settings surface, not a new feed). Self-governing: renders the
          per-position editor once the league references its own fork, the
          designed empty state before that, and read-only past the
          setup/scheduled window. Sits OUTSIDE SettingsForm on purpose — its
          save is its own PUT (scoring_update_rules), not part of the panel's
          atomic settings PATCH, and it must not ride the form's fieldset.
          The anchor id is where a successful Customize fork scrolls to (the
          "editor opens on the new doc" beat, SE.9(1)). */}
      {section === 'scoring' && (
        <div id={SCORING_EDITOR_ANCHOR_ID}>
          <ScoringEditor leagueId={leagueId} />
        </div>
      )}
    </PanelShell>
  )
}

/**
 * The in-season Save — ONE `commish_change_setting` call per changed key,
 * IN ORDER, never in parallel (each call re-reads the league and re-seeds the
 * form; 129 locks the league row per call). A refusal stops nothing — every
 * key gets its own line, and the keys after it are still attempted. Lives
 * ABOVE the form (desktop's panel, the phone's settings screen), because the
 * form remounts on every landed key.
 */
export function useInSeasonSettingsSave(leagueId: string) {
  const change = useCommishChangeSetting(leagueId)
  const [saving, setSaving] = useState(false)
  const [results, setResults] = useState<SettingSaveResult[]>([])

  async function saveInSeason(changes: readonly InSeasonChange[], rescore: boolean) {
    if (saving || changes.length === 0) return
    setSaving(true)
    setResults([])
    const out: SettingSaveResult[] = []
    for (const { key, value } of changes) {
      try {
        const doc = await change.submitAsync({ key, value, ...(key === SCORING_SYSTEM_KEY ? { rescore } : {}) })
        out.push({ key, ok: true, outcome: settingOutcome(doc), bypassed: doc.bypassed ?? [] })
      } catch (cause) {
        out.push({ key, ok: false, refusal: cause instanceof Error ? cause.message : 'The change could not be saved.' })
      }
      setResults([...out])
    }
    setSaving(false)
  }

  return { saving, results, setResults, saveInSeason }
}

/** SE.9: the Customize fork's scroll target — the editor section below the
 *  form. A module constant so the fork handler and the mount cannot drift. */
export const SCORING_EDITOR_ANCHOR_ID = 'league-custom-scoring-editor'

// ---------------------------------------------------------------------------
// League profile — rename + avatar (migration 064; top of the page)
// ---------------------------------------------------------------------------

function LeagueProfileCard({
  leagueId,
  detail,
  canEdit,
}: {
  leagueId: string
  detail: LeagueDetail
  canEdit: boolean
}) {
  const { league } = detail
  const { rename, uploadAvatar, removeAvatar } = useLeagueProfile(leagueId)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [name, setName] = useState(league.name)

  const trimmed = name.trim()
  const nameDirty = trimmed !== league.name
  const nameValid = trimmed.length >= 1 && trimmed.length <= 100

  async function handleRename() {
    if (!nameDirty || !nameValid || rename.isPending) return
    try {
      await rename.mutateAsync(trimmed)
      toast({ title: 'League renamed', description: `Now playing as “${trimmed}”.` })
    } catch (cause) {
      toast({
        title: "Couldn't rename the league",
        description: cause instanceof Error ? cause.message : 'Please try again.',
      })
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      await uploadAvatar.mutateAsync(file)
      toast({ title: 'League avatar updated' })
    } catch (cause) {
      toast({
        title: "Couldn't upload the image",
        description: cause instanceof Error ? cause.message : 'Please try again.',
      })
    }
  }

  async function handleRemove() {
    if (removeAvatar.isPending) return
    try {
      await removeAvatar.mutateAsync()
      toast({ title: 'Avatar removed — showing initials' })
    } catch (cause) {
      toast({
        title: "Couldn't remove the avatar",
        description: cause instanceof Error ? cause.message : 'Please try again.',
      })
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-3.5">
        <div className="flex items-center gap-4">
          <Crest
            name={league.name}
            src={league.avatar_url}
            className="h-16 w-16"
            fallbackClassName="text-[16px]"
          />
          {canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="stroke"
                size="sm"
                onClick={() => fileRef.current?.click()}
                disabled={uploadAvatar.isPending}
              >
                <Icon name="repeat" size={13} />
                {uploadAvatar.isPending ? 'Uploading…' : 'Change image'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRemove}
                disabled={removeAvatar.isPending || !league.avatar_url}
              >
                {removeAvatar.isPending ? 'Removing…' : 'Remove'}
              </Button>
            </div>
          ) : (
            <p className="text-[11px] font-medium text-n-6">
              Only the commissioner can change the league name and avatar.
            </p>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={handleFile}
          />
        </div>

        {canEdit && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="league-name" className="text-[11px] font-semibold">
              League name
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="league-name"
                value={name}
                maxLength={100}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleRename()
                }}
                className="max-w-sm"
              />
              <Button
                type="button"
                variant="blue"
                size="md"
                disabled={!nameDirty || !nameValid || rename.isPending}
                onClick={handleRename}
              >
                {rename.isPending ? 'Saving…' : 'Save name'}
              </Button>
            </div>
            {!nameValid && (
              <InlineIssue tone="error" message="League name must be between 1 and 100 characters." />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * The in-season head of the panel: THE override switch (`OverrideModeBar` —
 * the same component, the same store, as the team and matchup pages; rule
 * (h)), the policy table's loading / FAILED states, and the per-key results
 * of the last save. While the mode is on the block is framed by a calm
 * caution hairline (a resting condition ⇒ border, never a shadow — CLAUDE.md).
 */
export function InSeasonOverrideBlock({
  on,
  saving,
  policyState,
  onRetryPolicies,
  results,
  onToggle,
}: {
  on: boolean
  saving: boolean
  policyState: 'idle' | 'loading' | 'error' | 'ready'
  onRetryPolicies: () => void
  results: readonly SettingSaveResult[]
  onToggle: (next: boolean) => void
}) {
  return (
    <div
      className={cn('flex flex-col gap-2.5', on && 'rounded-2xl border border-caution p-2 sm:p-2.5')}
      data-settings-override={on ? 'on' : 'off'}
    >
      <OverrideModeBar on={on} busy={saving} onToggle={onToggle}>
        {on ? SETTINGS_OVERRIDE_BAR_ON_COPY : SETTINGS_OVERRIDE_BAR_OFF_COPY}
      </OverrideModeBar>
      {policyState === 'loading' && (
        <div className="flex flex-col gap-1.5" role="status" data-skeleton="setting-policies">
          <p className="text-[11px] font-medium text-n-6">{SETTINGS_POLICY_LOADING_COPY}</p>
          <Skeleton className="h-6 rounded-md" />
        </div>
      )}
      {policyState === 'error' && (
        // A FAILED read is never "locked" and never "everything is open".
        <div role="alert" className="flex flex-col items-start gap-2 rounded-xl bg-negative-soft px-3.5 py-2.5" data-problem="setting-policies">
          <p className="text-[11px] font-semibold text-ink">{SETTINGS_POLICY_PROBLEM_COPY}</p>
          <Button type="button" variant="stroke" size="sm" onClick={onRetryPolicies}>
            <Icon name="reset" size={13} /> Retry
          </Button>
        </div>
      )}
      {saving && (
        <p role="status" className="px-[3px] text-[11px] font-medium text-n-3" data-settings-saving>
          Saving — one recorded change per setting…
        </p>
      )}
      {results.length > 0 && (
        <ul className="flex flex-col gap-1.5" data-setting-results>
          {results.map((r) =>
            r.ok ? (
              <li
                key={r.key}
                role="status"
                className={cn(
                  'flex flex-col gap-1 rounded-lg px-3 py-2 text-[11px] font-semibold text-ink',
                  r.outcome.tone === 'positive' && 'bg-positive-soft',
                  r.outcome.tone === 'caution' && 'bg-caution-soft',
                  r.outcome.tone === 'neutral' && 'bg-surface-sunken',
                )}
                data-setting-result={r.key}
                data-setting-outcome={r.outcome.branch}
              >
                <span>{r.outcome.text}</span>
                {r.outcome.branch !== 'no_changes' && r.bypassed.length > 0 && (
                  <span className="text-[10px] font-medium text-n-3" data-setting-bypassed>
                    {`This change walked past: ${r.bypassed.join(', ')}.`}
                  </span>
                )}
              </li>
            ) : (
              // The verb's refusal, VERBATIM — that text is the UX.
              <li
                key={r.key}
                role="alert"
                className="rounded-lg bg-negative-soft px-3 py-2 text-[11px] font-semibold text-ink"
                data-setting-result={r.key}
                data-setting-outcome="refused"
              >
                {`${r.key.replace(/_/g, ' ')}: not saved — ${r.refusal}`}
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  )
}

function PanelShell({
  children,
  leagueId,
  section = null,
}: {
  children: React.ReactNode
  leagueId?: string
  section?: SettingsSection | null
}) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      {section && leagueId ? <SubHead leagueId={leagueId} title={SECTION_TITLES[section]} /> : <LeaguePageTitle title="League settings" />}
      {children}
    </div>
  )
}

/** The prototype's SubHead: a way back to the index, then the section's
 *  own title. A real link, so browser Back and a shared URL both work. */
function SubHead({ leagueId, title }: { leagueId: string; title: string }) {
  return (
    <div className="flex flex-col gap-1.5" data-settings-subhead>
      <Link
        href={settingsHref(leagueId)}
        className="flex items-center gap-1 self-start text-[11px] font-semibold text-n-3 transition-colors hover:text-ink"
        data-settings-back
      >
        <Icon name="arrow-prev" size={13} /> League settings
      </Link>
      <LeaguePageTitle title={title} />
    </div>
  )
}

/**
 * The index: one row per section with a live one-line summary of the
 * league's real settings (`indexRows`), then the Commissioner tools row for
 * commissioners. Every row is a link (lifts on hover only). A manager gets
 * the same rows with "View" — every section is read-only for him.
 */
function SettingsIndex({
  leagueId,
  detail,
  isCommish,
  errorSections,
}: {
  leagueId: string
  detail: LeagueDetail
  isCommish: boolean
  /** R1495: sections holding a current validation error get a marker. */
  errorSections: ReadonlySet<SettingsSection>
}) {
  const templates = useScoringTemplates()
  const sid = detail.league.scoring_system_id
  const templateIds = templates.data?.map((t) => t.id)
  const customized = templateIds !== undefined && isCustomScoringReference(sid, templateIds)
  const scoringName = templates.data?.find((t) => t.id === sid)?.name ?? null
  const rows = indexRows({
    settings: detail.settings,
    filledSeats: detail.members.filter((m) => m.user_id !== null && m.team_id !== null).length,
    scoringName,
    scoringCustomized: customized,
    formatDraftAt: formatDraftInstant,
  })
  return (
    <div className="flex flex-col gap-5" data-settings-index>
      {/* v7 commissioner section: one hairline card, rows split by hairlines;
          a row answers the pointer with a fill, never a lift. */}
      <div className="overflow-hidden rounded-2xl border border-n-4 bg-white">
      {rows.map((row) => (
        <Link
          key={row.section}
          href={settingsHref(leagueId, row.section)}
          data-settings-row={row.section}
          className={SETTINGS_ROW_LINK}
        >
          <span className="mr-auto flex min-w-0 flex-col gap-0.5">
            <span className="block text-[13px] font-bold leading-tight tracking-[-0.01em]">{row.title}</span>
            <span className="block text-[10px] font-medium text-n-6" data-settings-row-note>
              {row.section === 'scoring' && templates.isPending ? 'Loading scoring…' : row.note}
            </span>
          </span>
          {errorSections.has(row.section) && (
            <Badge variant="pink" data-settings-row-error={row.section}>
              Needs a fix
            </Badge>
          )}
          {row.chips.map((c) => (
            <Badge key={c} variant="stroke" className="hidden sm:inline-flex">
              {c}
            </Badge>
          ))}
          <span className={cn(buttonVariants({ variant: 'stroke', size: 'sm' }), 'pointer-events-none hidden sm:inline-flex')} aria-hidden data-settings-row-action>
            {isCommish ? (
              <>
                <Icon name="edit" size={13} /> Edit
              </>
            ) : (
              'View'
            )}
          </span>
          <Icon name="arrow-next" size={14} className="shrink-0 text-n-7" />
        </Link>
      ))}
      </div>
      {isCommish && <CommishConsoleRow leagueId={leagueId} />}
      {/* F716 (212): Archive league — every member sees why it is or isn't
          theirs to do; only the commissioner gets the button. */}
      <LeagueDangerZone leagueId={leagueId} detail={detail} />
    </div>
  )
}

/** One index row: 11–13px type on a hairline, a sunken fill on hover. */
const SETTINGS_ROW_LINK =
  'flex min-h-[52px] items-center gap-2.5 border-t border-n-4 px-4 py-2.5 transition-colors first:border-t-0 hover:bg-surface-sunken focus-visible:bg-surface-sunken focus-visible:outline-none'

/** The draft instant as a short local date and time (display only — the
 *  stored value is an ISO instant). */
export function formatDraftInstant(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'scheduled'
  return d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/**
 * THE way into the Commissioner console (League UX batch 1, Chris
 * 2026-10-03: "two buttons to enter the Commissioner settings" — now one).
 * Commissioners only; the console's own server gate still redirects anyone
 * else. The prototype's settings row ("Commish tools"). Interactive, so it
 * lifts on hover only.
 */
export function CommishConsoleRow({ leagueId }: { leagueId: string }) {
  return (
    <Link
      href={commishConsoleHref(leagueId)}
      data-door="commish"
      className="flex min-h-[52px] items-center gap-3 rounded-2xl border border-n-4 bg-white px-4 py-2.5 transition-colors hover:bg-surface-sunken focus-visible:bg-surface-sunken focus-visible:outline-none"
    >
      <span className="mr-auto flex min-w-0 flex-col gap-0.5">
        <span className="block text-[13px] font-bold leading-tight tracking-[-0.01em]">{COMMISH_ROW_TITLE}</span>
        <span className="block text-[10px] font-medium text-n-6">{COMMISH_ROW_NOTE}</span>
      </span>
      <Badge variant="yellow" className="hidden sm:inline-flex">Only commissioners see this</Badge>
      <Icon name="arrow-next" size={14} className="shrink-0 text-n-7" />
    </Link>
  )
}

export const COMMISH_ROW_TITLE = 'Commissioner tools'
export const COMMISH_ROW_NOTE =
  'Override mode, lineups and rosters, scores, trades, the schedule (including a remix) and members.'

function SettingsPanelSkeleton() {
  return (
    <PanelShell>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-48 rounded-2xl" />
      ))}
    </PanelShell>
  )
}

// ---------------------------------------------------------------------------
// The editable form (seeded from the persisted baseline, remounted on save)
// ---------------------------------------------------------------------------

/** The in-season (override-mode) arm of the form: 129's policy table, and
 *  the per-key save that lives above the form (it remounts per landed key). */
export interface InSeasonArm {
  policies: SettingPolicies
  saving: boolean
  onSave: (changes: readonly InSeasonChange[], rescore: boolean) => void | Promise<void>
}

/**
 * The settings form's model — the working copy, its reconcile and
 * validation, the in-season per-key plan, the one Save, and the scoring
 * Customize fork — shared by desktop's grouped form (`SettingsForm`) and the
 * phone's edit screens (`MobileLeagueSettings`). ONE model, two layouts:
 * the phone draws the same groups in its own skin and saves through the
 * same PATCH / `commish_change_setting` path, never a second copy of this
 * logic. Seeded from the persisted baseline; the caller remounts it (a
 * `key` on the baseline) after a save re-reads the league.
 */
export function useSettingsForm({
  leagueId,
  detail,
  canEdit,
  inSeason,
}: {
  leagueId: string
  detail: LeagueDetail
  canEdit: boolean
  inSeason: InSeasonArm | null
}) {
  const initialSettings = detail.settings
  const initialScoringId = detail.league.scoring_system_id

  const [working, setWorking] = useState<LeagueSettings>(() => structuredClone(initialSettings))
  const [scoringId, setScoringId] = useState<string | null>(initialScoringId)
  const [serverError, setServerError] = useState<LeaguePatchError | null>(null)

  const { mutateAsync, isPending } = useUpdateLeagueSettings(leagueId)

  // SE.9 — the Customize fork flow (spec §7.3.3.1 entry point; D170). The
  // picker only EMITS the clicked template id; the mutation, its refusal
  // surface, and the success beat all live here at the league-context mount.
  const forkMutation = useForkScoringTemplate(leagueId)
  const [forkPendingTemplateId, setForkPendingTemplateId] = useState<string | null>(null)
  const [forkError, setForkError] = useState<LeaguePatchError | null>(null)
  const templatesQuery = useScoringTemplates()
  const templateIds = templatesQuery.data?.map((t) => t.id)
  // D169 closed the reference world to template-XOR-own-fork, so "not one of
  // the seeded templates" IS "customized" (the SE.7 determinant, reused).
  // Undefined while templates load — never guessed.
  const customized =
    templateIds !== undefined && isCustomScoringReference(initialScoringId, templateIds)

  const validation = useMemo(() => validateLeagueSettings(working), [working])
  const settingsDirty = JSON.stringify(working) !== JSON.stringify(initialSettings)
  const dirty = settingsDirty || scoringId !== initialScoringId

  // Every settings edit reconciles through the shared module (F27 read-only
  // playoff_start_week + R108 dependent re-clamps).
  const updateSettings = (patch: Partial<LeagueSettings>) =>
    setWorking((prev) => reconcileDerived(prev, { ...prev, ...patch }))
  const setRoster = (roster_settings: RosterSettings) => updateSettings({ roster_settings })
  const setDraftConfig = (patch: Partial<LeagueSettings['draft']>) =>
    setWorking((prev) => reconcileDerived(prev, { ...prev, draft: { ...prev.draft, ...patch } }))

  const errorsFor = (field: string) => validation.errors.filter((e) => e.field === field)

  // IN-SEASON (override mode): which keys 129 refuses, and the per-key plan.
  const [rescore, setRescore] = useState(false)
  const refusedFor = (key: string): string | null =>
    inSeason ? inSeasonRefusal(inSeason.policies[key], detail.league.status) : null
  const plan = inSeason
    ? inSeasonChangePlan({
        baseline: initialSettings,
        working,
        baselineScoringId: initialScoringId,
        scoringId,
        policies: inSeason.policies,
        leagueStatus: detail.league.status,
      })
    : null
  const draftRefusal = refusedFor('draft')
  const scoringChanged = scoringId !== null && scoringId !== initialScoringId

  // R1495: every current error, labelled by the section that holds its
  // control — an edit in one section can break a value in another.
  const errorList = sectionErrors(validation.errors)
  const errorSections = new Set<SettingsSection>(errorList.map((e) => e.section))

  // R1497: unsaved edits never vanish silently — reload/close asks (the
  // browser's own prompt), and leaving the settings page in-app asks first.
  // (The layout owns the guard: desktop's `useLeaveGuard` dialog, the
  // phone's discard sheet.)
  const unsaved = canEdit && (plan ? plan.send.length > 0 : dirty)

  const canSubmit = inSeason
    ? canEdit && validation.valid && plan !== null && plan.send.length > 0 && !inSeason.saving
    : canEdit && dirty && validation.valid && !isPending

  /** The one Save. Resolves `true` once the change went through (the
   *  in-season arm: once every key has its result line), `false` when
   *  nothing was sent or the save was refused. */
  async function handleSave(): Promise<boolean> {
    if (!canSubmit) return false
    if (inSeason && plan) {
      await inSeason.onSave(plan.send, rescore)
      return true
    }
    setServerError(null)
    const body: UpdateLeagueSettingsBody = { settings: working }
    if (scoringId !== null && scoringId !== initialScoringId) {
      body.scoring_system_id = scoringId
    }
    try {
      await mutateAsync(body)
      toast({ title: 'Settings saved', description: 'Your league settings are up to date.' })
      // The detail query invalidates → SettingsPanel remounts this form on the
      // fresh baseline, so `working` and `dirty` reset to the persisted state.
      return true
    } catch (cause) {
      if (cause instanceof LeaguePatchError) {
        setServerError(cause)
        if (cause.status === 403 || cause.status === 409) {
          toast({ title: "Couldn't save", description: cause.message })
        }
      } else {
        toast({
          title: "Couldn't save the settings",
          description: cause instanceof Error ? cause.message : 'Please try again.',
        })
      }
      return false
    }
  }

  /**
   * SE.9(1): Customize on a template card → SE.6's fork mutation → the
   * editor opens on the new doc (the anchor scroll below; the invalidation
   * in `forkScoringTemplateMutationOptions` refreshes the league detail, so
   * the ScoringEditor under this form flips from empty state to the editor).
   * Re-forking from a different template detaches the old fork row — the
   * repoint IS the detach, and the row is deliberately left in place
   * (§12.25 orphan hygiene), which is what the success copy says.
   */
  async function handleCustomize(templateId: string) {
    if (forkMutation.isPending) return
    setForkError(null)
    setForkPendingTemplateId(templateId)
    const wasCustomized = customized
    const previousReference = initialScoringId
    const templateName =
      templatesQuery.data?.find((t) => t.id === templateId)?.name ?? 'the template'
    try {
      const result = await forkMutation.mutateAsync(templateId)
      // The fork RPC is idempotent by STATE (105's natural key): re-forking
      // an UNEDITED fork of the same template returns the same row — nothing
      // detached, and the copy must not claim otherwise. A re-fork that
      // returns a NEW id repointed the league and orphaned the old row
      // (§12.25 orphan hygiene — left in place, deliberately).
      const detached = wasCustomized && result.scoring_system_id !== previousReference
      toast({
        title: 'Scoring customized',
        description: detached
          ? `Your league now edits a fresh copy of ${templateName}. Your previous customizations remain saved but unattached.`
          : wasCustomized
            ? `Your league already runs its own copy of ${templateName} — your values are untouched.`
            : `Your league now edits its own copy of ${templateName} — every value below is yours to change.`,
      })
      document
        .getElementById(SCORING_EDITOR_ANCHOR_ID)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch (cause) {
      if (cause instanceof LeaguePatchError) {
        // The RPC's P0001 sentences were written user-readable — surface
        // them verbatim in the Scoring group (never a silent no-op).
        setForkError(cause)
      } else {
        toast({
          title: "Couldn't customize scoring",
          description: cause instanceof Error ? cause.message : 'Please try again.',
        })
      }
    } finally {
      setForkPendingTemplateId(null)
    }
  }

  return {
    working,
    scoringId,
    setScoringId,
    updateSettings,
    setRoster,
    setDraftConfig,
    validation,
    errorsFor,
    refusedFor,
    draftRefusal,
    settingsDirty,
    dirty,
    plan,
    errorList,
    errorSections,
    unsaved,
    canSubmit,
    isPending,
    serverError,
    customized,
    templateIds,
    initialScoringId,
    scoringChanged,
    rescore,
    setRescore,
    handleSave,
    handleCustomize,
    forkPendingTemplateId,
    forkError,
  }
}

export type SettingsFormModel = ReturnType<typeof useSettingsForm>

function SettingsForm({
  leagueId,
  detail,
  canEdit,
  section,
  inSeason,
  renderIndex,
}: {
  leagueId: string
  detail: LeagueDetail
  canEdit: boolean
  /** The index renders INSIDE the form so its rows can mark the sections
   *  that hold a current error (R1495) — the working copy lives here. */
  renderIndex: (errorSections: ReadonlySet<SettingsSection>) => React.ReactNode
  /** Which section's groups to render; null / 'teams' render no groups
   *  (the form still holds any unsaved edits from another section). */
  section: SettingsSection | null
  inSeason: InSeasonArm | null
}) {
  const form = useSettingsForm({ leagueId, detail, canEdit, inSeason })
  const {
    working,
    updateSettings,
    validation,
    errorsFor,
    refusedFor,
    dirty,
    plan,
    errorList,
    errorSections,
    canSubmit,
    isPending,
    serverError,
    handleSave,
  } = form
  const leave = useLeaveGuard(form.unsaved)

  return (
    <div className="flex flex-col gap-5">
      {/* Save lives at the TOP of the page (sticky) — one atomic PATCH still
          covers everything below it, Draft setup included.
          Elevation exception: this bar is pinned above content that scrolls
          underneath it, so the resting shadow is what makes the overlap
          legible (a true overlay — v7's white save bar). See CLAUDE.md →
          "Elevation". The bar reports save status, so it is a system
          message: a rounded rectangle, not v7's pill (Chris, 2026-10-18 —
          CLAUDE.md → "Bright red is ink, never paint"); the Save button
          inside stays a pill. */}
      {canEdit && (isFormSection(section) || (plan ? plan.send.length > 0 : dirty) || errorList.length > 0) && (
        <div className="sticky top-3 z-10 flex min-h-[41px] items-center gap-2.5 rounded-message bg-white py-1.5 pl-4 pr-1.5 shadow-hard-8">
          <span className="min-w-0 text-[11px] font-semibold text-ink" data-save-summary>
            {plan
              ? plan.send.length > 0
                ? `${plan.send.length} setting${plan.send.length === 1 ? '' : 's'} to save — each is recorded and posted to the league.`
                : 'Nothing to save yet — change a setting below.'
              : dirty
                ? 'You have unsaved changes.'
                : 'All changes saved.'}
          </span>
          {!validation.valid && dirty && (
            <Badge variant="pink" className="shrink-0">
              {validation.errors.length} to fix
            </Badge>
          )}
          <Button
            type="button"
            variant="green"
            size="md"
            className="ml-auto shrink-0"
            disabled={!canSubmit}
            onClick={handleSave}
          >
            {isPending || inSeason?.saving ? (
              <>
                <Icon name="repeat" size={13} className="animate-spin" />
                Saving…
              </>
            ) : (
              <>
                <Icon name="check" size={13} />
                Save changes
              </>
            )}
          </Button>
        </div>
      )}
      {canEdit && errorList.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-xl bg-negative-soft px-3.5 py-2.5" data-settings-errors role="alert">
          {errorList.map((e) => (
            <li key={`${e.section}:${e.message}`} className="text-[11px] font-medium" data-settings-error={e.section}>
              <Link href={settingsHref(leagueId, e.section)} className="font-bold underline underline-offset-2">
                {e.title}
              </Link>
              : {e.message}
            </li>
          ))}
        </ul>
      )}
      <LeaveSettingsDialog {...leave} />

      {serverError && (serverError.status === 403 || serverError.status === 409) && (
        <InlineIssue tone="error" message={serverError.message} />
      )}
      {/* A changed key 129 refuses in-season is NEVER sent and never silently
          dropped: it is listed, with 129's own words. */}
      {plan?.refused.map((r) => (
        <div key={r.key} data-refused-change={r.key}>
          <InlineIssue tone="warning" message={`${r.key.replace(/_/g, ' ')} was changed in this draft but can’t change mid-season, so it will NOT be saved — ${r.why}`} />
        </div>
      ))}

      {/* `disabled` on the fieldset makes every native control (inputs, the
          Radix Select/Switch triggers — all buttons) read-only in one place;
          the div-based scoring cards get an extra pointer-events guard. */}
      {isFormSection(section) && (
      <fieldset
        disabled={!canEdit}
        className={cn('m-0 flex min-w-0 flex-col gap-5 border-0 p-0', !canEdit && 'opacity-95')}
        data-settings-fieldset={canEdit ? 'open' : 'closed'}
        data-settings-section={section}
      >
        {section === 'draft' && <DraftSettingsGroups form={form} leagueId={leagueId} detail={detail} canEdit={canEdit} />}

        {section === 'league' && (
          <>
            <FormatGroup s={working} onSettings={updateSettings} errorsFor={errorsFor} refusedFor={refusedFor} />
            <TiebreakersGroup s={working} onSettings={updateSettings} />
          </>
        )}

        {section === 'roster' && <RosterSettingsGroups form={form} />}

        {section === 'scoring' && <ScoringPickGroup form={form} detail={detail} canEdit={canEdit} inSeason={inSeason} />}

        {section === 'waivers' && (
          <>
            <WaiversGroup s={working} onSettings={updateSettings} />
            <TradesGroup s={working} onSettings={updateSettings} errorsFor={errorsFor} />
          </>
        )}
      </fieldset>
      )}
      {section === null && renderIndex(errorSections)}
    </div>
  )
}

/**
 * The Draft section's groups — the in-season refusal for the whole `draft`
 * block, then Schedule the draft and Draft configuration inside one nested
 * fieldset. Desktop's Draft section and the phone's League settings edit
 * screen mount the same block.
 */
export function DraftSettingsGroups({
  form,
  leagueId,
  detail,
  canEdit,
}: {
  form: SettingsFormModel
  leagueId: string
  detail: LeagueDetail
  canEdit: boolean
}) {
  const { working, setDraftConfig, errorsFor, draftRefusal } = form
  return (
    <>
      {draftRefusal !== null && (
        <div data-refused-key="draft">
          <InlineIssue tone="warning" message={draftRefusal} />
        </div>
      )}
      {/* A nested fieldset: 129 refuses the whole `draft` block in-season, so
          its two groups close as one (a disabled ancestor cannot be re-enabled
          by a child — this only ever CLOSES more). */}
      <fieldset disabled={draftRefusal !== null} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0" data-draft-fieldset={draftRefusal !== null ? 'closed' : 'open'}>
        <ScheduleDraftGroup
          value={working.draft.draft_scheduled_at}
          year={detail.league.season}
          onChange={(draft_scheduled_at) => setDraftConfig({ draft_scheduled_at })}
          timeZone={working.draft.time_zone}
          onTimeZone={(time_zone) => setDraftConfig({ time_zone })}
        />
        <DraftGroup
          s={working}
          onDraft={setDraftConfig}
          errorsFor={errorsFor}
          leagueId={leagueId}
          detail={detail}
          canEdit={canEdit && draftRefusal === null}
        />
      </fieldset>
    </>
  )
}

/** The Roster section's groups — the slot builder, then Lineups & lock. */
export function RosterSettingsGroups({ form }: { form: SettingsFormModel }) {
  const { working, setRoster, updateSettings } = form
  return (
    <>
      <GroupCard title="Roster & lineup slots">
        <RosterSlotBuilder
          value={working.roster_settings}
          onChange={setRoster}
          teamCount={working.team_count}
          className="pb-3.5"
        />
      </GroupCard>
      <LineupsGroup s={working} onSettings={updateSettings} />
    </>
  )
}

/**
 * The Scoring group — the template picker (THE league-context mount, with
 * Customize), the customized / detach copy, the in-season rescore question
 * and the fork's refusal. Drawn by desktop's Scoring section and by the
 * phone's Scoring edit screen (in its skin), over the one form model.
 */
export function ScoringPickGroup({
  form,
  detail,
  canEdit,
  inSeason,
}: {
  form: SettingsFormModel
  detail: LeagueDetail
  canEdit: boolean
  inSeason: InSeasonArm | null
}) {
  const {
    customized,
    scoringId,
    setScoringId,
    handleCustomize,
    forkPendingTemplateId,
    settingsDirty,
    initialScoringId,
    templateIds,
    scoringChanged,
    rescore,
    setRescore,
    forkError,
    errorsFor,
  } = form
  const phone = useSettingsSkin() === 'mobile'
  return (
    <GroupCard title="Scoring">
      {/* SE.9 designed copy (§16.5.4): a customized league's fork id
          matches no card, so without this line the picker would read as
          "nothing selected" with no explanation. */}
      {customized && (
        <p className={phone ? 'pb-2.5 text-[12px] font-medium leading-[1.35] text-m-t3' : 'pb-2.5 text-[11px] font-medium text-n-3'}>
          This league scores with its own custom copy — values are edited
          in the Custom scoring section below. Picking a template here
          switches back to that shared rulebook.
        </p>
      )}
      <div className={cn('pb-3', !canEdit && 'pointer-events-none opacity-95')}>
        <ScoringTemplatePicker
          value={scoringId}
          onChange={setScoringId}
          // SE.9/D170: THE league-context mount — the only one of the
          // picker's three mounts that passes `customize`. Role + status
          // ride along so the picker itself hides the affordance from
          // members and out-of-window leagues (the RPC enforces; the UI
          // states it).
          customize={{
            myRole: detail.my_role,
            leagueStatus: detail.league.status,
            onCustomize: handleCustomize,
            pendingTemplateId: forkPendingTemplateId,
            disabledReason: settingsDirty
              ? 'Save or discard your settings changes first — customizing scoring reloads this page.'
              : null,
          }}
        />
      </div>
      {/* §12.25 orphan-hygiene copy at the decision point: re-picking a
          template detaches the fork by repointing; the fork row stays. */}
      {customized &&
        scoringId !== null &&
        scoringId !== initialScoringId &&
        templateIds?.includes(scoringId) && (
          <InlineIssue
            tone="warning"
            message="Saving switches this league back to the shared template — your previous customizations remain saved but unattached."
          />
        )}
      {/* Q64 / D360(8): `rescore` is asked for BY NAME, only for a scoring
          change, only in-season — never a silent default either way. */}
      {inSeason && scoringChanged && (
        <div data-rescore-toggle>
          <ToggleRow id="set-rescore" label={RESCORE_TOGGLE_LABEL} hint={RESCORE_TOGGLE_HINT} checked={rescore} onCheckedChange={setRescore} />
        </div>
      )}
      {forkError && (
        <InlineIssue
          tone="error"
          message={
            forkError.fieldErrors
              ? Object.values(forkError.fieldErrors).flat().join(' ') || forkError.message
              : forkError.message
          }
        />
      )}
      {errorsFor('scoring_system_id').map((e) => (
        <InlineIssue key={e.message} tone="error" message={e.message} />
      ))}
    </GroupCard>
  )
}

/**
 * R1497: while `active`, the browser's own prompt guards reload/close, and
 * any in-page link that leaves the settings page (the Commissioner tools
 * row, the Members link, the shell and league nav) is held for a confirm.
 * One capture-phase listener covers every link without touching them;
 * Next's Link skips navigation when the click is already default-prevented.
 * Section links (?section=) stay on the page and never ask.
 */
export function useLeaveGuard(active: boolean) {
  const router = useRouter()
  const pathname = usePathname()
  const [pendingHref, setPendingHref] = useState<string | null>(null)
  useEffect(() => {
    if (!active) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]')
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
      if (!leavesSettings(a.getAttribute('href') ?? '', pathname, window.location.origin)) return
      e.preventDefault()
      e.stopPropagation()
      setPendingHref(a.href)
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [active, pathname])
  return {
    href: pendingHref,
    onStay: () => setPendingHref(null),
    onLeave: () => {
      const href = pendingHref
      setPendingHref(null)
      if (!href) return
      const url = new URL(href)
      if (url.origin === window.location.origin) router.push(url.pathname + url.search + url.hash)
      else window.location.assign(href)
    },
  }
}

function LeaveSettingsDialog({ href, onStay, onLeave }: { href: string | null; onStay: () => void; onLeave: () => void }) {
  return (
    <Dialog open={href !== null} onOpenChange={(open) => !open && onStay()}>
      <DialogContent className="max-w-sm" data-leave-settings-dialog>
        <DialogHeader>
          <DialogTitle>Leave without saving?</DialogTitle>
          <DialogDescription>You have unsaved settings changes. If you leave now, they&apos;re lost.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="stroke" size="sm" onClick={onStay}>
            Keep editing
          </Button>
          <Button type="button" variant="blue" size="sm" onClick={onLeave} data-leave-settings-confirm>
            Leave
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Group shell
// ---------------------------------------------------------------------------

/**
 * One titled card per group. Always open: the settings index (one row per
 * section) is now what makes the page read as a short list of names, so a
 * section's groups show in full once it is opened.
 */
export function GroupCard({ title, children }: { title: string; children: React.ReactNode }) {
  // The phone (`SettingsSkin` mobile): the handoff's G-page section — a
  // 13/600 t3 title over rows on the page itself, split by b2 hairlines
  // (the shared rows draw those in their phone skin).
  if (useSettingsSkin() === 'mobile') {
    return (
      <section className="flex flex-col" data-settings-group={title}>
        <h2 className="pb-1 pt-2.5 text-[13px] font-semibold text-m-t3">{title}</h2>
        {children}
      </section>
    )
  }
  // v7 commissioner section: a hairline card, the section title on top and
  // every row under it split by a hairline (`settings-rows` turns that on for
  // the shared FieldRow / ToggleRow / InlineIssue — settings-form-controls).
  return (
    <Card data-settings-group={title}>
      <div className="flex items-center px-4 pb-2.5 pt-3.5">
        <CardTitle className="text-[15px] font-bold tracking-[-0.02em]">{title}</CardTitle>
      </div>
      <CardContent className="settings-rows flex flex-col px-4 pb-1.5 pt-0">
        {children}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// §7.3.1 — Format & structure
// ---------------------------------------------------------------------------

/**
 * §7.3.1's format group. Desktop draws it whole (`part="all"`): "Basic
 * settings" with its Season & playoffs and Scoring format sub-sections. The
 * phone splits the same rows between its two pages — `basics` (teams, the
 * season, the schedule and its extra games) on League settings, `playoffs`
 * (the bracket and its options) on Playoffs — with the same controls,
 * hints and refusals.
 */
export function FormatGroup({
  s,
  onSettings,
  errorsFor,
  refusedFor,
  part = 'all',
}: {
  s: LeagueSettings
  onSettings: (patch: Partial<LeagueSettings>) => void
  errorsFor: (field: string) => FieldIssue[]
  /** In-season: 129's refusal copy for a key, VERBATIM, or null (L.E1.13). */
  refusedFor: (key: string) => string | null
  part?: 'all' | 'basics' | 'playoffs'
}) {
  const playoffTeamOptions = PLAYOFF_TEAMS_OPTIONS.filter((n) => n <= s.team_count)
  /** A refused key's control is closed and its hint IS the refusal copy. */
  const closed = (key: string) => refusedFor(key) !== null
  const hintFor = (key: string, hint?: string) => refusedFor(key) ?? hint
  const phone = useSettingsSkin() === 'mobile'
  const issues = (fields: readonly string[]) =>
    fields.flatMap((field) => errorsFor(field).map((e) => <InlineIssue key={e.message} tone="error" message={e.message} />))

  const teams = (
    <FieldRow label="Teams" htmlFor="set-teams" hint={hintFor('team_count', 'Even counts 8–16 (v1).')}>
      <ChoiceSelect
        id="set-teams"
        ariaLabel="Number of teams"
        value={String(s.team_count)}
        options={numOptions([8, 10, 12, 14, 16])}
        onValueChange={(v) => onSettings({ team_count: Number(v) as LeagueSettings['team_count'] })}
        width="w-28"
        disabled={closed('team_count')}
      />
    </FieldRow>
  )

  const divisions = (
    <FieldRow label="Divisions" htmlFor="set-divisions" hint={hintFor('divisions')}>
      <ChoiceSelect
        id="set-divisions"
        ariaLabel="Divisions"
        value={String(s.divisions)}
        options={divisionSelectOptions()} // v2.16.12 (Q30 (d)): ONE option — divisions are cut from v1; settings-panel-ops is the pin's home
        onValueChange={(v) => onSettings({ divisions: Number(v) })}
        width="w-28"
        disabled={closed('divisions')}
      />
    </FieldRow>
  )

  const regularSeason = (
    <FieldRow label="Regular season weeks" htmlFor="set-rsw" hint={hintFor('regular_season_weeks')}>
      <ChoiceSelect
        id="set-rsw"
        ariaLabel="Regular season weeks"
        value={String(s.regular_season_weeks)}
        options={numOptions([12, 13, 14, 15])}
        onValueChange={(v) => onSettings({ regular_season_weeks: Number(v) })}
        width="w-28"
        disabled={closed('regular_season_weeks')}
      />
    </FieldRow>
  )

  const playoffsStart = (
    // F27 (Q10/v2.8.6): playoff_start_week is READ-ONLY derived =
    // regular_season_weeks + 1 — rendered exactly as the wizard does.
    <FieldRow label="Playoffs start" hint="The week after the regular season ends (derived).">
      {phone ? (
        <span className="text-[14px] font-semibold tabular-nums text-m-t1">Week {s.playoff_start_week}</span>
      ) : (
        <Badge variant="stroke">
          Week&nbsp;<span className="fs-num">{s.playoff_start_week}</span>
        </Badge>
      )}
    </FieldRow>
  )

  const playoffTeams = (
    <FieldRow label="Playoff teams" htmlFor="set-playoff-teams" hint={hintFor('playoff_teams', playoffTeamsControl(s.schedule_mode).hint)}>
      <ChoiceSelect
        id="set-playoff-teams"
        ariaLabel="Playoff teams"
        value={String(s.playoff_teams)}
        options={numOptions(playoffTeamOptions)}
        onValueChange={(v) => onSettings({ playoff_teams: Number(v) as LeagueSettings['playoff_teams'] })}
        width="w-28"
        disabled={playoffTeamsControl(s.schedule_mode).disabled || closed('playoff_teams')} // Q39 (C): no bracket in a total-points league — settings-panel-ops is the pin's home
      />
    </FieldRow>
  )

  const weeksPerRound = (
    <FieldRow label="Weeks per playoff round" htmlFor="set-ppr" hint={hintFor('playoff_weeks_per_round')}>
      <ChoiceSelect
        id="set-ppr"
        ariaLabel="Weeks per playoff round"
        value={String(s.playoff_weeks_per_round)}
        options={[
          { value: '1', label: '1 week' },
          { value: '2', label: '2 weeks' },
        ]}
        onValueChange={(v) =>
          onSettings({ playoff_weeks_per_round: Number(v) as LeagueSettings['playoff_weeks_per_round'] })
        }
        disabled={closed('playoff_weeks_per_round')}
      />
    </FieldRow>
  )

  const schedule = (
    <FieldRow label="Schedule" htmlFor="set-schedule" hint={hintFor('schedule_mode', 'Total-points has no matchups.')}>
      <ChoiceSelect
        id="set-schedule"
        ariaLabel="Schedule mode"
        value={s.schedule_mode}
        options={[
          { value: 'h2h', label: 'Head-to-head' },
          { value: 'total_points', label: 'Total points' },
        ]}
        onValueChange={(v) => onSettings(scheduleModePatch(v as LeagueSettings['schedule_mode']))} // Q39 (C): total-points carries playoff_teams 0
        disabled={closed('schedule_mode')}
      />
    </FieldRow>
  )

  const extraGames = (
    <>
      <ToggleRow
        id="set-median"
        label="Median game"
        hint={hintFor('median_game', 'Extra weekly game vs the league median.')}
        disabled={closed('median_game')}
        checked={s.median_game}
        onCheckedChange={(median_game) => onSettings({ median_game })}
      />
      <ToggleRow
        id="set-second-opponent"
        label="Second opponent"
        hint={hintFor('second_opponent', 'A second H2H matchup each week.')}
        disabled={closed('second_opponent')}
        checked={s.second_opponent}
        onCheckedChange={(second_opponent) => onSettings({ second_opponent })}
      />
    </>
  )

  const bracketOptions = (
    <>
      <ToggleRow
        id="set-reseed"
        label="Reseed playoffs"
        hint={hintFor('playoff_reseed', 'Re-rank by seed each round.')}
        disabled={closed('playoff_reseed')}
        checked={s.playoff_reseed}
        onCheckedChange={(playoff_reseed) => onSettings({ playoff_reseed })}
      />
      <ToggleRow
        id="set-consolation"
        label="Losers bracket"
        hint={hintFor('consolation_bracket', 'Teams that miss the playoffs play each other. Win and you keep playing.')}
        disabled={closed('consolation_bracket')}
        checked={s.consolation_bracket}
        onCheckedChange={(consolation_bracket) => onSettings({ consolation_bracket })}
      />
      <ToggleRow
        id="set-third-place"
        label="Third-place game"
        hint={hintFor('third_place_game')}
        disabled={closed('third_place_game')}
        checked={s.third_place_game}
        onCheckedChange={(third_place_game) => onSettings({ third_place_game })}
      />
    </>
  )

  if (part === 'basics') {
    return (
      <GroupCard title="League">
        {teams}
        {divisions}
        {regularSeason}
        {schedule}
        {extraGames}
        {issues(['team_count'])}
      </GroupCard>
    )
  }

  if (part === 'playoffs') {
    return (
      <GroupCard title="Playoffs">
        {playoffTeams}
        {playoffsStart}
        {weeksPerRound}
        {issues(['playoff_start_week', 'playoff_teams'])}
        {bracketOptions}
      </GroupCard>
    )
  }

  return (
    <GroupCard title="Basic settings">
      {teams}
      {divisions}

      <SectionLabel>Season &amp; playoffs</SectionLabel>

      {regularSeason}
      {playoffsStart}
      {playoffTeams}
      {weeksPerRound}

      {issues(['playoff_start_week', 'playoff_teams', 'team_count'])}

      <SectionLabel>Scoring format</SectionLabel>

      {schedule}
      {extraGames}
      {bracketOptions}
    </GroupCard>
  )
}

// ---------------------------------------------------------------------------
// §7.3.4 — Waivers & free agency
// ---------------------------------------------------------------------------

export function WaiversGroup({
  s,
  onSettings,
}: {
  s: LeagueSettings
  onSettings: (patch: Partial<LeagueSettings>) => void
}) {
  return (
    <GroupCard title="Waivers & free agency">
      <FieldRow label="Waiver type" htmlFor="set-waiver-type">
        <ChoiceSelect
          id="set-waiver-type"
          ariaLabel="Waiver type"
          value={s.waiver_type}
          width="w-48"
          options={[
            { value: 'faab', label: 'FAAB (blind bid)' },
            { value: 'rolling_priority', label: 'Rolling priority' },
            { value: 'reverse_standings', label: 'Reverse standings' },
            { value: 'none_fcfs', label: 'None (first come)' },
          ]}
          onValueChange={(v) => onSettings({ waiver_type: v as LeagueSettings['waiver_type'] })}
        />
      </FieldRow>

      {s.waiver_type === 'faab' && (
        <>
          <FieldRow label="FAAB budget" htmlFor="set-faab-budget" hint="Season-long blind-bid pool.">
            <NumberField
              id="set-faab-budget"
              type="number"
              min={0}
              max={1000}
              value={s.faab_budget}
              onChange={(e) => onSettings({ faab_budget: clampInt(e.target.value, 0, 1000, s.faab_budget) })}
            />
          </FieldRow>
          <FieldRow label="Minimum bid" htmlFor="set-faab-min">
            <NumberField
              id="set-faab-min"
              type="number"
              min={0}
              max={10}
              value={s.faab_min_bid}
              onChange={(e) => onSettings({ faab_min_bid: clampInt(e.target.value, 0, 10, s.faab_min_bid) })}
            />
          </FieldRow>
          {/* v2.16.69 (L.D2.17 — Chris 2026-09-29): rolling priority is the default tiebreaker. */}
          <FieldRow
            label="Bid tiebreaker"
            htmlFor="set-faab-tb"
            hint={
              s.faab_tiebreaker === 'rolling_priority'
                ? 'Equal bids go to the team higher in the waiver order. It starts from reverse draft order, and a team drops to the back only when it wins a claim — it never resets.'
                : 'Equal bids go to the team lower in the standings (reverse draft order until a week is final).'
            }
          >
            <ChoiceSelect
              id="set-faab-tb"
              ariaLabel="FAAB tiebreaker"
              value={s.faab_tiebreaker}
              width="w-48"
              options={[
                { value: 'rolling_priority', label: 'Rolling priority' },
                { value: 'reverse_standings', label: 'Reverse standings' },
              ]}
              onValueChange={(v) => onSettings({ faab_tiebreaker: v as LeagueSettings['faab_tiebreaker'] })}
            />
          </FieldRow>
        </>
      )}

      {/* v2.16.59 (Q70, migration 149): the four retired rows (process day / time ET / waiver period /
          free agency) are replaced by the schedule — when waivers run and when free agency is open, in the
          league's own zone. A preset pick (Chris's two leagues among them) plus, since L.D2.13 (F425), the
          schedule itself — run days, time, zone, when free agency opens — in the shared rows the create
          wizard also uses (its preset pick only). */}
      <WaiverScheduleFields s={s} onSettings={onSettings} />

      <UnlimitedOrNumber
        id="set-acq-week"
        label="Acquisitions per week"
        max={50}
        value={s.acquisitions_per_week}
        onChange={(acquisitions_per_week) => onSettings({ acquisitions_per_week })}
      />
      <UnlimitedOrNumber
        id="set-acq-season"
        label="Acquisitions per season"
        max={500}
        value={s.acquisitions_per_season}
        onChange={(acquisitions_per_season) => onSettings({ acquisitions_per_season })}
      />

      <FieldRow label="FA hold" htmlFor="set-fa-hold" hint="Hours before a new add is droppable.">
        <NumberField
          id="set-fa-hold"
          type="number"
          min={0}
          max={48}
          value={s.fa_hold_hours}
          onChange={(e) => onSettings({ fa_hold_hours: clampInt(e.target.value, 0, 48, s.fa_hold_hours) })}
        />
      </FieldRow>

      {/* v2.16.21 (Q34(B) + Q35 (a), Chris 2026-09-05; migration 115): the "Lock players at kickoff"
          toggle is GONE — the game-day lock is a rule, not a setting (a player locks for adds AND drops at
          his own kickoff, until the week's last game ends). Its hint stated only the add half anyway.
          v2.16.59 (Q73, migration 149): the "Bench lock" toggle is GONE the same way — a claim whose drop
          already played this week always fails at the waiver run. */}
    </GroupCard>
  )
}

/** A field that is either "unlimited" or a bounded integer (§7.3.4 caps). */
function UnlimitedOrNumber({
  id,
  label,
  max,
  value,
  onChange,
}: {
  id: string
  label: string
  max: number
  value: 'unlimited' | number
  onChange: (next: 'unlimited' | number) => void
}) {
  const unlimited = value === 'unlimited'
  return (
    <FieldRow label={label} htmlFor={id}>
      <div className="flex items-center gap-2">
        {!unlimited && (
          <NumberField
            id={id}
            type="number"
            min={0}
            max={max}
            value={value}
            onChange={(e) => onChange(clampInt(e.target.value, 0, max, value))}
            className="w-20"
          />
        )}
        <ChoiceSelect
          ariaLabel={`${label} limit`}
          value={unlimited ? 'unlimited' : 'limited'}
          width="w-28"
          options={[
            { value: 'unlimited', label: 'Unlimited' },
            { value: 'limited', label: 'Limited' },
          ]}
          onValueChange={(v) => onChange(v === 'unlimited' ? 'unlimited' : Math.min(max, 4))}
        />
      </div>
    </FieldRow>
  )
}

// ---------------------------------------------------------------------------
// §7.3.5 — Trades
// ---------------------------------------------------------------------------

export function TradesGroup({
  s,
  onSettings,
  errorsFor,
}: {
  s: LeagueSettings
  onSettings: (patch: Partial<LeagueSettings>) => void
  errorsFor: (field: string) => FieldIssue[]
}) {
  const deadlineOptions = [
    { value: 'none', label: 'No deadline' },
    ...Array.from({ length: s.regular_season_weeks }, (_, i) => ({
      value: String(i + 1),
      label: `Week ${i + 1}`,
    })),
  ]

  return (
    <GroupCard title="Trades">
      <FieldRow label="Trade review" htmlFor="set-trade-review">
        <ChoiceSelect
          id="set-trade-review"
          ariaLabel="Trade review"
          value={s.trade_review}
          options={[
            { value: 'none', label: 'None (instant)' },
            { value: 'commissioner', label: 'Commissioner' },
            { value: 'league_vote', label: 'League vote' },
          ]}
          onValueChange={(v) => onSettings({ trade_review: v as LeagueSettings['trade_review'] })}
        />
      </FieldRow>

      {s.trade_review === 'league_vote' && (
        <FieldRow label="Veto votes" htmlFor="set-veto" hint={`1–${s.team_count} to veto a trade.`}>
          <NumberField
            id="set-veto"
            type="number"
            min={1}
            max={s.team_count}
            value={s.trade_veto_votes}
            onChange={(e) =>
              // Clamp to team_count (the real cap the validator enforces) — the
              // R109 fix, correct here from the start.
              onSettings({ trade_veto_votes: clampInt(e.target.value, 1, s.team_count, s.trade_veto_votes) })
            }
          />
        </FieldRow>
      )}

      <FieldRow label="Review period" htmlFor="set-trade-hours" hint="Hours before a trade executes.">
        <NumberField
          id="set-trade-hours"
          type="number"
          min={0}
          max={96}
          value={s.trade_review_period_hours}
          onChange={(e) =>
            onSettings({ trade_review_period_hours: clampInt(e.target.value, 0, 96, s.trade_review_period_hours) })
          }
        />
      </FieldRow>

      <FieldRow label="Trade deadline" htmlFor="set-trade-deadline">
        <ChoiceSelect
          id="set-trade-deadline"
          ariaLabel="Trade deadline"
          value={s.trade_deadline_week === null ? 'none' : String(s.trade_deadline_week)}
          options={deadlineOptions}
          width="w-36"
          onValueChange={(v) => onSettings({ trade_deadline_week: v === 'none' ? null : Number(v) })}
        />
      </FieldRow>

      <ToggleRow
        id="set-faab-trades"
        label="Allow FAAB in trades"
        checked={s.allow_faab_in_trades}
        onCheckedChange={(allow_faab_in_trades) => onSettings({ allow_faab_in_trades })}
      />
      <ToggleRow
        id="set-future-considerations"
        label="Allow future considerations"
        hint="Notes-only “gentleman’s” trades."
        checked={s.allow_future_considerations}
        onCheckedChange={(allow_future_considerations) => onSettings({ allow_future_considerations })}
      />

      <FieldRow label="If a game is live" htmlFor="set-trade-lock">
        <ChoiceSelect
          id="set-trade-lock"
          ariaLabel="Trade lock behavior"
          value={s.trade_lock_behavior}
          width="w-40"
          options={[
            { value: 'defer', label: 'Defer to next lock-free' },
            { value: 'reject', label: 'Reject the trade' },
          ]}
          onValueChange={(v) => onSettings({ trade_lock_behavior: v as LeagueSettings['trade_lock_behavior'] })}
        />
      </FieldRow>

      {['trade_veto_votes', 'trade_deadline_week'].flatMap((field) =>
        errorsFor(field).map((e) => <InlineIssue key={e.message} tone="error" message={e.message} />),
      )}
    </GroupCard>
  )
}

// ---------------------------------------------------------------------------
// §7.3.6 — Lineups & lock
// ---------------------------------------------------------------------------

export function LineupsGroup({
  s,
  onSettings,
}: {
  s: LeagueSettings
  onSettings: (patch: Partial<LeagueSettings>) => void
}) {
  // A fixed rule reads as a value: v7's small grey text, the phone's row value.
  const ruleText = useSettingsSkin() === 'mobile' ? 'text-[14px] font-semibold text-m-t1' : 'text-[11px] font-medium text-n-3'
  return (
    <GroupCard title="Lineups & lock">
      {/* v2.16.20 (Q34(A), Chris 2026-09-05; migration 114): the lineup lock has ONE value —
          `per_player_kickoff` — so there is nothing to choose and the select is gone. The rule
          itself stays visible as a static line (redesign: clarity over density — a commissioner
          reading this group should still learn WHEN lineups lock). */}
      <FieldRow label="Lineup lock" hint="Each player locks at his own kickoff. There is no league-wide lock.">
        <span className={ruleText}>Per-player kickoff</span>
      </FieldRow>

      {/* D591 (Chris 2026-10-20; migration 201): "Allow illegal lineups" is RETIRED — a lineup
          always saves with a bye / injured starter or an empty slot, so there is nothing to
          choose. A value already stored is ignored. */}
      <ToggleRow
        id="set-auto-sub"
        label="Auto-sub inactives"
        hint="Sleeper-style — sub inactive starters from the bench."
        checked={s.auto_sub_inactives}
        onCheckedChange={(auto_sub_inactives) => onSettings({ auto_sub_inactives })}
      />

      {/* Q86 (Chris 2026-09-29, spec §7.3.6 v2.16.77; PROGRESS F475, M6 L.E2.4): one stat-fix
          rule for every league this season — stated as text, no choice. The old "Thu 6:00 AM ET" /
          custom-hours control changed nothing (no job reads `stat_correction_window`; since 158 the
          window is the next week's first kickoff), so it is gone; the stored value is untouched. */}
      <FieldRow label="Stat corrections" hint={`${STAT_FIX_RULE_COPY}. The same rule for every league this season.`}>
        <span className={ruleText} data-stat-fix-rule>
          Next week’s first game
        </span>
      </FieldRow>
    </GroupCard>
  )
}

// ---------------------------------------------------------------------------
// §7.3.7 — Tiebreakers (ordered, reorderable)
// ---------------------------------------------------------------------------

const TIEBREAKER_LABELS: Record<Tiebreaker, string> = {
  win_pct: 'Win %',
  points_for: 'Points For',
  head_to_head: 'Head-to-head',
  points_against: 'Points Against',
  division_record: 'Division record',
  coin_flip: 'Coin flip (deterministic)',
}

export function TiebreakersGroup({
  s,
  onSettings,
}: {
  s: LeagueSettings
  onSettings: (patch: Partial<LeagueSettings>) => void
}) {
  const chain = s.tiebreakers

  function move(index: number, delta: number) {
    const next = [...chain]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    onSettings({ tiebreakers: next })
  }

  if (useSettingsSkin() === 'mobile') {
    // The phone: one row per tiebreaker on the page's b2 hairlines — its
    // place, its name, and round up / down buttons (the same move).
    return (
      <GroupCard title="Tiebreakers">
        <p className="pb-1.5 text-[12px] font-medium leading-[1.35] text-m-t3">
          Applied in order whenever teams tie — standings and playoff seeding share this one order.
        </p>
        <ol className="flex flex-col">
          {chain.map((entry, i) => (
            <li key={entry} className="flex min-h-[44px] items-center gap-3 border-b border-m-b2 last:border-b-0">
              <span className="w-5 flex-none text-[13px] font-semibold tabular-nums text-m-t3">{i + 1}</span>
              <span className="min-w-0 flex-1 text-[14px] font-semibold text-m-t1">{TIEBREAKER_LABELS[entry] ?? entry}</span>
              <button
                type="button"
                aria-label={`Move ${TIEBREAKER_LABELS[entry]} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
                className="flex size-8 flex-none items-center justify-center rounded-full bg-m-b2 text-m-t1 active:bg-m-b2h disabled:opacity-35"
              >
                <MIcon name="chevronUp" size={14} stroke={2.2} />
              </button>
              <button
                type="button"
                aria-label={`Move ${TIEBREAKER_LABELS[entry]} down`}
                disabled={i === chain.length - 1}
                onClick={() => move(i, 1)}
                className="flex size-8 flex-none items-center justify-center rounded-full bg-m-b2 text-m-t1 active:bg-m-b2h disabled:opacity-35"
              >
                <MIcon name="chevronDown" size={14} stroke={2.2} />
              </button>
            </li>
          ))}
        </ol>
      </GroupCard>
    )
  }

  return (
    <GroupCard title="Tiebreakers">
      <p className="pb-2.5 text-[11px] font-medium text-n-3">
        Applied in order whenever teams tie on the primary sort — standings and playoff seeding
        share this one chain.
      </p>
      <ol className="-mx-4 flex flex-col">
        {chain.map((entry, i) => (
          <li
            key={entry}
            className="flex min-h-[40px] items-center gap-2.5 border-t border-n-4 px-4 py-1 text-[11px] font-semibold"
          >
            <span className="fs-num w-5 shrink-0 text-[10px] font-bold text-n-6">{i + 1}</span>
            <span className="mr-auto">{TIEBREAKER_LABELS[entry] ?? entry}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move ${TIEBREAKER_LABELS[entry]} up`}
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              <Icon name="arrow-up" size={13} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Move ${TIEBREAKER_LABELS[entry]} down`}
              disabled={i === chain.length - 1}
              onClick={() => move(i, 1)}
            >
              <Icon name="arrow-bottom" size={13} />
            </Button>
          </li>
        ))}
      </ol>
    </GroupCard>
  )
}

// ---------------------------------------------------------------------------
// Schedule the draft — draft_scheduled_at (D60(4) nested path)
// ---------------------------------------------------------------------------

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Local wall-clock string ("YYYY-MM-DDTHH:mm") → ISO WITH the scheduler's
 *  local offset (not Z), so the stored offset — §16.4's "league reference
 *  time" — reads as the wall clock the commissioner actually picked
 *  ("7:00 PM (UTC−7)", not a UTC translation). */
function toIsoWithLocalOffset(local: string): string | null {
  const d = new Date(local)
  if (Number.isNaN(d.getTime())) return null
  const eastMinutes = -d.getTimezoneOffset()
  const sign = eastMinutes >= 0 ? '+' : '-'
  return `${local}:00${sign}${pad2(Math.trunc(Math.abs(eastMinutes) / 60))}:${pad2(Math.abs(eastMinutes) % 60)}`
}

const MONTH_OPTIONS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
].map((label, i) => ({ value: String(i + 1), label }))

/** Half-hour grid, "12:00 AM" … "11:30 PM", valued as 24h "HH:mm". */
const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hour = Math.trunc(i / 2)
  const minute = i % 2 === 0 ? '00' : '30'
  const hour12 = hour % 12 === 0 ? 12 : hour % 12
  const ampm = hour >= 12 ? 'PM' : 'AM'
  return { value: `${pad2(hour)}:${minute}`, label: `${hour12}:${minute} ${ampm}` }
})

/** The one-tap curated zone list (D98 — commissioners scheduling for a
 *  league elsewhere pick from here; the scheduler's own zone is the quick
 *  set). Values are IANA names — the catalog validates them via Intl. */
const COMMON_ZONES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'America/New_York', label: 'Eastern (New York)' },
  { value: 'America/Chicago', label: 'Central (Chicago)' },
  { value: 'America/Denver', label: 'Mountain (Denver)' },
  { value: 'America/Phoenix', label: 'Arizona (Phoenix)' },
  { value: 'America/Los_Angeles', label: 'Pacific (Los Angeles)' },
  { value: 'America/Anchorage', label: 'Alaska (Anchorage)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii (Honolulu)' },
  { value: 'UTC', label: 'UTC' },
]

/**
 * Month → Day → Time, in that order: Day unlocks once a month is picked,
 * Time once the day is too. The three picks are local UI state (seeded from
 * the saved value); only a COMPLETE pick writes draft_scheduled_at into the
 * working settings. The year is the league's season — not a fourth pick.
 *
 * L.B3.4 composes the D98 zone row in (no fork): `draft.time_zone` — the
 * league's NAMED reference zone (§16.4), display-only metadata beside the
 * authoritative instant, with the scheduler's own zone as the one-tap
 * default.
 */
export function ScheduleDraftGroup({
  value,
  year,
  onChange,
  timeZone,
  onTimeZone,
}: {
  value: string | null
  year: number
  onChange: (next: string | null) => void
  timeZone: string | null
  onTimeZone: (next: string | null) => void
}) {
  // The scheduler's own zone (browser ICU) — the D98 one-tap default.
  const [myZone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null
    } catch {
      return null
    }
  })
  const zoneOptions = useMemo(() => {
    const opts = [...COMMON_ZONES]
    for (const extra of [myZone, timeZone]) {
      if (extra && !opts.some((o) => o.value === extra)) {
        opts.push({ value: extra, label: extra.replace(/_/g, ' ') })
      }
    }
    return opts
  }, [myZone, timeZone])
  const seed = value ? new Date(value) : null
  const seedValid = seed !== null && !Number.isNaN(seed.getTime())
  const [month, setMonth] = useState(() => (seedValid ? String(seed.getMonth() + 1) : ''))
  const [day, setDay] = useState(() => (seedValid ? String(seed.getDate()) : ''))
  const [time, setTime] = useState(() =>
    seedValid ? `${pad2(seed.getHours())}:${pad2(seed.getMinutes() < 30 ? 0 : 30)}` : '',
  )

  const daysInMonth = month ? new Date(year, Number(month), 0).getDate() : 0
  const dayOptions = numOptions(Array.from({ length: daysInMonth }, (_, i) => i + 1))

  function emit(m: string, d: string, t: string) {
    if (m && d && t) {
      onChange(toIsoWithLocalOffset(`${year}-${pad2(Number(m))}-${pad2(Number(d))}T${t}`))
    }
  }

  function handleMonth(m: string) {
    setMonth(m)
    // A shorter month can strand the picked day (e.g. 31 → February).
    const maxDay = new Date(year, Number(m), 0).getDate()
    if (day && Number(day) > maxDay) {
      setDay('')
      return
    }
    emit(m, day, time)
  }

  function handleDay(d: string) {
    setDay(d)
    emit(month, d, time)
  }

  function handleTime(t: string) {
    setTime(t)
    emit(month, day, t)
  }

  function handleClear() {
    setMonth('')
    setDay('')
    setTime('')
    onChange(null)
  }

  // The phone draws the small actions as its own pills and the summary in
  // its t3 line; the selects and rows are the shared skinned controls.
  const phone = useSettingsSkin() === 'mobile'
  // Greys out when the draft group's fieldset closes (the draft is over), so
  // a pill that can't act never looks tappable.
  const phonePill =
    'flex h-8 flex-none items-center gap-1.5 rounded-pill bg-m-b2 px-3.5 text-[13px] font-semibold text-m-t1 active:bg-m-b2h disabled:text-m-t5 disabled:active:bg-m-b2'

  return (
    <GroupCard title="Schedule the draft">
      <FieldRow
        label="Draft date & time"
        htmlFor="set-draft-month"
        hint={`Drafting in the ${year} season, in your timezone — every manager sees it in theirs.`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <ChoiceSelect
            id="set-draft-month"
            ariaLabel="Draft month"
            value={month}
            placeholder="Month"
            options={MONTH_OPTIONS}
            onValueChange={handleMonth}
            width="w-32"
          />
          <ChoiceSelect
            ariaLabel="Draft day"
            value={day}
            placeholder="Day"
            options={dayOptions}
            onValueChange={handleDay}
            disabled={!month}
            width="w-20"
          />
          <ChoiceSelect
            ariaLabel="Draft time"
            value={time}
            placeholder="Time"
            options={TIME_OPTIONS}
            onValueChange={handleTime}
            disabled={!month || !day}
            width="w-28"
          />
          {value &&
            (phone ? (
              <button type="button" className={phonePill} onClick={handleClear}>
                Clear
              </button>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={handleClear}>
                Clear
              </Button>
            ))}
        </div>
      </FieldRow>

      {/* D98 (§7.3.8 v2.9.2): the league's NAMED reference zone. Display-only
          — the stored instant stays the authority; when set, league time
          renders in this zone everywhere the offset renders today. */}
      <FieldRow
        label="League time zone"
        htmlFor="set-draft-zone"
        hint="How draft night reads in league copy — everyone still sees their own local time too."
      >
        <div className="flex flex-wrap items-center gap-2">
          <ChoiceSelect
            id="set-draft-zone"
            ariaLabel="League time zone"
            value={timeZone ?? ''}
            placeholder="Not set"
            options={zoneOptions}
            onValueChange={(v) => onTimeZone(v)}
            width="w-52"
          />
          {!timeZone &&
            myZone &&
            (phone ? (
              <button type="button" className={phonePill} onClick={() => onTimeZone(myZone)}>
                Use my zone
              </button>
            ) : (
              <Button type="button" variant="stroke" size="sm" onClick={() => onTimeZone(myZone)}>
                <Icon name="marker" size={13} />
                Use my zone
              </Button>
            ))}
          {timeZone &&
            (phone ? (
              <button type="button" className={phonePill} onClick={() => onTimeZone(null)}>
                Clear
              </button>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={() => onTimeZone(null)}>
                Clear
              </Button>
            ))}
        </div>
      </FieldRow>

      <p className={phone ? 'py-2.5 text-[12px] font-medium leading-[1.35] text-m-t3' : 'border-t border-n-4 py-2.5 text-[11px] font-medium text-n-3'}>
        {value ? (
          <>
            Drafting{' '}
            <span className={phone ? 'font-semibold tabular-nums text-m-t1' : 'fs-num text-ink'}>
              {new Date(value).toLocaleString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </span>{' '}
            — save to lock it in. The countdown appears on the league home.
          </>
        ) : (
          'No draft time set yet. Pick one and save — the league home shows it to every manager.'
        )}
      </p>
    </GroupCard>
  )
}

// ---------------------------------------------------------------------------
// §7.3.8 — Draft configuration
// ---------------------------------------------------------------------------


export function DraftGroup({
  s,
  onDraft,
  errorsFor,
  leagueId,
  detail,
  canEdit,
}: {
  s: LeagueSettings
  onDraft: (patch: Partial<LeagueSettings['draft']>) => void
  errorsFor: (field: string) => FieldIssue[]
  leagueId: string
  detail: LeagueDetail
  canEdit: boolean
}) {
  const d = s.draft
  return (
    <GroupCard title="Draft configuration">
      <FieldRow label="Draft type" htmlFor="set-draft-type">
        <ChoiceSelect
          id="set-draft-type"
          ariaLabel="Draft type"
          value={d.draft_type}
          options={[
            { value: 'snake', label: 'Snake' },
            { value: 'auction', label: 'Auction' },
            { value: 'linear', label: 'Linear' },
          ]}
          onValueChange={(v) => onDraft({ draft_type: v as LeagueSettings['draft']['draft_type'] })}
        />
      </FieldRow>

      {d.draft_type === 'snake' && (
        <SnakeReversalField value={d} onChange={onDraft} idPrefix="set" />
      )}

      <FieldRow label="Draft order" htmlFor="set-order-mode" hint="Set before the room opens.">
        <ChoiceSelect
          id="set-order-mode"
          ariaLabel="Draft order mode"
          value={d.draft_order_mode}
          width="w-44"
          options={[
            { value: 'random', label: 'Random' },
            { value: 'manual', label: 'Commissioner sets' },
            { value: 'custom', label: 'Saved order' },
          ]}
          onValueChange={(v) => onDraft({ draft_order_mode: v as LeagueSettings['draft']['draft_order_mode'] })}
        />
      </FieldRow>

      {/* L.B3.4 item 3 — the order-method surface (§8.3; §16.2
          draft-setup-panel): manual/custom = drag the franchise order into
          the settings store (saved with this page's atomic PATCH);
          random = the D101 instant randomize + the stored result. */}
      <DraftOrderEditor
        leagueId={leagueId}
        detail={detail}
        mode={d.draft_order_mode}
        value={d.draft_order}
        onChange={(draft_order) => onDraft({ draft_order })}
        canEdit={canEdit}
      />

      <PickClockField value={d} onChange={onDraft} idPrefix="set" />

      {d.draft_type === 'auction' && (
        <>
          <AuctionConfigFields
            value={d}
            onChange={onDraft}
            idPrefix="set"
            // 098/AP.5 (F80): `manual` is a real choice here — the editor
            // below writes `settings.draft.nomination_order` and
            // `draft_start` hydrates it. The standalone launch dialog still
            // passes nothing: 095 refuses the mode by name (D110(1)).
            offerManual
            issues={errorsFor('draft.auction_budget')}
          />
          {/* AP.5 (spec §16.2/§8.3): the SECOND mount of the ONE order
              editor — `DraftOrderEditor` pointed at `nomination_order`, the
              same component the draft-order rows above mount (D201(3): a
              second reorder component would be the LV.7 failure pattern).
              `mode` is pinned to 'manual': `same_as_draft_order` has nothing
              to edit and `random` seeds from the draft id at start — the
              randomize affordance belongs to the DRAFT order only. */}
          {d.nomination_order_mode === 'manual' && (
            <DraftOrderEditor
              leagueId={leagueId}
              detail={detail}
              mode="manual"
              value={d.nomination_order}
              onChange={(nomination_order) => onDraft({ nomination_order })}
              canEdit={canEdit}
            />
          )}
        </>
      )}

      {/* R505: `draft.auction_budget`'s inline issue moved INTO
          `AuctionConfigFields` (it belongs beside the field it names, and
          both mount points now render it identically). A non-auction league
          cannot produce one — the validator's only `draft.*` bullet is the
          budget range — so nothing is lost by it living inside the auction
          arm. */}
    </GroupCard>
  )
}

/** Sections whose groups live in the settings form (Teams is the members
 *  panel; the index has no groups). */
function isFormSection(section: SettingsSection | null): section is Exclude<SettingsSection, 'teams'> {
  return section !== null && section !== 'teams'
}
