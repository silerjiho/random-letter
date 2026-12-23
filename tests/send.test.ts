import { describe, expect, it, vi } from 'vitest'
import { handleSend, type SendDeps } from '../supabase/functions/_shared/send.ts'

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 0xff, 0xd9])

function setup(overrides: Partial<SendDeps> = {}) {
  const mocks = {
    upload: vi.fn<SendDeps['upload']>(async () => {}),
    remove: vi.fn<SendDeps['remove']>(async () => {}),
    createLetter: vi.fn<SendDeps['createLetter']>(async () => {}),
  }
  const deps: SendDeps = {
    userId: async () => 'user-1',
    isMember: async () => true,
    wordFilters: async () => [{ word: '시발', allowed: false }],
    ...mocks,
    ...overrides,
  }
  const send = async (body: string, image?: Uint8Array<ArrayBuffer> | string) => {
    const form = new FormData()
    form.set('body', body)
    if (typeof image === 'string') form.set('image', image)
    else if (image) form.set('image', new Blob([image], { type: 'image/jpeg' }), 'a.jpg')
    const response = await handleSend(new Request('http://x/send', { method: 'POST', body: form }), deps)
    return { status: response.status, ...((await response.json()) as { error?: string }) }
  }
  return { deps: mocks, send }
}

describe('send-letter', () => {
  it('stores text and an image under a random name without the user id', async () => {
    const { deps, send } = setup()
    expect(await send('고마워요', jpeg)).toEqual({ status: 200, ok: true })
    const path = deps.upload.mock.calls[0]![0]
    expect(path).toMatch(/^[0-9a-f-]{36}\.jpg$/)
    expect(deps.createLetter).toHaveBeenCalledWith('user-1', '고마워요', path)
  })

  it.each([
    ['', 400, 'empty'],
    ['   ', 400, 'empty'],
    ['가'.repeat(501), 400, 'too_long'],
    ['시 발', 422, 'profanity'],
  ])('rejects %j', async (body, status, error) => {
    const { deps, send } = setup()
    expect(await send(body, jpeg)).toEqual({ status, error })
    expect(deps.upload).not.toHaveBeenCalled()
    expect(deps.createLetter).not.toHaveBeenCalled()
  })

  it('accepts 500 characters with newlines and emoji', async () => {
    const { send } = setup()
    expect((await send('🙂\n'.repeat(249) + '🙂🙂')).status).toBe(200)
  })

  it.each([
    ['a PNG named as JPEG', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]), 400, 'bad_image'],
    ['a text field', 'not a file', 400, 'bad_image'],
    ['an oversized file', new Uint8Array(601 * 1024), 413, 'image_too_large'],
  ])('rejects %s', async (_name, image, status, error) => {
    const { deps, send } = setup()
    expect(await send('hi', image)).toEqual({ status, error })
    expect(deps.upload).not.toHaveBeenCalled()
  })

  it('rejects anonymous and outside users', async () => {
    expect((await setup({ userId: async () => null }).send('hi')).status).toBe(401)
    expect((await setup({ isMember: async () => false }).send('hi')).status).toBe(403)
  })

  it('removes the image when saving fails and does not leak the reason', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { deps, send } = setup({
      createLetter: async () => {
        throw new Error('secret detail')
      },
    })
    expect(await send('hi', jpeg)).toEqual({ status: 500, error: 'failed' })
    expect(deps.remove).toHaveBeenCalledOnce()
  })
})
