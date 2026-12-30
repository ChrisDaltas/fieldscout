# CLAUDE.md — FieldScout Fantasy Football

> This file is the project-level instruction manual for Claude Code. Place it at the root of the `fieldscout/` monorepo. Claude Code reads this file automatically when you start a session in this directory.

---

## Project Overview

FieldScout is an all-in-one fantasy football community app for the NFL. Users create player lists, rank players into tiers, earn credibility through prediction accuracy, do player research with custom scoring systems, and simulate their real fantasy leagues.

**Domain:** fieldscout.gg
**Stack:** Next.js 15 (App Router) + TypeScript + Tailwind 3 + shadcn/ui + Supabase + Stripe + Vercel

---

## Redesign (In Progress — July 2026)

> **App-wide redesign = "FieldScout Next v7" (Chris, 2026-10-12)** — Claude Design project `f7faded8-8d4c-47db-8195-8541fa71f98e` (local export: `FieldScout Design System Overhaul/`, git-ignored via `.git/info/exclude` — never commit it, the repo is public). v7 carries the v13 landing look (Inter Display, pill buttons, soft rounded cards, `#0088FF` blue, green logo tile) across the whole app. Rulings:
> - **Sizes are v7's literal numbers.** The old ×0.8 pre-scaling is retired; v7 is drawn at app size (buttons 24/27/34px, body text 10–11px, 48px top bar). Never scale v7 numbers up or down.
> - **Token names are retargeted in place** (`tailwind.config.ts`, `globals.css`): `accent`, `ink`, `n-*`, `pos-*`, `rounded-*`, `shadow-hard-*`, `border-ink`, `h1`–`h6`, `btn*` now resolve to v7 values. Re-lay-out screens on these; don't add a parallel token set.
> - **Restyle everything, delete nothing.** Any surface v7 doesn't show (right-side context bar, current Start/Sit, list folders/tiers/comments, AI list generation, personas, home cards…) is redesigned in v7's language — never removed for being absent. v7 features with no backend (pivot table, ECR, win probability, threads…) are left out, not stubbed.
> - **Web first, then mobile.** Every surface must also work at phone width.
> - **v7's "Foundations" screen is not built into the app** — it belongs in the Paper "Field DS" file.
> - **Work lands on the `redesign/v7` integration branch** (small PRs into it, reviewed on its Vercel preview); nothing reaches `main` until Chris says the shell + launch screens are ready.
> - The landing page (`src/components/landing/`, `fs-*` tokens) keeps its v13 build.

A whole-app visual overhaul is underway. The **Claude Design prototype "FieldScout Next v7" is the design source of truth** (it replaced the earlier "Field Scout look" package) — the current UI (an early "make it look like Spotify" pass) carries no design value worth preserving. Rules for all redesign work:

- **Re-skin in place.** Restyle the existing shadcn/Radix/CVA components in `src/components/ui/` via tokens and variant styles. Do not generate a replacement component library or parallel component tree.
- **Single theme on desktop.** One light mode; no dark/light toggle. Remove/ignore `next-themes` and `dark:` variants as screens are reskinned. **Mobile is the exception** (Chris, 2026-10-15): the mobile layout has a light/dark switch (Profile's Dark/Light pill) built on the `m-*` tokens, which flip under `html[data-theme='dark']` — set only in the mobile layout. Still never `dark:` variants.
- **Design intent:** simpler and less pro-user-dense than the old UI. When a judgment call isn't covered by the design package, choose clarity over information density.
- **Main navigation is the top bar; a left sidebar exists only inside a league** (Chris, 2026-12-30: "a left hand sidebar that is contextual rather than persistent for navigation"). `layout/main-nav.tsx` holds every main page (plus the Leagues and More menus) and must fit at 1024px; `leagues/league-sidebar.tsx` holds the league's pages. Don't add a persistent left sidebar, and don't put a league's pages back in a header row.
- **New IA:** right-side context-aware bar (Account, Notifications, Direct Messages, Players quick-research panel). Social/user-generated content lives on the Community tab; Home is a jump-off hub (join a live draft, adjust a lineup, player research). Lists are a draft tool, not social-media content.
- **Prototype gaps:** AI list generation and influencer personas/AI experts exist in the app but not the prototype. Keep them and restyle them in the new design language — never leave them in the old style, never remove them. Same for states the prototype doesn't show (loading, empty, error, overflow, free-vs-Pro gates): extend the new design language.
- **League/team/live-draft screens are UI-only for now.** The backend isn't built (PRD exists, not yet greenlit). Build these screens with clearly-marked mock data and stub handlers — do not invent API routes or schema for them.

---

## Tech Stack & Conventions

### Framework
- **Next.js 15+** with App Router (NOT Pages Router)
- **Server Components by default.** Only add `"use client"` when the component needs interactivity (event handlers, hooks, browser APIs)
- **Server Actions** for simple mutations. **Route Handlers** (`app/api/`) for complex mutations, webhooks, and external API calls
- **TypeScript** everywhere. No `any` types. Use Zod for runtime validation of API inputs.

### Styling
- **Tailwind CSS** for all styling. No CSS modules, no styled-components.
- **shadcn/ui** as the component library base. Import from `@/components/ui/`.
- Follow the existing Tailwind theme in `tailwind.config.ts`. Don't add arbitrary color values — use theme tokens.
- **Tailwind v3.4** — tokens live in `tailwind.config.ts` theme extensions + CSS variables. Do not use Tailwind v4 conventions (`@theme` blocks).
- **Layout follows the device, not the window.** `<html data-layout="desktop|mobile">` (head script + `useLayoutMode`): touch devices, iPad included, get the mobile layout; desktop holds a 1024px minimum and scrolls sideways below it (a "Switch to mobile layout" pill appears under 768px). `sm:`/`md:`/`lg:` apply on desktop at any width; `desk:` / `mob:` target one layout.
- **Mobile is its own design** (FieldScout Mobile handoff, `docs/design/mobile/`), not a squeezed desktop. A route with a mobile screen renders it with `ByLayout` (`@/components/mobile/by-layout`): `desktop={…unchanged…} mobile={…}`. Mobile screens live in `src/components/mobile/` and use the `m-*` tokens, `MobileScreen`, `MobileSheet` and the shell's dock — see `docs/design/mobile/gap-list.md` for what's still missing.
- **Theming:** desktop is one light mode; mobile has light + dark via the `m-*` tokens (see Redesign above). Legacy `next-themes` / `dark:` variants are being removed — don't add new ones.

#### Depth: raised means press it, sunken means read it or type in it

*(Ruled by Chris 2026-12-22; replaces the 2026-08-11 "nothing is elevated at rest" rule. Their words: "the main purposes of the 3D are to indicate like interaction and clickability, as well as help separate content in different layers when they exist on the same page or in the same space.")*

- **Keep it subtle** (Chris, 2026-12-30: "it's a little over the top in places, it should be a bit more subtle"). The depth is a hairline edge, a soft short shadow and a barely-there gradient. If you notice the effect before the content, it is too strong. The strengths live in the `--key-*` / `--well-*` / `--panel-*` variables in `globals.css`; tune them there, never per component.
- **Raised = you can press it.** Buttons, links drawn as buttons, dropdown triggers, the selected tab, a switch's knob (`shadow-key` + `bg-key`; on a colour, `shadow-key-fill` + `bg-key-fill`). Something that can't be pressed is never raised.
- **Sunken = you read it or type in it.** Text fields, search, stat boxes, table header rows, and the tray that tabs and switches sit in (`shadow-well`).
- **A panel lies on the page.** The page is light grey (`bg-page`), panels are white with `shadow-panel`; no hairline border as well.
- **Overlays float highest** and keep `shadow-hard-8` / `shadow-m-menu`: dialogs, menus, popovers, toasts, drag ghosts, pop-out windows, pinned bars.
- **A table row you can open** takes `lift-row`: it lifts under the pointer and drops when pressed. A row that opens nothing only tints. Selected / on-the-clock is still a fill or border, never a shadow.
- **It is applied by meaning, not by hand.** `globals.css` gives a pressable element with a control fill (`bg-surface-control`, `bg-m-b2`, `bg-accent`, `bg-ink`…) its raised look, a white bordered block or `bg-m-b1` block its panel, and a field its well. Use the usual fills and it follows; `data-flat` opts out. Those rules stay out of `@layer components` (the comment there says why).
- **Corners are tight** ("sometimes we're overly rounding corners … cutting into the usable screen real estate"). Use the `rounded-*` scale (panels 10px, rows and fields 6px, sheets 16px), never `rounded-[Npx]`. Pills are for controls only.
- **Motion is soft and explains the action**: a press gives, a tab or switch slides (`ease-spring duration-spring`, `useSlidingPill`). No sparks or flourishes. The device's reduced-motion setting does not switch it off (Chris: "It has nothing to do with websites").
- Shadows come from the tokens in `tailwind.config.ts`, never a literal. `src/components/ui/depth-rule.test.ts` and `elevation-rule.test.ts` pin this.

#### Health status: red, orange, green

*(Ruled by Chris 2026-12-29: "in player tables, health status is not easy to see. IR should be Red, Questionable should be Orange, Probable or better Green.")*

- **Every player table shows it, with `HealthTag`** (`src/components/players/health-tag.tsx`). The colour comes from `healthOf` (`player-health.ts`), the one place that decides it; never style a status by hand.
- Red = he isn't playing (IR, Out, PUP, NFI, Suspended). Orange = he might not (Questionable, Doubtful). Green = Probable or Active. Anything else the feed sends (Inactive, NA) is grey.
- In a tight row a healthy player is a green dot and an injured one a lettered tag, so the injured stand out; `full` spells the word where there's a Status column or a header. The red is the tint, never a bright-red fill.

#### Bright red is ink, never paint — and system messages are rounded rectangles

*(Ruled by Chris 2026-10-18, looking at the phone's error toast — a bright-red pill: "we don't want the ends of a system message like this being rounded on the ends … or this bright of a red. That red is for text and small icons not backgrounds." Overrides the phone handoff's pill-shaped toast.)*

- **The bright red (`negative-strong`, `--destructive`, `#FF0028`) is for text and small icons only.** An error's words, its alert glyph, a destructive label, and tiny indicators: a live dot, the "needs you" dot, a notification count badge. It is **never the fill of a surface**: no toast, banner, button, chip/tag/pill with text, row, sheet or clock is painted with it. A wall of red shouts louder than the problem it reports.
- **An error surface is the normal surface or a soft tint, with the red carried by text or a small icon.** The error toast is the same ink toast as every other, with a small red alert glyph leading the title. Notices, refusal boxes, red chips and destructive buttons are a tint: `bg-negative-soft` with `text-negative-strong` on desktop (the stronger `bg-negative` tint takes ink text, never red); `bg-m-gr` with `text-m-tr` on the phone (that pair switches for phone dark mode).
- **Every system message — toast, banner, inline notice/alert, refusal box, a pinned status bar like the settings save bar — is a rounded rectangle, never `rounded-pill` / `rounded-full`**, even for a one-line message. New or restyled messages use `rounded-message` (8px); older ones on another rectangle radius (`rounded-lg`, `rounded-xl`, …) already meet the rule. The pill is a control's shape; a pill-shaped message reads like something to press. Buttons and chips *inside* a message stay pills.
- **The exception is a small indicator** — a live/status dot or a count badge. Those may be filled with the bright red; anything carrying words may not. Logo glyphs are not an exception: the YouTube play mark is white or black depending on what it sits on, never red (Chris, 2026-10-18).
- `src/components/ui/system-message-rule.test.ts` pins both rules across `src/`. It fails on any bright-red fill (class, arbitrary value, inline style, SVG fill) outside its small-indicator allowlist — exact counts, a reason each; on the red's raw value (`#FF0028`, `255 0 40`, `351 100% 50%`, `var(--destructive)`) written anywhere but its token definitions, so an alias token or a string constant can't carry it; and on a pill-ended toast or any element whose `role` is, or can be, `alert` / `status` (literal or `role={…}`). A message with no role is invisible to it — reviewers check those by eye.

### Components
- **No near-duplicate components.** Before creating any component, search `components/` for one that already does the job. Prefer adding a CVA variant or prop to an existing component over creating a new one. New shared components require explicit approval; small visual differences from a mock never justify forking a component.

### State Management
- **React Query (TanStack Query)** for all server state (data fetching, caching, mutations)
- **Zustand** for client-only UI state (sidebar open/closed, drag state, modal state)
- **Never** use React Context for data that changes frequently

### Database
- **Supabase** (PostgreSQL) with Row-Level Security on every table
- Use the **Supabase client** for all database operations — never write raw SQL in application code
- **Server-side:** Use `createServerClient` from `@supabase/ssr`
- **Client-side:** Use `createBrowserClient` from `@supabase/ssr`
- Types are generated from the schema: `npx supabase gen types typescript --project-id $PROJECT_ID > src/types/database.ts`

### File Organization
```
src/
  app/           → Routes and layouts only. Minimal logic.
  components/    → React components, organized by feature domain
  lib/           → Third-party client setup (supabase, stripe, etc.)
  hooks/         → Custom React hooks (one hook per file)
  stores/        → Zustand stores
  types/         → TypeScript types and Zod schemas
  utils/         → Pure utility functions (no side effects)
```

### Naming Conventions
- **Files:** kebab-case (`player-card.tsx`, `use-lists.ts`)
- **Components:** PascalCase (`PlayerCard`, `ListDetail`)
- **Hooks:** camelCase with `use` prefix (`useLists`, `useAuth`)
- **Types:** PascalCase (`Player`, `ListWithPlayers`)
- **Database columns:** snake_case (matches Supabase convention)
- **API routes:** kebab-case paths (`/api/lists/[id]/players`)

### Code Patterns

**React Query hook pattern:**
```typescript
// hooks/use-lists.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createBrowserClient } from '@/lib/supabase/client'

export function useLists(userId: string) {
  const supabase = createBrowserClient()

  return useQuery({
    queryKey: ['lists', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lists')
        .select('*')
        .eq('owner_id', userId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })

      if (error) throw error
      return data
    },
  })
}
```

**API route pattern:**
```typescript
// app/api/lists/route.ts
import { createServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const createListSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  position_filter: z.enum(['QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'FLEX']).optional(),
  is_ranked: z.boolean().default(false),
})

export async function POST(request: Request) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const parsed = createListSchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('lists')
    .insert({
      owner_id: user.id,
      ...parsed.data,
      slug: slugify(parsed.data.title),
    })
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json(data, { status: 201 })
}
```

**Component pattern:**
```typescript
// components/lists/list-card.tsx
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { List } from '@/types/database'

interface ListCardProps {
  list: List
}

export function ListCard({ list }: ListCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {list.title}
          {list.is_ranked && <Badge variant="secondary">Ranked</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">{list.description}</p>
        <p className="text-xs text-muted-foreground mt-2">
          {list.player_count} players
        </p>
      </CardContent>
    </Card>
  )
}
```

---

## Key Business Rules (Enforce These)

> **Pro tier suspended pending rethink (Chris, 2026-08-03).** The app launches **free-only** — 2026 is the feedback year. Rules 2, 3, and 6 below are stale: do not enforce or extend `is_pro` gates, and don't build billing/Stripe surfaces. Keep the `is_pro` column and existing checks in place (don't rip them out); just don't gate launch features on them. Pro gets redesigned from post-launch usage data.

1. **Each player can only appear once per list.** The `list_players` table has a unique constraint on `(list_id, player_id)`. Handle the duplicate gracefully in the UI with a toast message.

2. ~~**Free users: 1 private list.**~~ *(Suspended 2026-08-03 — free-only launch, see note above.)*

3. ~~**Free users: 1 team.**~~ *(Suspended 2026-08-03 — free-only launch, see note above.)*

4. **Rankings are a free feature.** Weekly rankings and pre-draft big boards are available to everyone with no per-week or per-position limit. (There is intentionally no Pro gate on rankings — do not add one.)

5. **League creation and joining are free.** Pro-level league features come later. *(Ruled by Chris 2026-07-20 — supersedes the earlier "Leagues are Pro only" rule; see spec-redraft-leagues.md changelog v2.8.)*

6. ~~**Custom scoring systems are Pro only.**~~ *(Suspended 2026-08-03 — free-only launch, see note above. System defaults + custom scoring available to everyone for now.)*

7. **Player exclusivity in leagues.** When adding a player to a team in a league, check that no other team in that league has that player.

8. **Soft deletes.** Never hard-delete lists, teams, or rankings. Set `deleted_at` to current timestamp.

9. **Cred score weighting.** Consensus rankings weight user rankings by cred score. Cred starts at 7 for every account (Chris 2026-10-18 — migration 197, `CRED_START` in `src/lib/cred-tiers.ts`), so a new user contributes with weight 7; the weight is the cred, floored at 1, never 0.

---

## Active Builds

### 2026 Go-Live (free-only soft launch)
- **Scope (Chris, 2026-08-03):** public launch on fieldscout.gg = **Lists + Stats/player research + AI stat lists** only, in the new design language. Free-only (see Pro suspension note in Key Business Rules). Audience is friends initially — 2026 is the **feedback year**.
- All other surfaces (weekly ranks, big board, consensus, explore/community, start-or-sit, personas, teams) are **hidden from nav/flag-gated** at launch — not deleted, not restyled yet; they return as they're reskinned.
- **Leagues = 2026 private test cohort:** invite-only friends run **test leagues** (not real leagues), feature-flag gated, no calendar deadlines — milestones keep canonical order (M2 → M3 → M4 → M5) and quality gates. **Feedback focus: auction + custom scoring** (the custom scoring editor un-punt needs a spec changelog entry before build). See delivery plan v1.4. GA remains July 2027.

### Redraft Leagues (in progress)
- Spec (LAW): docs/specs/spec-redraft-leagues.md (v2.7)
- Delivery plan: docs/specs/delivery-plan-redraft-leagues.md (v1.4)
- Progress/memory: docs/specs/PROGRESS-leagues.md — read at session start, update at session end
- M0 task breakdown (Architect, 2026-07-18): docs/specs/tasks-M0-foundations.md
- The spec wins every disagreement. If code and spec conflict, the code is wrong.
  If the spec seems wrong or ambiguous: STOP, write the question + your recommendation
  to PROGRESS under "Spec questions". Never improvise around the spec.
- Server-authoritative always: clients never compute scores or write picks directly.
  RPCs are SECURITY DEFINER with search_path=''; RLS exactly per spec §12.
- Time only via TimeProvider; stats only via StatsProvider (spec §23, plan M0).
  No raw Date.now() or fetch in league logic.
- Never weaken: audit-log immutability (§12.12), lock semantics (§7.3.4/§11.2),
  scoring-snapshot reads (§7.3.3), §22.6 load gates.
- Definition of Done = delivery plan §2.3: tests green (shown, not claimed),
  checklists §8.1–8.4 pass for schema/RLS/RPC/realtime work, PROGRESS updated,
  small commit citing the spec §.
- All changes land via branch + PR — never commit directly to main. One task, one PR.

---


## Commands

```bash
# Development
npm run dev              # Start Next.js dev server (port 3000)
npm run build            # Production build
NEXT_PUBLIC_DEV_AUTH=false npm run build   # Production build LOCALLY — .env.local carries dev auth on and the repo's guard refuses it; this is the deploy check Vercel runs per PR (CI runs no `next build`; F271)
npm run lint             # ESLint check
npm run type-check       # TypeScript check (tsc --noEmit)

# Database
npx supabase db push     # Push migrations to Supabase
npx supabase gen types typescript --project-id $PROJECT_ID > src/types/database.ts  # Regen types

# Testing
npm run test             # Run Vitest
npm run test:e2e         # Run Playwright E2E tests
```

---

## Important Notes

- **Never commit `.env.local`** — it contains secrets. Use `.env.example` as a template.
- **Always run `npm run type-check`** before committing to catch type errors.
- **Migrations are version controlled** in `supabase/migrations/`. Create new migrations with `npx supabase migration new <name>`.

### Migration discipline (both rules were learned the hard way — 2026-08-05)

- **Migrations reach production via `npx supabase db push` — never by hand.**
  Applying SQL through the database API or dashboard records an
  auto-generated version number that matches no file, and the next `db push`
  then refuses to run. Production silently accumulated **36 unapplied
  migrations** this way, and unpicking it took a dedicated runbook. If a
  hotfix feels too urgent for a migration file, it is not: write the file,
  push it.
- **Author a `CREATE OR REPLACE` hotfix against the HEAD of the migration
  chain, never against the body that happens to be deployed.** Migration 073
  fixed a live signup outage by replacing `handle_new_user` with the deployed
  body plus a `search_path` pin — and silently reverted the username guards
  that 049/050/051 had added, because production had never received them.
  Read the newest migration that defines the function, not `pg_get_functiondef`.
  *(If production and the repo have diverged, reconcile first — see
  `docs/specs/runbook-hosted-migration-reconciliation.md`.)*

### Never let "nothing happened" mean "it worked"

Four separate production bugs in one day shared this single shape. When an
operation reports no work done, prove why before treating it as success:

- An `UPDATE` matching **0 rows** meant "username already set" — it actually
  meant the profile row did not exist, and the user's chosen handle was
  silently discarded (twice).
- A query returning **exactly 1000 rows** looked like the whole table — it was
  PostgREST's cap, and 86 players were unreachable no matter what a user typed.
- A **failed API call** was refunded as if free — the provider had already
  billed it, so a retry loop could spend without limit.
- A **database error** returned HTTP 200 with an empty list, rendering an empty
  state instead of an error.

Prefer loud failure over a plausible-looking empty result, and assert the
*reason* for emptiness rather than inferring it.
- **Player data is read-only.** The `players` and `player_stats` tables are populated by sync scripts only. Never insert/update player data from the application.
- **Use optimistic updates** for like/unlike, follow/unfollow, and list reordering to keep the UI snappy.
- **All public-facing pages must be server-rendered** for SEO (profiles, consensus rankings, public lists).
