import type { AssistKind } from './types'

export type { AssistKind } from './types'

export type PracticeEvidence = {
  assists: AssistKind[]
  independent: boolean
  revealed: boolean
}

export type CurrentAssistance = {
  itemId: string
  assists: AssistKind[]
}

export const ASSIST_KINDS: readonly AssistKind[] = ['length', 'first-letter', 'live-color', 'answer', 'part-of-speech', 'context', 'sentence-role']

export const ASSIST_LABELS: Readonly<Record<AssistKind, string>> = {
  length: '词长',
  'first-letter': '首字母',
  'live-color': '即时提示',
  answer: '答案',
  'part-of-speech': '词性',
  context: '语境',
  'sentence-role': '句子成分'
}

const assistKindSet = new Set<AssistKind>(ASSIST_KINDS)

export function isAssistKind(value: unknown): value is AssistKind {
  return typeof value === 'string' && assistKindSet.has(value as AssistKind)
}

export function mergeUsedAssists(...assistLists: ReadonlyArray<readonly AssistKind[] | undefined>): AssistKind[] {
  const used = new Set<AssistKind>()
  for (const assists of assistLists) for (const assist of assists ?? []) used.add(assist)
  return ASSIST_KINDS.filter(assist => used.has(assist))
}

export function makePracticeEvidence(correct: boolean, usedAssists: readonly AssistKind[], revealed = false): PracticeEvidence {
  const assists = mergeUsedAssists(usedAssists, revealed ? ['answer'] : undefined)
  return { assists, independent: correct && assists.length === 0 && !revealed, revealed }
}

export function isPracticeEvidence(value: unknown): value is PracticeEvidence {
  if (!isRecord(value) || !hasOnlyKeys(value, new Set(['assists', 'independent', 'revealed'])) || !Array.isArray(value.assists)) return false
  if (!isCanonicalAssists(value.assists)) return false
  if (typeof value.independent !== 'boolean' || typeof value.revealed !== 'boolean') return false
  if (value.revealed !== value.assists.includes('answer')) return false
  return !value.independent || (!value.revealed && value.assists.length === 0)
}

export function isCurrentAssistance(value: unknown): value is CurrentAssistance {
  return isRecord(value) && hasOnlyKeys(value, new Set(['itemId', 'assists'])) && typeof value.itemId === 'string' && value.itemId.length > 0
    && Array.isArray(value.assists) && isCanonicalAssists(value.assists)
}

export function isCanonicalAssists(value: unknown[]): value is AssistKind[] {
  if (value.length > ASSIST_KINDS.length) return false
  let previous = -1
  for (const assist of value) {
    if (!isAssistKind(assist)) return false
    const index = ASSIST_KINDS.indexOf(assist)
    if (index <= previous) return false
    previous = index
  }
  return true
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function hasOnlyKeys(value: Record<string, unknown>, keys: Set<string>) {
  return Object.keys(value).every(key => keys.has(key))
}
