'use client'

import { useEffect, useId, useRef, useState } from 'react'

import { M_NUMBER_FIELD, SwitchTrack } from '@/components/mobile/ui/m-form'
import { MIcon } from '@/components/mobile/ui/m-icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardTitle } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/hooks/use-toast'
import { useLeague, useUpdateLeagueScoring } from '@/hooks/use-league'
import { useLeagueScoringFamily } from '@/hooks/use-draft-pool'
import { useScoringTemplates } from '@/hooks/use-scoring-templates'
import {
  isFormat1Doc,
  type ScoringPosition,
  type ScoringRulesDoc,
  type ScoringRulesDocV2,
} from '@/lib/leagues/scoring/rules-doc'
import { scoringRulesDocSchema } from '@/lib/leagues/scoring/validate-rules-doc'
import { cn } from '@/lib/utils'

import {
  allPositionsOn,
  applyAllPositionsOn,
  applyEdit,
  applyTierEdit,
  canonicalDocEqual,
  canonicalDocJson,
  COEFFICIENT_INPUT_MAX,
  COEFFICIENT_INPUT_STEP,
  dstTierTables,
  format1View,
  isCustomScoringReference,
  isEditableScoringDoc,
  parseCoefficientInput,
  positionLabel,
  SAMPLE_PLAYERS,
  sampleLineTotal,
  saveScoringDoc,
  scoringEditorAccess,
  sectionFieldStates,
  sectionsForPosition,
  sentenceCase,
  STEPPER_POSITIONS,
  type ScoringDocView,
  type ScoringEditorAccess,
  type ScoringEditorSectionId,
  type ScoringFieldState,
  type SaveRefusal,
} from './scoring-editor-ops'
import { InlineIssue, useSettingsSkin } from './settings-form-controls'

/**
 * The phone skin (`SettingsSkin` mobile — the League settings Scoring
 * page's edit screen): the same editor, states and save drawn in the
 * FieldScout Mobile language — the G-page section titles, rows on b2
 * hairlines, the position chips, the phone's number field and the 48px
 * Save pill. Every colour is an `m-*` token, so phone dark mode follows.
 */
const M_SECTION_TITLE = 'pb-1 pt-2.5 text-[13px] font-semibold text-m-t3'
const M_NOTE = 'text-[12px] font-medium leading-[1.35] text-m-t3'

/**
 * Custom scoring editor — the shell (SE.7; spec §7.3.3.1 product shape,
 * §16.2's `scoring-editor.tsx` row, §16.5.4 states; D167/D173).
 *
 * The position stepper QB → RB → WR → TE → K → D/ST (§7.3.3.1's literal
 * order), per-section value grids rendered FROM the ops catalog (never a
 * hand-written form row — D173), the All-Positions switch as DERIVED state,
 * and save through SE.6's `useUpdateLeagueScoring` with the working document
 * normalized at the door (`saveScoringDoc` → `buildSavePayload`; the RPC
 * refuses un-normalized docs rather than rewriting them).
 *
 * SE.8 fills SE.7's two reserved slots: every position page carries its
 * fixed §7.3.3.1 sample line with the live total under the doc-as-edited
 * (`sampleLineTotal` — the REAL pipeline, D171; the client computes SAMPLE
 * totals for display and still never computes real scores), and the D/ST
 * page carries the PA/YA tier tables — labels from the doc's OWN
 * tier cut list, boundaries read-only, payouts editable (F178; F59 owns
 * boundary editing).
 *
 * Reads ride the two ALREADY-INVALIDATED query keys and nothing else
 * (D275(1)'s one-reader rule): the league detail (`useLeague`) for role,
 * status and the scoring reference, and `useLeagueScoringFamily` for the
 * document itself — both are in `leagueScoringInvalidationKeys`, so this
 * editor's own save refreshes this editor's own read. That is the full
 * extent of the freshness claim: a DIFFERENT client's open surface is
 * bounded by no timer at all (ledger F167 — do not claim more here).
 *
 * Access: commissioner-only editing, league in `setup`/`scheduled` — the
 * RPC enforces, the UI states it (read-only grid + notice otherwise).
 *
 * THE MEMBER READ-ONLY VIEW LIVES HERE (SE.9; ledger F179(b) resolved this
 * way). Spec §7.3.3.1's access bullet routes member visibility through the
 * settings surface — "not a new feed" — and the settings panel is exactly
 * where every league member already reads settings, so SE.7's read-only
 * fallback IS the member view, kept in place rather than relocated: a
 * non-commissioner on a customized league reads the full document here
 * (sections, per-position overrides, tier tables) with zero edit
 * affordances. Freshness boundary, stated not implied (F167): what a member
 * sees is their own client's cached read — a commissioner's edit does NOT
 * live-update a member's already-open view, and nothing bounds that
 * staleness (no refetch trigger exists on a mounted, connected surface); a
 * fresh navigation to the panel reads the current document. Do not claim
 * more here. Post-draft the document shown is the FROZEN snapshot — the
 * `useLeagueScoringFamily` read prefers `scoring_rules_snapshot` over the
 * live reference (§7.3.3's snapshot law; existing behavior, stated).
 *
 * Q28 is OPEN and deliberately not improvised around: no shape guardrail
 * anywhere in this surface. The natural flow edits values on a loaded fork
 * (it cannot produce `{}`), and a structurally empty document that arrives
 * anyway renders honestly as "not scored" fields.
 */
export function ScoringEditor({
  leagueId,
  className,
  onDirtyChange,
}: {
  leagueId: string
  className?: string
  /** Told whenever the editor starts or stops holding values that aren't
   *  saved (and `false` as it goes away) — so a page that can close the
   *  editor (the phone's Cancel) can ask first. Pass a stable function. */
  onDirtyChange?: (dirty: boolean) => void
}) {
  const leagueQuery = useLeague(leagueId)
  const templatesQuery = useScoringTemplates()
  const scoringQuery = useLeagueScoringFamily(leagueId)

  // §16.5.4 state 1 — skeleton while anything this surface needs is loading.
  if (leagueQuery.isPending || templatesQuery.isPending || scoringQuery.isPending) {
    return <ScoringEditorSkeleton className={className} />
  }

  const retryAll = () => {
    void leagueQuery.refetch()
    void templatesQuery.refetch()
    void scoringQuery.refetch()
  }

  // §16.5.4 state 3 — error-with-retry. The scoring read only lands here
  // when it has NO last-good copy; with one, it degrades below instead.
  if (
    leagueQuery.isError ||
    !leagueQuery.data ||
    templatesQuery.isError ||
    !templatesQuery.data ||
    (scoringQuery.isError && scoringQuery.data === undefined)
  ) {
    return <ScoringEditorLoadError className={className} onRetry={retryAll} />
  }

  const detail = leagueQuery.data
  const access = scoringEditorAccess(detail.my_role, detail.league.status)
  const templateIds = templatesQuery.data.map((t) => t.id)

  // Not customized: the league references a seeded template (D169 closed the
  // world — template XOR own fork). §16.5.4 state 2, the designed empty copy,
  // for the commissioner; members have nothing to view yet (SE.9 owns the
  // member surface), so they get nothing rather than a teaser.
  if (!isCustomScoringReference(detail.league.scoring_system_id, templateIds)) {
    if (!access.isCommissioner) return null
    const templateName = templatesQuery.data.find(
      (t) => t.id === detail.league.scoring_system_id,
    )?.name
    return (
      <ScoringEditorEmpty
        className={className}
        templateName={templateName}
        // F194: the already-computed §7.3 window rides down, so the copy can
        // stop pointing an out-of-window commissioner at a Customize button
        // that no longer renders (it exists in `setup`/`scheduled` only).
        inEditWindow={access.inEditWindow}
      />
    )
  }

  // The stored document. The write walls make an invalid league doc
  // unrepresentable (SE.4b), but that is the database's guarantee, not this
  // client's — so the load still parses and refuses LOUDLY on failure
  // rather than rendering plausible nonsense (CLAUDE.md's "nothing
  // happened" rule).
  const parsed = scoringRulesDocSchema.safeParse(scoringQuery.data)
  if (scoringQuery.data == null || !parsed.success) {
    return <ScoringEditorLoadError className={className} onRetry={retryAll} />
  }
  const doc = parsed.data

  // §16.5.4 state 4 — degraded: a refetch failed but a last-good copy is in
  // hand. Banner + last-good data, read-only — never wrong numbers, and
  // never an edit over a document we could not confirm is current.
  const staleDegraded = scoringQuery.isError

  if (isFormat1Doc(doc)) {
    // A fork always writes format 2 (SE.5); a flat doc on a custom row is
    // only reachable by a hand-authored API save. Show it read-only rather
    // than guessing tier cuts to upgrade it (Q28 stays unimprovised).
    return (
      <ScoringEditorBody
        className={className}
        leagueId={leagueId}
        onDirtyChange={onDirtyChange}
        mode={{ kind: 'readonly', view: format1View(doc), doc }}
        notices={[
          ...(staleDegraded ? [STALE_NOTICE] : []),
          {
            tone: 'warning' as const,
            message:
              "This league's custom scoring uses the flat one-value format, which the per-position editor can't edit. Values are shown read-only.",
          },
          ...accessNotices(access),
        ]}
      />
    )
  }

  if (!isEditableScoringDoc(doc)) {
    // Unreachable after the format-1 branch, kept as a loud type fence.
    return <ScoringEditorLoadError className={className} onRetry={retryAll} />
  }

  const editable = access.canEdit && !staleDegraded
  return (
    <ScoringEditorBody
      // Remount on a fresh baseline (the settings-panel round-trip reset):
      // a successful save invalidates → refetches → new canonical json →
      // the working copy re-seeds from the persisted state.
      //
      // F191: the key derives from the DOCUMENT CONTENT ONLY. Status and
      // editability changes reconcile through props WITHOUT a remount — a
      // failed refetch that flips `editable` with no data change must not
      // discard the commissioner's typed-but-unsaved values (the body keeps
      // them and states so). The one thing that still resets the form is a
      // genuinely different persisted document.
      key={canonicalDocJson(doc)}
      className={className}
      leagueId={leagueId}
      onDirtyChange={onDirtyChange}
      mode={editable ? { kind: 'edit', doc } : { kind: 'readonly', view: doc, doc }}
      notices={[...(staleDegraded ? [STALE_NOTICE] : []), ...accessNotices(access)]}
    />
  )
}

// ---------------------------------------------------------------------------
// Notices (§16.5.4's designed-copy rule: the UI states the restriction)
// ---------------------------------------------------------------------------

interface EditorNotice {
  tone: 'warning' | 'error'
  message: string
}

const STALE_NOTICE: EditorNotice = {
  tone: 'warning',
  message:
    "Scoring values couldn't refresh — showing the last loaded copy read-only. Retry when you're back online.",
}

/** The §7.3.3 locked line — ONE string for the out-of-window notice and the
 *  out-of-window empty state (F194), so the two renderings cannot drift. */
const SCORING_LOCKED_MESSAGE =
  'Scoring locks when the draft starts — the season scores from the copy frozen at that moment.'

function accessNotices(access: ScoringEditorAccess): EditorNotice[] {
  const notices: EditorNotice[] = []
  if (!access.isCommissioner) {
    notices.push({
      tone: 'warning',
      message:
        "You're viewing this league's custom scoring — only the commissioner can change it.",
    })
  }
  if (!access.inEditWindow) {
    notices.push({ tone: 'warning', message: SCORING_LOCKED_MESSAGE })
  }
  return notices
}

// ---------------------------------------------------------------------------
// The four §16.5.4 states' standalone pieces
// ---------------------------------------------------------------------------

function ScoringEditorSkeleton({ className }: { className?: string }) {
  if (useSettingsSkin() === 'mobile') {
    return (
      <div className={cn('flex flex-col gap-2.5 pt-2.5', className)} aria-busy="true" aria-label="Loading custom scoring">
        <span className="h-4 w-32 rounded-md bg-m-b1" />
        <span className="h-8 w-full rounded-pill bg-m-b1" />
        <span className="h-28 w-full rounded-2xl bg-m-b1" />
        <span className="h-28 w-full rounded-2xl bg-m-b1" />
      </div>
    )
  }
  return (
    <Card className={className} aria-busy="true" aria-label="Loading custom scoring">
      <CardContent className="flex flex-col gap-3 p-4">
        <Skeleton className="h-5 w-44 rounded-md" />
        <div className="flex gap-1.5">
          {STEPPER_POSITIONS.map((p) => (
            <Skeleton key={p} className="h-btn-sm w-12 rounded-pill" />
          ))}
        </div>
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </CardContent>
    </Card>
  )
}

function ScoringEditorLoadError({
  className,
  onRetry,
}: {
  className?: string
  onRetry: () => void
}) {
  if (useSettingsSkin() === 'mobile') {
    return (
      <div role="alert" className={cn('flex flex-col items-start gap-1 rounded-message bg-m-gr px-3.5 py-3', className)}>
        <p className="text-[13px] font-semibold text-m-tr">Couldn&apos;t load this league&apos;s custom scoring.</p>
        <p className="text-[12px] font-medium leading-[1.4] text-m-t2">Check your connection and try again — nothing was changed.</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-1.5 flex h-8 items-center rounded-pill bg-m-b0 px-3.5 text-[13px] font-semibold text-m-t1 active:bg-m-b2"
        >
          Try again
        </button>
      </div>
    )
  }
  return (
    <Card className={cn('border-0 bg-negative-soft', className)}>
      <CardContent className="flex flex-col items-start gap-1.5 p-4">
        <p className="text-[13px] font-bold" role="alert">
          Couldn&apos;t load this league&apos;s custom scoring.
        </p>
        <p className="mb-1.5 text-[11px] font-medium text-n-3">
          Check your connection and try again — nothing was changed.
        </p>
        <Button type="button" variant="stroke" size="sm" onClick={onRetry}>
          <Icon name="reset" size={13} /> Retry
        </Button>
      </CardContent>
    </Card>
  )
}

/** §16.5.4 state 2 — designed empty copy, never blank. F179(a) discharged
 *  (SE.9): now that the Customize entry SHIPS — on the template cards in the
 *  Scoring section above this card — the copy points at it by name instead
 *  of describing a control that doesn't exist. Renders for the commissioner
 *  only (the caller gates the ROLE); Customize itself renders only in the
 *  §7.3 window (`setup`/`scheduled`), so past it the Customize pointer is
 *  replaced by the locked line — an instruction that can't be followed is
 *  F179(a)'s own species (F194, fixing exactly that). */
function ScoringEditorEmpty({
  className,
  templateName,
  inEditWindow,
}: {
  className?: string
  templateName: string | undefined
  /** The already-computed §7.3 window (`scoringEditorAccess(...).inEditWindow`
   *  at the caller — F194: passed down, never re-derived here). */
  inEditWindow: boolean
}) {
  const phone = useSettingsSkin() === 'mobile'
  const copy = (
        <p className={phone ? M_NOTE : 'text-[11px] font-medium text-n-3'}>
          {templateName
            ? `This league scores with the ${templateName} template — one shared rulebook, unedited.`
            : 'This league scores with a shared template — one rulebook, unedited.'}{' '}
          {inEditWindow ? (
            <>
              To make it yours, hit <strong>Customize</strong> on a template
              card in the Scoring section above — your league gets its own
              copy, and every value is edited right here, position by
              position.
            </>
          ) : (
            // F194: out of the §7.3 window the Customize button does not
            // render (and the picker is inert), so the copy states the lock
            // instead of pointing at a control that isn't there.
            SCORING_LOCKED_MESSAGE
          )}
        </p>
  )
  if (phone) {
    return (
      <section className={cn('flex flex-col', className)}>
        <h2 className={M_SECTION_TITLE}>Custom scoring</h2>
        {copy}
      </section>
    )
  }
  return (
    <Card className={className}>
      <CardContent className="flex flex-col gap-1.5 p-4">
        <CardTitle className="text-[15px] font-bold tracking-[-0.02em]">Custom scoring</CardTitle>
        {copy}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// The editor body — stepper, sections, grids, save
// ---------------------------------------------------------------------------

type EditorMode =
  | { kind: 'edit'; doc: ScoringRulesDocV2 }
  | { kind: 'readonly'; view: ScoringDocView; doc: ScoringRulesDoc }

function ScoringEditorBody({
  className,
  leagueId,
  mode,
  notices,
  onDirtyChange,
}: {
  className?: string
  leagueId: string
  mode: EditorMode
  notices: EditorNotice[]
  onDirtyChange?: (dirty: boolean) => void
}) {
  // F191: the working copy SURVIVES mode changes. The parent's remount key is
  // content-only, so a status/editable flip (a failed refetch, the draft
  // starting) reaches this body as a PROP change — the state below, and the
  // commissioner's unsaved typing with it, stays put. Seeding is lazy
  // (`working` falls back to the persisted doc) because the body can now
  // mount in readonly mode and become editable later without remounting.
  const [workingState, setWorkingState] = useState<ScoringRulesDocV2 | null>(null)
  const [stepIndex, setStepIndex] = useState(0)
  // The switch is DERIVED from the document (§7.3.3.1); this records only the
  // commissioner's in-session intent to edit per position BEFORE any override
  // exists (a state the document cannot represent, by design — on reload a
  // no-override section reads ON again, exactly as the spec rules).
  const [customizing, setCustomizing] = useState<Partial<Record<ScoringEditorSectionId, boolean>>>({})
  const [refusal, setRefusal] = useState<SaveRefusal | null>(null)
  const [adjustedNote, setAdjustedNote] = useState<string | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const idBase = useId()

  const { mutateAsync, isPending: isSaving } = useUpdateLeagueScoring(leagueId)

  const working = workingState ?? (mode.kind === 'edit' ? mode.doc : null)
  const editable = mode.kind === 'edit' && working !== null
  const view: ScoringDocView = mode.kind === 'edit' ? (working ?? mode.doc) : mode.view
  const dirty = mode.kind === 'edit' && working !== null && !canonicalDocEqual(working, mode.doc)
  // While read-only (degraded refetch, draft started), the page shows the
  // PERSISTED document — never unconfirmed edits as if they were the
  // league's scoring — but the unsaved copy is retained and said (F191).
  const retainedUnsaved =
    mode.kind === 'readonly' &&
    workingState !== null &&
    !canonicalDocEqual(workingState, mode.doc)
  // What the sample line and tier tables score: the doc-as-edited when
  // editing, the persisted doc otherwise (matching the grid's values).
  const activeDoc: ScoringRulesDoc = mode.kind === 'edit' ? (working ?? mode.doc) : mode.doc

  // Values that would be lost if this editor went away — typed edits, or
  // ones kept from before it turned read-only. Reported up (and cleared as
  // the body unmounts) so a page with a Cancel can ask first.
  const holdsUnsaved = dirty || retainedUnsaved
  useEffect(() => {
    if (!onDirtyChange) return
    onDirtyChange(holdsUnsaved)
    return () => onDirtyChange(false)
  }, [holdsUnsaved, onDirtyChange])

  const position = STEPPER_POSITIONS[stepIndex] ?? 'QB'
  const sections = sectionsForPosition(position)
  const panelId = `${idBase}-scoring-tabpanel`

  async function handleSave() {
    if (mode.kind !== 'edit' || working === null || !dirty || isSaving) return
    setRefusal(null)
    // One save door: normalize-at-the-door + refusal classification live in
    // the ops layer (`saveScoringDoc`). On refusal the working copy is KEPT
    // and the refusal rendered beside it — never a silent revert: the only
    // thing that resets this form is a successful save's own invalidation
    // remounting it on the fresh baseline.
    const outcome = await saveScoringDoc({ working, mutateAsync })
    if (outcome.ok) {
      toast({
        title: 'Scoring saved',
        description: 'Your league now scores with these values.',
      })
    } else {
      setRefusal(outcome.refusal)
    }
  }

  function noteAdjustment(label: string, adjusted: 'clamped' | 'rounded' | null) {
    setAdjustedNote(
      adjusted === 'clamped'
        ? `Values are capped at ±${COEFFICIENT_INPUT_MAX} — ${label} was adjusted to fit.`
        : adjusted === 'rounded'
          ? `Values use ${COEFFICIENT_INPUT_STEP} steps — ${label} was rounded.`
          : null,
    )
  }

  function commitEdit(
    sectionId: ScoringEditorSectionId,
    key: string,
    label: string,
    scope: 'all' | ScoringPosition,
    value: number | null,
    adjusted: 'clamped' | 'rounded' | null,
  ) {
    if (mode.kind !== 'edit' || working === null) return
    setWorkingState(applyEdit(working, { section: sectionId, key, scope, value }))
    noteAdjustment(label, adjusted)
  }

  /** The D/ST tier tables' commit — through the ops layer's
   *  `applyTierEdit`, the grid's one-write-path sibling (F178). */
  function commitTierEdit(
    key: string,
    label: string,
    value: number,
    adjusted: 'clamped' | 'rounded' | null,
  ) {
    if (mode.kind !== 'edit' || working === null) return
    setWorkingState(applyTierEdit(working, key, value))
    noteAdjustment(label, adjusted)
  }

  function toggleAllPositions(sectionId: ScoringEditorSectionId, next: boolean) {
    if (mode.kind !== 'edit' || working === null) return
    if (!next) {
      setCustomizing((prev) => ({ ...prev, [sectionId]: true }))
      return
    }
    setCustomizing((prev) => ({ ...prev, [sectionId]: false }))
    if (!allPositionsOn(working, sectionId)) {
      setWorkingState(applyAllPositionsOn(working, sectionId, position))
    }
  }

  /** R682: the stepper is a real tablist — roving tabindex, arrow-key
   *  selection (wrapping), Home/End. Activation follows focus (the WAI-ARIA
   *  automatic-activation pattern). */
  function handleStepperKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const last = STEPPER_POSITIONS.length - 1
    let next: number | null = null
    if (event.key === 'ArrowRight') next = stepIndex === last ? 0 : stepIndex + 1
    else if (event.key === 'ArrowLeft') next = stepIndex === 0 ? last : stepIndex - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    if (next === null) return
    event.preventDefault()
    setStepIndex(next)
    tabRefs.current[next]?.focus()
  }

  const phone = useSettingsSkin() === 'mobile'

  // The position page — the same sections, tier tables and sample line in
  // either skin (only their containers differ).
  const tabPanel = (
    <div
      role="tabpanel"
      id={panelId}
      aria-labelledby={`${idBase}-scoring-tab-${position}`}
      className={phone ? 'flex flex-col gap-[18px]' : 'flex flex-col gap-2.5'}
    >
      {sections.map((section) => {
        const derivedOn = allPositionsOn(view, section.id)
        const switchOn = derivedOn && customizing[section.id] !== true
        const fields = sectionFieldStates(view, section.id, position)
        // K and D/ST are single-position pages (Q12): their sections
        // carry no All-Positions switch — guardrail 3 scopes their keys
        // to that one position, so "apply to every position" has nothing
        // legal to mean. Their edits write `base`, exactly where a
        // template fork carries them.
        const multiPosition = section.positions.length > 1
        const scope: 'all' | ScoringPosition = multiPosition && !switchOn ? position : 'all'
        const allLabel = `${section.title}: same values for all positions`
        const perPositionNote = (
          <>
            Setting {positionLabel(position)} values — other positions keep the
            shared values. Set a value to 0 to switch a category off for{' '}
            {positionLabel(position)} only.
          </>
        )
        const cells = fields.map((field) => (
          <CoefficientCell
            key={`${position}-${field.key}`}
            field={field}
            disabled={!editable}
            onCommit={(value, adjusted) =>
              commitEdit(section.id, field.key, field.label, scope, value, adjusted)
            }
          />
        ))
        if (phone) {
          return (
            <section key={section.id} aria-label={`${section.title} scoring`} className="flex flex-col">
              <div className="flex items-center justify-between gap-3 pb-1 pt-2.5">
                <h3 className="text-[13px] font-semibold text-m-t3">{sentenceCase(section.title)}</h3>
                {multiPosition && (
                  <label className="flex items-center gap-2 text-[12px] font-semibold text-m-t3">
                    All positions
                    <button
                      type="button"
                      role="switch"
                      aria-checked={switchOn}
                      aria-label={allLabel}
                      disabled={!editable}
                      onClick={() => toggleAllPositions(section.id, !switchOn)}
                      className="flex-none disabled:opacity-40"
                    >
                      <SwitchTrack on={switchOn} />
                    </button>
                  </label>
                )}
              </div>
              {multiPosition && !switchOn && <p className={cn(M_NOTE, 'pb-1')}>{perPositionNote}</p>}
              {cells}
            </section>
          )
        }
        return (
          <section key={section.id} aria-label={`${section.title} scoring`}>
            <div className="flex flex-col gap-2.5 rounded-xl bg-surface-sunken p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[13px] font-bold tracking-[-0.01em]">{section.title}</h3>
                {multiPosition && (
                  <label className="flex items-center gap-2 text-[10px] font-semibold text-n-3">
                    All positions
                    <Switch
                      checked={switchOn}
                      disabled={!editable}
                      onCheckedChange={(next) => toggleAllPositions(section.id, next)}
                      aria-label={allLabel}
                    />
                  </label>
                )}
              </div>
              {multiPosition && !switchOn && (
                <p className="text-[10px] font-medium text-n-6">{perPositionNote}</p>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">{cells}</div>
            </div>
          </section>
        )
      })}

      {/* The D/ST tier tables — PA + YA payouts over the doc's OWN
          tier cut list, boundaries read-only (SE.8; §7.3.3.1(b), F178). */}
      {position === 'DST' && (
        <DstTierTables doc={activeDoc} disabled={!editable} onCommit={commitTierEdit} />
      )}

      {/* The live sample line — this position's fixed §7.3.3.1 player
          through the REAL pipeline, recomputed keystroke-by-keystroke
          from the doc-as-edited (SE.8; D171, F178). */}
      <SampleLine position={position} doc={activeDoc} />
    </div>
  )

  const noticeList = (
    <>
      {notices.map((notice) => (
        <InlineIssue key={notice.message} tone={notice.tone} message={notice.message} />
      ))}

      {retainedUnsaved && (
        <InlineIssue
          tone="warning"
          message="You have unsaved scoring edits from this session — they're kept on this page but haven't been saved."
        />
      )}

      {refusal && <SaveRefusalNotice refusal={refusal} />}
    </>
  )

  if (phone) {
    // The stepper as the phone's chips (G3's round chips: white on ink when
    // on) — the same roving tablist; Back / Next under the page, then the
    // 48px Save pill (handoff G1's) for an editable document.
    const chip = (on: boolean) =>
      cn('flex h-8 flex-none items-center rounded-pill px-3.5 text-[12px] font-semibold', on ? 'bg-m-ink text-white' : 'bg-m-b2 text-m-t1')
    return (
      <section className={cn('flex flex-col gap-2.5', className)} aria-label="Custom scoring" data-custom-scoring>
        <div className="flex items-center justify-between gap-3 pt-2.5">
          <h2 className="text-[13px] font-semibold text-m-t3">Custom scoring</h2>
          {mode.kind === 'edit' && (
            <span className="text-[12px] font-medium text-m-t3">{dirty ? 'Unsaved changes' : 'All changes saved'}</span>
          )}
        </div>
        {noticeList}
        <div
          role="tablist"
          aria-label="Scoring position"
          className="-mx-4 flex gap-1.5 overflow-x-auto px-4 scrollbar-none"
          onKeyDown={handleStepperKeyDown}
        >
          {STEPPER_POSITIONS.map((p, index) => (
            <button
              key={p}
              ref={(el) => {
                tabRefs.current[index] = el
              }}
              type="button"
              role="tab"
              id={`${idBase}-scoring-tab-${p}`}
              aria-selected={index === stepIndex}
              aria-controls={panelId}
              tabIndex={index === stepIndex ? 0 : -1}
              className={chip(index === stepIndex)}
              onClick={() => setStepIndex(index)}
            >
              {positionLabel(p)}
            </button>
          ))}
        </div>
        {adjustedNote && (
          <p role="status" className={M_NOTE}>
            {adjustedNote}
          </p>
        )}
        {tabPanel}
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            className="flex h-8 items-center gap-1 rounded-pill bg-m-b2 pl-2.5 pr-3.5 text-[13px] font-semibold text-m-t1 active:bg-m-b2h disabled:opacity-40"
          >
            <MIcon name="back" size={12} stroke={2.2} /> Back
          </button>
          <span className="text-[12px] font-semibold tabular-nums text-m-t3">
            {stepIndex + 1} / {STEPPER_POSITIONS.length}
          </span>
          <button
            type="button"
            disabled={stepIndex === STEPPER_POSITIONS.length - 1}
            onClick={() => setStepIndex((i) => Math.min(STEPPER_POSITIONS.length - 1, i + 1))}
            className="flex h-8 items-center gap-1 rounded-pill bg-m-b2 pl-3.5 pr-2.5 text-[13px] font-semibold text-m-t1 active:bg-m-b2h disabled:opacity-40"
          >
            Next <MIcon name="chevronRight" size={12} stroke={2.2} />
          </button>
        </div>
        {mode.kind === 'edit' && (
          <button
            type="button"
            disabled={!dirty || isSaving}
            onClick={handleSave}
            className={cn(
              'mt-1.5 flex h-12 w-full items-center justify-center rounded-pill text-[15px] font-semibold',
              dirty && !isSaving ? 'bg-accent text-white active:bg-accent-strong' : 'bg-m-b3s text-m-t3',
            )}
            data-scoring-values-save
          >
            {isSaving ? 'Saving…' : 'Save scoring'}
          </button>
        )}
      </section>
    )
  }

  return (
    <Card className={className}>
      <CardContent className="flex flex-col gap-3.5 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <CardTitle className="text-[15px] font-bold tracking-[-0.02em]">Custom scoring</CardTitle>
          {mode.kind === 'edit' && (
            <>
              <span className="text-[10px] font-medium text-n-6">
                {dirty ? 'You have unsaved scoring changes.' : 'All changes saved.'}
              </span>
              <Button
                type="button"
                variant="green"
                size="md"
                className="ml-auto"
                disabled={!dirty || isSaving}
                onClick={handleSave}
              >
                {isSaving ? (
                  <>
                    <Icon name="repeat" size={13} className="animate-spin" /> Saving…
                  </>
                ) : (
                  <>
                    <Icon name="save" size={13} /> Save scoring
                  </>
                )}
              </Button>
            </>
          )}
        </div>

        {noticeList}

        {/* The stepper — §7.3.3.1's literal order, one page per position.
            R682: roving tabindex + arrow-key selection; every tab controls
            the one position panel below. */}
        <div
          role="tablist"
          aria-label="Scoring position"
          className="flex gap-0.5 self-start overflow-x-auto rounded-pill bg-surface-pressed p-[3px] shadow-well"
          onKeyDown={handleStepperKeyDown}
        >
          {STEPPER_POSITIONS.map((p, index) => (
            <Button
              key={p}
              ref={(el) => {
                tabRefs.current[index] = el
              }}
              type="button"
              role="tab"
              id={`${idBase}-scoring-tab-${p}`}
              aria-selected={index === stepIndex}
              aria-controls={panelId}
              tabIndex={index === stepIndex ? 0 : -1}
              variant="ghost"
              size="sm"
              // v7 segment: the chosen position is the white pill on the
              // grey track (`shadow-key` is the pill's shape, not elevation).
              className={cn(
                'shrink-0',
                index === stepIndex ? 'bg-white bg-key text-ink shadow-key hover:bg-white' : 'text-n-3 hover:text-ink',
              )}
              onClick={() => setStepIndex(index)}
            >
              {positionLabel(p)}
            </Button>
          ))}
        </div>

        {adjustedNote && (
          <p role="status" className="text-[10px] font-medium text-n-6">
            {adjustedNote}
          </p>
        )}

        {tabPanel}

        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="stroke"
            size="sm"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
          >
            <Icon name="arrow-prev" size={13} /> Back
          </Button>
          <span className="fs-num text-[10px] font-semibold text-n-6">
            {stepIndex + 1} / {STEPPER_POSITIONS.length}
          </span>
          <Button
            type="button"
            variant="stroke"
            size="sm"
            disabled={stepIndex === STEPPER_POSITIONS.length - 1}
            onClick={() => setStepIndex((i) => Math.min(STEPPER_POSITIONS.length - 1, i + 1))}
          >
            Next <Icon name="arrow-next" size={13} />
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// The live sample line (SE.8; §7.3.3.1's sample-players bullet; D171)
// ---------------------------------------------------------------------------

/**
 * One fixed sample player per position, with the live total under the
 * doc-as-edited. The total runs the REAL pipeline (`sampleLineTotal` —
 * resolver + derive + calculator, D171); the boundary stands as stated in
 * the ops layer: the client computes SAMPLE totals for display and still
 * never computes real scores.
 */
function SampleLine({ position, doc }: { position: ScoringPosition; doc: ScoringRulesDoc }) {
  const sample = SAMPLE_PLAYERS[position]
  const total = sampleLineTotal(doc, position)
  if (useSettingsSkin() === 'mobile') {
    return (
      <div className="flex flex-col gap-1 rounded-2xl bg-m-b1 px-3.5 py-3" data-sample-line>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="text-[13px] font-semibold text-m-t1">
            Sample week — {sample.name} <span className="font-medium text-m-t3">({positionLabel(position)})</span>
          </p>
          <p aria-live="polite" className="text-[15px] font-semibold text-m-t1">
            <span className="tabular-nums">{total.toFixed(2)}</span>{' '}
            <span className="text-[12px] font-medium text-m-t3">pts</span>
          </p>
        </div>
        <p className={M_NOTE}>{sample.line}</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-n-4 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-[11px] font-bold">
          Sample week — {sample.name}{' '}
          <span className="font-medium text-n-6">({positionLabel(position)})</span>
        </p>
        <p aria-live="polite" className="text-[15px] font-bold tracking-[-0.02em]">
          <span className="fs-num">{total.toFixed(2)}</span>{' '}
          <span className="text-[10px] font-medium tracking-normal text-n-6">pts under these values</span>
        </p>
      </div>
      <p className="text-[10px] font-medium text-n-3">{sample.line}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// The D/ST tier tables (SE.8; §7.3.3.1's D/ST bullet (b); F178)
// ---------------------------------------------------------------------------

/**
 * PA and YA are two INDEPENDENT, additively-paying tables — never
 * alternatives. Which tables render is what the doc pays; row labels come
 * from the doc's own tier cut lists (derived in the ops layer, never
 * hand-written here); boundaries are read-only — ONLY what each tier pays
 * is editable. The row the Seahawks sample lands in is marked, so the
 * family straddle (17 PA: ESPN 14–17 vs shared 14–20) stays visible.
 */
function DstTierTables({
  doc,
  disabled,
  onCommit,
}: {
  doc: ScoringRulesDoc
  disabled: boolean
  onCommit: (key: string, label: string, value: number, adjusted: 'clamped' | 'rounded' | null) => void
}) {
  const tables = dstTierTables(doc)
  const phone = useSettingsSkin() === 'mobile'
  if (tables.length === 0) return null
  return (
    <>
      {tables.map((table) => (
        <section key={table.family} aria-label={`${table.title} tier scoring`} className={phone ? 'flex flex-col' : undefined}>
          <div className={phone ? 'contents' : 'flex flex-col gap-2.5 rounded-xl bg-surface-sunken p-3'}>
            <div className={phone ? 'flex flex-col gap-0.5 pb-1 pt-2.5' : 'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5'}>
              <h3 className={phone ? 'text-[13px] font-semibold text-m-t3' : 'text-[13px] font-bold tracking-[-0.01em]'}>{table.title}</h3>
              <p className={phone ? M_NOTE : 'text-[10px] font-medium text-n-6'}>
                Ranges come with the league&apos;s scoring — only the points are editable.
              </p>
            </div>
            <div className={phone ? 'contents' : 'grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3'}>
              {table.rows.map((row) => (
                <CoefficientCell
                  key={row.key}
                  field={{
                    key: row.key,
                    label: row.label,
                    value: row.payout,
                    baseValue: row.basePayout,
                    overridden: row.overridden,
                  }}
                  disabled={disabled}
                  // §7.3.3.1(b): un-paying a tier outright is table
                  // structure (F59) — "pays nothing" is an explicit 0.
                  allowClear={false}
                  highlight={row.sampleHot}
                  hint={
                    row.sampleHot
                      ? `${SAMPLE_PLAYERS.DST.name} this week: ${table.sampleValue}`
                      : undefined
                  }
                  onCommit={(value, adjusted) => {
                    if (value !== null) onCommit(row.key, row.label, value, adjusted)
                  }}
                />
              ))}
            </div>
          </div>
        </section>
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// Save refusal rendering — which LAYER refused decides the treatment
// ---------------------------------------------------------------------------

/**
 * The SE.6 rung, applied to rendering: a Zod/guardrail 400 lists its
 * per-field messages, an RPC 403/404/409 shows the server's own refusal
 * sentence, a 5xx and a network failure each say what is and is not known.
 * The working copy stays on screen in every branch — the refusal renders
 * BESIDE the edits, never in place of them.
 */
function SaveRefusalNotice({ refusal }: { refusal: SaveRefusal }) {
  if (refusal.kind === 'validation') {
    const entries = Object.entries(refusal.fieldErrors)
    return <ValidationRefusal message={refusal.message} entries={entries} />
  }
  if (refusal.kind === 'refused') {
    return <InlineIssue tone="error" message={`${refusal.message} Nothing was changed.`} />
  }
  if (refusal.kind === 'failed') {
    return (
      <InlineIssue
        tone="error"
        message={`Saving failed on the server (HTTP ${refusal.status}). Your edits are still here — try again.`}
      />
    )
  }
  return (
    <InlineIssue
      tone="error"
      message="Couldn't reach FieldScout — the save may not have gone through. Your edits are still here; check your connection and try again."
    />
  )
}

/** The guardrail 400's per-field list — desktop's tinted box, or the
 *  phone's soft error tint (m-gr / m-tr: the bright red is ink only). */
function ValidationRefusal({ message, entries }: { message: string; entries: Array<[string, string[]]> }) {
  const phone = useSettingsSkin() === 'mobile'
  return (
    <div
      role="alert"
      className={phone ? 'flex flex-col gap-1 rounded-message bg-m-gr px-3 py-2.5' : 'flex flex-col gap-1 rounded-xl bg-negative-soft px-3.5 py-2.5'}
    >
      <p className={phone ? 'text-[13px] font-semibold text-m-tr' : 'text-[11px] font-bold'}>
        The server refused these values — nothing was changed.
      </p>
      {entries.length === 0 ? (
        <p className={phone ? 'text-[12px] font-medium text-m-t2' : 'text-[11px] font-medium text-n-3'}>{message}</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {entries.map(([path, messages]) => (
            <li key={path} className={phone ? 'text-[12px] font-medium text-m-t2' : 'text-[11px] font-medium text-n-3'}>
              <span className={phone ? 'font-semibold tabular-nums text-m-t1' : 'fs-num font-bold text-ink'}>{path}</span>: {messages.join(' · ')}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// One value cell
// ---------------------------------------------------------------------------

/**
 * A single coefficient input. Commits live while the typed text parses to an
 * unadjusted value (so SE.8's sample line will recompute keystroke-by-
 * keystroke); values needing the guardrail-5 clamp/round commit on blur,
 * with the adjustment SAID (clamp-with-error, never a silent rewrite). An
 * emptied field commits `null` on blur: under All positions that un-scores
 * the category; per position it reverts to the shared value.
 */
function CoefficientCell({
  field,
  disabled,
  onCommit,
  allowClear = true,
  highlight = false,
  hint,
}: {
  field: ScoringFieldState
  disabled: boolean
  onCommit: (value: number | null, adjusted: 'clamped' | 'rounded' | null) => void
  /** SE.8: tier rows refuse the clear→remove arm (an emptied field falls
   *  back to the last good value) — removal is table structure, F59's. */
  allowClear?: boolean
  /** Resting STATE carried by fill + border (the elevation ruling — never a
   *  shadow): the tier row the sample week lands in. */
  highlight?: boolean
  /** Small note under the label (the sample's raw value on a hot row). */
  hint?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (field.value === undefined ? '' : String(field.value))
  const inputRef = useRef<HTMLInputElement | null>(null)

  function handleChange(raw: string) {
    setDraft(raw)
    const parsed = parseCoefficientInput(raw)
    if (parsed.kind === 'value' && parsed.adjusted === null) {
      onCommit(parsed.value, null)
    }
  }

  function handleBlur() {
    if (draft === null) return
    const parsed = parseCoefficientInput(draft)
    if (parsed.kind === 'value') onCommit(parsed.value, parsed.adjusted)
    else if (parsed.kind === 'cleared' && allowClear) onCommit(null, null)
    // 'invalid' (or a refused clear): nothing commits — the cell falls back
    // to the last good value.
    setDraft(null)
  }

  /** The phone's sign switch — the iOS decimal keypad has no minus key, so
   *  a negative value (interceptions, fumbles, a points-allowed tier) is
   *  typed as digits and flipped here. The flipped text goes through the
   *  same parse/clamp as a keystroke; a bare "−" waits in the field for the
   *  digits. */
  function flipSign() {
    const current = shown.trim()
    const next = current.startsWith('-') ? current.slice(1) : `-${current}`
    const parsed = parseCoefficientInput(next)
    if (parsed.kind === 'value') {
      onCommit(parsed.value, parsed.adjusted)
      setDraft(null)
    } else {
      setDraft(next)
      inputRef.current?.focus()
    }
  }

  if (useSettingsSkin() === 'mobile') {
    // The phone row (the G-page rows): label and notes on the left, the
    // "Custom" chip, the sign switch and the phone number field on the
    // right; the sample's tier row carries a small blue "Sample" tag by its
    // label — no row fill (Chris 2026-10-21: "do the tag").
    const negative = shown.trim().startsWith('-')
    return (
      <div className="flex min-h-[48px] items-center gap-3 border-b border-m-b2 py-2 last:border-b-0">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <label htmlFor={`scoring-${field.key}`} className="text-[14px] font-semibold text-m-t1">
              {sentenceCase(field.label)}
            </label>
            {highlight && (
              <span data-sample-tag className="flex h-5 flex-none items-center rounded-pill bg-m-gb px-2 text-[11px] font-semibold text-m-tb">Sample</span>
            )}
          </div>
          {hint ? <p className={M_NOTE}>{hint}</p> : null}
          {field.overridden ? (
            <p className={M_NOTE}>
              All positions: <span className="tabular-nums">{field.baseValue === undefined ? 'not scored' : field.baseValue}</span>
            </p>
          ) : field.value === undefined ? (
            <p className={M_NOTE}>Not scored</p>
          ) : null}
        </div>
        {field.overridden && (
          <span className="flex h-5 flex-none items-center rounded-pill bg-m-gb px-2 text-[11px] font-semibold text-m-tb">Custom</span>
        )}
        <button
          type="button"
          onClick={flipSign}
          disabled={disabled}
          aria-label={`Negative ${sentenceCase(field.label).toLowerCase()}`}
          aria-pressed={negative}
          className={cn(
            'flex h-9 w-9 flex-none items-center justify-center rounded-xl text-[16px] font-semibold disabled:opacity-60',
            negative ? 'bg-m-ink text-white' : 'bg-m-b2 text-m-t1 active:bg-m-b2h',
          )}
          data-coefficient-sign={field.key}
        >
          ±
        </button>
        {/* Text, not `type="number"`: a number field throws away a lone
            "-" (and a decimal comma), so the sign switch couldn't leave one
            waiting for digits. The decimal keypad still opens; the same
            parse and clamp run on every keystroke and on blur. */}
        <input
          ref={inputRef}
          id={`scoring-${field.key}`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          value={shown}
          placeholder="—"
          disabled={disabled}
          onChange={(e) => handleChange(e.target.value.replace(',', '.'))}
          onBlur={handleBlur}
          className={cn(M_NUMBER_FIELD, 'flex-none')}
        />
      </div>
    )
  }

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5',
        highlight ? 'bg-accent-soft' : 'bg-white',
      )}
    >
      <div className="min-w-0">
        <label
          htmlFor={`scoring-${field.key}`}
          className="block truncate text-[11px] font-semibold"
          title={field.label}
        >
          {field.label}
        </label>
        {hint ? (
          <p className="text-[10px] font-medium text-n-6">{hint}</p>
        ) : null}
        {field.overridden ? (
          <p className="text-[10px] font-medium text-n-6">
            All positions:{' '}
            <span className="fs-num">
              {field.baseValue === undefined ? 'not scored' : field.baseValue}
            </span>
          </p>
        ) : field.value === undefined ? (
          <p className="text-[10px] font-medium text-n-6">Not scored</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {field.overridden && (
          <Badge variant="stroke-purple" className="text-[10px]">
            custom
          </Badge>
        )}
        <Input
          id={`scoring-${field.key}`}
          type="number"
          inputMode="decimal"
          step={COEFFICIENT_INPUT_STEP}
          min={-COEFFICIENT_INPUT_MAX}
          max={COEFFICIENT_INPUT_MAX}
          value={shown}
          placeholder="—"
          disabled={disabled}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          className="w-24 fs-num text-right font-semibold"
        />
      </div>
    </div>
  )
}
