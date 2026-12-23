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

  return {
    signedIn: async () => !!(await client.auth.getSession()).data.session,
    signIn: async () => {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + import.meta.env.BASE_URL,
          queryParams: { prompt: 'select_account' },
        },
      })
      if (error) throw new Error('failed')
    },
    signOut: async () => {
      await client.auth.signOut()
    },
    status: () => rpc('my_status'),
    open: () => rpc('open_letter'),
    inbox: () => rpc('inbox'),
    report: (id) => rpc('report_letter', { p_letter_id: id }),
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
