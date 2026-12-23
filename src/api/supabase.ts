import { createClient } from '@supabase/supabase-js'
import { sendForm, type Api } from './types.ts'

export function supabaseApi(url: string, anonKey: string): Api {
  // PKCE returns ?code= in the query, which does not collide with the #/ routes
  const client = createClient(url, anonKey, { auth: { flowType: 'pkce' } })

  const rpc = async <T>(fn: string, args?: Record<string, unknown>) => {
    const { data, error } = await client.rpc(fn, args)
    if (error) throw new Error(error.message)
    return data as T
  }

  const signIn = async () => {
    const { data, error } = await client.auth.getSession()
    // never replace a stored user just because refreshing it failed: that would lose their letters
    if (error) throw new Error('connect')
    if (data.session) return
    if ((await client.auth.signInAnonymously()).error) throw new Error('connect')
  }
  // shared, so two callers at once cannot create two users
  let connecting: Promise<void> | null = null

  return {
    connect: () => (connecting ??= signIn().finally(() => (connecting = null))),
    status: () => rpc('my_status'),
    open: () => rpc('open_letter'),
    inbox: () => rpc('inbox'),
    image: async (path) => {
      const { data, error } = await client.storage.from('letter-images').download(path)
      if (error) throw new Error('failed')
      return data
    },
    send: async (body, image) => {
      const { error } = await client.functions.invoke('send-letter', { body: sendForm(body, image) })
      if (!error) return
      const response = (error as { context?: unknown }).context
      const detail = response instanceof Response ? await response.json().catch(() => null) : null
      throw new Error(detail?.error ?? 'failed')
    },
  }
}
