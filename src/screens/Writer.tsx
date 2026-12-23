import { useEffect, useState } from 'react'
import { MAX_BODY } from '../../supabase/functions/_shared/send.ts'
import type { Api } from '../api/types.ts'
import { reencode, TYPES } from '../image.ts'
import { message } from '../messages.ts'

export function Writer({ api, onSent }: { api: Api; onSent: () => Promise<void> }) {
  const [body, setBody] = useState('')
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const length = [...body].length

  useEffect(() => () => void (photo && URL.revokeObjectURL(photo.url)), [photo])

  const attach = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    input.value = '' // so the same file can be picked again
    if (!file) return
    setError('')
    setBusy(true)
    try {
      const blob = await reencode(file)
      setPhoto({ blob, url: URL.createObjectURL(blob) })
    } catch (caught) {
      setError(message(caught))
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setSent(false)
    if (!body.trim()) return setError(message(new Error('empty')))
    if (length > MAX_BODY) return setError(message(new Error('too_long')))
    setBusy(true)
    try {
      await api.send(body, photo?.blob ?? null)
      setBody('')
      setPhoto(null)
      setSent(true)
      await onSent()
    } catch (caught) {
      // the text stays so the writer can fix it
      setError(message(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="write-title">
      <h2 id="write-title" className="hand">
        나도 한 통 남기기
      </h2>
      <p className="soft">고마웠던 일, 응원하는 말, 새해 인사 무엇이든 좋아요.</p>
      <form onSubmit={submit} noValidate>
        <div className="paper">
          <label htmlFor="body" className="visually-hidden">
            편지 내용
          </label>
          <textarea
            id="body"
            className="hand"
            rows={5}
            value={body}
            onChange={(e) => {
              setBody(e.target.value)
              setSent(false)
            }}
            aria-describedby="count anonymity"
            aria-invalid={length > MAX_BODY}
          />
          {photo && (
            <div className="attached">
              <img src={photo.url} alt="붙인 사진 미리보기" />
              <button type="button" className="link" onClick={() => setPhoto(null)}>
                사진 떼기
              </button>
            </div>
          )}
          <div className="row">
            <label className="file">
              <input type="file" accept={TYPES.join(',')} onChange={(e) => attach(e.target)} disabled={busy} />
              <span>{photo ? '사진 바꾸기' : '사진 붙이기'}</span>
            </label>
            <span id="count" className={length > MAX_BODY ? 'danger' : 'soft'}>
              {length}/{MAX_BODY}
            </span>
          </div>
        </div>
        <p id="anonymity" className="soft note">
          받는 사람에게는 익명이지만, 신고되면 운영자가 작성자를 확인할 수 있어요.
        </p>
        {error && <p role="alert">{error}</p>}
        <p role="status" className="center">
          {sent && '편지를 보냈어요. 마음을 나눠 줘서 고마워요.'}
        </p>
        <p className="center">
          <button className="button" disabled={busy}>
            편지 보내기
          </button>
        </p>
      </form>
    </section>
  )
}
