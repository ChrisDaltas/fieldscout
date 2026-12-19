import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * The **only** import from the app in this suite, and it is deliberate: Ruling
 * 2's *"60% of the screen height"* must be one number, so the pin below builds
 * the expected Tailwind class from the store's own constant instead of
 * restating `0.6`. `WINDOW_MOBILE_MAX_W` joins it for the same reason at
 * **R258** — the range that gets a sheet has to be a range the bottom tab bar
 * still renders in, and both sides of that comparison are now read rather than
 * remembered. The store is a `.ts` with no JSX (its sibling suite imports and
 * executes it), and `persist` degrades quietly with no `window` here.
 */
import { WINDOW_MOBILE_HEIGHT_RATIO, WINDOW_MOBILE_MAX_W } from '@/stores/list-windows-store'

/**
 * LV.15 — the app-shell host and the window frame, pinned at the source.
 *
 * **Source pins, not renders** — the same idiom and the same reason as
 * `side-by-side-columns.test.ts` and `side-by-side-picker.test.ts`: these are
 * `.tsx`, which Vite cannot parse under Next's `jsx: "preserve"`. Everything
 * that could be executed *is* executed, one file over: the store, the z-stack,
 * the clamps, the cascade, the viewport rescue and what `partialize` writes all
 * run for real in `src/stores/list-windows-store.test.ts` (**24 tests** — this
 * comment said 22 until **R229**; PROGRESS §4 and the PR body both had it
 * right). What is left here is markup and mounting, which is exactly what
 * source pins are for.
 *
 * **Every assertion reads the comment-stripped source** (`code`), never the raw
 * file — and here that is load-bearing rather than ceremonial, because these
 * two files *document* the very strings the negative pins forbid: the window's
 * header explains why it carries **no shadow** and why the pointer maths has no
 * **0.8** in it. Matched raw, both pins would pass on the explanation. The
 * stripper has its own control at the bottom.
 *
 * The pin that matters most is the first one. `ListWindowsHost` is the only
 * Round 2 component that mounts outside `/app/lists`, so a wrapper element
 * rendered on the empty path would reach Home, Players, Teams and every other
 * screen in the app.
 */

const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), 'utf8')

/** Every `.tsx` under `src/`, as repo-relative paths, sorted. */
const tsxTree = (dir = 'src'): string[] =>
  readdirSync(path.resolve(process.cwd(), dir), { withFileTypes: true })
    .flatMap((entry) => {
      const rel = `${dir}/${entry.name}`
      if (entry.isDirectory()) return tsxTree(rel)
      return entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx') ? [rel] : []
    })
    .sort()

const code = (file: string) =>
  read(file).replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, (_match, before) => before ?? '')

/**
 * Which files actually *render* a component, over the whole tree. Used for the
 * one claim in this suite that is about the app rather than about a file: this
 * host is mounted exactly once, because a second mount would double every open
 * window on every route.
 */
const filesRendering = (jsx: string) => tsxTree().filter((file) => code(file).includes(jsx))

const HOST = 'src/components/lists/v2/list-windows-host.tsx'
const WINDOW = 'src/components/lists/v2/list-window.tsx'
const SHELL = 'src/components/layout/app-shell.tsx'
const ROOT_LAYOUT = 'src/app/layout.tsx'
// The windows are drawn by the layer's on-demand half (perf 2026-12-19).
const PLAYER_LAYER = 'src/components/players/player-windows-content.tsx'
const PAGE = 'src/components/lists/v2/lists-page-v2.tsx'
/** The player mini card's frame — the window this one is a mirror of (D11/D13). */
const PRECEDENT_WINDOW = 'src/components/shared/window-shell.tsx'
/** LV.16 — where the inversion's values live, and the surfaces it composes. */
const GLOBALS = 'src/app/globals.css'
const PANEL = 'src/components/lists/v2/list-detail-panel.tsx'
const TOOLBAR = 'src/components/lists/v2/list-toolbar.tsx'
const DROP_COMMIT = 'src/components/lists/v2/use-list-drop.ts'
const ROW_PARTS = 'src/components/lists/v2/list-row-parts.tsx'
/** LV.16 fix round — the shared drag hook, and the panel that shares it. */
const DRAG = 'src/components/lists/v2/use-list-drag.tsx'
const BODY = 'src/components/lists/v2/list-body.tsx'
/** …and the rest of what paints inside the dark wrapper (R238). */
const COVER_TILE = 'src/components/lists/v2/cover-tile.tsx'
const THUMBNAIL = 'src/components/lists/list-thumbnail.tsx'
const BADGE = 'src/components/players/position-badge.tsx'
const AVATAR = 'src/components/ui/avatar.tsx'
const ICON = 'src/components/ui/icon.tsx'
/** R243 — the headshot itself, reached through `ListCoverTile` → `PlayerQuadrant`. */
const PLAYER_IMAGE = 'src/components/players/player-image.tsx'
/** LV.17 — the two surfaces that finally open a window, and the query behind it. */
const HERO = 'src/components/lists/v2/list-detail-hero.tsx'
const COLUMNS = 'src/components/lists/v2/side-by-side-columns.tsx'
const LISTS_HOOK = 'src/hooks/use-lists.ts'
/** R258 — the mobile chrome the sheet must now rest on rather than cover. */
const BOTTOM_TABS = 'src/components/layout/bottom-tabs.tsx'

/**
 * **Chris's own words**, written out here rather than imported: `list-row-parts`
 * is a `.tsx` this suite cannot parse (see the file header), so the constant is
 * asserted at its declaration and at both call sites instead. It is the toast
 * copy for Ruling 1 and the on-surface copy for R248, and the point of it being
 * one constant is that those cannot become two sentences.
 */
const UNAVAILABLE = 'This list is no longer available.'

/**
 * The body of `ListWindowsHost`, isolated from the file, so "returns null
 * before anything else" can be asserted as an *order* rather than as the mere
 * presence of two strings somewhere in the module. Throws if it cannot find the
 * function: a guard that cannot locate what it guards is broken, not green.
 */
const hostBody = () => {
  const match = code(HOST).match(/export function ListWindowsHost\(\)[^{]*\{([\s\S]*)\n\}/)
  if (!match) {
    throw new Error(
      'LV.15: `export function ListWindowsHost()` could not be located in ' +
        HOST +
        ' — the render-nothing pins below are guarding nothing.',
    )
  }
  return match[1]
}

/**
 * One element's own class string, found by a class only it carries.
 *
 * **The marker has to stay unique, and that is checked rather than assumed**
 * (R226's audit). Ambiguity fails here instead of resolving to whichever element
 * happens to come first.
 *
 * ## Widened at LV.16, because R226's prediction came true in a spelling it
 * missed
 *
 * R226 said in as many words that `cursor-grab` was *"one edit away from being
 * ambiguous, because **LV.16** brings drag-reorder rows into this very file"* —
 * and it did. But the throw never fired: this only matched `className="…"`
 * **attributes**, and a conditional row class is a single-quoted string inside
 * `cn(…)` (`canDrag && 'cursor-grab touch-manipulation'`). The file gained a
 * second `cursor-grab` and the locator went on confidently returning the header.
 * That is the same shape as the four findings this build has already had — a
 * guard that reads one spelling of the thing it forbids — so the scan now covers
 * **both** forms: `className="…"` attributes *and* class-string literals inside
 * a `cn()` call. The header's own marker moved to `active:cursor-grabbing`,
 * which is the drag *handle*, not a draggable row.
 */
const classStringsContaining = (file: string, marker: string) => {
  const source = code(file)
  // Markers are Tailwind classes, and half of them carry `[`, `]` and `.` —
  // unescaped, `text-[10.5px]` becomes a character class and matches almost
  // anything.
  const safe = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const attributes = [...source.matchAll(new RegExp(`className="([^"]*${safe}[^"]*)"`, 'g'))]
  // Single-quoted class strings — the `cn('…', flag && '…')` form the row
  // classes use, which the attribute regex above cannot see.
  const literals = [...source.matchAll(new RegExp(`'([^'\\n]*${safe}[^'\\n]*)'`, 'g'))]
  return [...attributes, ...literals].map((match) => match[1])
}

const classNameContaining = (file: string, marker: string) => {
  const all = classStringsContaining(file, marker)
  if (all.length === 0) {
    throw new Error(
      `LV.15: no class string containing \`${marker}\` in ${file} — the pin below is guarding nothing.`,
    )
  }
  if (all.length > 1) {
    throw new Error(
      `LV.15: \`${marker}\` appears in ${all.length} class strings in ${file} — it no longer ` +
        'identifies one element, so the pin below is asserting about whichever came first.',
    )
  }
  return all[0]
}

/**
 * The leading indentation of the line carrying `marker`, as a JSX-depth proxy.
 *
 * Used for the one claim that is about **structure** rather than content: the
 * Stats picker is a *sibling* of the dark wrapper, not a descendant of it
 * (design LAW). There is no jsdom in this suite — these are `.tsx` files Vite
 * cannot parse under Next's `jsx: "preserve"` — so a rendered-tree assertion is
 * not available, and "appears later in the file" would still be true if the
 * element were moved inside the wrapper's last child. Indentation is
 * deterministic here because the repo formats with Prettier.
 *
 * Throws when the marker is missing **or ambiguous**, for the reason `hostBody`
 * does — and the second half is **R240**. This shipped using `.find()`, which
 * silently returns the first match, in the same suite whose
 * `classNameContaining` had just been hardened against exactly that
 * (**R226**): its markers are unique *today*, which is precisely what was true
 * of `cursor-grab` one task before it became ambiguous. A locator that picks
 * the first match asserts about whichever element came first, and says nothing
 * when a second appears.
 */
const indentOf = (file: string, marker: string): number => {
  const lines = code(file)
    .split('\n')
    .filter((candidate) => candidate.includes(marker))
  if (lines.length === 0) {
    throw new Error(
      `LV.16: \`${marker}\` is not in ${file} — the structural pin below is guarding nothing.`,
    )
  }
  if (lines.length > 1) {
    throw new Error(
      `LV.16: \`${marker}\` is on ${lines.length} lines in ${file} — it no longer identifies one ` +
        'element, so the structural pin below is asserting about whichever came first.',
    )
  }
  return lines[0].length - lines[0].trimStart().length
}

/**
 * Every element that **encloses** `marker`, innermost first, as trimmed source
 * lines (**R255**).
 *
 * In Prettier-formatted JSX every child of one parent sits at the same
 * indentation, and a closing tag sits at its opening tag's — so scanning
 * upwards, the first line with *strictly smaller* indentation is the enclosing
 * element's opening tag, and repeating that walk gives the ancestor chain. A
 * sibling's closing tag can never be shallower than the marker while the marker
 * is still inside the parent, which is what makes the step sound.
 *
 * This is the same indentation-as-depth proxy {@link indentOf} documents, asked
 * as *"what contains this"* rather than as *"is this shallower than that"* —
 * which is the difference R255 identified: shallower-and-after is implied by
 * non-containment but does not imply it.
 *
 * Throws on missing **and** on ambiguous, the standard R240 named.
 */
const ancestorsOf = (file: string, marker: string): string[] => {
  const lines = code(file).split('\n')
  const hits = lines.flatMap((line, index) => (line.includes(marker) ? [index] : []))
  if (hits.length === 0) {
    throw new Error(
      `R255: \`${marker}\` is not in ${file} — the containment pin below is guarding nothing.`,
    )
  }
  if (hits.length > 1) {
    throw new Error(
      `R255: \`${marker}\` is on ${hits.length} lines in ${file} — it no longer identifies one ` +
        'element, so the containment pin below is asserting about whichever came first.',
    )
  }
  /**
   * The *head* of the element whose line this is. Prettier splits a long
   * opening tag over several lines and leaves its `>` alone at the tag's own
   * indentation — so the shallower line found by the walk is often `>` rather
   * than `<div`, and reporting it would hide which element it was.
   */
  const head = (index: number, indent: number): string => {
    const line = lines[index].trim()
    if (line.startsWith('<')) return line
    for (let above = index - 1; above >= 0; above -= 1) {
      const candidate = lines[above]
      if (candidate.trim() === '') continue
      const candidateIndent = candidate.length - candidate.trimStart().length
      // The tag's own attributes are indented deeper than the tag.
      if (candidateIndent > indent) continue
      if (candidateIndent === indent && candidate.trimStart().startsWith('<')) {
        return candidate.trim()
      }
      break
    }
    return line
  }

  const chain: string[] = []
  let depth = lines[hits[0]].length - lines[hits[0]].trimStart().length
  for (let index = hits[0] - 1; index >= 0 && depth > 0; index -= 1) {
    const line = lines[index]
    if (line.trim() === '') continue
    const indent = line.length - line.trimStart().length
    if (indent < depth) {
      chain.push(head(index, indent))
      depth = indent
    }
  }
  return chain
}

/**
 * One handler's body, from its `const` to the next top-level `const on…`.
 * Throws if it cannot find it, for the reason `hostBody` does.
 *
 * Added by R226's audit. The release-not-per-frame pins used to anchor on the
 * bare name `onHeaderPointerUp`, which the file carries three times (the
 * declaration and two JSX attributes) — so they asserted that *somewhere* after
 * one of those a `setPosition` appears, and stayed green if a second, per-frame
 * write were added to the **move** handler. That is the write the store's
 * `persist` middleware turns into a `JSON.stringify` per pointer event, and it
 * is what the pin's own comment claims to forbid.
 */
/**
 * The Escape effect's body, matched **only** when `if (!isTop) return` is its
 * first statement — so a version that closes every open window on one keypress
 * cannot be located here at all, and this throws rather than passing (R227).
 */
const escapeEffect = () => {
  const match = code(WINDOW).match(
    /React\.useEffect\(\(\) => \{\s*if \(!isTop\) return\n([\s\S]*?)\n {2}\}, \[/,
  )
  if (!match) {
    throw new Error(
      `LV.15: no \`isTop\`-guarded keydown effect in ${WINDOW} — either there is no keyboard ` +
        'close at all, or it is not scoped to the front window. Both are R227.',
    )
  }
  return match[1]
}

/**
 * The Escape target guard's selector, split into its parts (**R231**).
 *
 * Read from the **named constant** rather than from the effect body, because
 * `list-window.tsx` already contains a second `closest('…')` — the
 * `closest('button, a')` that keeps a press on a header control from starting a
 * drag — and a bare `closest\(…\)` regex would happily assert about whichever
 * came first. That is R226's `classNameContaining` lesson applied before the
 * ambiguity bites rather than after.
 *
 * Throws if the constant is gone: the two pins below would otherwise be
 * guarding nothing.
 */
const escapeTargetSelector = (): string[] => {
  const match = code(WINDOW).match(/const ESCAPE_BELONGS_TO_TARGET =\s*'([^']+)'/)
  if (!match) {
    throw new Error(
      `LV.15: no \`ESCAPE_BELONGS_TO_TARGET\` selector in ${WINDOW} — the Escape guard is back ` +
        'to covering only Radix, which is R231.',
    )
  }
  return match[1].split(',').map((part) => part.trim())
}

/**
 * One top-level declaration's source, from its own line to the next top-level
 * one. Throws on missing **and** on ambiguous, the standard **R240** names.
 *
 * A brace-matching parse would be more precise and much less trustworthy over
 * TSX; the repo formats with Prettier, so every top-level `function` / `const`
 * starts at column 0 and this is deterministic. Used by the palette audit below,
 * which is about *which component* a class string belongs to — a whole-file scan
 * would drag in `PlayerMeta`'s injury chip and `NoteMark`'s tooltip, neither of
 * which a pop-out renders, and the allowlist would fill with hollow reasons.
 */
const declarationSource = (file: string, name: string): string => {
  const lines = code(file).split('\n')
  const opens = new RegExp(`^(?:export )?(?:function|const) ${name}\\b`)
  const starts = lines.flatMap((line, index) => (opens.test(line) ? [index] : []))
  if (starts.length === 0) {
    throw new Error(
      `LV.16: no top-level \`${name}\` in ${file} — the palette audit below is guarding nothing.`,
    )
  }
  if (starts.length > 1) {
    throw new Error(
      `LV.16: \`${name}\` is declared ${starts.length} times in ${file} — the audit below would ` +
        'be reading whichever came first.',
    )
  }
  const TOP_LEVEL = /^(?:export )?(?:function|const|class|type|interface) /
  const next = lines.findIndex((line, index) => index > starts[0] && TOP_LEVEL.test(line))
  return lines.slice(starts[0], next < 0 ? lines.length : next).join('\n')
}

/**
 * The Field Scout palette, by the names `tailwind.config.ts` gives it, longest
 * first so `accent-soft` wins over `accent`. Only the three prefixes that carry
 * colour onto a surface — a `ring-` or `outline-` would be the same argument and
 * neither appears inside a window today.
 */
const PALETTE = [
  'accent-foreground', 'accent-strong', 'accent-soft', 'accent',
  'brand-foreground', 'brand-strong', 'brand-soft', 'brand',
  'positive-strong', 'positive-soft', 'positive',
  'negative-strong', 'negative-soft', 'negative',
  'caution-strong', 'caution-soft', 'caution',
  'pos-qb', 'pos-rb', 'pos-wr', 'pos-te', 'pos-flex', 'pos-k', 'pos-def', 'pos-text',
  'tier-1', 'tier-2', 'tier-3', 'tier-4', 'tier-5', 'tier-6', 'tier-7',
  'ink-2', 'ink', 'n-1', 'n-2', 'n-3', 'n-4', 'page',
  'transparent', 'current', 'white', 'black',
].sort((a, b) => b.length - a.length)

/**
 * Every palette utility in a class string, normalised to `variant:prefix-token`
 * — the alpha modifier (`bg-white/[0.09]`) is dropped, because the redirect that
 * would catch it is written against the base utility.
 */
const paletteUtilities = (source: string): string[] => {
  const pattern = new RegExp(
    `(?:^|[\\s"'\`])((?:[a-z-]+:)*(?:text|bg|border)-(?:${PALETTE.join('|')}))(?![a-z0-9-])`,
    'g',
  )
  return [...new Set([...source.matchAll(pattern)].map((match) => match[1]))].sort()
}

/**
 * Is this utility pointed at a `.fs-dark` custom property in the token layer?
 *
 * **Matched as a declaration, over comment-stripped CSS** (**R244**). This used
 * to be a substring search over the whole of `globals.css` — a file whose
 * `.fs-dark` block opens with a 90-line prose header that names redirects,
 * argues about them and quotes the ones that were *missing*. Nothing was falsely
 * green (all six checked out), but that header is exactly where the next
 * redirect gets discussed before it is written, and a sentence saying
 * *"`.fs-dark .text-caution` would be wrong"* would have satisfied the audit
 * for `text-caution`. The quadrant pin at the bottom of this file already
 * matched the declaration form; this is that standard, applied to the helper the
 * whole audit runs through.
 */
/**
 * `globals.css` with its comments removed.
 *
 * **R244.** The `.fs-dark` block opens with a ~100-line prose header that names
 * redirects, argues about them and quotes the ones that were *missing*. Two
 * assertions in this file used to read the raw file — {@link isRedirected} by
 * substring, and the "every redirect points at a property" pin by slicing from
 * the first `.fs-dark .` occurrence anywhere in it. Neither was falsely green,
 * because nothing in the prose happened to say the wrong thing yet; but that
 * header is exactly where the *next* redirect gets discussed before it is
 * written, and a sentence is not a declaration.
 */
const globalsCss = () => read(GLOBALS).replace(/\/\*[\s\S]*?\*\//g, '')

/**
 * Is this utility pointed at a `.fs-dark` custom property in the token layer?
 * Matched as a **declaration**, over comment-stripped CSS — the standard the
 * quadrant pin at the bottom of this file already used, applied to the helper
 * the whole audit runs through.
 */
const isRedirected = (utility: string): boolean => {
  const css = globalsCss()
  // `hover:bg-accent-soft` is written `\:` in CSS, and the rule may carry a
  // pseudo-class before the brace (`.fs-dark .hover\:bg-accent-soft:hover {`).
  const selector = utility
    .replace(/:/g, '\\:')
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\.fs-dark \\.${selector}(?![\\w-])[^{;}]*\\{`).test(css)
}
/**
 * Every `className` a given child component is handed in `file`, in source
 * order — `null` where the element carries none. Throws when the component is
 * not rendered at all, so a rename cannot quietly empty the loop.
 *
 * These are all self-closing leaf elements, which is why slicing to the next
 * `/>` is sound; there is nothing nested inside one to run past.
 */
const childClassNames = (file: string, component: string): (string | null)[] => {
  const hits = [...code(file).matchAll(new RegExp(`<${component}\\b[\\s\\S]*?/>`, 'g'))]
  if (hits.length === 0) {
    throw new Error(
      `LV.16: <${component} … /> is not rendered in ${file} — the pin below is guarding nothing.`,
    )
  }
  return hits.map((hit) => {
    const className = hit[0].match(/className="([^"]*)"/)
    return className ? className[1] : null
  })
}

/**
 * Throws on missing **and** on ambiguous (**R245**) — the standard R240 named,
 * applied to the sixth instance of the first-match-locator shape in this file.
 * It backs the four geometry-commit pins, which is to say the claim that the
 * `persist`ed store is not written once per `pointermove`; a second
 * `const onGripPointerMove` would have left them asserting about whichever came
 * first. Its markers are unique *today*, which is exactly what was true of
 * `cursor-grab` at LV.15 and of `indentOf` at LV.16.
 */
const handlerBody = (file: string, name: string) => {
  const source = code(file)
  const declarations = [...source.matchAll(new RegExp(`(?:^|\\n)\\s*const ${name} = `, 'g'))]
  if (declarations.length === 0) {
    throw new Error(
      `LV.15: \`const ${name}\` could not be located in ${file} — the pin below is guarding nothing.`,
    )
  }
  if (declarations.length > 1) {
    throw new Error(
      `LV.15: \`const ${name}\` is declared ${declarations.length} times in ${file} — it no ` +
        'longer identifies one handler, so the pin below is asserting about whichever came first.',
    )
  }
  const match = source.match(new RegExp(`const ${name} = [\\s\\S]*?\\n  \\}\\n`))
  if (!match) {
    throw new Error(
      `LV.15: \`const ${name}\`'s body could not be delimited in ${file} — the pin below is ` +
        'guarding nothing.',
    )
  }
  return match[0]
}

/**
 * **The empty guard itself, matched whole** — never the bare `return null` it
 * ends with. Both pins below locate the guard by index, and an anchor of
 * `'return null'` finds the *first* early return in the function rather than
 * this one, so any other early return above the JSX satisfies them. The
 * Reviewer demonstrated both halves of that at **41 passed**: (a) the guard
 * moved below the JSX with a decoy `if (false) return null` above it, and
 * (b) a `useEffect` writing to `document.body` on the empty path, hidden behind
 * `if (windows === undefined) return null` — *an effect firing on every route in
 * the app*, which is the one thing this suite exists to forbid. **R226**, and
 * the third time this build has had an `indexOf` pass for the wrong reason.
 */
const EMPTY_GUARD = 'if (windows.length === 0) return null'

/**
 * **The bottom tab bar's own height step, read from the bar** (**R258**).
 *
 * Chris: *"the bottom should be right at the top of the bottom bar."* The sheet
 * expresses that as `bottom-N`, and `N` is not a remembered `64` — it is the
 * step `bottom-tabs.tsx` itself uses for `h-N`, extracted here, so the pin below
 * compares the sheet against the bar rather than against a number two files
 * agreed on once. Change the bar to `h-14` and the sheet's pin goes red at the
 * line that has to change with it.
 *
 * Throws on missing **and** on ambiguous, the R240 standard: a bar with two
 * height utilities is one this cannot speak for.
 */
const bottomTabsHeightStep = (): string => {
  const nav = code(BOTTOM_TABS).match(/<nav className="([^"]*)"/)
  if (!nav) {
    throw new Error(
      `R258: no \`<nav className="…">\` in ${BOTTOM_TABS} — the sheet's bottom offset is being ` +
        'compared against nothing.',
    )
  }
  const heights = [...nav[1].matchAll(/(?:^|\s)h-(\d+)(?=\s|$)/g)].map((hit) => hit[1])
  if (heights.length !== 1) {
    throw new Error(
      `R258: ${BOTTOM_TABS}'s nav carries ${heights.length} height utilities (${heights.join(', ')}) ` +
        '— the sheet cannot be offset by "the bar\'s height" while the bar has no single one.',
    )
  }
  return heights[0]
}

/** Tailwind's `min-width` breakpoints, by the prefix that names them. */
const TAILWIND_BREAKPOINTS: Record<string, number> = { sm: 640, md: 768, lg: 1024, xl: 1280 }

/**
 * The viewport width **at and above which the bottom tab bar stops rendering**,
 * read from its own `*:hidden` utility (**R258**).
 *
 * The sheet rests on that bar, so the bar has to exist everywhere the sheet
 * does. Today `lg:hidden` (1024) covers the whole `< 768` mobile range with room
 * to spare — but `sm:hidden` would leave a 640–767 band where the sheet floats
 * 64px above nothing, and no other pin in this repo would notice.
 */
const bottomTabsHiddenFrom = (): number => {
  const nav = code(BOTTOM_TABS).match(/<nav className="([^"]*)"/)!
  // `desk:hidden` (use-layout-mode): the bar is hidden only in the desktop
  // layout, which never shows the sheet — so in the mobile layout it is
  // present at every width.
  if (/(?:^|\s)desk:hidden(?=\s|$)/.test(nav[1])) return Number.POSITIVE_INFINITY
  const hides = [...nav[1].matchAll(/(?:^|\s)(sm|md|lg|xl):hidden(?=\s|$)/g)].map((hit) => hit[1])
  if (hides.length !== 1) {
    throw new Error(
      `R258: ${BOTTOM_TABS}'s nav has ${hides.length} responsive-hidden utilities — "the bar is ` +
        'present wherever the sheet is" cannot be checked.',
    )
  }
  return TAILWIND_BREAKPOINTS[hides[0]]
}

/**
 * **Every `close(listId)` in the window, each with the source that leads to it**
 * (**R256**).
 *
 * The file is cut at each call, so a site's segment is everything since the
 * previous one — which is what lets the pin ask *"what guard reaches this"*
 * rather than *"does the guard exist somewhere"*. A fixed character window was
 * tried first and is the wrong tool: `code()` strips the comments between two
 * effects, so a 400-char lookback runs into the neighbouring handler and a site
 * can be credited to its neighbour's guard.
 *
 * Throws if there are none: a window with no way to close is not a green test.
 */
const closeCallSites = (): string[] => {
  const source = code(WINDOW)
  const hits = [...source.matchAll(/close\(listId\)/g)]
  if (hits.length === 0) {
    throw new Error(
      `R256: no \`close(listId)\` in ${WINDOW} — the enumeration below is guarding nothing.`,
    )
  }
  let cursor = 0
  return hits.map((hit) => {
    const segment = source.slice(cursor, hit.index)
    cursor = hit.index! + hit[0].length
    return segment
  })
}

/**
 * The phone's outside-tap dismissal effect, matched **only** when
 * `if (!mobile || !isTop) return` is its first statement (**R258**).
 *
 * Both halves of that guard are load-bearing and neither may be relaxed by a
 * later tidy-up: without `!mobile` a *desktop* pop-out would close on a click
 * beside it, which destroys the feature; without `!isTop` one tap would take a
 * whole pile instead of unwinding it a tap at a time the way Escape does.
 */
const outsideTapEffect = (): string => {
  const match = code(WINDOW).match(
    /React\.useEffect\(\(\) => \{\s*if \(!mobile \|\| !isTop\) return\n([\s\S]*?)\n {2}\}, \[/,
  )
  if (!match) {
    throw new Error(
      `R258: no \`!mobile || !isTop\`-guarded pointer effect in ${WINDOW} — either a phone has no ` +
        'outside-tap dismissal (Chris ruled it does), or the guard no longer scopes it to phones ' +
        'and to the top sheet.',
    )
  }
  return match[1]
}

describe('LV.15 — with no window open, the host renders nothing at all (D13)', () => {
  it('returns null, and returns it before any markup', () => {
    const body = hostBody()

    expect(body).toContain(EMPTY_GUARD)

    const guard = body.indexOf(EMPTY_GUARD)
    const markup = body.indexOf('return (')
    expect(guard).toBeGreaterThan(-1)
    expect(markup).toBeGreaterThan(-1)
    // Order, not presence: a guard placed *after* the JSX return is unreachable
    // and would read as correct in a diff.
    expect(guard).toBeLessThan(markup)
  })

  it('the empty path touches one store and nothing else', () => {
    const body = hostBody()
    const guard = body.indexOf(EMPTY_GUARD)
    // Without this, a *deleted* guard makes `slice(0, -1)` the whole function
    // and every assertion below passes for the wrong reason — which is exactly
    // what the first probe of this pin showed (16 green, 1 red, when both
    // should have been red).
    expect(guard).toBeGreaterThan(-1)
    const beforeGuard = body.slice(0, guard)

    // Exactly one hook runs before the guard, and it is the store read.
    expect(beforeGuard).toContain('useListWindowsStore((state) => state.windows)')
    for (const hook of ['useEffect', 'useState', 'useMemo', 'useQuery', 'useRef', 'usePathname']) {
      expect(beforeGuard, hook).not.toContain(hook)
    }
  })

  it('renders a bare fragment when it does render — no wrapper, no portal, no provider', () => {
    const source = code(HOST)
    // A wrapper div/section would be a layout box on every route in the app.
    expect(source).toMatch(/return \(\s*<>/)
    expect(source).not.toContain('createPortal')
    expect(source).not.toMatch(/<(div|section|main|aside|span)[\s>]/)
    expect(source).not.toContain('Provider')
  })

  /**
   * The reason the empty path is reachable on every route at all: `windows` is
   * not persisted (D13), so it is `[]` on every first render — server and
   * client — and the host cannot differ between them. If a future change
   * persisted the open stack, the host would render windows during hydration on
   * whatever page you reloaded, which is a hydration mismatch as well as a
   * product change.
   */
  it('the open stack is not persisted, which is why SSR and hydration both render nothing', () => {
    const store = code('src/stores/list-windows-store.ts')
    expect(store).toContain('partialize: (state) => ({ geometry: state.geometry })')
    expect(store).not.toMatch(/partialize[\s\S]{0,80}windows/)
  })
})

describe('LV.15 — mounted once, by the app shell (design LAW: “rendered by the app shell”)', () => {
  it('the shell imports and renders it', () => {
    const shell = code(SHELL)
    expect(shell).toContain(
      "import { ListWindowsHost } from '@/components/lists/v2/list-windows-host'",
    )
    expect(shell).toContain('<ListWindowsHost />')
  })

  it('and nothing else mounts it — a second host would double every window', () => {
    // The two specific hazards, named: the root layout already mounts the
    // *player* window layer, and the Lists page is where a reader would assume
    // a Lists pop-out belongs.
    expect(code(ROOT_LAYOUT)).not.toContain('ListWindowsHost')
    expect(code(PAGE)).not.toContain('ListWindowsHost')

    // …and then the claim this `it` actually makes, over the whole tree rather
    // than two files (R226's audit — the title said "nothing else" while the
    // assertions ruled out exactly two candidates).
    expect(filesRendering('<ListWindowsHost')).toEqual(['src/components/layout/app-shell.tsx'])
  })
})

describe('LV.15 — the z-order between the two windowing systems is chosen, not accidental', () => {
  it('pop-outs are one layer at 45: above page chrome, below dialogs and mini cards', () => {
    const source = code(HOST)
    expect(source).toContain('const LIST_WINDOW_Z = 45')
    expect(source).toContain('zIndex={LIST_WINDOW_Z}')
    // Not `LIST_WINDOW_Z + index`: a sixth window would then be at 50, inside
    // the Radix layer. Depth inside the layer is DOM order (the array is
    // back-to-front), which is also why nothing here portals.
    expect(source).not.toMatch(/LIST_WINDOW_Z\s*\+/)
  })

  /**
   * The neighbour this decision is expressed relative to. A cited fact that
   * nothing checks is a fact that quietly stops being true: if the mini cards
   * ever drop to 40, pop-outs would cover the card opened *from* a pop-out row.
   */
  it('the player mini cards really are above, at 60', () => {
    expect(code(PLAYER_LAYER)).toContain('const BASE_Z = 60')
  })
})

/**
 * **R227.** A pop-out shipped with exactly one way out — the close button in
 * its own header, which travels with the window. Drag one right, narrow the
 * viewport, and mount-time geometry resolution (the precedent's behaviour, and
 * not the defect) leaves it off-screen with nothing to scroll to, on **every**
 * route, because the host mounts in the app shell. The escape hatch is the
 * precedent's, four lines away in the file this one already mirrors.
 */
describe('LV.15 — Escape closes the top window, and only the top one (R227)', () => {
  it('mirrors window-shell.tsx: an isTop-guarded keydown effect that closes', () => {
    // Throws unless `if (!isTop) return` is the effect's first statement, which
    // is the half that keeps one Escape from emptying the whole stack.
    const effect = escapeEffect()

    expect(effect).toContain("e.key === 'Escape'")
    expect(effect).toContain('close(listId)')
    expect(effect).toContain("window.addEventListener('keydown', onKey)")
    // Added *and removed* — a leaked listener would close a window that is gone.
    expect(effect).toContain("window.removeEventListener('keydown', onKey)")
    // Radix listens on `document` in the capture phase and calls
    // `preventDefault()` when it dismisses, so a bubble-phase listener still
    // runs afterwards: without this, one Escape aimed at a dialog — or at the
    // `dots` menu LV.16 puts in this header — would also close the window.
    expect(effect).toContain('e.defaultPrevented')

    // The precedent really does say what this claims to mirror.
    expect(code(PRECEDENT_WINDOW)).toContain('if (!isTop) return')
  })

  /**
   * **R231 — half one: an Escape the focused control already owns is not ours.**
   *
   * `defaultPrevented` covers Radix and only Radix, because `preventDefault()`
   * is Radix's habit and not the app's. Four of the app's own Escape handlers
   * skip it — `players-spreadsheet.tsx`:1092, `list-detail-hero.tsx`:121,
   * `list-row-parts.tsx`:531, `list-builder.tsx`:294 — and the first of those is
   * on **Players**, a route the app-shell-hosted window survives to. Measured
   * before this pin existed: pop-out open on `/app/players`, focus in the player
   * search input with `alle` typed, one Escape → `popouts 1 → 0` while focus
   * never left the input.
   */
  it('…and not an Escape the focused control already owns (R231)', () => {
    // The effect asks where the key came from, not only what was done with it.
    expect(escapeEffect()).toContain('escapeBelongsToTarget(e.target)')

    const parts = escapeTargetSelector()
    // The native controls where Escape cancels an edit or closes a popup, and
    // the ARIA spellings of the same things — so the guard does not depend on
    // which spelling a component happened to reach for.
    for (const selector of [
      'input',
      'textarea',
      'select',
      '[contenteditable]',
      '[role="combobox"]',
      '[role="listbox"]',
      '[role="searchbox"]',
      '[role="textbox"]',
    ]) {
      expect(parts, selector).toContain(selector)
    }
  })

  /**
   * **R231 — half two, and it is the half that keeps R227 alive.** A guard wide
   * enough to be safe is one edit away from being wide enough to be useless: the
   * escape hatch only exists while *some* Escape still reaches it.
   */
  it('…and the guard stays narrow enough that the hatch still exists (R231)', () => {
    const parts = escapeTargetSelector()

    // This window IS a role=dialog, which is why that one is not merely
    // unnecessary but wrong: it would switch Escape off the moment focus landed
    // inside the very window Escape exists to close. The assertion is written
    // against the fact rather than beside it, so the two cannot drift apart.
    expect(code(WINDOW)).toContain('role="dialog"')
    // A button does not handle Escape, and focus rests on one after almost
    // every click in this app — bailing there would leave the hatch working
    // only while focus is on <body>. A button that *does* own Escape is a menu
    // trigger, i.e. Radix, i.e. the `defaultPrevented` check.
    for (const selector of [
      '[role="dialog"]',
      'button',
      '[role="button"]',
      'a',
      '[tabindex]',
      '*',
    ]) {
      expect(parts, selector).not.toContain(selector)
    }

    // The ordinary path is still reached: nothing returns before the close.
    const effect = escapeEffect()
    expect(effect.indexOf('escapeBelongsToTarget')).toBeLessThan(
      effect.indexOf("e.key === 'Escape'"),
    )
    expect(effect).toContain('close(listId)')
  })

  it('exactly one window is top: the last of the back-to-front array', () => {
    expect(code(HOST)).toContain('isTop={index === windows.length - 1}')
    // The host computes it because only the host can see the siblings. A prop
    // default here (`isTop = true`) would make every window answer Escape.
    expect(code(WINDOW)).not.toMatch(/isTop\s*=/)
  })
})

describe('LV.15 — the frame (v7 restyle): rounded, no stroke, soft overlay lift', () => {
  it('v7 frame: rounded-2xl dark panel with no stroke', () => {
    const frame = classNameContaining(WINDOW, 'fixed flex flex-col')
    expect(frame).toContain('rounded-2xl')
    expect(frame).toContain('bg-ink')
    expect(frame).not.toMatch(/\bborder\b/)
    expect(code(WINDOW)).not.toContain('hover:border-brand')
  })

  /**
   * The handoff overrides CLAUDE.md's overlay exception on its own terms — *"a
   * black offset shadow can't read on a black window, so the stroke carries the
   * lift"* — so this is the one floating surface in the app with no elevation
   * token at any state. `ui/elevation-rule.test.ts` is deliberately untouched:
   * it guards `src/components/ui/**`, and a pop-out is not a `ui/` primitive.
   */
  it('the window rests on the one overlay lift; the host paints none', () => {
    // v7 restyle (2026-10-12): a floating window is CLAUDE.md's true-overlay
    // exception, and v7's soft `shadow-hard-8` reads on a dark panel.
    expect(code(WINDOW).match(/shadow-[\w-]+/g)).toEqual(['shadow-hard-8'])
    expect(code(HOST), HOST).not.toMatch(/shadow-/)
  })
})

describe('LV.15 — the design LAW’s numbers, converted (and the two that are not)', () => {
  it('the header is 36px (44 × 0.8) and the whole bar is the drag handle', () => {
    // The bar itself, by a class only it carries. (`h-9` is not that class —
    // it is one token inside it, and the locator wants a marker, not a value.)
    expect(classNameContaining(WINDOW, 'gap-[7px]')).toContain('h-9')

    // The drag *affordance* is now its own conditional string, because
    // **Ruling 2** makes it desktop-only: an anchored bottom sheet has nothing
    // to drag to, so a grab cursor there would be R220's live-but-false
    // affordance and a `touch-none` would take the gesture from the browser for
    // nothing. The two travel together or not at all — a `touch-none` left
    // behind on a phone is a header that eats a scroll and does nothing with it.
    // `active:cursor-grabbing` rather than `cursor-grab` since **LV.16**: the
    // rows are draggable now, so `cursor-grab` names two things and the locator
    // above throws on it. The grabbing state belongs to the handle alone.
    const grab = classNameContaining(WINDOW, 'active:cursor-grabbing')
    expect(grab).toContain('cursor-grab')
    // Touch drag needs the browser to stop scrolling the page instead.
    expect(grab).toContain('touch-none')
    const source = code(WINDOW)
    expect(source).toContain('onPointerDown={onHeaderPointerDown}')
    expect(source).toContain('onPointerMove={onHeaderPointerMove}')
    // A press on a header control is not a drag.
    expect(source).toContain("closest('button, a')")
  })

  it('the resize grip is 16px in the bottom-right, and is NOT converted', () => {
    const grip = classNameContaining(WINDOW, 'cursor-nwse-resize')
    expect(grip).toContain('h-4')
    expect(grip).toContain('w-4')
    expect(grip).toContain('bottom-0')
    expect(grip).toContain('right-0')
    expect(grip).toContain('touch-none')
    // 16 × 0.8 = 12.8. A hit target is a physical limit, not a rhythm measure —
    // if this ever becomes h-[13px] it was converted by reflex.
    expect(grip).not.toContain('h-[13px]')
  })

  it('pointer deltas are used 1:1 — the prototype’s / ZOOM has no meaning here', () => {
    const source = code(WINDOW)
    expect(source).toContain('e.clientX - drag.startX')
    expect(source).toContain('e.clientX - grip.startX')
    expect(source).not.toContain('ZOOM')
    // The one number that would show a stray conversion in the maths.
    expect(source).not.toContain('0.8')
  })

  it('drag and resize commit to the store on release, not per frame', () => {
    const source = code(WINDOW)
    expect(source).toContain('setPointerCapture')
    expect(source).toContain('releasePointerCapture')
    // No global window listeners (the prototype's approach): they outlive the
    // window, and this one unmounts on a close or a route change mid-drag.
    expect(source).not.toContain("window.addEventListener('pointermove'")
    expect(source).not.toContain('window.addEventListener("mousemove"')
    // The persisted write happens in the pointer-*up* handlers, and **only**
    // there — asserted against each handler's own body rather than against a
    // 220-character window after a name the file carries three times (R226's
    // audit). The store is `persist`ed, so a write per `pointermove` is a
    // `JSON.stringify` per frame.
    expect(handlerBody(WINDOW, 'onHeaderPointerUp')).toContain('setPosition(listId')
    expect(handlerBody(WINDOW, 'onGripPointerUp')).toContain('setSize(listId')
    expect(handlerBody(WINDOW, 'onHeaderPointerMove')).not.toContain('setPosition')
    expect(handlerBody(WINDOW, 'onGripPointerMove')).not.toContain('setSize')
  })
})

describe('LV.15 — the standing constraints, made falsifiable', () => {
  /**
   * The schema budget is closed at three (`ACTIVE-BUILD.md`), and pop-outs are
   * client state: no migration, no column, **no new API route**. The window
   * reads its list through the shipped `useList` and nothing else.
   */
  it('no route of its own — the window reads through the shipped hook', () => {
    const source = code(WINDOW)
    // The import was a single line until LV.16 needed `listsKeys` and the row
    // type beside it, so this asks the two questions the old string asked —
    // *which module*, and *is it actually called* — rather than pinning a
    // formatting decision Prettier owns.
    expect(source).toContain("from '@/hooks/use-lists'")
    expect(source).toMatch(/\buseList\(listId\)/)
    expect(source).not.toContain('fetch(')
    expect(source).not.toContain('/api/')
  })

  it('boards stay off limits', () => {
    for (const file of [WINDOW, HOST]) {
      expect(code(file), file).not.toContain('big-board')
      expect(code(file), file).not.toContain('board-labels-store')
      expect(code(file), file).not.toContain('draft-mode/')
    }
  })

  it('the comment stripper keeps code and drops prose (control for the pins above)', () => {
    const source = code(WINDOW)
    expect(source).toContain('export function ListWindow')

    // Not ceremonial here: the negative pins above forbid `shadow-`, `0.8` and
    // `ZOOM`, and this file's own header uses all three while explaining the
    // decisions. Without a working stripper those pins are red for the
    // *comment*, and the obvious "fix" is to weaken the pin. Both halves are
    // asserted so this control cannot itself pass for the wrong reason.
    // (`12.5 × 0.8` was the third phrase until LV.16 rewrote that table row to
    // cite LV.15 instead of re-deriving it; `36 × 0.8` is the same shape.)
    for (const phrase of ['shadow-hard-*', 'ZOOM = 0.8', '36 × 0.8']) {
      expect(read(WINDOW), phrase).toContain(phrase)
      expect(source, phrase).not.toContain(phrase)
    }
  })
})

// =============================================================================
// LV.16 — the window's content
// =============================================================================

/**
 * The design LAW's mechanism, not merely its colours:
 *
 * > "The window inverts: `--n-2` surface, white text, `--n-3` → `#b3b9c0`,
 * > `--n-4` → `rgba(255,255,255,.22)`, `--border` → `1px solid
 * > rgba(255,255,255,.24)`. **Implement by scoping the color custom properties
 * > on an inner wrapper so children invert without restyling.**"
 *
 * The wrapper is the whole point: a window that reached the same picture by
 * writing white classes onto every child would look identical in a screenshot
 * and be a fork of the row parts by the second task. So these pin the
 * *mechanism* — one wrapper, the values in one place, and the shared children
 * rendered exactly as the light surfaces render them.
 */
describe('LV.16 — the dark inversion is one wrapper, and no child is restyled for it', () => {
  it('the window renders exactly one `fs-dark` wrapper', () => {
    const wrappers = classStringsContaining(WINDOW, 'fs-dark')
    expect(wrappers).toHaveLength(1)
    // It is the frame's inner box, so the header, the rows and the footer are
    // all inside it and inherit.
    expect(wrappers[0]).toContain('flex min-h-0 flex-1 flex-col')
  })

  it('the LAW’s five values live on `.fs-dark`, once, in the token layer', () => {
    const css = read(GLOBALS)
    const block = css.slice(css.indexOf('.fs-dark {'))
    expect(css).toContain('.fs-dark {')
    // Every colour the LAW states for the inversion, by its own token name.
    expect(block).toContain('--fs-dark-ink: #ffffff')
    expect(block).toContain('--fs-dark-muted: #b3b9c0')
    expect(block).toContain('--fs-dark-hairline: rgba(255, 255, 255, 0.22)')
    expect(block).toContain('--fs-dark-border: rgba(255, 255, 255, 0.24)')
    expect(block).toContain('--fs-dark-surface: #161616')
    // Primary text is inherited from the wrapper, exactly as the prototype does
    // it (`color: var(--white)`), rather than set on each child.
    expect(block).toContain('color: var(--fs-dark-ink)')
  })

  it('every redirect points at a property — no second copy of a colour', () => {
    // Comment-stripped, so the slice starts at the first real rule rather than
    // at the first *mention* of one in the block's prose header — which would
    // drag the header's own quoted hex values into the two negative pins below
    // (**R244**, second instance, found while probing the first).
    const css = globalsCss()
    const rules = css.slice(css.indexOf('.fs-dark .'))
    for (const utility of [
      '.fs-dark .text-n-3',
      '.fs-dark .border-n-4',
      '.fs-dark .border-ink',
      '.fs-dark .bg-white',
      '.fs-dark .hover\\:bg-accent-soft:hover',
    ]) {
      expect(rules, utility).toContain(utility)
    }
    // A literal in a redirect would be the same value written twice, which is
    // how the wrapper and the sheet start disagreeing.
    expect(rules).not.toMatch(/\.fs-dark [^{]*\{[^}]*#[0-9a-f]{3,6}/i)
    expect(rules).not.toMatch(/\.fs-dark [^{]*\{[^}]*rgba\(/i)
  })

  /**
   * **`text-ink` is deliberately not in that list.** In this app it
   * overwhelmingly means "ink text *on a light fill*" — the injury chip on
   * `bg-caution`, the check glyph on `bg-positive`, tier bands 3–4 — so
   * inverting it would paint white on pastel inside the very window it is
   * meant to make legible. The LAW's `--n-1 → white` is *primary* text, and
   * that arrives by inheritance from the wrapper's own `color`.
   */
  it('…and `text-ink` is deliberately NOT one of them', () => {
    const css = read(GLOBALS)
    expect(css).not.toContain('.fs-dark .text-ink')
    expect(css).not.toContain('.fs-dark .text-n-1')
  })

  it('it is a scoped inversion, not a theme: no `dark:` variant anywhere near it', () => {
    // CLAUDE.md → Redesign: "Single theme… never generate dual-theme tokens."
    expect(code(WINDOW)).not.toMatch(/\bdark:/)
    expect(read(GLOBALS)).not.toMatch(/\bdark:[a-z-]/)
    // And it reaches exactly one component — nothing else in the app opts in.
    expect(tsxTree().filter((file) => code(file).includes('fs-dark'))).toEqual([WINDOW])
  })

  /**
   * The LV.7 failure, restated as a pin: a new surface that quietly reimplements
   * a solved behaviour. The window renders the shared row parts; it does not
   * carry dark copies of them.
   */
  it('the shared row parts are imported, not forked', () => {
    const source = code(WINDOW)
    expect(source).toContain("from './list-row-parts'")
    for (const part of ['DraftedCheckbox', 'DropGap', 'EmptyListState', 'PlayerName']) {
      expect(source, part).toContain(part)
      // No local re-declaration of any of them.
      expect(source, part).not.toMatch(new RegExp(`function ${part}\\(`))
    }
    // The badge is the players one, not a window-sized reprint.
    expect(source).toContain("from '@/components/players/position-badge'")
    // And the parts themselves stay light — the wrapper is what inverts them.
    expect(code(ROW_PARTS)).not.toContain('fs-dark')
  })

  /**
   * The one per-instance class the inversion needs, and the LAW names its value:
   * *"14px drafted checkbox with a `rgba(255,255,255,.75)` stroke"*. Everything
   * else about that checkbox — its size, its `bg-positive` fill, its check —
   * comes through unchanged.
   *
   * **"Only" is now asserted rather than asserted-about** (**R240**'s sibling,
   * **R239**): this used to check that `border-white/75` exists and that the
   * checkbox is still 14px, neither of which says anything about the *other*
   * children. It now reads the `className` every shared child is handed and
   * requires all of them to be colour-free — which is the claim in the title,
   * and the LAW's mechanism ("children invert without restyling") stated as a
   * test. The list of children is **derived from the import**, so a fifth row
   * part brought in later is covered without anyone remembering to add it.
   */
  it('the checkbox’s 75% stroke is the only per-instance dark class', () => {
    const rowParts = code(WINDOW).match(/import \{([^}]*)\} from '\.\/list-row-parts'/)
    if (!rowParts) {
      throw new Error(`LV.16: ${WINDOW} no longer imports from './list-row-parts' — this pin is blind.`)
    }
    const children = [
      ...rowParts[1]
        .split(',')
        .map((part) => part.trim())
        // Components only — **PascalCase**, which is this repo's convention
        // (CLAUDE.md → Naming). LV.17's `listReadIsGone` comes through the same
        // import and is a predicate, not a child, and its fix round added
        // `LIST_UNAVAILABLE`, a string constant; `childClassNames` would
        // (correctly) throw that neither is ever rendered as an element.
        .filter((part) => /^[A-Z][a-z]/.test(part)),
      'ListCoverTile',
      'PositionBadge',
    ]
    expect(children).toContain('DraftedCheckbox')

    // The one, exactly — every place it is rendered, not just the first.
    expect(childClassNames(WINDOW, 'DraftedCheckbox')).toEqual(['border-white/75'])

    for (const child of children.filter((name) => name !== 'DraftedCheckbox')) {
      for (const className of childClassNames(WINDOW, child)) {
        if (className === null) continue
        // A type/layout class is fine — `PlayerName` gets the LAW's Regular
        // weight this way. A *colour* would be a second per-instance dark class.
        expect(paletteUtilities(className), `<${child} className="${className}">`).toEqual([])
        expect(className, `<${child} …>`).not.toMatch(/\b(?:text|bg|border)-\[#/)
      }
    }

    // The 14px box is the design's, at 1:1, and it is still the shared one.
    expect(code(ROW_PARTS)).toContain("'inline-flex h-[14px] w-[14px]")
  })
})

/**
 * **R238 — the redirect list cannot be maintained by hand, so it is audited.**
 *
 * `globals.css` enumerates five (now six) palette utilities that `.fs-dark`
 * points at dark values. Nothing failed when a component rendered inside the
 * wrapper used a *sixth*, and one such case was already live in the tree at
 * LV.16: `list-thumbnail.tsx`:208 paints an empty list's fourth quadrant
 * `bg-n-4 text-n-3`, reached through `ListCoverTile` in the window header, and
 * `bg-n-4` was not redirected — `#b3b9c0` on `#e7e8e9`, measured at **1.6:1**
 * inside the window. LV.17 owns "empty / error inside a window" and "a pop-out
 * of a list you then delete", so the next task walks straight into it.
 *
 * So this walks the components that actually render inside the wrapper and
 * requires every `text-*` / `bg-*` / `border-*` palette class to be **either**
 * redirected in the token layer **or** allowlisted here *with a reason* — the
 * shape `src/components/ui/elevation-rule.test.ts` already uses for elevation.
 * Adding a row to {@link LEGIBLE_ON_DARK} is a design decision, not a way to
 * silence the test: the question to answer is "does this colour still read on
 * `#161616`?".
 */
const INSIDE_THE_WRAPPER: { file: string; declaration: string; why: string }[] = [
  { file: WINDOW, declaration: 'ListWindow', why: 'the frame, the wrapper, the header and the footer' },
  { file: WINDOW, declaration: 'WindowChromeButton', why: 'gear / dots / collapse / close' },
  { file: WINDOW, declaration: 'ListWindowRows', why: 'caption row, band headings, the three read states' },
  { file: WINDOW, declaration: 'ListWindowRow', why: 'the 29px row' },
  { file: ROW_PARTS, declaration: 'PlayerName', why: 'the row’s name' },
  { file: ROW_PARTS, declaration: 'DraftedCheckbox', why: 'the row’s 14px tick' },
  { file: ROW_PARTS, declaration: 'DropGap', why: 'the open gap, drawn while dragging' },
  { file: ROW_PARTS, declaration: 'EmptyListState', why: 'an empty list inside a window' },
  { file: COVER_TILE, declaration: 'ListCoverTile', why: 'the header cover' },
  { file: THUMBNAIL, declaration: 'ListThumbnail', why: 'what ListCoverTile renders' },
  { file: THUMBNAIL, declaration: 'POS_TINTS', why: 'the label quadrant’s fill, applied by ListThumbnail' },
  // Migration 188 (Chris, 2026-10-15): a chosen cover colour replaces the
  // position tint on that same quadrant, so its six fills paint in here too.
  { file: THUMBNAIL, declaration: 'COVER_COLOR_TINTS', why: 'the chosen cover colour’s fill, applied by ListThumbnail' },
  { file: THUMBNAIL, declaration: 'PlayerQuadrant', why: 'the cover’s three headshot cells' },
  { file: BADGE, declaration: 'PositionBadge', why: 'the row’s position badge' },
  { file: BADGE, declaration: 'STYLES', why: 'that badge’s per-position fill' },
  { file: AVATAR, declaration: 'Avatar', why: 'PlayerQuadrant’s frame' },
  { file: AVATAR, declaration: 'AvatarFallback', why: 'initials behind a missing headshot' },
  // **R243** — two components that do render inside the wrapper and were left
  // out of the set at LV.16. Neither is a live defect (both carry layout and
  // `object-fit` classes only, so they pass on the first run), and that is the
  // point: *the enumeration that exists to replace memory was itself being
  // maintained by memory*, and the prose below claimed two exclusions while
  // four things were excluded — two of them silently.
  { file: PLAYER_IMAGE, declaration: 'PlayerAvatarImage', why: 'the headshot PlayerQuadrant renders' },
  { file: AVATAR, declaration: 'AvatarImage', why: 'what PlayerAvatarImage is' },
  // LV.17 — the two read states shared with the Side by side column. These are
  // the reason `text-negative-strong` is now redirected in the token layer.
  { file: ROW_PARTS, declaration: 'ListReadFailure', why: 'a failed or deleted list inside a window' },
  { file: ROW_PARTS, declaration: 'ListRowsSkeleton', why: 'rows that have not arrived yet' },
]

/**
 * Palette utilities that are **not** redirected and must not be — each with the
 * reason it still reads on `#161616`.
 */
const LEGIBLE_ON_DARK: Record<string, string> = {
  // Deliberate white-on-dark, stated at each site.
  'text-white': 'already white — the wrapper’s own inherited colour',
  'border-white': 'the LAW’s `rgba(255,255,255,.75)` checkbox stroke, and the cover’s hairline',
  'hover:bg-white': 'the LAW’s 9% hover wash, written as an alpha on white',
  // The LAW's one sanctioned literal, and the fill it sits on.
  'bg-brand': 'the Share button’s lime fill; the LAW pins its ink as a literal #000',
  'hover:bg-brand': 'the same fill, held on hover',
  // Identity and semantic colours, which are saturated fills with their own ink.
  'bg-pos-qb': 'position identity — a saturated fill with white text, legible on any surface',
  'bg-pos-rb': 'position identity — a saturated fill with white text, legible on any surface',
  'bg-pos-wr': 'position identity — a saturated fill with white text, legible on any surface',
  'bg-pos-te': 'position identity — a saturated fill with white text, legible on any surface',
  'bg-pos-k': 'position identity — a saturated fill with white text, legible on any surface',
  'bg-pos-def': 'position identity — a saturated fill with white text, legible on any surface',
  'bg-pos-flex': 'position identity — a saturated fill with white text, legible on any surface',
  'bg-positive': 'the ticked checkbox’s fill, with `text-ink` on top of it — a light fill either way',
  'bg-accent':
    'a chosen “blue” cover colour (migration 188) — a saturated fill with white text, legible on any surface, like the position fills',
  'bg-transparent': 'no colour at all',
  // Near-black, and deliberately so — ruled by Chris 2026-08-11 for the cover's
  // `AP`/`TM` label ("if it's all players, it'll be the black"), which carries
  // `text-white`. The same class is the tile's backdrop, visible only as the 1px
  // `gap-px` gutter between quadrants: on `#161616` that gutter reads as a seam
  // rather than a rule, and what separates the quadrants is their own fills plus
  // the tile's outer `border-ink`, which *is* redirected.
  'bg-ink':
    'the window frame’s own dark surface (v7 restyle), and the cover tile’s backdrop and AP/TM label fill — black under white text, by ruling',
  // The accent chip the open gap is: a light fill with dark ink, which is a
  // deliberate highlight against the window rather than a thing to invert.
  'bg-accent-soft': 'the open gap’s pale fill, read against `text-accent-strong` on top of it',
  'border-accent': 'that gap’s dashed outline — the accent is the point of it',
  'text-accent-strong': 'the dragged name inside that pale gap',
  // The one the token layer deliberately does NOT invert (see globals.css).
  'text-ink': 'deliberately not inverted — in this app it means "ink on a light fill" (globals.css)',
}

describe('LV.16 — every palette class inside the wrapper is redirected or allowlisted (R238)', () => {
  it('finds the components it claims to walk', () => {
    // The audit is only as good as its set; an empty or shrinking one is the
    // failure mode this catches. 16 at LV.16, 20 after R243 + LV.17's two.
    expect(INSIDE_THE_WRAPPER.length).toBeGreaterThanOrEqual(20)
    for (const { file, declaration } of INSIDE_THE_WRAPPER) {
      expect(declarationSource(file, declaration).length, `${file}#${declaration}`).toBeGreaterThan(0)
    }
  })

  for (const { file, declaration, why } of INSIDE_THE_WRAPPER) {
    it(`${declaration} (${why})`, () => {
      const unhandled = paletteUtilities(declarationSource(file, declaration)).filter(
        (utility) => !isRedirected(utility) && !(utility in LEGIBLE_ON_DARK),
      )
      expect(
        unhandled,
        `${file} → ${declaration} paints ${unhandled.join(', ')} inside the dark wrapper, and ` +
          'nothing says what happens to it. Either add a `.fs-dark` redirect in globals.css, or ' +
          'add it to LEGIBLE_ON_DARK with the reason it still reads on #161616.',
      ).toEqual([])
    })
  }

  /**
   * The things rendered inside the wrapper that are **not** in the set, with the
   * reason each is excluded *checked* rather than asserted in prose.
   *
   * **This block used to say "two" and exclude four** (**R243**):
   * `PlayerAvatarImage` and `AvatarImage` were left out with no reason recorded
   * anywhere, which is the same "maintained by memory" failure the audit exists
   * to end. Both are now in {@link INSIDE_THE_WRAPPER}, so the count here is
   * honest again: `ui/icon.tsx` and `ui/button.tsx`, and only those.
   */
  it('the exclusions hold: Icon carries no colour, and the one Button pins its own', () => {
    // `ui/icon.tsx` draws in `currentColor`, so it inherits and cannot be wrong.
    expect(paletteUtilities(read(ICON))).toEqual([])
    // `ui/button.tsx` renders here in exactly one configuration, and the call
    // site overrides both halves of it — pinned by the footer's own test above.
    expect(code(WINDOW).match(/<Button\b/g)).toHaveLength(1)
    expect(classNameContaining(WINDOW, 'bg-brand')).toContain('text-[#000]')
  })

  it('the empty cover quadrant is legible — the case that was already broken', () => {
    // `bg-n-4 text-n-3` on the fourth quadrant of an empty list's cover, which
    // the window header renders through `ListCoverTile`.
    expect(declarationSource(THUMBNAIL, 'ListThumbnail')).toContain('bg-n-4 text-n-3')
    expect(isRedirected('bg-n-4')).toBe(true)
    expect(isRedirected('text-n-3')).toBe(true)
    // …and it resolves to the hairline, not to a second literal.
    expect(read(GLOBALS)).toContain('.fs-dark .bg-n-4 {\n  background-color: var(--fs-dark-hairline);\n}')
  })
})

/**
 * > "…and keep the Stats modal it opens *outside* that wrapper, since it belongs
 * > to the light page."
 *
 * The prototype puts it there literally — `StatsModal` is the sibling after the
 * `fs-dark` div closes (`ListsCommon.jsx`:675) — and so does this file.
 */
describe('LV.16 — the Stats picker belongs to the light page, so it lives outside the wrapper', () => {
  it('it is a sibling of the wrapper, not a descendant', () => {
    // Depth, not order: "appears later in the file" would still hold if the
    // picker were moved inside the wrapper's last child. See `indentOf`.
    expect(indentOf(WINDOW, '<Popover open={statsOpen}')).toBe(
      indentOf(WINDOW, '<div className="fs-dark'),
    )
    // …and the wrapper really does have children deeper than itself, so the
    // equality above is a claim about structure rather than a flat file.
    expect(indentOf(WINDOW, 'onPointerDown={onHeaderPointerDown}')).toBeGreaterThan(
      indentOf(WINDOW, '<div className="fs-dark'),
    )
  })

  it('it is the toolbar’s own catalog, not a second picker (D11)', () => {
    expect(code(WINDOW)).toContain("import { StatsCatalog } from './list-toolbar'")
    expect(code(WINDOW)).toContain('<StatsCatalog')
    // Exported for exactly this, and still used by the toolbar's own popover.
    expect(code(TOOLBAR)).toContain('export function StatsCatalog')
    expect(code(TOOLBAR)).toContain('<StatsCatalog cols={cols} onToggleCol={onToggleCol} />')
  })
})

/**
 * **F-LV15.1 and F-LV15.2, discharged.** LV.15 shipped a marked scaffold body
 * and a header two controls short, filed both as obligations on this task rather
 * than leaving them implicit, and the plan's LV.16 row names them (R230).
 */
describe('LV.16 — the scaffold is gone and the header is complete (F-LV15.1, F-LV15.2)', () => {
  it('`ListWindowBodyPending` exists nowhere in the tree', () => {
    // Deleted outright, as LV.13 deleted LV.12's `ComparisonPending` — not
    // renamed, not left unreferenced. Read stripped, so the window's own header
    // can go on *naming* the hand-off it discharged: this forbids the component,
    // not the word.
    expect(tsxTree().filter((file) => code(file).includes('ListWindowBodyPending'))).toEqual([])
    // …and the branch it occupied renders the real thing, so a rename could not
    // satisfy the line above while leaving a scaffold in place.
    expect(code(WINDOW)).toContain('<ListWindowRows')
    expect(code(WINDOW)).not.toContain('Pending')
  })

  it('the header carries cover, name, gear, dots, collapse, close — in that order', () => {
    const source = code(WINDOW)
    /**
     * **Throws on ambiguous as well as on missing** — the R240/R245/R255
     * standard, applied here because Ruling 2's fix round is exactly the kind of
     * edit that duplicates a marker: it moved the `dots` menu into its own
     * component and gave the phone a second cluster. A bare `indexOf` would
     * order whichever came first and say nothing when a second appeared.
     */
    const at = (needle: string) => {
      const hits = [...source.matchAll(new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))]
      if (hits.length !== 1) {
        throw new Error(
          `LV.16: \`${needle}\` appears ${hits.length} times in ${WINDOW} — the header order pin ` +
            'would be asserting about whichever came first.',
        )
      }
      return hits[0].index as number
    }
    expect(at('<ListCoverTile')).toBeLessThan(at('name="gear"'))
    // The `dots` slot is `<WindowMenu>`, whose own declaration sits *below*
    // `ListWindow` in the file — so the marker is the element in the cluster,
    // and what it renders is asserted separately rather than by file position.
    expect(at('name="gear"')).toBeLessThan(at('<WindowMenu'))
    expect(at('<WindowMenu')).toBeLessThan(at("label={minimized ? 'Expand' : 'Collapse'}"))
    expect(at("label={minimized ? 'Expand' : 'Collapse'}")).toBeLessThan(at('label="Close"'))
    expect(declarationSource(WINDOW, 'WindowMenu')).toContain('name="dots"')
  })

  /**
   * Neither is decorative. R220's rule — a control that does nothing is worse
   * than one not yet there — is why LV.15 left them out, so what discharges the
   * hand-off is the wiring, not the glyph.
   */
  it('the gear opens the picker and the dots menu regroups THIS list', () => {
    const source = code(WINDOW)
    expect(source).toContain('onClick={() => setStatsOpen(true)}')
    expect(source).toContain('open={statsOpen}')
    // A compose, not a build: the same five options and the same per-list
    // `setOrg` a Side by side column's menu uses (plan §6's LV.16 row).
    // The two questions that carries — *which module* and *is it actually used*
    // — asked separately, rather than by pinning the multi-line import block
    // Prettier owns (**R241**; the same call :534 already makes one describe up).
    expect(source).toContain("from './list-buckets'")
    expect(source).toContain('orgOptionsFor(numbered).map((option)')
    expect(source).toContain('setOrg(listId, option.id)')
    // Keyed by list id — a window and a column showing the same list agree,
    // and neither moves the other's grouping.
    expect(source).toContain('useListDisplay(listId)')
  })
})

/** The LAW's row, number by number. */
describe('LV.16 — the rows are the LAW’s, converted ×0.8', () => {
  it('36px → 29, over a 22px sticky caption row', () => {
    expect(classNameContaining(WINDOW, 'h-[29px]')).toContain('border-b border-n-4')
    expect(classNameContaining(WINDOW, 'h-[22px]')).toContain('sticky top-0')
  })

  it('the name is Regular — heavier reads as a heading on ink', () => {
    const name = classNameContaining(WINDOW, 'font-normal')
    expect(name).toContain('text-[10.5px]')
    expect(name).not.toContain('font-semibold')
    expect(name).not.toContain('font-bold')
  })

  it('hover is the 9% wash, and a drafted row dims to 45% over a 5% one', () => {
    expect(classStringsContaining(WINDOW, 'hover:bg-white/[0.09]')).not.toHaveLength(0)
    const draftedRow = classNameContaining(WINDOW, 'bg-white/[0.05]')
    expect(draftedRow).toContain('opacity-45')
  })

  it('no team code: the LAW’s row for THIS surface is checkbox, #N, name, badge, stats', () => {
    // `PlayerMeta` is the column's row (badge **+ team**); the pop-out's is the
    // badge alone, in both the README and the prototype. A 264px window spends
    // the width on a stat column instead.
    expect(code(WINDOW)).not.toContain('PlayerMeta')
    expect(code(WINDOW)).toContain('<PositionBadge')
  })

  it('#N only on a numbered list, and the # caption goes with it (one rule, 2026-10-16)', () => {
    const source = code(WINDOW)
    expect(source).toContain('const numbered = isNumbered(list?.ranking_mode)')
    expect(source).toContain('ranks={numbered ? ranks : null}')
    // A plain or tier-only list draws no number cell, so no caption over it.
    expect(declarationSource(WINDOW, 'ListWindowRows')).toContain(
      '{ranks !== null && <span className="w-[21px] shrink-0">#</span>}',
    )
    expect(declarationSource(WINDOW, 'ListWindowRow')).toContain('{rank !== null && <span')
  })
})

/**
 * > "Rows are drag-reorderable with the same gap model."
 *
 * The *gesture* is `use-list-drag.tsx` (LV.4, D5) and what a drop **writes** is
 * `use-list-drop.ts` — which is `list-detail-panel.tsx`'s own commit, moved at
 * LV.16 rather than copied, so the two surfaces cannot drift on the two rules it
 * carries (a refused drop says so; the two writes are sequenced, not raced).
 */
describe('LV.16 — drag-reorder is the shared model, and so is the commit', () => {
  it('the window drives the shared drag hook and the shared gap', () => {
    const source = code(WINDOW)
    expect(source).toContain("from './use-list-drag'")
    expect(source).toContain('useListDrag({')
    expect(source).toContain('<ListDragContext')
    expect(source).toContain('useDragHandle(entry.id')
    expect(source).toContain('<DropGap')
    expect(source).toContain('data-drop-row=')
    expect(source).toContain('data-drag-id=')
    // The model the LAW rules out in its first sentence ("rows never highlight
    // themselves"), and which `use-list-drag.tsx`'s header explains it does not
    // use.
    expect(source).not.toContain('@dnd-kit/sortable')
  })

  it('one commit, two surfaces — and the panel no longer has its own', () => {
    for (const file of [WINDOW, PANEL]) {
      expect(code(file), file).toContain('useListDropCommit({')
    }
    // The moved rules, in one place: the refusal toast and the sequencing.
    const commit = code(DROP_COMMIT)
    expect(commit).toContain('bucketDrop(')
    expect(commit).toContain('planDrop({')
    expect(commit).toContain('That section cannot be assigned')
    expect(commit).toContain('onSuccess: () => {')
    // Not two copies of it.
    expect(code(PANEL)).not.toContain('planDrop({')
    expect(code(WINDOW)).not.toContain('planDrop({')
  })

  it('reordering is offered only where the array IS the order, and only to the owner', () => {
    const source = code(WINDOW)
    // `canReorder` is the shared answer — cost and budget bands are computed
    // from the auction value, so a drag there would snap back. LV.17 added a
    // third conjunct (`!gone`), so the pin is that all of them are still `&&`-ed
    // into one expression rather than that the string is byte-identical.
    const canDrag = source.match(/const canDrag = ([^\n]*)\n/)
    if (!canDrag) {
      throw new Error(`LV.16: no \`const canDrag\` in ${WINDOW} — this pin is guarding nothing.`)
    }
    expect(canDrag[1]).toContain('canEdit')
    expect(canDrag[1]).toContain('canReorder(org)')
    expect(canDrag[1]).not.toContain('||')
    expect(source).toContain('is_owner')
  })
})

/**
 * > "**Resize:** … Widening reveals more stat columns."
 *
 * The mechanism is the prototype's: the rows keep a minimum width and the body
 * scrolls, so a wider window simply shows more of them. Nothing recomputes which
 * stats exist at which width — which is why a stat cannot silently disappear at
 * a size nobody tested.
 */
describe('LV.16 — widening the window reveals more stat columns', () => {
  it('rows carry `190 + cols × 68` at ×0.8, and the body scrolls to it', () => {
    const source = code(WINDOW)
    expect(source).toContain('return 152 + statCount * 54')
    expect(source).toContain('style={{ minWidth }}')
    expect(classStringsContaining(WINDOW, 'overflow-auto')).not.toHaveLength(0)
  })

  it('every chosen stat is rendered — the three-stat cut is card view’s', () => {
    const source = code(WINDOW)
    expect(source).toContain('resolveStats(display.cols)')
    // `colsForView` is what truncates to three, and it belongs to the card view.
    expect(source).not.toContain('colsForView')
    expect(source).toContain('formatStat(stat, entry)')
  })
})

/**
 * > "Footer: views / comments, and a **brand-lime Share button with literal
 * > `#000` text** — inside the dark wrapper `--n-1` resolves to white, so a
 * > token-based ink color would render white-on-lime."
 *
 * This is the LAW's one sanctioned literal on this surface, and the pin says so
 * rather than treating `#000` as an ordinary hex to be tidied into a token
 * later.
 */
describe('LV.16 — the footer, and the one literal the LAW asks for', () => {
  it('Share is lime with literal ink, and takes its ink from no token', () => {
    const share = classNameContaining(WINDOW, 'bg-brand')
    expect(share).toContain('text-[#000]')
    // The two tokens that would render white here, and the one that would look
    // right today and silently follow a palette change tomorrow.
    for (const token of ['text-ink', 'text-n-1', 'text-white', 'text-brand-foreground']) {
      expect(share, token).not.toContain(token)
    }
    // `variant="lime"` fills brand-*strong*; the lime is put back exactly as
    // `list-detail-hero.tsx` does it.
    expect(share).toContain('bg-brand')
  })

  it('views and comments read out, and an unknown count is not zero', () => {
    const source = code(WINDOW)
    expect(source).toContain('formatCount(list?.view_count)')
    expect(source).toContain('comments.data ? formatCount(comments.data.pagination.total)')
    // `0` over a request that has not answered is the false-empty CLAUDE.md
    // names outright.
    expect(source).toContain("'—'")
  })

  /**
   * **R237 — "Link copied" for a link that 404s.**
   *
   * The owner is read from the React Query cache, which a pop-out is built to
   * outlive: `query-provider.tsx` sets `staleTime` only, so the collections
   * query keeps the **5-minute default `gcTime`** and is evicted once the user
   * leaves `/app/lists`. Falling through to the viewer's own handle then gave a
   * **saved** list a non-null and wrong owner, the refusal never fired, and the
   * public page — which matches on `owner_id` *and* `slug` — 404'd.
   */
  it('the viewer is the fallback only for the viewer’s own lists', () => {
    const source = code(WINDOW)
    expect(source).toContain('cached?.owner?.username ?? (list?.is_owner ? viewerName : null)')
    // The refusal it makes reachable, and the one it already had.
    expect(source).toContain('if (!list || !username)')
    expect(source).toContain('Could not build the share link')
    // A bare `?? viewerName` is the defect; a literal `'you'` is the two shipped
    // surfaces' version of it (F-LV16.1), and neither belongs here.
    expect(source).not.toMatch(/\?\?\s*viewerName\b/)
    expect(source).not.toContain("'you'")
  })
})

/**
 * **R235 / R236 — one gesture, one surface.**
 *
 * `use-list-drag.tsx` read the live DOM through `document`, which was correct
 * while exactly one surface used it. LV.16 made the pop-out the second, and it
 * floats *over* the first: both write `data-drop-row="all:0"…` and both write
 * the same `data-drag-id`s when the same list is open twice. The consequences
 * were reproduced live before the fix — a drop released over the other surface
 * reordered the dragged list to the *foreign* surface's index and persisted it
 * (**R235**), and a drag inside a 29px window row opened a **48px** gap because
 * the global first match was the panel's row (**R236**).
 *
 * These pin the shape of the answer: the hook owns the root, the context
 * component attaches it, and neither DOM read reaches `document` for an element.
 */
describe('LV.16 fix round — every DOM read is scoped to the drag surface (R235/R236)', () => {
  it('the hook owns a root ref and hands it out', () => {
    const source = code(DRAG)
    expect(source).toContain('const rootRef = React.useRef<HTMLDivElement | null>(null)')
    expect(source).toContain('rootRef: React.MutableRefObject<HTMLDivElement | null>')
    // Returned on the api, so the context component can attach it.
    expect(source).toMatch(/\n {4}rootRef,\n/)
  })

  it('the hit test refuses a point outside its own surface, before resolving anything', () => {
    const body = declarationSource(DRAG, 'hitTest')
    // The live-DOM decision is unchanged — this is about what happens next.
    expect(body).toContain('document.elementFromPoint(x, y)')

    const guard = body.indexOf('!root.contains(at)')
    const firstResolve = body.indexOf('closest(')
    expect(guard).toBeGreaterThan(-1)
    expect(firstResolve).toBeGreaterThan(-1)
    // Order, not presence: a containment check placed after the `closest()`
    // chain would still read as a fix in a diff while the gap/row/bucket
    // branches went on answering for the other surface.
    expect(guard).toBeLessThan(firstResolve)
    // …and a null root is no target, rather than a silent fall back to the page.
    expect(body).toContain('if (!root) return null')
  })

  it('the dragged row is measured within the surface, never by a global first match', () => {
    const source = code(DRAG)
    expect(source).toContain('rootRef.current?.querySelector<HTMLElement>(')
    // The R236 defect in one string. `document.querySelectorAll` is not used
    // here either, so this covers the whole family.
    expect(source).not.toContain('document.querySelector')
  })

  it('the context component renders the root, so a consumer cannot forget it', () => {
    const source = code(DRAG)
    expect(source).toContain('ref={drag.rootRef}')
    // Exactly once, and inside `ListDragContext` — a second attachment would be
    // two roots racing for one ref, and the last one to mount would win.
    expect(source.match(/ref=\{drag\.rootRef\}/g)).toHaveLength(1)
    expect(declarationSource(DRAG, 'ListDragContext')).toContain('ref={drag.rootRef}')
  })

  it('both surfaces drive it, and neither wraps its own box around the drop targets', () => {
    // The panel — the merged, shipped surface this hook already served — and the
    // window. Each hands its former wrapper's classes to the context component,
    // so the rendered DOM is unchanged and the root is the element that was
    // always there.
    for (const file of [BODY, WINDOW]) {
      const source = code(file)
      expect(source, file).toContain('<ListDragContext drag={drag} className="')
      expect(source.match(/<ListDragContext\b/g), file).toHaveLength(1)
      // The old shape: a `<div>` immediately inside the context, which the ref
      // would not be on.
      expect(source, file).not.toMatch(/<ListDragContext[^>]*>\s*\n\s*<div/)
    }
  })
})

// =============================================================================
// LV.17 — wiring, states, and the phone answer
// =============================================================================

/**
 * > Right side, in order: **Share** → **options** (`dots`) → **expand** (List
 * > mode only) → **pop out** (`arrow-up-right`) → **close**.
 *
 * LV.15 shipped that slot **disabled behind a tooltip** saying pop-outs were a
 * later task — the one live-but-false affordance it allowed itself, and only
 * because the tooltip said so. This is the task that makes it real, so the pin
 * is both halves: the control opens a window, and nothing anywhere still claims
 * it does not.
 */
describe('LV.17 — `pop out` is wired, in the design LAW’s cluster position', () => {
  it('the hero’s pop-out button calls a handler and is not disabled', () => {
    const source = code(HERO)
    const button = source.match(/<Button[^>]*onClick=\{onPopOut\}[\s\S]*?<\/Button>/)
    if (!button) {
      throw new Error(`LV.17: no \`onClick={onPopOut}\` button in ${HERO} — nothing opens a window.`)
    }
    expect(button[0]).toContain('arrow-up-right')
    expect(button[0]).not.toContain('disabled')
    // The scaffold tooltip and its claim are gone outright, not decorated —
    // LV.13 → `ComparisonPending`, LV.16 → `ListWindowBodyPending`.
    expect(source).not.toContain('not built yet')
    expect(source).not.toContain('a later task')
  })

  it('and it sits between expand and close, which is the LAW’s order', () => {
    const source = code(HERO)
    const at = (marker: string) => {
      const hits = [...source.matchAll(new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))]
      if (hits.length !== 1) {
        throw new Error(
          `LV.17: \`${marker}\` appears ${hits.length} times in ${HERO} — the order pin below ` +
            'would be asserting about whichever came first.',
        )
      }
      return hits[0].index as number
    }
    expect(at('onClick={onShare}')).toBeLessThan(at("<Icon name=\"dots\""))
    expect(at("<Icon name=\"dots\"")).toBeLessThan(at('onClick={onToggleExpanded}'))
    expect(at('onClick={onToggleExpanded}')).toBeLessThan(at('onClick={onPopOut}'))
    expect(at('onClick={onPopOut}')).toBeLessThan(at('onClick={onClose}'))
  })

  it('the panel wires it to the store, and the store is the only way in', () => {
    expect(code(PANEL)).toContain("import { useListWindowsStore } from '@/stores/list-windows-store'")
    expect(code(PANEL)).toContain('const popOut = useListWindowsStore((state) => state.open)')
    expect(code(PANEL)).toContain('onPopOut={() => popOut(list.id)}')

    // Both entry points call the same `open`. A second mechanism — a local
    // array, a context, a second store — is how two windows for one list appear.
    for (const file of [PANEL, COLUMNS]) {
      expect(code(file), file).toContain('useListWindowsStore((state) => state.open)')
    }
    // Four readers, and only four: the two entry points, the window itself, and
    // the host that paints them.
    expect(filesRendering('useListWindowsStore(').sort()).toEqual(
      [COLUMNS, HOST, PANEL, WINDOW].sort(),
    )
  })
})

/**
 * **The states inside a window** — the second half of LV.17's row.
 *
 * CLAUDE.md: *"prefer loud failure over a plausible-looking empty result, and
 * assert the reason for emptiness rather than inferring it."* There are four
 * reasons a pop-out has no rows, and they must not collapse into one another.
 */
describe('LV.17 — loading / empty / failed / unavailable, inside a window', () => {
  it('the branch order is the column’s, and it is the order the data forces', () => {
    const rows = declarationSource(WINDOW, 'ListWindowRows')
    const error = rows.indexOf('if (error)')
    const loading = rows.indexOf('if (!entries)')
    const empty = rows.indexOf('if (entries.length === 0)')
    expect(error).toBeGreaterThan(-1)
    // An errored read keeps its last good `data`, so rows-first paints stale
    // rows over a failure; a read in flight has no `entries`, so empty-first
    // paints "no players" over a request. Both are the CLAUDE.md defect.
    expect(error).toBeLessThan(loading)
    expect(loading).toBeLessThan(empty)
  })

  it('all three are the shared components, not a second vocabulary', () => {
    const rows = declarationSource(WINDOW, 'ListWindowRows')
    expect(rows).toContain('<ListReadFailure error={error} canEdit={canEdit} />')
    expect(rows).toContain('<ListRowsSkeleton rowHeight={29} />')
    expect(rows).toContain('<EmptyListState canEdit={canEdit} />')
    // …and the column renders the same two, so the two surfaces cannot drift.
    expect(code(COLUMNS)).toContain('<ListReadFailure error={detail.error} canEdit={canEdit} />')
    expect(code(COLUMNS)).toContain('<ListRowsSkeleton rowHeight={34} />')
    // The body no longer spells either one itself. (The *header* keeps its own
    // one-word `Loading…` / `Could not load` fallback for the title — that is a
    // label for the window, not a state for the rows.)
    expect(rows).not.toContain('could not be loaded')
    expect(rows).not.toContain('Loading…')
    expect(rows).not.toContain('animate-pulse')
  })

  /**
   * **A 404 is three situations, and only one of them is a deletion (R248).**
   *
   * `GET /api/lists/[id]` reads `.eq('id', id).is('deleted_at', null)` and 404s
   * on no row — which covers a soft-deleted list, an id that resolves to
   * nothing, **and a list that is alive and merely no longer visible to this
   * viewer**, since the SELECT policy is
   * `((is_private = false AND deleted_at IS NULL) OR auth.uid() = owner_id)` and
   * visibility is one click in the hero's options menu. LV.17 shipped *"This
   * list was deleted. / Its owner deleted it."* over all three, which is
   * CLAUDE.md's rule inverted: the reason **inferred** from a status the server
   * collapses. Probed in a rolled-back transaction — as `dev@`, the public
   * `LV12` fixture returned 1 row; after the owner set `is_private = true` the
   * identical query returned **0**, `deleted_at` still `NULL`.
   *
   * So the split survives (not-transient vs worth-retrying) and the *cause* does
   * not. These pin both halves, including the words that must not come back.
   */
  it('the unavailable state names no cause the client cannot know (R248)', () => {
    const parts = code(ROW_PARTS)
    const gone = declarationSource(ROW_PARTS, 'listReadIsGone')
    // Still the read's own status, and still only 404 — the split is about
    // *transience*, which is the one thing all three situations share.
    expect(gone).toContain('status')
    expect(gone).toContain('404')
    expect(parts).toContain('export function listReadIsGone')

    const failure = declarationSource(ROW_PARTS, 'ListReadFailure')
    // One neutral sentence, and it is the same constant Chris's toast uses, so
    // the two cannot drift into two spellings of one situation.
    expect(parts).toContain(`export const LIST_UNAVAILABLE = '${UNAVAILABLE}'`)
    expect(failure).toMatch(/gone \? LIST_UNAVAILABLE : 'This list could not be loaded\.'/)

    // **The one thing the owner branch may still say is a condition, not an
    // assertion**: Trash exists, *if* you deleted it. That is the only place
    // the word may appear at all…
    expect(failure).toContain('If you deleted it, you can restore it from Trash.')
    // …and this is the claim in the title, stated as itself: with the
    // conditional removed, no spelling of a cause survives anywhere in the
    // component. A future edit that reintroduces one fails here rather than
    // shipping a false sentence.
    const withoutTheCondition = failure.split('If you deleted it').join('')
    for (const claim of ['deleted', 'Deleted', 'removed', 'owner', 'Owner']) {
      expect(withoutTheCondition, claim).not.toContain(claim)
    }
  })

  /**
   * **R249 — the record said the state was unreachable; it was reachable one
   * retry later.** Reproduced against this repo's own `@tanstack/react-query`:
   * one successful read, then every read 404s, `retry: 1` → `status: 'error'`
   * after **3** `queryFn` calls; no-retry → after **2**; `data` retained in
   * both. The `fetchStatus: 'paused'` in the original evidence is React Query's
   * **offline** pause (`networkMode: 'online'`), which a resolved 404 does not
   * cause.
   *
   * **The change is kept on its true merits — a 404 surfaced one retry late,
   * and a shared hook was changed to make it immediate** — and narrowed to the
   * status that argument is about (**R252**): `< 500` also swallowed the 401 /
   * 403 / 400 this same route answers on `PATCH`/`DELETE` (`route.ts`:147, 176,
   * 302, 319) and the canonically-retryable 408 / 429.
   */
  it('a 404 is an answer, not a hiccup — and only a 404 (R249, R252)', () => {
    const source = code(LISTS_HOOK)
    const useList = declarationSource(LISTS_HOOK, 'useList')
    expect(useList).toContain('retry: (failureCount: number, error: Error) =>')
    expect(useList).toContain('if (status === 404) return false')
    // The predicate that was too wide, by the string that was in the file.
    expect(useList).not.toContain('status < 500')
    // …and everything else keeps the single retry the rest of the app gets.
    expect(useList).toContain('return failureCount < 1')
    // `status` is what `jsonOrThrow` puts on the error — the pin is blind if it goes.
    expect(source).toContain('error.status = res.status')
    // The house rule this narrows rather than contradicts: `use-draft-mode.ts`
    // refuses to retry a 4xx write, where 401/403 really are terminal.
    expect(code('src/hooks/use-draft-mode.ts')).toContain(
      "if (typeof status === 'number' && status < 500) return false",
    )
  })

  /**
   * **Ruling 1 — Chris, 2026-08-12: *"Close it, with a toast."*** (§3 Q5.)
   *
   * This reverses LV.17's persist-and-explain and lands on the prototype's own
   * `store.destroy` (`design/lists.js`:253) without its silence. The pin is both
   * halves — the window goes **and** the app says so — because either one alone
   * is a defect: a silent close is CLAUDE.md's "nothing happened" with the
   * evidence removed, and a toast without the close leaves the stale rows the
   * ruling exists to get rid of.
   */
  it('a pop-out of an unavailable list closes, and says so (Ruling 1)', () => {
    const source = code(WINDOW)
    expect(source).toContain('const gone = detail.isError && listReadIsGone(detail.error)')

    // An effect, not a render-phase call: closing is a store write. The guard is
    // `goneConfirmed` rather than `gone` since **R256** — the ruling is
    // unchanged, what changed is how much evidence has to exist before it runs.
    const effect = source.match(
      /React\.useEffect\(\(\) => \{\s*if \(!goneConfirmed\) return\n([\s\S]*?)\n {2}\}, \[/,
    )
    if (!effect) {
      throw new Error(
        `Ruling 1: no \`goneConfirmed\`-guarded effect in ${WINDOW} — the window either does not ` +
          'close, or closes on something other than a confirmed unreadable list.',
      )
    }
    expect(effect[1]).toContain('close(listId)')
    expect(effect[1]).toContain('toast({ title: LIST_UNAVAILABLE })')
    // The copy is imported, never retyped — that is what makes "matching the
    // toast exactly" structural rather than two files remembering.
    expect(source).toContain('LIST_UNAVAILABLE')
    expect(source).not.toContain("'This list is no longer available.'")
    // And the reversed decision is gone from the surface, not merely unused:
    // there is no *deleted* title, and no window-scoped spelling of the state.
    //
    // **This reads comment-stripped source, and that is the claim's scope**
    // (**R259**): it is about what the window *renders*, which is why the file
    // may go on explaining the word. It also means it can never police the
    // prose — LV.17's `ListWindowRows` header described this component as
    // separating *deleted* from *failed* for a whole review cycle, invisibly.
    expect(source).not.toContain('Deleted list')
    expect(source).not.toContain('deleted')
  })

  /**
   * **R256 — a transient 404 must not destroy a window.**
   *
   * `listReadIsGone` is `status === 404` and nothing else, and this route
   * answers 404 for *"you sent no valid session"* as readily as for *"the list
   * is gone"*: `GET /api/lists/[id]` has **no auth guard** and leans on RLS,
   * whose SELECT policy is
   * `((is_private = false AND deleted_at IS NULL) OR auth.uid() = owner_id)`.
   * Proven on the local stack — `curl` of the private fixture → **404**, the
   * same id with a session → **200** — and end to end, with `window.fetch`
   * 404ing exactly one GET: `{blipped: 1, windows: [], toastShown: true}`, while
   * the next real read returned 200 with `deleted_at: null`.
   *
   * That is the **R190/R195/R199** shape: the guard's input *correlated* with
   * the fact instead of *establishing* it. Chris ruled what a window does when
   * the list is gone; he did not rule that one 404 establishes it.
   */
  it('every way a window closes is enumerated — and none of them is one 404 (R256)', () => {
    const GUARDS: Record<string, string> = {
      'the header Close button': 'label="Close"',
      'Escape, on the top window': "if (e.key === 'Escape')",
      'an outside tap, on a phone': 'if (!mobile || !isTop) return',
      'the unavailable ruling, after a SECOND 404': 'if (!goneConfirmed) return',
    }
    const sites = closeCallSites()
    // A fifth way to close is a fifth thing that has to be argued for — this is
    // the pin that makes "the destructive paths are known" a fact rather than a
    // reading of the file.
    expect(sites, 'close(listId) call sites').toHaveLength(Object.keys(GUARDS).length)

    const reached = sites.map((segment) =>
      Object.entries(GUARDS)
        .filter(([, marker]) => segment.includes(marker))
        .map(([name]) => name),
    )
    // Exactly one guard reaches each site, and between them they use all four.
    for (const names of reached) expect(names, 'guards reaching one close site').toHaveLength(1)
    expect(reached.flat().sort()).toEqual(Object.keys(GUARDS).sort())

    // …and the shape the finding found, by the string that was in the file.
    expect(code(WINDOW)).not.toContain('if (!gone) return\n    close(listId)')
  })

  it('…and the confirmation is a second READ, with one recovery clearing it (R256)', () => {
    const source = code(WINDOW)
    // One writer of the flag the close waits on. A second — a timer, an
    // `onError`, a shortcut for "we already knew" — is a second policy.
    expect([...source.matchAll(/setGoneConfirmed\(/g)], 'setGoneConfirmed sites').toHaveLength(1)

    const corroboration = source.match(
      /React\.useEffect\(\(\) => \{\s*if \(!gone\) \{\n([\s\S]*?)\n {2}\}, \[gone, refetchDetail\]\)/,
    )
    if (!corroboration) {
      throw new Error(
        `R256: no \`gone\`-guarded corroborating effect in ${WINDOW} — either nothing asks a ` +
          'second time, or the close is back to running on the first 404.',
      )
    }
    // A recovery clears the latch, so the *next* 404 gets its own pair of reads
    // rather than inheriting this one's answer.
    expect(corroboration[1]).toContain('corroborating.current = false')
    // …and the latch is what stops the second read looping into a third.
    expect(corroboration[1]).toContain('if (corroborating.current) return')
    // The second read is a real read of the same query, and the flag is set only
    // when *it* is gone too — not when it merely fails.
    expect(corroboration[1]).toContain('void refetchDetail().then((second) => {')
    expect(corroboration[1]).toContain(
      'if (second.isError && listReadIsGone(second.error)) setGoneConfirmed(true)',
    )

    // **The non-destructive states stay on the single-404 predicate**, as the
    // finding directed: a footer suppressed or a drag refused for one round-trip
    // costs nothing, and un-suppressing them would paint stale rows over a real
    // failure — the branch order two pins above.
    expect(source).toContain('const gone = detail.isError && listReadIsGone(detail.error)')
    expect(source).toMatch(/const canDrag = [^\n]*!gone/)
    expect(source).toMatch(/\{!minimized && !gone && \(/)
    // And the column's own state is untouched by all of this — it never closes
    // anything, so one 404 is a state there and a fact nowhere.
    expect(code(COLUMNS)).not.toContain('close(')
  })

  /**
   * The one frame before the effect runs still paints, so it still has to be
   * right — and these three were LV.17's answers to "what does a window over a
   * dead list do". They are kept: the footer's Share would copy a link that
   * 404s and announce "Link copied" (**R220**'s shape), and a reorder PATCH
   * against a list nobody can read can only 404.
   */
  it('…and for the frame before it goes, the footer and the drag are already off', () => {
    const source = code(WINDOW)
    expect(source).toMatch(/\{!minimized && !gone && \(/)
    expect(source).toMatch(/const canDrag = [^\n]*!gone/)
    // The title it carries out is the name it always had — no gone-specific
    // wording anywhere on the way past.
    expect(source).toMatch(
      /const title = list\?\.title \?\? \(detail\.isError \? 'Could not load' : 'Loading…'\)/,
    )
  })

  /**
   * **The merged Side by side surface is not silently re-worded by this PR**
   * (R248, second half). LV.17 changed the column's sub-line from
   * `Could not load` to `Deleted` on a 404 — a shipped surface, re-worded in a
   * pop-out task, to a word the status does not support.
   */
  it('the column’s sub-line is back to the wording it shipped with (R248)', () => {
    const source = code(COLUMNS)
    expect(source).toMatch(/const subline = detail\.isError\s*\n?\s*\?\s*'Could not load'/)
    expect(source).not.toContain("'Deleted'")
    // The *body* is still the shared component, which is LV.17's D11 win and is
    // kept — with its copy corrected upstream, in one place.
    expect(source).toContain('<ListReadFailure error={detail.error} canEdit={canEdit} />')
    // The predicate it no longer needs is no longer imported.
    expect(source).not.toContain('listReadIsGone')
  })
})

/**
 * **Ruling 2 — Chris, 2026-08-12 (§3 Q6): a phone gets a real variant.**
 *
 * > *"On a mobile the pop out window is full width but only 60% of the screen
 * > height. the tool bar only shows Close and Options. All options go into the
 * > option menu."*
 *
 * That **overrules LV.17's "the phone gets the same window"**, which was a
 * Builder decision (F-LV15.3) taken because nothing was broken — not an
 * inheritance from D14, and now not the answer either. The describe it replaces
 * pinned the *absence* of a treatment; this one pins the treatment, plus the
 * three things Chris did not state and this round decided (bottom-anchored;
 * drag and resize off rather than dead; a pile with no cap).
 *
 * **Desktop is bit-identical**, and that is a claim under test rather than an
 * intention: every pin LV.15/LV.17 made about the floating window is below,
 * unchanged, because the mobile variant is a branch beside it and not a
 * re-tuning of it.
 */
describe('Ruling 2 — the mobile variant, and the desktop window it does not touch', () => {
  it('there is exactly ONE breakpoint, it is a number in the store, and no CSS variant', () => {
    const source = code(WINDOW)
    // The whole variant turns on one predicate, executed in
    // `list-windows-store.test.ts`. A `md:` sprinkled onto the frame would be a
    // second, silent breakpoint that no test could hold to the ruling.
    expect(source).toContain('isSmallViewport(viewportNow())')
    expect(source).toContain('const mobile = useIsSmallViewport()')
    expect(source).not.toMatch(/(sm|md|lg|xl):/)
    // …and the media query is built from the same constant, so the CSS boundary
    // and the predicate cannot drift by a pixel.
    expect(source).toContain('`(max-width: ${WINDOW_MOBILE_MAX_W - 1}px)`')
    // It survives a rotation: a subscription, not a one-shot read at mount.
    expect(source).toContain('React.useSyncExternalStore')
    expect(source).toContain("query.addEventListener('change', onChange)")
    expect(source).toContain("query.removeEventListener('change', onChange)")
  })

  it('full width, 60% of the height, resting on the bottom tab bar (Ruling 3)', () => {
    const frame = classStringsContaining(WINDOW, 'inset-x-0')
    expect(frame, 'the mobile frame classes').toHaveLength(1)
    // Full width…
    expect(frame[0]).toContain('w-full')
    // …and its bottom edge is the tab bar's top edge — *"the bottom should be
    // right at the top of the bottom bar"* (Chris, 2026-08-12). The offset is
    // the **bar's own** height step, read out of `bottom-tabs.tsx`, so this is a
    // comparison between two files and not two files remembering `64`.
    expect(frame[0]).toContain(`bottom-${bottomTabsHeightStep()}`)
    // The bar it rests on is the fixed one at the viewport floor, under the
    // sheet's layer — if it stopped being either, "resting on it" would mean
    // something else.
    const nav = code(BOTTOM_TABS).match(/<nav className="([^"]*)"/)![1]
    expect(nav).toContain('fixed')
    expect(nav).toContain('bottom-0')
    expect(nav).toContain('z-40')
    // …and it is present across the *whole* range that gets a sheet. `lg:hidden`
    // (1024) clears 768 with room; `sm:hidden` would leave a 640–767 band where
    // the sheet floats 64px above nothing.
    expect(bottomTabsHiddenFrom()).toBeGreaterThanOrEqual(WINDOW_MOBILE_MAX_W)
    // The floor anchor it replaces, by the string that was in the file. The
    // sheet used to cover the bar completely — measured at 375 × 812, nav
    // `[0, 748, 375, 64]` under a sheet `[0, 324.8, 375, 487.2]`, so a phone
    // could not navigate at all while a pop-out was open (**R258**).
    expect(frame[0]).not.toContain('bottom-0')
    // …and 60% of the height, built from the ruling's own ratio rather than
    // restated, so the two are one number. `dvh`, not `vh`: "the screen height"
    // on a phone is the visible viewport, and `vh` is the URL-bar-collapsed one.
    expect(code(WINDOW)).toContain(`h-[${WINDOW_MOBILE_HEIGHT_RATIO * 100}dvh]`)
    expect(code(WINDOW)).not.toContain(`h-[${WINDOW_MOBILE_HEIGHT_RATIO * 100}vh]`)
    // The stored box is not painted at all — which is also why nothing on a
    // phone can overwrite a geometry chosen on a desktop.
    expect(code(WINDOW)).toMatch(/mobile\s*\?\s*\{ zIndex \}/)
  })

  it('the toolbar is Options and Close, and everything else moved INTO the menu', () => {
    const source = code(WINDOW)
    // The two controls the header gives up, each behind the same one branch.
    expect(source).toMatch(/\{!mobile && \(\s*<WindowChromeButton label="Choose stats"/)
    expect(source).toMatch(/\{!mobile && \(\s*<WindowChromeButton\s*\n\s*label=\{minimized \? 'Expand' : 'Collapse'\}/)
    // Close is not conditional — it is the only way out of a window on a device
    // with no Escape key.
    expect(source).toMatch(/<WindowChromeButton label="Close" onClick=\{\(\) => close\(listId\)\}>/)

    // …and they are *moved*, not dropped: the menu carries both, and calls the
    // same two handlers the header buttons call.
    const menu = declarationSource(WINDOW, 'WindowMenu')
    expect(menu).toContain("label={mobile ? 'Options' : 'Grouping'}")
    expect(menu).toContain('Choose stats')
    expect(menu).toContain("{minimized ? 'Expand' : 'Collapse'}")
    expect(menu).toContain('onSelect={onChooseStats}')
    expect(menu).toContain('onSelect={onToggleMinimized}')
    // The grouping options are the middle of it either way — one menu, not two.
    expect(menu).toContain('orgOptionsFor(numbered).map((option)')
    expect(menu).toContain('setOrg(listId, option.id)')
    // Both extra items are behind `mobile`, which is what keeps the desktop
    // menu byte-for-byte the five options LV.16 shipped.
    expect(menu.match(/\{mobile && \(/g)).toHaveLength(2)
  })

  it('drag and resize are switched off on a phone, not left as dead gestures', () => {
    const source = code(WINDOW)
    // Gated at gesture *start*, which is the only place that matters: `dragRef`
    // / `sizeRef` are what unlock the two store writes in the pointer-up
    // handlers, and neither can be set without passing these.
    expect(handlerBody(WINDOW, 'onHeaderPointerDown')).toContain('if (mobile) return')
    expect(handlerBody(WINDOW, 'onGripPointerDown')).toContain('if (mobile) return')
    // The grip is not painted at all — a resize handle that cannot resize is
    // R220's live-but-false affordance, drawn in the corner.
    expect(source).toMatch(/\{!minimized && !mobile && \(\s*<span\s*\n\s*onPointerDown=\{onGripPointerDown\}/)
    // And the header drops its grab cursor with its `touch-none`, together.
    expect(source).toMatch(/!mobile && 'cursor-grab touch-none active:cursor-grabbing'/)
  })

  /**
   * **R257 — the claim was *"no geometry is written from a phone"*, and it was
   * false in six places, one of them the delivery plan's v6.0 changelog.**
   *
   * `Collapse` — the item Ruling 2 itself moved into the Options menu — writes
   * `min` into the persisted `geometry[listId]` record (`list-windows-store.ts`
   * :367–369, `partialize` at :399). Measured at 375 × 812: Options → Collapse
   * took `{x:397, y:270, w:406, h:436, min:false}` to `{…, min:true}` in
   * `fieldscout.list-windows`. The old pins asserted only the two pointer-down
   * gates, so nothing went red while the prose overstated the code.
   *
   * **The write is kept and the claim is narrowed**, and this is the half that
   * makes the narrowed claim guarded rather than merely reworded: the two
   * writers of position and size are *enumerated*, so a third — a snap-to-edge,
   * a rotation handler, a new commit path — fails here instead of quietly
   * becoming the first phone write of a desktop geometry. What `min` writes is
   * executed in `list-windows-store.test.ts`.
   */
  it('no POSITION or SIZE is written from a phone — and `min` is, deliberately (R257)', () => {
    const source = code(WINDOW)
    // Two writers, one each. This is the enumeration the old pins lacked.
    expect([...source.matchAll(/setPosition\(/g)], 'setPosition call sites').toHaveLength(1)
    expect([...source.matchAll(/setSize\(/g)], 'setSize call sites').toHaveLength(1)
    // Each is unlocked only by a ref…
    expect(handlerBody(WINDOW, 'onHeaderPointerUp')).toContain('if (dragRef.current) {')
    expect(handlerBody(WINDOW, 'onGripPointerUp')).toContain('if (sizeRef.current) {')
    // …that exactly one place sets…
    expect([...source.matchAll(/dragRef\.current = \{/g)], 'dragRef writers').toHaveLength(1)
    expect([...source.matchAll(/sizeRef\.current = \{/g)], 'sizeRef writers').toHaveLength(1)
    // …and that place is behind the mobile gate. Chain closed: on a phone,
    // neither store write is reachable.
    expect(handlerBody(WINDOW, 'onHeaderPointerDown')).toContain('if (mobile) return')
    expect(handlerBody(WINDOW, 'onGripPointerDown')).toContain('if (mobile) return')

    // The narrowed claim, stated as itself: `setMinimized` is the one geometry
    // writer with **no** mobile gate, and it is reachable from the phone's own
    // Options menu. That is deliberate — `min` is remembered for the same reason
    // position and size are — and it is why the sentence changed.
    expect(source).toContain('onToggleMinimized={() => setMinimized(listId, !minimized)}')
    expect(declarationSource(WINDOW, 'WindowMenu')).toContain('onSelect={onToggleMinimized}')
  })

  /**
   * **Ruling 3 — Chris, 2026-08-12: *"add tap outside to dismiss."***
   *
   * A phone has no Escape, and before this the header `Close` was the only way
   * out of a sheet covering 60% of the screen. The two constraints that come
   * with it are what these pin, because both are the kind of thing a later
   * "unify the two branches" tidy-up breaks without noticing.
   */
  it('a tap outside dismisses the top sheet — and ONLY on a phone (Ruling 3)', () => {
    const body = outsideTapEffect()
    // A pointer, not a click: the sheet should go on the way down, like every
    // other dismissal on a touch surface.
    expect(body).toContain("window.addEventListener('pointerdown', onPointerDown)")
    expect(body).toContain("window.removeEventListener('pointerdown', onPointerDown)")
    // Top only — `close(listId)`, never `closeAll`, so three sheets take three
    // taps exactly as three desktop windows take three presses.
    expect(body).toContain('close(listId)')
    expect(body).not.toContain('closeAll')
    // Outside means outside *this* frame, measured on the frame itself…
    expect(body).toContain('frameRef.current?.contains(target)')
    // …except that a Radix layer above owns the tap. The Options menu and the
    // Stats picker are portalled OUT of this frame, so containment alone reads a
    // tap on a menu item as a tap outside the window. This is the pointer
    // spelling of the `defaultPrevented` precedence Escape uses.
    expect(body).toContain("document.querySelector('[data-radix-popper-content-wrapper]')")
  })

  it('…and it never swallows the tap, so the tab bar stays usable (Ruling 3)', () => {
    const body = outsideTapEffect()
    // Moving the sheet off the tab bar is pointless if the dismissal handler
    // eats the tap that lands on it. Nothing here cancels anything: the tab
    // navigates *and* the sheet goes.
    expect(body).not.toContain('preventDefault')
    expect(body).not.toContain('stopPropagation')
  })

  it('…and a DESKTOP pop-out still survives a click beside it (Ruling 3)', () => {
    const source = code(WINDOW)
    // The asymmetry, pinned. A desktop pop-out is not modal — you open one
    // precisely to click around it, and it survives navigation. `outsideTapEffect`
    // throws unless `!mobile` is in the guard; this is the other half: there is
    // no *second* pointer listener anywhere in the file that could reach a
    // desktop window.
    const listeners = [...source.matchAll(/window\.addEventListener\('(\w+)'/g)].map((m) => m[1])
    expect(listeners.sort()).toEqual(['keydown', 'pointerdown'])
    const removed = [...source.matchAll(/window\.removeEventListener\('(\w+)'/g)].map((m) => m[1])
    expect(removed.sort()).toEqual(['keydown', 'pointerdown'])
    // Neither of the two is a `document`-level or capture-phase listener that
    // would side-step the guards above.
    expect(source).not.toContain('document.addEventListener')
  })

  /**
   * **Everything below this line is the desktop window, unchanged.** These are
   * LV.15's and LV.17's own pins, kept verbatim in claim: if the mobile branch
   * had been built by re-tuning the desktop one instead of beside it, they are
   * what would go red.
   */
  it('the window we place opens whole; the one you place stays grabbable', () => {
    const source = code(WINDOW)
    // The paint is capped at the viewport whatever the stored size says…
    expect(classNameContaining(WINDOW, 'max-w-[calc(100vw-16px)]')).toContain(
      'max-h-[calc(100vh-16px)]',
    )
    // …a dragged window keeps a grabbable strip on screen…
    expect(source).toContain('WINDOW_EDGE_KEEP_X')
    expect(source).toContain('WINDOW_EDGE_KEEP_Y')
    // …and the geometry we choose is fitted, in both position and size. The
    // arithmetic for that is executed in `list-windows-store.test.ts`.
    expect(code('src/stores/list-windows-store.ts')).toContain('const userSized =')
  })

  it('drag and resize are touch gestures, because they are pointer gestures', () => {
    const source = code(WINDOW)
    // No mouse-only path anywhere: `onMouseDown`/`onMouseMove` is what the
    // prototype uses. Above the breakpoint this is what makes a **tablet**
    // usable, which is now the touch device that gets the floating window.
    expect(source).not.toMatch(/onMouse(Down|Move|Up)/)
    for (const handler of ['onPointerDown', 'onPointerMove', 'onPointerUp']) {
      expect(source, handler).toContain(handler)
    }
    // `touch-none` on both grab surfaces, or the browser claims the gesture for
    // a scroll before the handler ever runs.
    expect(classNameContaining(WINDOW, 'active:cursor-grabbing')).toContain('touch-none')
    expect(classNameContaining(WINDOW, 'cursor-nwse-resize')).toContain('touch-none')
  })

  it('the resize grip starts from the painted corner, not from the stored size', () => {
    const body = handlerBody(WINDOW, 'onGripPointerDown')
    // The model and the paint disagree whenever `max-w` is doing work — which,
    // on a narrow desktop with remembered geometry, is always. Starting from
    // `box.w` snapped the window out to the model width on the first move.
    expect(body).toContain('frameRef.current?.getBoundingClientRect()')
    expect(body).toContain('origW: painted?.width ?? box.w')
    expect(body).toContain('origH: painted?.height ?? box.h')
    // …and the ref is on the frame itself, which is the box `max-w` caps.
    expect(code(WINDOW)).toMatch(/<div\n {6}ref=\{frameRef\}/)
  })

  it('nothing hides the pop-out control at a breakpoint — mobile got a variant, not a removal', () => {
    // The shape of a quiet "desktop only": a responsive `hidden`/`sm:flex` on
    // the control. Ruling 2 changes what a phone *gets*, not whether it can ask.
    const button = code(HERO).match(/<Button[^>]*onClick=\{onPopOut\}[\s\S]*?<\/Button>/)
    expect(button?.[0]).not.toMatch(/(sm|md|lg|xl):(hidden|flex|inline-flex|block)/)
    expect(button?.[0]).not.toMatch(/\bhidden\b/)
  })
})

/**
 * **R246 — the drag layer's containment gate asks "does this root contain the
 * point", not "is this the *nearest* root".**
 *
 * That is sufficient only while no drag surface is nested inside another, and
 * LV.17 is the task most likely to have changed it: it is the one that makes a
 * pop-out — a second `useListDrag` consumer — reachable at all. It did not, and
 * this is the pin that says so rather than the memory of it.
 */
describe('LV.17 — the pop-out host is a sibling of the page, never inside it (R246)', () => {
  /**
   * **R255 — the indentation proxy had a residual hole, and this closes it.**
   *
   * The pin was *"shallower than `{children}`, and after it"*. A host placed
   * **inside `<main>`** but after the content wrapper satisfies both — it is
   * shallower than `{children}` (which is one level deeper still) and later in
   * the file — while sitting squarely in the page tree, which is the one thing
   * the pin exists to forbid. It went red for the realistic move, but its stated
   * claim did not follow from its assertions.
   *
   * So this asks the question directly: **is any page-tree element an ancestor
   * of the host?** {@link ancestorsOf} walks up by indentation, and the control
   * below proves the walk actually detects containment rather than always
   * returning an empty set.
   */
  it('no element that encloses the page encloses the host (R255)', () => {
    const host = ancestorsOf(SHELL, '<ListWindowsHost />')
    const children = ancestorsOf(SHELL, '{children}')

    // The claim, stated as itself: `<main>` — and every element inside it — is
    // an ancestor of the page's content and of nothing else.
    expect(children.some((line) => line.startsWith('<main'))).toBe(true)
    expect(host.some((line) => line.startsWith('<main'))).toBe(false)
    // …and nothing that wraps `{children}` wraps the host either, which is the
    // general form of that and covers a wrapper added later.
    const pageOnly = children.filter((line) => !host.includes(line))
    expect(pageOnly.length).toBeGreaterThan(0)
    for (const enclosing of pageOnly) {
      expect(host, enclosing).not.toContain(enclosing)
    }

    // The host's own enclosing element is the shell root the other app-level
    // siblings share — pinned against `<CommandPalette`, app chrome rendered
    // at exactly the same depth, so "sibling" is a measured fact.
    expect(indentOf(SHELL, '<ListWindowsHost />')).toBe(indentOf(SHELL, '<CommandPalette'))
    expect(ancestorsOf(SHELL, '<CommandPalette')).toEqual(host)
  })

  it('…and the ancestor walk really does find ancestors (control for the pin above)', () => {
    // Without this, an `ancestorsOf` that returned `[]` for everything would
    // make the pin above pass for the wrong reason — the fourth time this build
    // has had a locator quietly assert nothing (R226, R240, R245).
    const children = ancestorsOf(SHELL, '{children}')
    // It finds a real enclosing element by name…
    expect(children).toContain('<main')
    // …including opening tags split over several lines (`<main` carries its
    // dock-clearance style on the next ones), which is the case a naive walk
    // reports as a bare `>`.
    expect(children.some((line) => line.startsWith('<div'))).toBe(true)
    expect(children).not.toContain('>')
    // Innermost first, outermost last, ending above the JSX entirely.
    expect(children[children.length - 1]).toMatch(/^export function AppShell/)
    // A leaf's chain is strictly longer than its own parent's.
    expect(children.length).toBeGreaterThan(ancestorsOf(SHELL, '<main').length)
  })

  it('…which is the precondition the one-containment-check hit test relies on', () => {
    const hit = declarationSource(DRAG, 'hitTest')
    expect(hit).toContain('!root.contains(at)')
    // Stated where the next reader is, not only here.
    expect(read(DRAG)).toContain('sibling')
  })
})
