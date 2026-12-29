import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BrandLink } from '../src/screens/BrandLink.tsx'
import { InboxToggle } from '../src/screens/InboxToggle.tsx'
import { Toast } from '../src/screens/Toast.tsx'

// static markup only: the timer and the clicks are checked in a browser (screenshots/toast.mjs)
const toast = (sends: number) => renderToStaticMarkup(createElement(Toast, { sends, onClose: () => {} }))
const inbox = (open: boolean) => renderToStaticMarkup(createElement(InboxToggle, { open, count: 2 }))

describe('brand link', () => {
  // no hash in the address, so the browser always loads the page again instead of jumping
  it('points at the app base path without a hash', () => {
    expect(renderToStaticMarkup(createElement(BrandLink))).toBe('<a class="brand hand" href="/">랜덤 편지</a>')
  })
})

describe('sent toast', () => {
  it('keeps an empty live region before anything is sent', () => {
    expect(toast(0)).toBe('<p role="status" class="toast"></p>')
  })

  it('says the letter was sent', () => {
    expect(toast(1)).toBe('<p role="status" class="toast"><span>편지를 보냈어요</span></p>')
  })
})

describe('inbox toggle', () => {
  it('opens the inbox when closed', () => {
    expect(inbox(false)).toBe('<a href="#/inbox" aria-expanded="false">받은 편지 2</a>')
  })

  it('goes back home when open', () => {
    expect(inbox(true)).toBe('<a href="#/" aria-expanded="true">받은 편지 2</a>')
  })
})
