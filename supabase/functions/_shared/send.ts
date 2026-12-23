// The send-letter request handler. Runtime-neutral so the Edge Function, the dev backend and tests share it.
import { hasProfanity, type WordFilter } from './profanity.ts'

export const MAX_BODY = 500
export const MAX_STORED_IMAGE = 600 * 1024
const MAX_REQUEST = 1024 * 1024

export type SendDeps = {
  userId: (request: Request) => Promise<string | null>
  isMember: (uid: string) => Promise<boolean>
  wordFilters: () => Promise<WordFilter[]>
  upload: (path: string, bytes: Uint8Array<ArrayBuffer>) => Promise<void>
  remove: (path: string) => Promise<void>
  createLetter: (uid: string, body: string, imagePath: string | null) => Promise<void>
}

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, error?: string) =>
  Response.json(error ? { error } : { ok: true }, { status, headers })

// Browsers always re-encode to JPEG, so only a real JPEG is accepted.
const isJpeg = (b: Uint8Array) =>
  b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b.at(-2) === 0xff && b.at(-1) === 0xd9

export async function handleSend(request: Request, deps: SendDeps): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  if (request.method !== 'POST') return reply(405, 'method')
  try {
    const uid = await deps.userId(request)
    if (!uid) return reply(401, 'unauthorized')
    if (!(await deps.isMember(uid))) return reply(403, 'not_allowed')

    if (Number(request.headers.get('content-length')) > MAX_REQUEST) return reply(413, 'image_too_large')
    const form = await request.formData().catch(() => null)
    const text = form?.get('body')
    if (!form || typeof text !== 'string') return reply(400, 'empty')
    // multipart turns newlines into CRLF; count them as one character, like the textarea does
    const body = text.replace(/\r\n?/g, '\n').trim()
    if (!body) return reply(400, 'empty')
    if ([...body].length > MAX_BODY) return reply(400, 'too_long')
    if (hasProfanity(body, await deps.wordFilters())) return reply(422, 'profanity')

    const image = form.get('image')
    let path: string | null = null
    if (image !== null) {
      if (typeof image === 'string') return reply(400, 'bad_image')
      if (image.size > MAX_STORED_IMAGE) return reply(413, 'image_too_large')
      const bytes = new Uint8Array(await image.arrayBuffer())
      if (!isJpeg(bytes)) return reply(400, 'bad_image')
      // random name: nothing about the author may appear in the path
      path = `${crypto.randomUUID()}.jpg`
      await deps.upload(path, bytes)
    }
    try {
      await deps.createLetter(uid, body, path)
    } catch (error) {
      if (path) await deps.remove(path)
      throw error
    }
    return reply(200)
  } catch (error) {
    console.error(error)
    return reply(500, 'failed')
  }
}
