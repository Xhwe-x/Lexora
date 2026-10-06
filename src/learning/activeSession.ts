import type { SessionItem, SessionReviewReason, SessionSource } from './types'
import type { SessionResults, SessionWordResult } from './sessionResults'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { STORAGE_KEYS } from '../lib/storageKeys.ts'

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
  pendingFeedback?: { itemId: string; result: 'right' | 'wrong'; submittedAnswer?: string }
  startedAt: string
  updatedAt: string
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const exerciseTypes = new Set(['intro', 'choice', 'typing', 'context-choice', 'cloze'])
const skills = new Set(['meaning', 'context', 'recall', 'spelling'])
const sources = new Set<SessionSource>(['new', 'scheduled-review', 'practice', 'retry', 'due'])
const reviewReasons = new Set<SessionReviewReason>(['scheduled', 'mistake', 'reader', 'manual'])
const sessionKeys = new Set(['version', 'id', 'date', 'mode', 'reviewReason', 'queue', 'coreTotal', 'completedCore', 'step', 'lastWordId', 'results', 'pendingFeedback', 'startedAt', 'updatedAt'])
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
  if (value.skill !== undefined && (typeof value.skill !== 'string' || !skills.has(value.skill))) return false
  if (value.context !== undefined && (!isRecord(value.context) || !hasOnlyKeys(value.context, new Set(['sentence', 'answer', 'type'])) || !isNonEmptyString(value.context.sentence) || !isNonEmptyString(value.context.answer) || (value.context.type !== undefined && value.context.type !== 'context-choice' && value.context.type !== 'cloze'))) return false
  if (value.retryCount !== undefined && (!isNonNegativeInteger(value.retryCount) || value.retryCount > 2)) return false
  if ((value.source === 'new' || value.source === 'due') && value.reviewReason !== undefined) return false
  if (value.source === 'scheduled-review' && value.reviewReason !== 'scheduled') return false
  if (value.source === 'practice' && (value.reviewReason === undefined || value.reviewReason === 'scheduled')) return false
  if (value.source === 'retry' && (value.core || value.attempt < 1 || value.attempt > 2)) return false
  if (value.source !== 'retry' && (value.core !== true || value.attempt !== 0)) return false
  if (value.skill !== undefined) {
    const expectedSkill = value.exerciseType === 'choice' ? 'meaning' : value.exerciseType === 'typing' ? 'recall' : value.exerciseType === 'context-choice' || value.exerciseType === 'cloze' ? 'context' : undefined
    if (value.skill !== expectedSkill) return false
  }
  if ((value.exerciseType === 'context-choice' || value.exerciseType === 'cloze') && (!value.context || value.skill !== 'context')) return false
  return true
}

function isPendingFeedback(value: unknown): value is NonNullable<ActiveSessionSnapshot['pendingFeedback']> {
  return isRecord(value) && hasOnlyKeys(value, new Set(['itemId', 'result', 'submittedAnswer'])) && isNonEmptyString(value.itemId)
    && (value.result === 'right' || value.result === 'wrong') && (value.submittedAnswer === undefined || typeof value.submittedAnswer === 'string')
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

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function isActiveSessionSnapshot(value: unknown): value is ActiveSessionSnapshot {
  if (!isRecord(value) || !hasOnlyKeys(value, sessionKeys)) return false
  if (value.version !== 1 || !isNonEmptyString(value.id) || !isLocalDate(value.date) || (value.mode !== 'daily' && value.mode !== 'review')) return false
  if (value.reviewReason !== undefined && (typeof value.reviewReason !== 'string' || !reviewReasons.has(value.reviewReason as SessionReviewReason))) return false
  if (!Array.isArray(value.queue) || !value.queue.every(isSessionItem) || !isNonNegativeInteger(value.coreTotal) || !isNonNegativeInteger(value.completedCore) || value.completedCore > value.coreTotal || !isNonNegativeInteger(value.step)) return false
  if (value.lastWordId !== undefined && !isNonEmptyString(value.lastWordId)) return false
  const pendingFeedback = value.pendingFeedback
  if (pendingFeedback !== undefined && !isPendingFeedback(pendingFeedback)) return false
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
  if (pendingFeedback && !value.queue.some(item => item.id === pendingFeedback.itemId)) return false
  return true
}

export function restoreActiveSession(value: unknown, now: Date, knownWordIds: Set<string>): ActiveSessionSnapshot | null {
  if (!isActiveSessionSnapshot(value)) return null
  if (value.mode === 'daily' && value.date !== localDateKey(now)) return null
  const referencedWordIds = [
    ...value.queue.map(item => item.wordId),
    ...Object.keys(value.results),
    ...(value.lastWordId ? [value.lastWordId] : [])
  ]
  return referencedWordIds.every(wordId => knownWordIds.has(wordId)) ? value : null
}

export function saveActiveSession(storage: StorageLike, snapshot: ActiveSessionSnapshot): boolean {
  if (!isActiveSessionSnapshot(snapshot)) return false
  storage.setItem(ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(snapshot))
  return true
}

export function clearActiveSession(storage: StorageLike) {
  storage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
}
