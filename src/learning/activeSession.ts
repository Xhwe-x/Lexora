import type { SessionItem, SessionReviewReason, SessionSource } from './types'
import type { SessionResults, SessionWordResult } from './sessionResults'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { isCurrentAssistance, isPracticeEvidence, type CurrentAssistance, type PracticeEvidence } from './practiceEvidence.ts'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { selectNextItem } from './sessionQueue.ts'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { STORAGE_KEYS } from '../lib/storageKeys.ts'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { todayKey } from '../lib/calendar.ts'

export const ACTIVE_SESSION_STORAGE_KEY = STORAGE_KEYS.activeSession

export type ActiveSessionSnapshot = {
  version: 1
  id: string
  date: string
  mode: 'daily' | 'review'
  reviewReason?: SessionReviewReason
  queue: SessionItem[]
  coreTotal: number
  completedCore: number
  step: number
  lastWordId?: string
  results: SessionResults
  currentAssistance?: CurrentAssistance
  pendingFeedback?: { itemId: string; result: 'right' | 'wrong'; submittedAnswer?: string; evidence?: PracticeEvidence }
  startedAt: string
  updatedAt: string
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const exerciseTypes = new Set(['intro', 'choice', 'typing', 'context-choice', 'cloze'])
// Legacy events may omit skill. Spelling is measured only in free typing, never inferred for another task.
export function isExerciseSkill(exercise: unknown, skill: unknown): boolean {
  if (skill === undefined) return true
  if (exercise === 'typing') return skill === 'recall' || skill === 'spelling'
  if (exercise === 'choice') return skill === 'meaning'
  return (exercise === 'context-choice' || exercise === 'cloze') && skill === 'context'
}

const sources = new Set<SessionSource>(['new', 'scheduled-review', 'practice', 'retry', 'due'])
const reviewReasons = new Set<SessionReviewReason>(['scheduled', 'mistake', 'reader', 'manual'])
const sessionKeys = new Set(['version', 'id', 'date', 'mode', 'reviewReason', 'queue', 'coreTotal', 'completedCore', 'step', 'lastWordId', 'results', 'currentAssistance', 'pendingFeedback', 'startedAt', 'updatedAt'])
const itemKeys = new Set(['id', 'wordId', 'exerciseType', 'source', 'reviewReason', 'skill', 'context', 'retryCount', 'attempt', 'earliestStep', 'core'])
const resultKeys = new Set(['wordId', 'coreAttempts', 'corePasses', 'retryAttempts', 'retryPasses', 'errorAttempts', 'hadError', 'finalState', 'gradedAttempts', 'firstGradedCorrect'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function hasOnlyKeys(value: Record<string, unknown>, keys: Set<string>) {
  return Object.keys(value).every(key => keys.has(key))
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isTimestamp(value: unknown): value is string {
  return isNonEmptyString(value) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && !Number.isNaN(Date.parse(value))
}

function isSessionItem(value: unknown): value is SessionItem {
  if (!isRecord(value) || !hasOnlyKeys(value, itemKeys)) return false
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.wordId) || typeof value.exerciseType !== 'string' || !exerciseTypes.has(value.exerciseType)) return false
  if (typeof value.source !== 'string' || !sources.has(value.source as SessionSource) || !isNonNegativeInteger(value.attempt) || !isNonNegativeInteger(value.earliestStep) || typeof value.core !== 'boolean') return false
  if (value.reviewReason !== undefined && (typeof value.reviewReason !== 'string' || !reviewReasons.has(value.reviewReason as SessionReviewReason))) return false
  if (!isExerciseSkill(value.exerciseType, value.skill)) return false
  if (value.context !== undefined && (!isRecord(value.context) || !hasOnlyKeys(value.context, new Set(['sentence', 'answer', 'type'])) || !isNonEmptyString(value.context.sentence) || !isNonEmptyString(value.context.answer) || (value.context.type !== undefined && value.context.type !== 'context-choice' && value.context.type !== 'cloze'))) return false
  if (value.retryCount !== undefined && (!isNonNegativeInteger(value.retryCount) || value.retryCount > 2)) return false
  if ((value.source === 'new' || value.source === 'due') && value.reviewReason !== undefined) return false
  if (value.source === 'scheduled-review' && value.reviewReason !== 'scheduled') return false
  if (value.source === 'practice' && (value.reviewReason === undefined || value.reviewReason === 'scheduled')) return false
  if (value.source === 'retry' && (value.core || value.attempt < 1 || value.attempt > 2)) return false
  if (value.source !== 'retry' && (value.core !== true || value.attempt !== 0)) return false
  if ((value.exerciseType === 'context-choice' || value.exerciseType === 'cloze') && (!value.context || value.skill !== 'context')) return false
  return true
}

function isPendingFeedback(value: unknown): value is NonNullable<ActiveSessionSnapshot['pendingFeedback']> {
  if (!isRecord(value) || !hasOnlyKeys(value, new Set(['itemId', 'result', 'submittedAnswer', 'evidence'])) || !isNonEmptyString(value.itemId)
    || (value.result !== 'right' && value.result !== 'wrong') || (value.submittedAnswer !== undefined && typeof value.submittedAnswer !== 'string')) return false
  if (value.evidence !== undefined && !isPracticeEvidence(value.evidence)) return false
  return !(value.result === 'wrong' && value.evidence?.independent === true)
}

function isSessionWordResult(value: unknown): value is SessionWordResult {
  if (!isRecord(value) || !hasOnlyKeys(value, resultKeys) || !isNonEmptyString(value.wordId)) return false
  if (!isNonNegativeInteger(value.coreAttempts) || !isNonNegativeInteger(value.corePasses) || !isNonNegativeInteger(value.retryAttempts) || !isNonNegativeInteger(value.retryPasses) || !isNonNegativeInteger(value.errorAttempts)) return false
  if (value.corePasses > value.coreAttempts || value.retryPasses > value.retryAttempts || value.errorAttempts > value.coreAttempts + value.retryAttempts) return false
  if (value.gradedAttempts !== undefined && !isNonNegativeInteger(value.gradedAttempts)) return false
  return typeof value.hadError === 'boolean' && (value.finalState === 'passed' || value.finalState === 'needs-review') && (value.firstGradedCorrect === undefined || typeof value.firstGradedCorrect === 'boolean')
}

function isLocalDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
}

export function isActiveSessionSnapshot(value: unknown): value is ActiveSessionSnapshot {
  if (!isRecord(value) || !hasOnlyKeys(value, sessionKeys)) return false
  if (value.version !== 1 || !isNonEmptyString(value.id) || !isLocalDate(value.date) || (value.mode !== 'daily' && value.mode !== 'review')) return false
  if (value.reviewReason !== undefined && (typeof value.reviewReason !== 'string' || !reviewReasons.has(value.reviewReason as SessionReviewReason))) return false
  if (!Array.isArray(value.queue) || !value.queue.every(isSessionItem) || !isNonNegativeInteger(value.coreTotal) || !isNonNegativeInteger(value.completedCore) || value.completedCore > value.coreTotal || !isNonNegativeInteger(value.step)) return false
  if (value.lastWordId !== undefined && !isNonEmptyString(value.lastWordId)) return false
  const pendingFeedback = value.pendingFeedback
  if (pendingFeedback !== undefined && !isPendingFeedback(pendingFeedback)) return false
  const currentAssistance = value.currentAssistance
  if (currentAssistance !== undefined && !isCurrentAssistance(currentAssistance)) return false
  if (!isRecord(value.results) || !Object.entries(value.results).every(([wordId, result]) => wordId === (isSessionWordResult(result) ? result.wordId : '') && isSessionWordResult(result))) return false
  if (!isTimestamp(value.startedAt) || !isTimestamp(value.updatedAt)) return false

  const retryCountByWord = new Map<string, number>()
  const queueIds = new Set<string>()
  for (const item of value.queue) {
    if (queueIds.has(item.id)) return false
    queueIds.add(item.id)
    if (item.source !== 'retry') continue
    const count = (retryCountByWord.get(item.wordId) ?? 0) + 1
    if (count > 2) return false
    retryCountByWord.set(item.wordId, count)
  }
  const current = selectNextItem(value.queue, value.step, value.lastWordId)
  if (pendingFeedback && !value.queue.some(item => item.id === pendingFeedback.itemId)) return false
  const snapshotContext = { mode: value.mode, reviewReason: value.reviewReason }
  if (pendingFeedback?.evidence !== undefined && (!current || pendingFeedback.itemId !== current.id || !isManualTypingItem(snapshotContext, current))) return false
  if (currentAssistance !== undefined && (!current || currentAssistance.itemId !== current.id || !isManualTypingItem(snapshotContext, current))) return false
  if (pendingFeedback?.evidence && pendingFeedback.evidence.independent !== (pendingFeedback.result === 'right' && pendingFeedback.evidence.assists.length === 0 && !pendingFeedback.evidence.revealed)) return false
  return true
}

function isManualTypingItem(snapshot: { mode: unknown; reviewReason: unknown }, item: SessionItem) {
  return snapshot.mode === 'review' && snapshot.reviewReason === 'manual' && item.exerciseType === 'typing'
    && (item.source === 'practice' && item.reviewReason === 'manual' || item.source === 'retry' && (item.reviewReason === 'manual' || item.reviewReason === undefined))
}

export function restoreActiveSession(value: unknown, now: Date, knownWordIds: Set<string>): ActiveSessionSnapshot | null {
  if (!isActiveSessionSnapshot(value)) return null
  if (value.mode === 'daily' && value.date !== todayKey(now)) return null
  const referencedWordIds = [
    ...value.queue.map(item => item.wordId),
    ...Object.keys(value.results),
    ...(value.lastWordId ? [value.lastWordId] : [])
  ]
  return referencedWordIds.every(wordId => knownWordIds.has(wordId)) ? value : null
}

export function saveActiveSession(storage: StorageLike, snapshot: ActiveSessionSnapshot): boolean {
  if (!isActiveSessionSnapshot(snapshot)) return false
  try {
    const key = snapshot.reviewReason === 'manual' ? STORAGE_KEYS.manualSession : ACTIVE_SESSION_STORAGE_KEY
    storage.setItem(key, JSON.stringify(snapshot))
    return true
  } catch { return false }
}

export function clearActiveSession(storage: StorageLike, manual = false) {
  storage.removeItem(manual ? STORAGE_KEYS.manualSession : ACTIVE_SESSION_STORAGE_KEY)
}

/** Called after safe bootstrap. Keep a newer local manual run; never remove the only copy first. */
export function migrateLegacyManualSession(storage: StorageLike): boolean {
  try {
    const raw = storage.getItem(ACTIVE_SESSION_STORAGE_KEY)
    if (raw === null) return true
    const legacy: unknown = JSON.parse(raw)
    if (!isActiveSessionSnapshot(legacy) || legacy.reviewReason !== 'manual') return true
    const other = storage.getItem(STORAGE_KEYS.manualSession)
    const manual: unknown = other === null ? null : JSON.parse(other)
    if (manual !== null && (!isActiveSessionSnapshot(manual) || manual.reviewReason !== 'manual')) return false
    if (!manual || legacy.updatedAt > manual.updatedAt) storage.setItem(STORAGE_KEYS.manualSession, raw)
    if (storage.getItem(ACTIVE_SESSION_STORAGE_KEY) === raw) storage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
    return true
  } catch { return false }
}
