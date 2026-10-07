import { normalizeAnswer } from '../../learning/exercises'

export type WordDiffPart = { text: string; different: boolean }

/** Presentation only: match words using the existing submitted-answer normalization. */
export function wordDiff(expected: string, submitted: string): { expected: WordDiffPart[]; submitted: WordDiffPart[] } {
  const split = (text: string) => text.split(/(\s+)/).filter(Boolean).map(part => ({ text: part, key: /\S/.test(part) ? normalizeAnswer(part) : '' }))
  const reference = split(expected)
  const answer = split(submitted)
  const a = reference.map((part, index) => ({ ...part, index })).filter(part => part.key)
  const b = answer.map((part, index) => ({ ...part, index })).filter(part => part.key)
  const lengths = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lengths[i][j] = a[i].key === b[j].key ? 1 + lengths[i + 1][j + 1] : Math.max(lengths[i + 1][j], lengths[i][j + 1])
    }
  }
  const referenceMatches = new Set<number>()
  const answerMatches = new Set<number>()
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i].key === b[j].key) {
      referenceMatches.add(a[i].index)
      answerMatches.add(b[j].index)
      i += 1
      j += 1
    } else if (lengths[i + 1][j] >= lengths[i][j + 1]) i += 1
    else j += 1
  }
  return {
    expected: reference.map((part, index) => ({ text: part.text, different: Boolean(part.key) && !referenceMatches.has(index) })),
    submitted: answer.map((part, index) => ({ text: part.text, different: Boolean(part.key) && !answerMatches.has(index) }))
  }
}
