// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { words as defaultWords } from '../data/words.ts'
// @ts-expect-error Node's domain-test loader resolves TypeScript ESM specifiers directly.
import { getDailyNewWordsForProfile, type PlacementRatios } from '../features/words/scheduler.ts'
import type { Word, WordProgress } from '../features/words/types.ts'
import type { PlacementProfile } from './placement.ts'

export type DailyPlan = {
  date: string
  count: number
  wordIds: string[]
}

export type DailyCompletion = {
  date: string
  completed: boolean
}

export type DailyStateInput = {
  now: Date
  plan: unknown
  completion: unknown
  dailyCount: number
  progress: Record<string, WordProgress>
  readerPriorityIds: readonly string[]
  placementProfile: PlacementProfile | null
  allWords?: readonly Word[]
}

export type ReconciledDailyState = {
  plan: DailyPlan
  completion: DailyCompletion
  changed: boolean
}

const DEFAULT_PLACEMENT_RATIOS: PlacementRatios = { dailyRatio: 60, examRatio: 40 }
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/

function todayKey(now: Date) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isDailyPlan(value: unknown, wordIds: Set<string>): value is DailyPlan {
  if (!isRecord(value) || typeof value.date !== 'string' || !DATE_KEY.test(value.date)) return false
  const count = value.count
  const ids = value.wordIds
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || !Array.isArray(ids)) return false
  if (ids.length > count || !ids.every(id => typeof id === 'string' && wordIds.has(id))) return false
  return new Set(ids).size === ids.length
}

function isDailyCompletion(value: unknown): value is DailyCompletion {
  if (!isRecord(value)) return false
  return typeof value.date === 'string' && DATE_KEY.test(value.date) && typeof value.completed === 'boolean'
}

function uniqueNewIds(ids: readonly string[], knownIds: Set<string>, progress: Record<string, WordProgress>) {
  const seen = new Set<string>()
  return ids.filter((id): id is string => typeof id === 'string'
    && knownIds.has(id)
    && (!progress[id] || progress[id].status === 'new')
    && !seen.has(id)
    && Boolean(seen.add(id)))
}

function normalizedCount(value: number, wordCount: number) {
  if (!Number.isFinite(value)) return 0
  return Math.min(Math.max(0, Math.floor(value)), wordCount)
}

function buildPlan(
  date: string,
  requestedCount: number,
  allWords: readonly Word[],
  progress: Record<string, WordProgress>,
  priorityIds: readonly string[],
  placementProfile: PlacementRatios | null
): DailyPlan {
  const catalogue = [...new Map(allWords.map(word => [word.id, word])).values()]
  const knownIds = new Set(catalogue.map(word => word.id))
  const count = normalizedCount(requestedCount, catalogue.length)
  const priority = uniqueNewIds(priorityIds, knownIds, progress).slice(0, count)
  const selectedIds = new Set(priority)
  const candidates = catalogue.filter(word => !selectedIds.has(word.id))
  const scheduled = getDailyNewWordsForProfile(candidates, count - priority.length, date, progress, placementProfile ?? DEFAULT_PLACEMENT_RATIOS)

  return { date, count, wordIds: [...priority, ...scheduled.map(word => word.id)] }
}

/**
 * Returns stable state for a valid plan on the local calendar day, otherwise
 * creates the current day's plan and clears completion.
 */
export function reconcileDailyState(input: DailyStateInput): ReconciledDailyState {
  const now = input.now instanceof Date && Number.isFinite(input.now.getTime()) ? input.now : new Date()
  const date = todayKey(now)
  const allWords = input.allWords ?? defaultWords
  const wordIds = new Set(allWords.map(word => word.id))
  if (isDailyPlan(input.plan, wordIds) && input.plan.date === date) {
    const completion = isDailyCompletion(input.completion) && input.completion.date === date
      ? input.completion
      : { date, completed: false }
    return { plan: input.plan, completion, changed: completion !== input.completion }
  }

  return {
    plan: buildPlan(date, input.dailyCount, allWords, input.progress, input.readerPriorityIds, input.placementProfile),
    completion: { date, completed: false },
    changed: true
  }
}
