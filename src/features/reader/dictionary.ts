import type { Word } from '../words/types'

const irregular = new Map([
  ['wrote', 'write'], ['chose', 'choose'], ['forgot', 'forget'], ['left', 'leave'],
  ['spent', 'spend'], ['understood', 'understand'], ['built', 'build'], ['spoken', 'speak'],
  ['brought', 'bring'], ['began', 'begin'], ['felt', 'feel'], ['kept', 'keep'], ['meant', 'mean'],
  ['spoke', 'speak'], ['written', 'write'], ['chosen', 'choose'], ['forgotten', 'forget']
])

/** Prefer an exact local entry. Only suggest stems attested in the installed dictionary. */
export function findReaderWord(dictionary: ReadonlyMap<string, Word>, input: string): Word | undefined {
  const token = input.toLowerCase()
  const exact = dictionary.get(token)
  if (exact || !/^[a-z]{3,}$/.test(token)) return exact
  const stem = irregular.get(token)
  const candidates: string[] = stem ? [stem] : []
  if (/[^aeiou]ies$/.test(token)) candidates.push(token.slice(0, -3) + 'y')
  if (/[^s]s$/.test(token)) candidates.push(token.slice(0, -1))
  if (/(ches|shes|[sxzo]es)$/.test(token)) candidates.push(token.slice(0, -2))
  if (/[^aeiou]ied$/.test(token)) candidates.push(token.slice(0, -3) + 'y')
  if (/(ed|ing)$/.test(token)) {
    const stem = token.replace(/(ed|ing)$/, '')
    candidates.push(stem + 'e', stem)
    if (/([^aeiou])\1$/.test(stem)) candidates.push(stem.slice(0, -1))
    if (/ying$/.test(token)) candidates.push(stem.slice(0, -1) + 'ie')
  }
  for (const candidate of candidates) {
    if (candidate.length < 2) continue
    const word = dictionary.get(candidate)
    if (word) return word
  }
}
