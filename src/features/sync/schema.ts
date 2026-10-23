// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { words } from '../../data/words.ts'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { isPlacementProfile } from '../../learning/placement.ts'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { isActiveSessionSnapshot } from '../../learning/activeSession.ts'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { isArticleReviewPack } from '../reader/reviewPack.ts'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { isCanonicalAssists } from '../../learning/practiceEvidence.ts'
import type { SyncState } from './client'

const knownWordIds = new Set(words.map(word => word.id))
const allowedStateKeys = new Set([
  'version', 'placementProfile', 'progress', 'settings', 'dailyPlan', 'dailyCompletion',
  'reviewHistory', 'learningHistory', 'readerInteractions', 'readerDocument', 'readerReviewPack', 'activeSession'
])
const sessionSources = new Set(['new', 'scheduled-review', 'practice', 'retry', 'due'])
const reviewReasons = new Set(['scheduled', 'mistake', 'reader', 'manual'])
const exerciseTypes = new Set(['intro', 'choice', 'typing', 'context-choice', 'cloze'])
const skillDimensions = new Set(['meaning', 'context', 'recall', 'spelling'])

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function onlyKeys(value: Record<string, unknown>, keys: Set<string>) {
  return Object.keys(value).every(key => keys.has(key))
}

function finiteInteger(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

function percentage(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}

function timestamp(value: unknown) {
  return typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value))
}

function dateKey(value: unknown) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
}

function isSettings(value: unknown): value is { dailyCount: number } {
  return record(value) && onlyKeys(value, new Set(['dailyCount'])) && finiteInteger(value.dailyCount, 1, words.length)
}

function isWordProgress(value: unknown) {
  if (!record(value) || !onlyKeys(value, new Set(['status', 'correct', 'wrong', 'correctStreak', 'familiarity', 'nextReviewAt', 'lastReviewedAt']))) return false
  if (!['new', 'learning', 'known'].includes(String(value.status))) return false
  if (!finiteInteger(value.correct) || !finiteInteger(value.wrong)) return false
  if (value.correctStreak !== undefined && !finiteInteger(value.correctStreak)) return false
  if (value.familiarity !== undefined && !['unknown', 'fuzzy', 'familiar'].includes(String(value.familiarity))) return false
  return (value.nextReviewAt === undefined || timestamp(value.nextReviewAt)) && (value.lastReviewedAt === undefined || timestamp(value.lastReviewedAt))
}

function isProgressMap(value: unknown) {
  return record(value) && Object.entries(value).every(([wordId, progress]) => knownWordIds.has(wordId) && isWordProgress(progress))
}

function isDailyPlan(value: unknown) {
  if (!record(value) || !onlyKeys(value, new Set(['date', 'count', 'wordIds'])) || !dateKey(value.date) || !finiteInteger(value.count, 0, words.length) || !Array.isArray(value.wordIds)) return false
  return value.wordIds.length <= value.count && new Set(value.wordIds).size === value.wordIds.length && value.wordIds.every(wordId => typeof wordId === 'string' && knownWordIds.has(wordId))
}

function isDailyCompletion(value: unknown) {
  return record(value) && onlyKeys(value, new Set(['date', 'completed'])) && dateKey(value.date) && typeof value.completed === 'boolean'
}

function isReviewEvent(value: unknown) {
  if (!record(value) || !onlyKeys(value, new Set(['id', 'wordId', 'at', 'source', 'reviewReason', 'exerciseType', 'skill', 'result', 'attempt', 'assists', 'independent', 'revealed']))) return false
  const expectedSkill = value.exerciseType === 'choice' ? 'meaning' : value.exerciseType === 'typing' ? 'recall' : value.exerciseType === 'context-choice' || value.exerciseType === 'cloze' ? 'context' : undefined
  if (!(typeof value.id === 'string' && value.id.length > 0 && typeof value.wordId === 'string' && knownWordIds.has(value.wordId) && timestamp(value.at)
    && typeof value.source === 'string' && sessionSources.has(value.source)
    && (value.reviewReason === undefined || (typeof value.reviewReason === 'string' && reviewReasons.has(value.reviewReason)))
    && typeof value.exerciseType === 'string' && exerciseTypes.has(value.exerciseType)
    && (value.skill === undefined || (typeof value.skill === 'string' && skillDimensions.has(value.skill) && value.skill === expectedSkill))
    && (value.result === 'pass' || value.result === 'fail') && finiteInteger(value.attempt, 0, 2))) return false
  const hasMetadata = value.assists !== undefined || value.independent !== undefined || value.revealed !== undefined
  if (!hasMetadata) return true
  if (!Array.isArray(value.assists) || !isCanonicalAssists(value.assists) || typeof value.independent !== 'boolean' || typeof value.revealed !== 'boolean') return false
  if (value.reviewReason !== 'manual' || value.exerciseType !== 'typing' || (value.source !== 'practice' && value.source !== 'retry')) return false
  if (value.revealed !== value.assists.includes('answer')) return false
  return value.independent === (value.result === 'pass' && value.assists.length === 0 && !value.revealed)
}

function isReviewHistory(value: unknown) {
  return Array.isArray(value) && value.every(isReviewEvent)
}

function isLearningDay(value: unknown) {
  return record(value) && !Object.keys(value).some(key => !['date', 'coreExercises', 'reviewEvents', 'learnedWordIds', 'readerWordIds'].includes(key))
    && dateKey(value.date) && finiteInteger(value.coreExercises) && finiteInteger(value.reviewEvents)
    && Array.isArray(value.learnedWordIds) && Array.isArray(value.readerWordIds)
    && new Set(value.learnedWordIds).size === value.learnedWordIds.length
    && new Set(value.readerWordIds).size === value.readerWordIds.length
    && value.learnedWordIds.every(id => typeof id === 'string' && knownWordIds.has(id))
    && value.readerWordIds.every(id => typeof id === 'string' && knownWordIds.has(id))
}

function isLearningHistory(value: unknown) {
  return Array.isArray(value) && value.every(isLearningDay)
}

function isReaderCue(value: unknown) {
  if (!record(value) || !onlyKeys(value, new Set(['id', 'startMs', 'endMs', 'text', 'textStart', 'textEnd']))) return false
  return typeof value.id === 'string' && value.id.length > 0 && finiteInteger(value.startMs) && finiteInteger(value.endMs, 1)
    && value.endMs > value.startMs && typeof value.text === 'string' && value.text.trim().length > 0
    && (value.textStart === undefined || finiteInteger(value.textStart))
    && (value.textEnd === undefined || finiteInteger(value.textEnd))
}

function isReaderDocument(value: unknown) {
  if (!record(value) || !onlyKeys(value, new Set(['id', 'title', 'text', 'updatedAt', 'scrollProgress', 'settings', 'source', 'format', 'cues', 'audioUrl', 'audioProgress', 'audioTimeMs', 'examId']))) return false
  if (typeof value.id !== 'string' || !value.id || typeof value.title !== 'string' || !value.title || typeof value.text !== 'string' || !timestamp(value.updatedAt) || !percentage(value.scrollProgress)) return false
  if (!record(value.settings) || !onlyKeys(value.settings, new Set(['fontSize', 'lineHeight', 'width', 'font'])) || !finiteInteger(value.settings.fontSize, 10, 80) || !['compact', 'comfortable', 'relaxed'].includes(String(value.settings.lineHeight)) || !['narrow', 'standard', 'wide'].includes(String(value.settings.width)) || !['serif', 'sans'].includes(String(value.settings.font))) return false
  if (value.source !== undefined && !['built-in', 'custom', 'imported'].includes(String(value.source))) return false
  if (value.format !== undefined && !['plain-text', 'html', 'srt', 'vtt', 'url'].includes(String(value.format))) return false
  if (value.cues !== undefined && (!Array.isArray(value.cues) || !value.cues.every(isReaderCue))) return false
  if (value.audioUrl !== undefined && (typeof value.audioUrl !== 'string' || !/^https?:\/\//i.test(value.audioUrl))) return false
  if (value.audioProgress !== undefined && !percentage(value.audioProgress)) return false
  if (value.audioTimeMs !== undefined && !finiteInteger(value.audioTimeMs)) return false
  return value.examId === undefined || (typeof value.examId === 'string' && value.examId.length > 0)
}

function isReaderInteraction(value: unknown) {
  if (!record(value) || !onlyKeys(value, new Set(['token', 'wordId', 'documentId', 'occurrenceStart', 'contextSentence', 'lookedUpAt', 'savedToVocabulary']))) return false
  return typeof value.token === 'string' && value.token.length > 0 && (value.wordId === undefined || (typeof value.wordId === 'string' && knownWordIds.has(value.wordId)))
    && (value.documentId === undefined || (typeof value.documentId === 'string' && value.documentId.length > 0))
    && (value.occurrenceStart === undefined || finiteInteger(value.occurrenceStart)) && typeof value.contextSentence === 'string' && timestamp(value.lookedUpAt) && typeof value.savedToVocabulary === 'boolean'
}

function isReaderInteractions(value: unknown) {
  return Array.isArray(value) && value.every(isReaderInteraction)
}

export function validateSyncState(value: unknown): value is SyncState {
  if (!record(value) || !onlyKeys(value, allowedStateKeys) || value.version !== 1) return false
  if (value.placementProfile !== undefined && value.placementProfile !== null && !isPlacementProfile(value.placementProfile)) return false
  if (value.progress !== undefined && !isProgressMap(value.progress)) return false
  if (value.settings !== undefined && !isSettings(value.settings)) return false
  if (value.dailyPlan !== undefined && !isDailyPlan(value.dailyPlan)) return false
  if (value.dailyCompletion !== undefined && !isDailyCompletion(value.dailyCompletion)) return false
  if (value.reviewHistory !== undefined && !isReviewHistory(value.reviewHistory)) return false
  if (value.learningHistory !== undefined && !isLearningHistory(value.learningHistory)) return false
  if (value.readerInteractions !== undefined && !isReaderInteractions(value.readerInteractions)) return false
  if (value.readerDocument !== undefined && !isReaderDocument(value.readerDocument)) return false
  if (value.readerReviewPack !== undefined && value.readerReviewPack !== null && !isArticleReviewPack(value.readerReviewPack)) return false
  if (value.activeSession !== undefined && value.activeSession !== null && !isActiveSessionSnapshot(value.activeSession)) return false
  return true
}

export function parseSyncState(value: unknown): SyncState | null {
  return validateSyncState(value) ? value : null
}

/** Validates one persisted state value through the existing sync schema. */
export function isSyncStateField(field: string, value: unknown) {
  return validateSyncState({ version: 1, [field]: value })
}
