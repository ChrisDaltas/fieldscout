/**
 * The "add a manager" people search: what each answer looks like, and the
 * order people come back in. Never "no one" for a failed or unfinished search.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { likeLiteral, NOT_A_PERSON, rankFoundUsers, userSearchTerm, USER_SEARCH_LIMIT, type FoundUser } from '@/hooks/use-user-search'

import { UserPickerResults } from './user-picker'

vi.mock('@/hooks/use-profile-href', () => ({ useProfileHref: (u: string) => `/u/${u}` }))

const person = (username: string): FoundUser => ({ id: `id-${username}`, username, avatar_url: null })

function results(over: Partial<Parameters<typeof UserPickerResults>[0]> = {}, look: 'desktop' | 'phone' = 'desktop') {
  return renderToStaticMarkup(
    createElement(UserPickerResults, {
      look,
      action: 'Add',
      takenUserIds: new Set<string>(['id-sam_two']),
      busy: false,
      onPick: () => undefined,
      term: 'sam',
      settled: true,
      users: [person('sam'), person('sam_two')],
      more: false,
      failed: false,
      onRetry: () => undefined,
      ...over,
    }),
  )
}

describe.each(['desktop', 'phone'] as const)('results — %s', (look) => {
  it('each person opens their profile and has Add; someone already in the league has no button', () => {
    const html = results({}, look)
    expect(html).toContain('data-username-link="sam"')
    expect(html).toContain('aria-label="Add @sam"')
    expect(html).not.toContain('aria-label="Add @sam_two"')
    expect(html).toContain('Already in this league')
  })
  it('a failed search says so and offers another go — never "no one"', () => {
    const html = results({ failed: true, users: undefined }, look)
    expect(html).toContain('The search didn’t work.')
    expect(html).toContain('Try again')
    expect(html).not.toContain('No one')
  })
  it('"no one" only once the search for what is typed has answered', () => {
    expect(results({ users: [], settled: false }, look)).toContain('Searching…')
    expect(results({ users: undefined, settled: false }, look)).toContain('Searching…')
    expect(results({ users: [] }, look)).toContain('No one on FieldScout has a username like “sam”.')
  })
  it('says when more people match than fit', () => {
    expect(results({ more: true }, look)).toContain('Keep typing')
    expect(results({}, look)).not.toContain('Keep typing')
  })
})

describe('the search’s words and order', () => {
  it('a handle with its @, capitals or spaces is the same search', () => {
    expect(userSearchTerm('  @Sam_I ')).toBe('sam_i')
    expect(userSearchTerm('@')).toBe('')
  })
  it('the AI accounts and unpicked usernames are never offered; real usernames that look close are', () => {
    const notAPerson = new RegExp(NOT_A_PERSON)
    for (const handle of ['fieldscout-ai', 'bathew-merry-ai', 'user_1a2b3c4d']) expect(handle).toMatch(notAPerson)
    for (const handle of ['fieldscout', 'samurai', 'sam_ai', 'user_sam', 'user_1a2b3c4de']) expect(handle).not.toMatch(notAPerson)
  })
  it('an underscore is matched as an underscore, not as any letter', () => {
    expect(likeLiteral('sam_i%\\')).toBe('sam\\_i\\%\\\\')
  })
  it('names that start with it come first, nobody twice, and a full list says there are more', () => {
    const { users, more } = rankFoundUsers([person('sam'), person('samuel')], [person('flotsam'), person('sam'), person('samuel')])
    expect(users.map((u) => u.username)).toEqual(['sam', 'samuel', 'flotsam'])
    expect(more).toBe(false)
    const many = Array.from({ length: USER_SEARCH_LIMIT + 1 }, (_, i) => person(`sam${i}`))
    expect(rankFoundUsers(many, [])).toMatchObject({ more: true })
    expect(rankFoundUsers(many, []).users).toHaveLength(USER_SEARCH_LIMIT)
  })
})
