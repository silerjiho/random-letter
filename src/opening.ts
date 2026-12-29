import type { Letter } from './api/types.ts'

// The server delivers a letter before this page has shown it, so a reload in between would lose it from view.
// The mark is the newest letter from before the open: a newer one in the inbox has not been shown yet.
const KEY = 'opening'

// blocked storage only loses the recovery; the letter is still in the inbox
const store = <T>(run: (storage: Storage) => T) => {
  try {
    return run(sessionStorage)
  } catch {
    return null
  }
}

export const startOpening = (letters: Letter[]) => store((s) => s.setItem(KEY, letters[0]?.id ?? ''))
export const shown = () => store((s) => s.removeItem(KEY))
export const unshown = (letters: Letter[]) => {
  const before = store((s) => s.getItem(KEY))
  const newest = letters[0]
  return before !== null && newest && newest.id !== before ? newest : null
}
