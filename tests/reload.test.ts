import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Api, Letter } from '../src/api/types.ts'
import { Opener } from '../src/screens/Opener.tsx'

// What a page shows when it loads again after an open was started. Clicks and motion: screenshots/reload.mjs.
const letter = (id: string): Letter => ({ id, body: `편지 ${id}`, image_path: null, opened_at: '', is_default: true })
const page = (letters: Letter[]) =>
  renderToStaticMarkup(createElement(Opener, { api: {} as Api, letters, remaining: 0, onChange: async () => {} }))

const storage = new Map<string, string>()
beforeEach(() => {
  storage.clear()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('reload while a letter is opening', () => {
  it('shows the letter the server delivered, without the arrival motion', () => {
    storage.set('opening', 'old')
    const html = page([letter('new'), letter('old')])
    expect(html).toContain('편지 new')
    expect(html).not.toContain('arrived')
  })

  it('shows a first letter too, when the inbox was empty before', () => {
    storage.set('opening', '')
    expect(page([letter('new')])).toContain('편지 new')
  })

  it('keeps the envelope when no letter was delivered', () => {
    storage.set('opening', 'old')
    expect(page([letter('old')])).not.toContain('편지 old')
    storage.set('opening', '')
    expect(page([])).toContain('envelope-button')
  })

  it('keeps the envelope on an ordinary load', () => {
    expect(page([letter('old')])).not.toContain('편지 old')
  })

  it('still loads when storage is blocked', () => {
    vi.stubGlobal('sessionStorage', undefined)
    expect(page([letter('old')])).toContain('envelope-button')
  })
})
