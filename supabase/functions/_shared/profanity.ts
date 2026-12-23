// Korean profanity matching. The word lists come from the database, never from this repo.

export type WordFilter = { word: string; allowed: boolean }

const LEAD = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const VOWEL = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
const TAIL = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']
const DOUBLE_VOWEL: Record<string, string> = { ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ' }
const DOUBLE_TAIL: Record<string, string> = {
  ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ',
}
const SPLIT_TAIL = Object.fromEntries(Object.entries(DOUBLE_TAIL).map(([pair, one]) => [one, pair]))

function decompose(text: string): string[] {
  return [...text].flatMap((char) => {
    const code = char.charCodeAt(0) - 0xac00
    if (code < 0 || code > 11171) return [char]
    const tail = TAIL[code % 28]!
    return [LEAD[Math.floor(code / 588)]!, VOWEL[Math.floor(code / 28) % 21]!, ...(SPLIT_TAIL[tail] ?? tail)]
  })
}

/** Puts split jamo back into syllables ("ㅅㅣㅂ" -> "십"), the way a Korean keyboard would. */
function compose(text: string): string {
  const jamo = decompose(text)
  const at = (i: number) => jamo[i] ?? ''
  const isVowel = (c: string) => c !== '' && VOWEL.includes(c)
  const isTail = (c: string) => c !== '' && TAIL.includes(c)
  let out = ''
  for (let i = 0; i < jamo.length; ) {
    const lead = LEAD.indexOf(at(i))
    if (lead < 0 || !isVowel(at(i + 1))) {
      out += at(i++)
      continue
    }
    let vowel = at(i + 1)
    i += 2
    const doubleVowel = DOUBLE_VOWEL[vowel + at(i)]
    if (doubleVowel) {
      vowel = doubleVowel
      i++
    }
    let tail = ''
    // a consonant followed by a vowel starts the next syllable instead
    if (isTail(at(i)) && !isVowel(at(i + 1))) {
      tail = at(i++)
      const doubleTail = DOUBLE_TAIL[tail + at(i)]
      if (doubleTail && !isVowel(at(i + 1))) {
        tail = doubleTail
        i++
      }
    }
    out += String.fromCharCode(0xac00 + lead * 588 + VOWEL.indexOf(vowel) * 28 + TAIL.indexOf(tail))
  }
  return out
}

const letters = (text: string) => text.replace(/[^가-힣ㄱ-ㅣa-z]/g, '')

/**
 * Splits text into runs to match against. Symbols and digits inside a word are removed, and
 * neighbouring single characters are joined ("시 발"), but longer words stay apart ("다시 발송").
 */
function chunks(text: string): string[] {
  const out: string[] = []
  let singles = ''
  for (const token of text.normalize('NFC').toLowerCase().split(/[\s\u3164\uffa0]+/)) {
    const clean = letters(token)
    if (!clean) continue
    if (token.replace(/[^\p{L}\p{N}]/gu, '').length === 1) {
      singles += clean
    } else {
      out.push(singles, clean)
      singles = ''
    }
  }
  out.push(singles)
  return out.filter(Boolean)
}

export function hasProfanity(text: string, filters: WordFilter[]): boolean {
  const words = (allowed: boolean) =>
    filters.filter((f) => f.allowed === allowed).map((f) => letters(f.word.normalize('NFC').toLowerCase())).filter(Boolean)
  const allowed = words(true).sort((a, b) => b.length - a.length)
  // "c+" per character also catches repeats ("시이이발" is not covered, "시시발발" is)
  const banned = words(false).map((word) => new RegExp([...word].map((c) => `${c}+`).join('')))

  return chunks(text).some((chunk) => {
    const masked = allowed.reduce((rest, word) => rest.replaceAll(word, '|'), chunk)
    const composed = compose(masked)
    return banned.some((pattern) => pattern.test(masked) || pattern.test(composed))
  })
}
