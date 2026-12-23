import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import { GuestShell } from '@/components/layout/guest-shell'
import { PublicListCard } from '@/components/lists/public-list-card'
import { Icon } from '@/components/ui/icon'
import { createServerClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'

interface PageProps {
  params: Promise<{ tag: string }>
  searchParams: Promise<{ sort?: string; page?: string }>
}

const PAGE_SIZE = 20

interface FeedListRow {
  id: string
  owner_id: string
  title: string
  slug: string
  description: string | null
  position_filter: string | null
  like_count: number
  view_count: number
  player_count: number
  is_private: boolean
  deleted_at: string | null
  created_at: string
  updated_at: string
  owner: {
    username: string
    avatar_url: string | null
  }
}

async function loadFeed(slug: string, page: number, sort: 'recent' | 'popular') {
  const supabase = await createServerClient()

  // A failed read throws (error.tsx says it couldn't load) — never a false
  // 404 or "No lists" (plan C4, readiness S13).
  const { data: tag, error: tagError } = await supabase
    .from('tags')
    .select('id, name, slug, is_system_tag, use_count')
    .eq('slug', slug)
    .maybeSingle()
  if (tagError) throw new Error(`Couldn't load the tag: ${tagError.message}`)

  if (!tag) return null

  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1
  const orderColumn = sort === 'popular' ? 'like_count' : 'updated_at'

  const { data: rows, count, error: listsError } = await supabase
    .from('list_tags')
    .select(
      `list:lists!inner(
        id, owner_id, title, slug, description, position_filter,
        like_count, view_count, player_count, is_private, deleted_at,
        created_at, updated_at,
        owner:profiles!lists_owner_id_fkey(username, avatar_url)
      )`,
      { count: 'exact' },
    )
    .eq('tag_id', tag.id)
    .eq('list.is_private', false)
    .is('list.deleted_at', null)
    .order(`list(${orderColumn})`, { ascending: false })
    .range(from, to)
  if (listsError) throw new Error(`Couldn't load the lists tagged ${tag.name}: ${listsError.message}`)

  const lists: FeedListRow[] = (
    (rows ?? []) as unknown as Array<{ list: FeedListRow | null }>
  )
    .map((r) => r.list)
    .filter((l): l is FeedListRow => Boolean(l))

  return {
    tag,
    lists,
    total: count ?? 0,
    hasMore: from + lists.length < (count ?? 0),
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tag } = await params
  const supabase = await createServerClient()
  const { data } = await supabase
    .from('tags')
    .select('name')
    .eq('slug', tag)
    .maybeSingle()
  if (!data) return { title: 'Tag not found' }
  return {
    title: `${data.name} · FieldScout`,
    description: `Public lists tagged ${data.name}`,
  }
}

export default async function TagFeedPage(props: PageProps) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const [{ tag: slug }, qs] = await Promise.all([params, searchParams])
  const sort = qs.sort === 'popular' ? 'popular' : 'recent'
  const page = Math.max(1, parseInt(qs.page ?? '1', 10) || 1)

  const data = await loadFeed(slug, page, sort)
  if (!data) notFound()

  const { tag, lists, total, hasMore } = data

  return (
    <GuestShell>
      <div className="mx-auto max-w-3xl space-y-5">
        <header>
          <p className="fs-overline text-n-6">
            Tag
          </p>
          <h1 className="mt-[3px] text-h3">{tag.name}</h1>
          <p className="mt-1 text-[11px] font-medium text-n-3">
            <span className="fs-num">{total}</span> public list
            {total === 1 ? '' : 's'} tagged{' '}
            <span className="font-semibold text-ink">{tag.name}</span>
          </p>
        </header>

        <div className="inline-flex w-fit gap-[2px] rounded-pill bg-surface-pressed p-[3px] shadow-well">
          <SortLink slug={slug} sort="recent" active={sort === 'recent'}>
            Recent
          </SortLink>
          <SortLink slug={slug} sort="popular" active={sort === 'popular'}>
            Popular
          </SortLink>
        </div>

        {lists.length === 0 ? (
          <div className="rounded-2xl border border-n-4 bg-white px-6 py-14 text-center">
            <p className="text-h6">No lists yet</p>
            <p className="mt-1 text-[11px] font-medium text-n-6">
              No public lists tagged {tag.name} yet — be the first.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {lists.map((list) => (
              <li key={list.id}>
                <PublicListCard
                  href={`/u/${list.owner.username}/lists/${list.slug}`}
                  title={list.title}
                  description={list.description}
                  positionFilter={list.position_filter}
                  playerCount={list.player_count}
                  likeCount={list.like_count}
                  updatedAt={list.updated_at}
                  owner={list.owner}
                  linkOwner
                />
              </li>
            ))}
          </ul>
        )}

        {(page > 1 || hasMore) && (
          <nav className="flex items-center justify-between">
            <PaginationLink
              slug={slug}
              sort={sort}
              page={page - 1}
              disabled={page <= 1}
            >
              <Icon name="arrow-prev" size={12} /> Newer
            </PaginationLink>
            <span className="text-[10px] font-medium text-n-6">
              Page <span className="fs-num">{page}</span>
            </span>
            <PaginationLink
              slug={slug}
              sort={sort}
              page={page + 1}
              disabled={!hasMore}
            >
              Older <Icon name="arrow-next" size={12} />
            </PaginationLink>
          </nav>
        )}
      </div>
    </GuestShell>
  )
}

function SortLink({
  slug,
  sort,
  active,
  children,
}: {
  slug: string
  sort: 'recent' | 'popular'
  active: boolean
  children: React.ReactNode
}) {
  const href = sort === 'recent' ? `/tag/${slug}` : `/tag/${slug}?sort=popular`
  // v7 segmented-control treatment (ui/tabs `Segment` recipe) as plain links
  // so the page stays SSR. `shadow-key` is the selected pill's form, not
  // elevation.
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'inline-flex h-tab items-center justify-center whitespace-nowrap rounded-pill px-[9px] text-[11px] font-semibold leading-none transition-colors',
        active
          ? 'bg-white bg-key text-ink shadow-key'
          : 'text-n-2 hover:bg-black/5 hover:text-ink',
      )}
    >
      {children}
    </Link>
  )
}

function PaginationLink({
  slug,
  sort,
  page,
  disabled,
  children,
}: {
  slug: string
  sort: 'recent' | 'popular'
  page: number
  disabled?: boolean
  children: React.ReactNode
}) {
  const params = new URLSearchParams()
  if (sort === 'popular') params.set('sort', 'popular')
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  const href = qs ? `/tag/${slug}?${qs}` : `/tag/${slug}`

  if (disabled) {
    return (
      <span className="inline-flex cursor-not-allowed items-center gap-1 text-[11px] font-semibold text-n-6 opacity-40">
        {children}
      </span>
    )
  }
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent transition-colors hover:text-accent-strong"
    >
      {children}
    </Link>
  )
}
