import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { HealthTag } from './health-tag'
import { healthOf } from './player-health'

const tone = (s: string | null) => healthOf(s)?.tone ?? null

describe('healthOf (Chris, 2026-12-29: IR red, Questionable orange, Probable or better green)', () => {
  it('red: he is not playing', () => {
    for (const s of ['IR', 'Out', 'PUP', 'NFI', 'Suspended', 'SUS', 'injured', 'Injured Reserve']) expect(tone(s), s).toBe('out')
    expect(healthOf('injured')?.label).toBe('IR')
  })

  it('orange: he might not', () => {
    for (const s of ['Questionable', 'Doubtful', ' questionable ']) expect(tone(s), s).toBe('watch')
  })

  it('green: Probable or better', () => {
    for (const s of ['Probable', 'Active', 'active']) expect(tone(s), s).toBe('good')
  })

  it('anything else is grey, in the feed’s own word; no status is nothing', () => {
    expect(healthOf('Inactive')).toEqual({ label: 'Inactive', short: 'Inactive', tone: 'quiet' })
    for (const s of [null, undefined, '', '  ']) expect(healthOf(s)).toBeNull()
  })
})

describe('HealthTag', () => {
  const html = (props: Parameters<typeof HealthTag>[0]) => renderToStaticMarkup(createElement(HealthTag, props))

  it('a healthy player in a tight row is a green dot; `full` spells it out', () => {
    expect(html({ status: 'Active' })).toContain('rounded-full bg-confirm')
    expect(html({ status: 'Active', full: true })).toContain('>Active</span>')
  })

  it('an injured one is a lettered tag that names the injury', () => {
    expect(html({ status: 'Questionable' })).toMatch(/data-health="watch"[^>]*>Q</)
    expect(html({ status: 'IR', detail: 'Knee' })).toContain('· Knee')
    expect(html({ status: null })).toBe('')
  })
})
