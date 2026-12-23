import { describe, expect, it } from 'vitest'
import { hasProfanity } from '../supabase/functions/_shared/profanity.ts'

// small examples only; the real list lives in the database
const filters = [
  ...['시발', '씨발', 'ㅅㅂ', '병신', 'fuck'].map((word) => ({ word, allowed: false })),
  ...['시발점', '시발역'].map((word) => ({ word, allowed: true })),
]

describe('blocks', () => {
  it.each([
    '시발',
    '아 시발 진짜',
    '시발아',
    'ㅅㅂ',
    '아ㅅㅂ',
    'ㅅ ㅂ',
    'ㅅ.ㅂ',
    'ㅅ1ㅂ',
    'ㅅㅣㅂㅏㄹ',
    'ㅅㅣㅂㅏㄹㅅㅐㄲㅣ',
    '시ㅂㅏㄹ',
    'ㅅ ㅣ ㅂ ㅏ ㄹ',
    'ㅂㅕㅇㅅㅣㄴ',
    '시1발',
    '시@@발',
    '시...발',
    '시\u200b발',
    '시시발발',
    '씨발발발',
    'ㅅㅅㅂㅂ',
    '시 발',
    '시  .  발',
    '시\n발',
    '시 1 발',
    '진짜 시 발 너무해',
    '시발점 같은 소리 시발',
    'FUCK',
    'f.u.c.k',
    '시발'.normalize('NFD'),
  ])('%j', (text) => {
    expect(hasProfanity(text, filters)).toBe(true)
  })
})

describe('allows', () => {
  it.each([
    '다시 발송해 주세요',
    '시발점',
    '모든 일의 시발점이었어요',
    '출시 발표 축하해요',
    '10시 발표 잘 들었어요',
    '역시 발군이에요',
    '올 한 해도 고생 많았어요!',
    '감사합니다 ㅎㅎ ㅋㅋㅋ',
    '새해 복 많이 받으세요 🙂',
    '병 신고는 빨리',
    '',
  ])('%j', (text) => {
    expect(hasProfanity(text, filters)).toBe(false)
  })

  it('everything when the list is empty', () => {
    expect(hasProfanity('시발', [])).toBe(false)
  })
})
