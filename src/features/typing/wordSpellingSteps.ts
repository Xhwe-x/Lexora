import type { Word } from '../words/types'

export type WordSpellingStep = Readonly<{ kind: 'collocation' | 'example'; label: string; english: string; chinese?: string }>

function isCompleteCollocation(value: string, word: string) {
  const normalized = value.trim().replace(/\s+/g, ' ')
  if (normalized.split(' ').length < 2 || /\b(?:sth|sb|somebody|something)\b|_{2,}|\.\.\./i.test(normalized)) return false
  return normalized.toLocaleLowerCase().includes(word.toLocaleLowerCase())
}

/** Local follow-up material. It never alters session scheduling or word progress. */
export function getWordSpellingSteps(word: Word): readonly WordSpellingStep[] {
  const collocation = word.collocations?.find(item => isCompleteCollocation(item, word.en))
  return [
    ...(collocation ? [{ kind: 'collocation' as const, label: '搭配拼写', english: collocation }] : []),
    ...(word.example.trim() ? [{ kind: 'example' as const, label: '例句拼写', english: word.example, chinese: word.exampleZh || undefined }] : [])
  ]
}
