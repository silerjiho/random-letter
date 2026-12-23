import { useEffect, useRef, useState } from 'react'
import type { Api, Letter } from '../api/types.ts'

function Photo({ api, path }: { api: Api; path: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    let alive = true
    let made: string | undefined
    api.image(path).then(
      (blob) => {
        if (!alive) return
        made = URL.createObjectURL(blob)
        setUrl(made)
      },
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [api, path])

  if (failed) return <span className="soft">사진을 불러오지 못했어요.</span>
  if (!url) return null
  return (
    <>
      <span className="stamp-shadow">
        <button type="button" className="stamp" onClick={() => dialog.current?.showModal()}>
          <img src={url} alt="첨부 사진 크게 보기" />
        </button>
      </span>
      <dialog ref={dialog} aria-label="첨부 사진">
        <img src={url} alt="편지에 첨부된 사진" />
        <form method="dialog">
          <button className="button">닫기</button>
        </form>
      </dialog>
    </>
  )
}

export function LetterCard({ api, letter }: { api: Api; letter: Letter }) {
  return (
    <article className="paper letter">
      <p className="hand">{letter.body}</p>
      <footer>
        <span className="soft">{letter.is_default ? '편지함이 준비한 편지' : '어느 동료가'}</span>
        {letter.image_path && <Photo api={api} path={letter.image_path} />}
      </footer>
    </article>
  )
}
