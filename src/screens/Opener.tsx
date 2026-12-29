import { useEffect, useRef, useState } from 'react'
import type { Api, Letter } from '../api/types.ts'
import { message } from '../messages.ts'
import { shown, startOpening, unshown } from '../opening.ts'
import { Envelope } from './Envelope.tsx'
import { LetterCard } from './LetterCard.tsx'

const OPEN_MS = 800

type Props = { api: Api; letters: Letter[]; remaining: number; onChange: () => Promise<void> }

export function Opener({ api, letters, remaining, onChange }: Props) {
  const [letter, setLetter] = useState<Letter | null>(null)
  const [opening, setOpening] = useState(false)
  const [empty, setEmpty] = useState(false)
  const [error, setError] = useState('')
  // true only while the arrival motion is still to run; a class left on would replay it after every inbox visit
  const [arriving, setArriving] = useState(false)
  const view = useRef<HTMLDivElement>(null)
  const pressed = useRef(false) // focus follows a press, not a page load

  // a letter delivered to a page that was reloaded before showing it appears as it is, with no motion
  const missed = letter || opening ? null : unshown(letters)
  if (missed) setLetter(missed)

  useEffect(() => {
    if (letter && pressed.current) view.current?.focus({ preventScroll: true })
  }, [letter])

  useEffect(() => {
    if (letter && !arriving) shown()
  }, [letter, arriving])

  const open = async () => {
    setOpening(true)
    setError('')
    startOpening(letters)
    pressed.current = true
    try {
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const [result] = await Promise.all([api.open(), new Promise((r) => setTimeout(r, still ? 0 : OPEN_MS))])
      if (result.status === 'opened') {
        setArriving(!still)
        setLetter(result.letter)
      } else setEmpty(result.status === 'empty')
      await onChange()
    } catch (caught) {
      setError(message(caught))
    } finally {
      setOpening(false)
    }
  }

  if (letter) {
    return (
      <section aria-label="방금 연 편지">
        <div
          ref={view}
          tabIndex={-1}
          className={arriving ? 'arrived' : undefined}
          onAnimationEnd={() => setArriving(false)}
        >
          <LetterCard api={api} letter={letter} />
        </div>
        {remaining > 0 && (
          <p className="center">
            <button
              type="button"
              className="link"
              onClick={() => {
                shown()
                setArriving(false)
                setLetter(null)
              }}
            >
              다음 봉투 보기
            </button>
          </p>
        )}
      </section>
    )
  }

  const canOpen = remaining > 0 && !empty
  const [title, hint] = empty
    ? ['지금은 열 편지가 없어요', '새 편지가 도착하면 열 수 있어요. 조금 뒤에 다시 들러 주세요.']
    : canOpen
      ? ['편지가 한 통 도착했어요', '봉투를 누르면 열려요. 누가 썼는지는 비밀이에요.']
      : ['다음 편지는 잠시 봉해 둘게요', '아래에서 편지를 한 통 보내면 새 편지를 열 수 있어요.']

  return (
    <section className="center" aria-labelledby="open-title">
      {canOpen ? (
        <button
          type="button"
          className={opening ? 'envelope-button opening' : 'envelope-button'}
          onClick={open}
          disabled={opening}
          aria-label="봉투를 열어 편지 읽기"
        >
          <Envelope />
        </button>
      ) : (
        <div className="envelope-button sealed">
          <Envelope />
        </div>
      )}
      <h1 id="open-title" className="hand title">
        {title}
      </h1>
      <p className="soft">{hint}</p>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
