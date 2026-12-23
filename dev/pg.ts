// A throwaway real Postgres for tests and the dev backend. No system install: binaries come from npm.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import pg from 'pg'

const root = path.resolve(import.meta.dirname, '..')

const freePort = () =>
  new Promise<number>((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo
      server.close(() => resolve(port))
    })
  })

export async function startPg() {
  const windows = process.platform === 'win32'
  // initdb fails on non-ASCII paths (e.g. a Korean user name), so work from an ASCII directory
  // and reach the binaries through a link.
  const ascii = /^[\x20-\x7e]+$/.test(os.tmpdir())
  const base = fs.mkdtempSync(path.join(ascii ? os.tmpdir() : 'C:/Users/Public', 'rl-pg-'))
  const link = path.join(base, 'native')
  const platform = windows ? 'windows' : process.platform
  fs.symlinkSync(path.join(root, 'node_modules/@embedded-postgres', `${platform}-${process.arch}`, 'native'), link, 'junction')

  const data = path.join(base, 'data')
  const env = { ...process.env, TEMP: base, TMP: base }
  const run = (exe: string, args: string[]) =>
    execFileSync(path.join(link, 'bin', exe), args, { env, cwd: base, stdio: 'ignore' })
  const port = await freePort()
  run('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '--encoding=UTF8', '--locale=C'])
  const socket = windows ? '' : ` -k ${base}`
  run('pg_ctl', ['-D', data, '-o', `-p ${port} -h 127.0.0.1${socket}`, '-l', path.join(base, 'log'), '-w', 'start'])

  const clients: pg.Client[] = []
  const connect = async () => {
    const client = new pg.Client({ host: '127.0.0.1', port, user: 'postgres', database: 'postgres' })
    await client.connect()
    clients.push(client)
    return client
  }
  const stop = async () => {
    await Promise.all(clients.map((c) => c.end().catch(() => {})))
    run('pg_ctl', ['-D', data, '-m', 'immediate', 'stop'])
    fs.unlinkSync(link) // remove the link first so the recursive delete never follows it
    fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 })
  }

  const admin = await connect()
  const sql = (file: string) => fs.readFileSync(path.join(root, file), 'utf8')
  await admin.query(sql('dev/supabase-stub.sql'))
  const migrations = path.join(root, 'supabase/migrations')
  for (const file of fs.readdirSync(migrations).sort()) await admin.query(sql(`supabase/migrations/${file}`))

  return { connect, stop, admin }
}

/** Runs one transaction the way the Supabase API would: as a role, with the caller's user id. */
export async function asRole<T>(
  client: pg.Client,
  role: 'anon' | 'authenticated' | 'service_role',
  uid: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  await client.query('begin')
  try {
    await client.query(`set local role ${role}`)
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [uid ?? ''])
    const result = await fn()
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback')
    throw error
  }
}
