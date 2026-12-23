// Development-only fake of Supabase, served by the Vite dev server. It runs the real migrations on a
// temporary Postgres and the real send handler; only sign-in and file storage are faked.
import type { IncomingMessage, ServerResponse } from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'
import { handleSend } from '../supabase/functions/_shared/send.ts'
import { asRole, startPg } from './pg.ts'

const DOMAIN = 'example.com'
const RPC: Record<string, string> = {
  my_status: 'select public.my_status() as r',
  open_letter: 'select public.open_letter() as r',
  inbox: "select coalesce(jsonb_agg(i), '[]') as r from public.inbox() i",
  report_letter: 'select public.report_letter($1) as r',
}

async function createBackend() {
  const db = await startPg()
  const client = await db.connect()
  const images = new Map<string, Uint8Array<ArrayBuffer>>()

  await db.admin.query("insert into public.app_config values ('allowed_domain', $1)", [DOMAIN])
  // the real lists if the owner has them, otherwise harmless samples
  const seed = path.resolve(import.meta.dirname, '../private/load.sql')
  if (fs.existsSync(seed)) await db.admin.query(fs.readFileSync(seed, 'utf8'))
  else {
    await db.admin.query(`
      insert into public.letters (body) values ('올 한 해도 고생 많았어요. 따뜻한 연말 보내세요.'), ('새해에는 좋은 일이 더 많기를 바라요.');
      insert into public.word_filters values ('시발', false), ('ㅅㅂ', false), ('시발점', true);`)
  }

  let queue = Promise.resolve<unknown>(null)
  // one connection, so run requests one after another
  const serial = <T>(fn: () => Promise<T>) => {
    const next = queue.then(fn, fn)
    queue = next.catch(() => {})
    return next
  }
  const as = <T>(role: 'authenticated' | 'service_role', uid: string | null, sql: string, args: unknown[] = []) =>
    serial(() => asRole(client, role, uid, async () => (await client.query(sql, args)).rows as T[]))

  const login = async (name: string) => {
    const email = `${name.replace(/\W/g, '')}@${DOMAIN}`
    const { rows } = await serial(() =>
      client.query(
        `insert into auth.users (email, email_confirmed_at, raw_app_meta_data)
         values ($1, now(), '{"providers":["google"]}') on conflict (email) do update set email = excluded.email returning id`,
        [email],
      ),
    )
    return rows[0].id as string
  }

  const send = (request: Request, uid: string | null) =>
    handleSend(request, {
      userId: async () => uid,
      isMember: async (id) => (await as<{ r: boolean }>('service_role', null, 'select public.is_member($1) as r', [id]))[0]!.r,
      wordFilters: () => as('service_role', null, 'select word, allowed from public.word_filters'),
      upload: async (name, bytes) => {
        images.set(name, bytes)
        await serial(() => client.query("insert into storage.objects (bucket_id, name) values ('letter-images', $1)", [name]))
      },
      remove: async (name) => void images.delete(name),
      createLetter: async (id, body, image) =>
        void (await as('service_role', null, 'select public.create_letter($1, $2, $3)', [id, body, image])),
    })

  const readImage = async (uid: string, name: string) => {
    const rows = await as('authenticated', uid, 'select 1 from storage.objects where name = $1', [name])
    return rows.length ? images.get(name) : undefined
  }

  return { db, as, login, send, readImage }
}

const readBody = async (req: IncomingMessage) => {
  const parts: Buffer[] = []
  for await (const part of req) parts.push(part as Buffer)
  return Buffer.concat(parts)
}

const json = (res: ServerResponse, status: number, value: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(value))
}

export function devBackend(): Plugin {
  return {
    name: 'dev-backend',
    apply: 'serve',
    async configureServer(server) {
      if (server.config.env.VITE_SUPABASE_URL || process.env.VITEST) return
      const backend = await createBackend()
      server.httpServer?.once('close', () => void backend.db.stop())
      for (const signal of ['SIGINT', 'SIGTERM'] as const) {
        process.once(signal, () => void backend.db.stop().finally(() => process.exit()))
      }

      server.middlewares.use('/__dev', async (req, res) => {
        try {
          const url = new URL(req.url ?? '/', 'http://localhost')
          const uid = (req.headers['x-dev-user'] as string | undefined) ?? null
          if (url.pathname === '/login') {
            const { name } = JSON.parse(String(await readBody(req)))
            return json(res, 200, { uid: await backend.login(name) })
          }
          if (url.pathname === '/send') {
            const request = new Request(url, {
              method: req.method,
              headers: { 'content-type': req.headers['content-type'] ?? '' },
              body: new Uint8Array(await readBody(req)),
            })
            const response = await backend.send(request, uid)
            return json(res, response.status, await response.json())
          }
          if (url.pathname === '/image' && uid) {
            const bytes = await backend.readImage(uid, url.searchParams.get('path') ?? '')
            if (!bytes) return json(res, 404, { error: 'not_found' })
            res.writeHead(200, { 'content-type': 'image/jpeg' })
            return res.end(bytes)
          }
          if (url.pathname === '/rpc') {
            const { fn, args = [] } = JSON.parse(String(await readBody(req)))
            const sql = RPC[fn]
            if (!sql) return json(res, 404, { error: 'not_found' })
            const [row] = await backend.as<{ r: unknown }>('authenticated', uid, sql, args)
            return json(res, 200, row?.r ?? null)
          }
          json(res, 404, { error: 'not_found' })
        } catch (error) {
          const code = (error as { message?: string }).message
          json(res, 400, { error: code === 'not_allowed' ? code : 'failed' })
        }
      })
    },
  }
}
