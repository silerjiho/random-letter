import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Options = { api?: boolean; reducedMotion?: boolean; storageBlocked?: boolean }

/** A page with just what toggleTheme touches. Transition callbacks wait until flush(). */
async function page({ api = true, reducedMotion = false, storageBlocked = false }: Options = {}) {
  vi.resetModules()
  const listeners = new Set<(event: object) => void>()
  const root = {
    dataset: { theme: 'light' } as Record<string, string>,
    style: { setProperty: vi.fn() },
    addEventListener: (_type: string, listener: (event: object) => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: object) => void) => listeners.delete(listener),
  }
  const finishers: (() => void)[] = []
  const pending: (() => void)[] = []
  const start = vi.fn((update: () => void) => {
    pending.push(update)
    // a skipped transition rejects these; toggleTheme must handle it
    return { ready: Promise.reject(new Error('AbortError')), finished: new Promise<void>((done) => finishers.push(done)) }
  })
  const saved: string[] = []
  vi.stubGlobal('document', { documentElement: root, ...(api ? { startViewTransition: start } : {}) })
  vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 800, matchMedia: () => ({ matches: reducedMotion }) })
  vi.stubGlobal('localStorage', {
    setItem: (_key: string, value: string) => {
      if (storageBlocked) throw new Error('SecurityError')
      saved.push(value)
    },
  })
  const { toggleTheme, coverRadius } = await import('../src/theme.ts')
  const button = { getBoundingClientRect: () => ({ left: 900, top: 20, right: 940, bottom: 60, width: 40, height: 40 }) } as Element
  return {
    press: () => toggleTheme(button),
    /** A mouse press that the browser delivered to <html> because a transition is running. */
    pressPage: (clientX: number, clientY: number) => listeners.forEach((l) => l({ target: root, clientX, clientY })),
    finish: async () => {
      finishers.splice(0).forEach((done) => done())
      await Promise.resolve()
    },
    listening: () => listeners.size,
    flush: () => pending.splice(0).forEach((update) => update()),
    theme: () => root.dataset.theme,
    saved,
    start,
    coverRadius,
  }
}

describe('toggle', () => {
  beforeEach(() => vi.unstubAllGlobals())
  afterEach(() => vi.unstubAllGlobals())

  it('switches through a view transition and saves the choice', async () => {
    const p = await page()
    p.press()
    p.flush()
    expect([p.theme(), p.saved.at(-1), p.start.mock.calls.length]).toEqual(['dark', 'dark', 1])
  })

  it('ends on the last choice after quick presses', async () => {
    const p = await page()
    p.press()
    p.press()
    p.press()
    p.flush()
    expect([p.theme(), p.saved.at(-1)]).toEqual(['dark', 'dark'])
    p.press()
    p.press()
    p.flush()
    expect(p.theme()).toBe('dark')
  })

  it('counts a press on the button while the circle is still spreading', async () => {
    const p = await page()
    p.press()
    p.pressPage(10, 10)
    p.flush()
    expect(p.theme()).toBe('dark')
    p.pressPage(920, 40)
    p.flush()
    expect(p.theme()).toBe('light')
    await p.finish()
    expect(p.listening()).toBe(0)
  })

  it.each([
    ['without the API', { api: false }],
    ['with reduced motion', { reducedMotion: true }],
  ])('switches at once %s', async (_name, options) => {
    const p = await page(options)
    p.press()
    expect(p.theme()).toBe('dark')
    expect(p.start).not.toHaveBeenCalled()
  })

  it('still switches when storage is blocked', async () => {
    const p = await page({ storageBlocked: true, api: false })
    p.press()
    p.press()
    p.press()
    expect(p.theme()).toBe('dark')
  })

  it('reaches the farthest corner, also from a button scrolled off screen', async () => {
    const { coverRadius } = await page()
    for (const [x, y] of [[920, 40], [40, 700], [500, -600]] as const) {
      for (const [cx, cy] of [[0, 0], [1000, 0], [0, 800], [1000, 800]] as const) {
        expect(coverRadius(x, y, 1000, 800)).toBeGreaterThanOrEqual(Math.hypot(cx - x, cy - y))
      }
    }
  })
})
