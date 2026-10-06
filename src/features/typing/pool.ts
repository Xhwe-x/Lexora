import type { Word } from '../words/types'

export type TypingLevel = 'all' | 'A1' | 'A2' | 'B1'

/** Returns a stable, de-duplicated catalogue pool for manual typing practice. */
export function getTypingPool(words: readonly Word[], level: TypingLevel): Word[] {
  const seen = new Set<string>()
  return words.filter(word => {
    if (seen.has(word.id) || (level !== 'all' && word.level !== level)) return false
    seen.add(word.id)
    return true
  })
}
