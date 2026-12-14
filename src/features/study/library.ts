import { normalizeAnswer } from '../../learning/exercises'
import { isCanonicalAssists, type AssistKind } from '../../learning/practiceEvidence'
import { parseChunks } from '../typing/chunks'
import type { Chunk } from '../typing/types'

export type StudyType = 'word' | 'phrase' | 'sentence'
export type StudyEntry = {
  id: string
  type: StudyType
  en: string
  zh: string
  context?: string
  sourceWordId?: string
  chunks?: readonly Chunk[]
}
export type StudyResult = {
  id: string
  answer: string
  correct: boolean
  revealed: boolean
  assists: AssistKind[]
}
export type StudyRun = {
  entries: StudyEntry[]
  index: number
  results: StudyResult[]
  draft: string
  assists: AssistKind[]
  stage: 'test' | 'results' | 'reading'
}
export type StudySnapshot = { version: 1; entries: StudyEntry[]; run?: StudyRun }
export const STUDY_MAX_ENTRIES = 500
export const STUDY_MAX_TEXT = 800
export const STUDY_MAX_CONTEXT = 2000
export const STUDY_MAX_ANSWER = 8000
export const STUDY_TYPE_LABELS: Record<StudyType, string> = { word: '单词', phrase: '短语', sentence: '句子' }

export function isStudyType(value: unknown): value is StudyType {
  return value === 'word' || value === 'phrase' || value === 'sentence'
}
export const normalizeStudy = normalizeAnswer
export function gradeStudy(expected: string, answer: string, type: StudyType) {
  if (!/[^\p{P}\s]/u.test(expected)) return expected.trim().replace(/\s+/gu, ' ') === answer.trim().replace(/\s+/gu, ' ')
  const strip = (value: string) => type === 'word' ? value : value.replace(/\p{P}/gu, '')
  return normalizeAnswer(strip(expected)) === normalizeAnswer(strip(answer))
}
export const blankSnapshot = (): StudySnapshot => ({ version: 1, entries: [] })
export const makeStudyId = () => `study-${globalThis.crypto.randomUUID()}`

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function onlyKeys(value: Record<string, unknown>, keys: string[]) {
  return Object.keys(value).every(key => keys.includes(key))
}
function text(value: unknown, max: number, allowEmpty = false): value is string {
  return typeof value === 'string' && value.length <= max && (allowEmpty || (value.length > 0 && value === value.trim()))
}
function identifier(value: unknown): value is string {
  return text(value, 200) && !/\s/u.test(value) && Array.from(value).every(char => char.charCodeAt(0) >= 32)
}
export function parseStudyEntry(value: unknown): StudyEntry | null {
  if (!record(value) || !onlyKeys(value, ['id', 'type', 'en', 'zh', 'context', 'sourceWordId', 'chunks'])) return null
  if (!identifier(value.id) || !isStudyType(value.type) || !text(value.en, STUDY_MAX_TEXT)
    || (value.zh !== '' && !text(value.zh, STUDY_MAX_TEXT)) || (value.zh === '' && value.type !== 'word')) return null
  if (value.context !== undefined && !text(value.context, STUDY_MAX_CONTEXT)) return null
  if (value.sourceWordId !== undefined && !identifier(value.sourceWordId)) return null
  const chunks = value.chunks === undefined ? undefined : parseChunks(value.chunks)
  if (value.chunks !== undefined && !chunks) return null
  return {
    id: value.id, type: value.type, en: value.en, zh: value.zh,
    ...(value.context !== undefined ? { context: value.context } : {}),
    ...(value.sourceWordId !== undefined ? { sourceWordId: value.sourceWordId } : {}),
    ...(chunks ? { chunks } : {})
  }
}
function parseEntries(value: unknown): StudyEntry[] | null {
  if (!Array.isArray(value) || value.length > STUDY_MAX_ENTRIES) return null
  const entries: StudyEntry[] = []
  const ids = new Set<string>()
  for (const item of value) {
    const entry = parseStudyEntry(item)
    if (!entry || ids.has(entry.id)) return null
    ids.add(entry.id)
    entries.push(entry)
  }
  return entries
}
export function parseStudySnapshot(value: unknown): StudySnapshot | null {
  if (!record(value) || !onlyKeys(value, ['version', 'entries', 'run']) || value.version !== 1) return null
  const entries = parseEntries(value.entries)
  if (!entries) return null
  if (value.run === undefined) return { version: 1, entries }
  const run = value.run
  if (!record(run) || !onlyKeys(run, ['entries', 'index', 'results', 'draft', 'assists', 'stage'])) return null
  const frozen = parseEntries(run.entries)
  if (!frozen?.length || typeof run.index !== 'number' || !Number.isInteger(run.index) || run.index < 0 || run.index >= frozen.length) return null
  if (new Set(frozen.map(studyKey)).size !== frozen.length) return null
  if (!text(run.draft, STUDY_MAX_ANSWER, true) || !Array.isArray(run.assists) || !isCanonicalAssists(run.assists)) return null
  if (run.stage !== 'test' && run.stage !== 'results' && run.stage !== 'reading') return null
  if (!Array.isArray(run.results)) return null
  if (run.stage === 'test') {
    if (run.results.length !== run.index && run.results.length !== run.index + 1) return null
  } else if (run.results.length !== frozen.length || run.index !== frozen.length - 1) return null
  const results: StudyResult[] = []
  for (let index = 0; index < run.results.length; index += 1) {
    const result = run.results[index]
    const entry = frozen[index]
    if (!record(result) || !onlyKeys(result, ['id', 'answer', 'correct', 'revealed', 'assists']) || result.id !== entry.id) return null
    if (!text(result.answer, STUDY_MAX_ANSWER, true) || result.answer !== result.answer.trim() || typeof result.correct !== 'boolean' || typeof result.revealed !== 'boolean') return null
    if (!Array.isArray(result.assists) || !isCanonicalAssists(result.assists) || result.revealed !== result.assists.includes('answer')) return null
    if (result.revealed ? result.correct : !result.answer || result.correct !== gradeStudy(entry.en, result.answer, entry.type)) return null
    results.push({ id: entry.id, answer: result.answer, correct: result.correct, revealed: result.revealed, assists: [...result.assists] })
  }
  const currentResult = results[run.index]
  if (currentResult && (run.draft.trim() !== currentResult.answer || run.assists.join('|') !== currentResult.assists.join('|'))) return null
  // Pending tests may persist answer exposure before Enter; a finished result must still agree with its assists.
  return { version: 1, entries, run: { entries: frozen, index: run.index, results, draft: run.draft, assists: [...run.assists], stage: run.stage } }
}
export function studyKey(entry: Pick<StudyEntry, 'type' | 'en' | 'sourceWordId'>) {
  return JSON.stringify([entry.type, normalizeAnswer(entry.en) || entry.en.trim(), entry.sourceWordId ?? ''])
}
export function mergeStudyEntries(existing: StudyEntry[], incoming: StudyEntry[], options?: { updateExisting?: boolean }) {
  const entries = [...existing]
  const keyIndex = new Map(existing.map((entry, index) => [studyKey(entry), index]))
  let duplicates = 0
  let overflow = 0
  for (const entry of incoming) {
    const key = studyKey(entry)
    const existingIndex = keyIndex.get(key)
    if (existingIndex !== undefined) {
      duplicates += 1
      if (options?.updateExisting) entries[existingIndex] = { ...entry, id: entries[existingIndex].id }
      continue
    }
    if (entries.length >= STUDY_MAX_ENTRIES) { overflow += 1; continue }
    keyIndex.set(key, entries.length)
    entries.push(entry)
  }
  return { entries, added: entries.length - existing.length, duplicates, overflow }
}
