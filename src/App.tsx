import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Api, Letter } from './api/types.ts'
import { message } from './messages.ts'
import { LetterCard } from './screens/LetterCard.tsx'
import { Opener } from './screens/Opener.tsx'
import { SignIn } from './screens/SignIn.tsx'
import { Writer } from './screens/Writer.tsx'

// hash routes: refresh works on GitHub Pages without server rewrites
const subscribe = (changed: () => void) => {
  window.addEventListener('hashchange', changed)
  return () => window.removeEventListener('hashchange', changed)
}
const useRoute = () => useSyncExternalStore(subscribe, () => (window.location.hash === '#/inbox' ? 'inbox' : 'home'))

type Data = { remaining: number; letters: Letter[] }

// a failed Google sign-in comes back as ?error=...
const redirectError = () =>
  new URLSearchParams(window.location.search).has('error') ? message(new Error('not_allowed')) : ''

export function App({ api }: { api: Api }) {
  const route = useRoute()
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState(redirectError)
  const [notice, setNotice] = useState('')
  const [openerKey, setOpenerKey] = useState(0)
  const inboxTitle = useRef<HTMLHeadingElement>(null)

  const load = useCallback(async () => {
    try {
      if (!(await api.signedIn())) return setSignedIn(false)
      const [status, letters] = await Promise.all([api.status(), api.inbox()])
      setData({ remaining: status.remaining, letters })
      setSignedIn(true)
      setError('')
    } catch (caught) {
      setError(message(caught))
      if (caught instanceof Error && caught.message === 'not_allowed') await api.signOut()
      setSignedIn(await api.signedIn())
    }
  }, [api])

  useEffect(() => {
    // the first load reads from the server, so state changes only after it answers
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    document.title = route === 'inbox' ? '받은 편지 - 랜덤 편지' : '랜덤 편지'
    inboxTitle.current?.focus()
  }, [route, data !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  if (signedIn === null) return <p className="column center">불러오는 중이에요.</p>
  if (!signedIn) {
    return (
      <SignIn
        api={api}
        error={error}
        onSignIn={(name) => api.signIn(name).then(load, (caught) => setError(message(caught)))}
      />
    )
  }
  if (!data) {
    return (
      <main className="column center">
        <p role="alert">{error}</p>
        <button type="button" className="button" onClick={load}>
          다시 불러오기
        </button>
      </main>
    )
  }

  const signOut = async () => {
    await api.signOut()
    setData(null)
    setSignedIn(false)
  }

  return (
    <>
      <header>
        <a className="brand hand" href="#/">
          랜덤 편지
        </a>
        <nav aria-label="주 메뉴">
          <a href="#/inbox" aria-current={route === 'inbox' ? 'page' : undefined}>
            받은 편지 {data.letters.length}
          </a>
          <button type="button" className="link" onClick={signOut}>
            로그아웃
          </button>
        </nav>
      </header>
      <main className="column">
        {error && <p role="alert">{error}</p>}
        {/* home stays mounted so a half-written letter survives a visit to the inbox */}
        <div hidden={route !== 'home'}>
          <Opener key={openerKey} api={api} remaining={data.remaining} onChange={load} />
          <Writer api={api} onSent={load} />
        </div>
        {route === 'inbox' && (
          <section aria-labelledby="inbox-title">
            <h1 id="inbox-title" ref={inboxTitle} tabIndex={-1} className="hand title center">
              받은 편지
            </h1>
            <p role="status" className="center">
              {notice}
            </p>
            {data.letters.length === 0 && (
              <p className="soft center">
                아직 받은 편지가 없어요. <a href="#/">첫 편지 열러 가기</a>
              </p>
            )}
            {data.letters.map((letter) => (
              <LetterCard
                key={letter.id}
                api={api}
                letter={letter}
                onReported={() => {
                  setNotice('신고한 편지를 숨겼어요.')
                  setOpenerKey((key) => key + 1) // the home screen may be showing it too
                  void load()
                }}
              />
            ))}
          </section>
        )}
      </main>
    </>
  )
}
