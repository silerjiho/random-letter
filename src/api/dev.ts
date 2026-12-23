// Talks to dev/backend.ts. Only reachable in development builds.
import { sendForm, type Api } from './types.ts'

const KEY = 'dev-user'

async function request(path: string, init: RequestInit = {}) {
  const uid = localStorage.getItem(KEY)
  const response = await fetch(`/__dev${path}`, { ...init, headers: uid ? { 'x-dev-user': uid } : {} })
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? 'failed')
  return response
}
const rpc = async (fn: string) =>
  (await request('/rpc', { method: 'POST', body: JSON.stringify({ fn }) })).json()

let connecting: Promise<void> | null = null
const signIn = async () => {
  const { uid } = await (await request('/session', { method: 'POST' })).json()
  localStorage.setItem(KEY, uid)
}

export const devApi: Api = {
  connect: () => (connecting ??= signIn().finally(() => (connecting = null))),
  status: () => rpc('my_status'),
  open: () => rpc('open_letter'),
  inbox: () => rpc('inbox'),
  image: async (path) => (await request(`/image?path=${encodeURIComponent(path)}`)).blob(),
  send: async (body, image) => void (await request('/send', { method: 'POST', body: sendForm(body, image) })),
}
