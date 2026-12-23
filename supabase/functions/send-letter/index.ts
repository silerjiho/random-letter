// Thin Deno wrapper around _shared/send.ts.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handleSend } from '../_shared/send.ts'

declare const Deno: {
  env: { get: (name: string) => string | undefined }
  serve: (handler: (request: Request) => Promise<Response>) => void
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})
const bucket = () => db.storage.from('letter-images')
const check = <T>({ data, error }: { data: T; error: unknown }): T => {
  if (error) throw error
  return data
}

Deno.serve((request) =>
  handleSend(request, {
    userId: async (req) => {
      const token = req.headers.get('authorization')?.replace(/^Bearer /i, '')
      if (!token) return null
      const { data } = await db.auth.getUser(token)
      return data.user?.id ?? null
    },
    isMember: async (uid) => check(await db.rpc('is_member', { p_uid: uid })) === true,
    wordFilters: async () => check(await db.from('word_filters').select('word, allowed').limit(10000)) ?? [],
    upload: async (path, bytes) => {
      check(await bucket().upload(path, bytes, { contentType: 'image/jpeg' }))
    },
    remove: async (path) => {
      check(await bucket().remove([path]))
    },
    createLetter: async (uid, body, imagePath) => {
      check(await db.rpc('create_letter', { p_author: uid, p_body: body, p_image_path: imagePath }))
    },
  }),
)
