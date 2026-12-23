import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * The 3D look, tighter corners and motion (Chris, 2026-12-22; CLAUDE.md →
 * Styling → "Depth"). Depth is applied by meaning in globals.css, so the
 * things that can drift are pinned here.
 */

const ROOT = path.resolve(process.cwd(), 'src')

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) return sources(full)
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [full] : []
  })
}

const files = sources(ROOT).map((f) => [path.relative(ROOT, f), readFileSync(f, 'utf8')] as const)
const offenders = (re: RegExp) => files.filter(([, s]) => re.test(s)).map(([f]) => f)

describe('depth, corners and motion', () => {
  it('reads the app source', () => {
    expect(files.length).toBeGreaterThan(300)
  })

  it('every corner is a step on the radius scale, never a literal', () => {
    expect(offenders(/rounded(-[a-z]+)?-\[\d+(\.\d+)?px\]/)).toEqual([])
  })

  it('nothing is switched off by the device’s reduced-motion setting', () => {
    expect(offenders(/motion-(reduce|safe):|prefers-reduced-motion/)).toEqual([])
  })

  it('keys, panels and wells are plain rules between components and utilities', () => {
    // Inside `@layer components`, Tailwind copies them onto every variant it
    // generates: `before:bg-white` once drew an extra box in every phone card.
    const css = readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8')
    const from = css.indexOf('@tailwind components;')
    const to = css.indexOf('@tailwind utilities;')
    const depth = css.slice(from, to)
    for (const token of ['--key-shadow', '--key-fill-shadow', '--panel-shadow', '--well-shadow']) {
      expect(depth).toContain(`box-shadow: var(${token})`)
    }
    expect(depth).not.toMatch(/^@layer/m)
    expect(css.slice(to)).not.toContain('box-shadow: var(--key-shadow)')
  })

  it('light, dark and the light reset each define every phone depth value', () => {
    const css = readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8')
    for (const name of ['--key-a', '--key-shadow', '--key-fill-shadow', '--key-down-shadow', '--well-shadow', '--panel-shadow', '--m-tray']) {
      expect(css.match(new RegExp(`^\\s+${name}:`, 'gm')), name).toHaveLength(3)
    }
  })
})
