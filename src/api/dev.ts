// Talks to dev/backend.ts. Only reachable in development builds.
import { sendForm, type Api } from './types.ts'

const KEY = 'dev-user'

async function request(path: string, init: RequestInit = {}) {
  const uid = sessionStorage.getItem(KEY)
  const response = await fetch(`/__dev${path}`, { ...init, headers: uid ? { 'x-dev-user': uid } : {} })
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? 'failed')
  return response
}
const post = async (path: string, body: unknown) =>
  (await request(path, { method: 'POST', body: JSON.stringify(body) })).json()
const rpc = (fn: string, ...args: unknown[]) => post('/rpc', { fn, args })

export const devApi: Api = {
  devUsers: ['garam', 'nari'],
  signedIn: async () => !!sessionStorage.getItem(KEY),
  signIn: async (name) => sessionStorage.setItem(KEY, (await post('/login', { name })).uid),
  signOut: async () => sessionStorage.removeItem(KEY),
  status: () => rpc('my_status'),
  open: () => rpc('open_letter'),
  inbox: () => rpc('inbox'),
  report: (id) => rpc('report_letter', id),
  image: async (path) => (await request(`/image?path=${encodeURIComponent(path)}`)).blob(),
  send: async (body, image) => void (await request('/send', { method: 'POST', body: sendForm(body, image) })),
}
