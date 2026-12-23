import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'

const read = (file: string) => fs.readFileSync(path.resolve(import.meta.dirname, '..', file), 'utf8')

/** Runs public/theme.js against a fake page and returns the theme it picked. */
function themeFor(deviceDark: boolean, storage: 'blocked' | string | null) {
  const root = { dataset: {} as Record<string, string> }
  const window = {
    matchMedia: () => ({ matches: deviceDark, addEventListener: () => {} }),
    get localStorage() {
      if (storage === 'blocked') throw new Error('SecurityError')
      return { getItem: () => storage }
    },
  }
  vm.runInNewContext(read('public/theme.js'), { window, document: { documentElement: root } })
  return root.dataset.theme
}

describe('first theme', () => {
  it('follows the device', () => {
    expect(themeFor(true, null)).toBe('dark')
    expect(themeFor(false, null)).toBe('light')
  })

  it('prefers the saved choice', () => {
    expect(themeFor(true, 'light')).toBe('light')
    expect(themeFor(false, 'dark')).toBe('dark')
  })

  it('falls back to the device when storage is broken or blocked', () => {
    expect(themeFor(true, 'purple')).toBe('dark')
    expect(themeFor(false, '{')).toBe('light')
    expect(themeFor(true, 'blocked')).toBe('dark')
    expect(themeFor(false, 'blocked')).toBe('light')
  })
})

describe('contrast (WCAG AA)', () => {
  const css = read('src/styles/tokens.css')
  const colors = (selector: string) => {
    const start = css.indexOf(`${selector} {`)
    const block = css.slice(start, css.indexOf('}', start))
    return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]))
  }
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi! + 0.05) / (lo! + 0.05)
  }

  const light = colors(':root')
  it.each([
    ['light', light],
    ['dark', { ...light, ...colors(":root[data-theme='dark']") }],
  ])('%s theme', (_name, c) => {
    for (const background of [c.bg!, c.surface!]) {
      for (const text of [c.ink!, c.soft!, c.danger!]) expect(ratio(text, background)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(c.focus!, background)).toBeGreaterThanOrEqual(3)
    }
    // main button: surface-colored text on ink
    expect(ratio(c.surface!, c.ink!)).toBeGreaterThanOrEqual(4.5)
  })
})
