import type { Api } from '../api/types.ts'
import { Envelope } from './Envelope.tsx'

type Props = { api: Api; error: string; onSignIn: (devUser?: string) => void }

export function SignIn({ api, error, onSignIn }: Props) {
  return (
    <main className="column center">
      <div className="envelope-button">
        <Envelope />
      </div>
      <h1 className="hand title">랜덤 편지</h1>
      <p className="soft">한 해의 끝에, 이름 없이 편지 한 통씩 주고받아요.</p>
      {error && <p role="alert">{error}</p>}
      {api.devUsers ? (
        api.devUsers.map((name) => (
          <p key={name}>
            <button type="button" className="button" onClick={() => onSignIn(name)}>
              개발용 계정 {name}로 로그인
            </button>
          </p>
        ))
      ) : (
        <p>
          <button type="button" className="button" onClick={() => onSignIn()}>
            Google 계정으로 로그인
          </button>
        </p>
      )}
    </main>
  )
}
