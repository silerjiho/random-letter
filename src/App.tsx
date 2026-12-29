import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Api, Letter } from './api/types.ts'
import { message } from './messages.ts'
import { BrandLink } from './screens/BrandLink.tsx'
import { InboxToggle } from './screens/InboxToggle.tsx'
import { LetterCard } from './screens/LetterCard.tsx'
import { Opener } from './screens/Opener.tsx'
import { ThemeToggle } from './screens/ThemeToggle.tsx'
import { Toast } from './screens/Toast.tsx'
import { Writer } from './screens/Writer.tsx'

// hash routes: refresh works on GitHub Pages without server rewrites
const subscribe = (changed: () => void) => {
  window.addEventListener('hashchange', changed)
  return () => window.removeEventListener('hashchange', changed)
}
const useRoute = () => useSyncExternalStore(subscribe, () => (window.location.hash === '#/inbox' ? 'inbox' : 'home'))

type Data = { remaining: number; letters: Letter[] }

export function App({ api }: { api: Api }) {
  const route = useRoute()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const inboxTitle = useRef<HTMLHeadingElement>(null)
  const [sends, setSends] = useState(0) // 0 hides the toast
  const closeToast = useCallback(() => setSends(0), [])

  const load = useCallback(async () => {
    setError('')
    try {
      await api.connect()
      const [status, letters] = await Promise.all([api.status(), api.inbox()])
      setData({ remaining: status.remaining, letters })
    } catch (caught) {
      setError(message(caught))
    }
  }, [api])

  useEffect(() => {
    // the first load reads from the server, so state changes only after it answers
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    document.title = route === 'inbox' ? '받은 편지 - 랜덤 편지' : '랜덤 편지'
    // the header toggle keeps focus, so the same key press closes the inbox again
    if (!document.activeElement?.hasAttribute('aria-expanded')) inboxTitle.current?.focus()
  }, [route, data !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) {
    return (
      <>
        <header>
          <BrandLink />
          <ThemeToggle />
        </header>
        <main className="column center">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button type="button" className="button" onClick={load}>
                다시 시도
              </button>
            </>
          ) : (
            <p role="status">불러오는 중이에요.</p>
          )}
        </main>
      </>
    )
  }

  return (
    <>
      <header>
        <BrandLink />
        <nav aria-label="주 메뉴">
          <InboxToggle open={route === 'inbox'} count={data.letters.length} />
          <ThemeToggle />
        </nav>
      </header>
      <main className="column">
        {error && <p role="alert">{error}</p>}
        {/* home stays mounted so a half-written letter survives a visit to the inbox */}
        <div hidden={route !== 'home'}>
          <Opener api={api} letters={data.letters} remaining={data.remaining} onChange={load} />
          <Writer
            api={api}
            onSent={() => {
              setSends((n) => n + 1)
              return load()
            }}
          />
        </div>
        {route === 'inbox' && (
          <section aria-labelledby="inbox-title">
            <h1 id="inbox-title" ref={inboxTitle} tabIndex={-1} className="hand title center">
              받은 편지
            </h1>
            <p className="soft center">받은 편지 목록은 이 브라우저에만 남아요.</p>
            {data.letters.length === 0 && (
              <p className="soft center">
                아직 받은 편지가 없어요. <a href="#/">첫 편지 열러 가기</a>
              </p>
            )}
            {data.letters.map((letter) => (
              <LetterCard key={letter.id} api={api} letter={letter} />
            ))}
          </section>
        )}
      </main>
      {/* outside main, so it shows even if the inbox is opened while a letter is on its way */}
      <Toast sends={sends} onClose={closeToast} />
    </>
  )
}
