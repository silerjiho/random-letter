// The database rules on a real Postgres with several connections.
import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { asRole, startPg } from '../dev/pg.ts'

let db: Awaited<ReturnType<typeof startPg>>
let conns: pg.Client[]

beforeAll(async () => {
  db = await startPg()
  conns = await Promise.all(Array.from({ length: 8 }, () => db.connect()))
}, 120_000)
afterAll(() => db.stop(), 60_000)
beforeEach(async () => {
  await db.admin.query('truncate public.letters, public.deliveries, storage.objects, auth.users cascade')
})

async function user() {
  return (await db.admin.query('insert into auth.users default values returning id')).rows[0].id as string
}
const seeds = (n: number) =>
  db.admin.query("insert into public.letters (body) select 'seed ' || g from generate_series(1, $1::int) g", [n])
const write = async (author: string, body = 'hello', image: string | null = null) => {
  await asRole(conns[0]!, 'service_role', null, () =>
    conns[0]!.query('select public.create_letter($1, $2, $3)', [author, body, image]),
  )
}
const call = <T = Record<string, unknown>>(uid: string | null, sql: string, args: unknown[] = [], conn = conns[0]!) =>
  asRole(conn, 'authenticated', uid, async () => (await conn.query(sql, args)).rows as T[])
type Opened = { status: string; letter?: { id: string; body: string; image_path: string | null } }
const open = async (uid: string, conn?: pg.Client) =>
  (await call<{ r: Opened }>(uid, 'select public.open_letter() as r', [], conn))[0]!.r
const inbox = (uid: string) => call(uid, 'select * from public.inbox()')

describe('open limit', () => {
  it('gives one free open, then one more per letter sent', async () => {
    const me = await user()
    await seeds(5)
    expect((await open(me)).status).toBe('opened')
    expect((await open(me)).status).toBe('limit')
    await write(me)
    expect((await open(me)).status).toBe('opened')
    expect((await open(me)).status).toBe('limit')
  })

  it('holds when one user opens 8 times at once', async () => {
    const me = await user()
    await seeds(20)
    await write(me)
    await write(me)
    const results = await Promise.all(conns.map((c) => open(me, c)))
    expect(results.filter((r) => r.status === 'opened')).toHaveLength(3)
    expect(await inbox(me)).toHaveLength(3)
  })

  it('reports empty without using up the open', async () => {
    const me = await user()
    expect((await open(me)).status).toBe('empty')
    await seeds(1)
    expect((await open(me)).status).toBe('opened')
  })
})

describe('who gets which letter', () => {
  it('gives a coworker letter to exactly one of many simultaneous openers', async () => {
    const author = await user()
    await write(author, 'only one')
    await seeds(20)
    const readers: string[] = []
    for (let i = 0; i < conns.length; i++) readers.push(await user())
    const results = await Promise.all(readers.map((uid, i) => open(uid, conns[i]!)))
    expect(results.every((r) => r.status === 'opened')).toBe(true)
    expect(results.filter((r) => r.letter?.body === 'only one')).toHaveLength(1)
  })

  it('does not hand out a letter that an uncommitted open already took', async () => {
    const [a, b, author] = [await user(), await user(), await user()]
    await write(author, 'contested')
    const [first, second] = [conns[1]!, conns[2]!]
    await first.query('begin')
    await first.query('set local role authenticated')
    await first.query("select set_config('request.jwt.claim.sub', $1, true)", [a])
    await first.query('select public.open_letter()')
    expect((await open(b, second)).status).toBe('empty')
    await first.query('commit')
    expect((await open(b, second)).status).toBe('empty')
  })

  it('prefers coworker letters and never gives your own', async () => {
    const [me, other] = [await user(), await user()]
    await seeds(1)
    await write(me, 'mine')
    await write(other, 'theirs')
    expect((await open(me)).letter?.body).toBe('theirs')
    expect((await open(me)).letter?.body).toBe('seed 1')
    await write(me, 'mine again')
    expect((await open(me)).status).toBe('empty')
  })

  it('gives a default letter to many people but never twice to one', async () => {
    const [a, b] = [await user(), await user()]
    await seeds(3)
    // own letters buy opens but must never come back
    for (let i = 0; i < 5; i++) await write(a, `a${i}`)
    const got = [await open(a), await open(a), await open(a)].map((r) => r.letter?.body)
    expect(new Set(got).size).toBe(3)
    expect((await open(a)).status).toBe('empty')
    expect((await open(b)).status).toBe('opened')
  })
})

describe('author stays unknown', () => {
  it('returns only id, body, image path and open time', async () => {
    const [author, reader] = [await user(), await user()]
    await write(author, 'hi', 'x.jpg')
    const opened = await open(reader)
    expect(Object.keys(opened.letter!).sort()).toEqual(['body', 'id', 'image_path', 'is_default', 'opened_at'])
    const rows = await inbox(reader)
    expect(Object.keys(rows[0]!).sort()).toEqual(['body', 'id', 'image_path', 'is_default', 'opened_at'])
    expect(JSON.stringify([opened, rows])).not.toContain(author)
    expect(rows[0]!.is_default).toBe(false)
  })
})

describe('direct access is denied', () => {
  const tables = ['letters', 'deliveries', 'word_filters']
  it.each(tables)('cannot select, change or delete %s', async (table) => {
    const me = await user()
    for (const sql of [`select * from public.${table}`, `delete from public.${table}`, `insert into public.${table} default values`]) {
      await expect(call(me, sql)).rejects.toThrow('permission denied')
      await expect(asRole(conns[0]!, 'anon', null, () => conns[0]!.query(sql))).rejects.toThrow('permission denied')
    }
  })

  it('cannot call server-only functions', async () => {
    const me = await user()
    await expect(call(me, "select public.create_letter($1, 'x', null)", [me])).rejects.toThrow('permission denied')
    await expect(call(me, 'select public.remaining_opens($1)', [me])).rejects.toThrow('permission denied')
    await expect(asRole(conns[0]!, 'anon', null, () => conns[0]!.query('select public.open_letter()'))).rejects.toThrow(
      'permission denied',
    )
  })

  it('lets anon ping', async () => {
    await asRole(conns[0]!, 'anon', null, () => conns[0]!.query('select public.ping()'))
  })
})

describe('images', () => {
  const visible = (uid: string) => call(uid, "select name from storage.objects where bucket_id = 'letter-images'")

  it('are readable by the author and recipient only', async () => {
    const [author, reader, stranger] = [await user(), await user(), await user()]
    await db.admin.query("insert into storage.objects (bucket_id, name) values ('letter-images', 'x.jpg')")
    await write(author, 'pic', 'x.jpg')
    expect(await visible(reader)).toHaveLength(0)
    await open(reader)
    expect(await visible(reader)).toHaveLength(1)
    expect(await visible(author)).toHaveLength(1)
    expect(await visible(stranger)).toHaveLength(0)
  })

  it('cannot be written or deleted by clients', async () => {
    const me = await user()
    await db.admin.query("insert into storage.objects (bucket_id, name) values ('letter-images', 'x.jpg')")
    await expect(call(me, "insert into storage.objects (bucket_id, name) values ('letter-images', 'y.jpg')")).rejects.toThrow(
      'row-level security',
    )
    await call(me, 'delete from storage.objects')
    expect((await db.admin.query('select * from storage.objects')).rowCount).toBe(1)
  })
})

describe('without a user id', () => {
  it.each(['select public.my_status()', 'select public.open_letter()', 'select * from public.inbox()'])(
    'denies %s',
    async (query) => {
      await seeds(1)
      await expect(call(null, query)).rejects.toThrow('unauthorized')
    },
  )

  it('cannot create a letter, which would pass as a default one', async () => {
    await expect(
      asRole(conns[0]!, 'service_role', null, () => conns[0]!.query("select public.create_letter(null, 'x', null)")),
    ).rejects.toThrow('unauthorized')
  })
})

describe('operator deletes a letter', () => {
  it('removes it from the inbox as well', async () => {
    const [author, reader] = [await user(), await user()]
    await write(author, 'remove me')
    const id = (await open(reader)).letter!.id
    await db.admin.query('delete from public.letters where id = $1', [id])
    expect(await inbox(reader)).toHaveLength(0)
  })
})

describe('body length', () => {
  it('counts characters, up to 500', async () => {
    const me = await user()
    await write(me, '가'.repeat(500))
    await expect(write(me, '가'.repeat(501))).rejects.toThrow('check constraint')
    await expect(write(me, '')).rejects.toThrow('check constraint')
  })
})
