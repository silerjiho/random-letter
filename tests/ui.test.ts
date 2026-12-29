import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { InboxToggle } from '../src/screens/InboxToggle.tsx'
import { Toast } from '../src/screens/Toast.tsx'

// static markup only: the timer and the clicks are checked in a browser (screenshots/toast.mjs)
const toast = (sends: number) => renderToStaticMarkup(createElement(Toast, { sends, onClose: () => {} }))
const inbox = (open: boolean) => renderToStaticMarkup(createElement(InboxToggle, { open, count: 2 }))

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
