import type { Familiarity, Word, WordProgress } from './types'

export function clampDailyCount(value: number, max: number) {
  if (!Number.isFinite(value)) return Math.min(10, max)
  return Math.max(1, Math.min(Math.floor(value), max))
}

function hashString(input: string) {
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function rankForDay(all: Word[], dateKey: string) {
  return [...all].sort((a, b) => hashString(`${dateKey}:${a.id}`) - hashString(`${dateKey}:${b.id}`) || a.id.localeCompare(b.id))
}

export function getDailyWords(all: Word[], count: number, dateKey: string) {
  return rankForDay(all, dateKey).slice(0, clampDailyCount(count, all.length))
}

export function getDailyNewWords(
  all: Word[],
  count: number,
  dateKey: string,
  progress: Record<string, WordProgress>
) {
  const newWords = all.filter(word => !progress[word.id] || progress[word.id].status === 'new')
  return rankForDay(newWords, dateKey).slice(0, Math.min(clampDailyCount(count, all.length), newWords.length))
}

export type PlacementRatios = { dailyRatio: number; examRatio: number }
export type PlacementProfileInput = PlacementRatios & {
  overallScore?: number
  level?: Word['level']
}
export type LevelPolicy = {
  preferredLevels: Word['level'][]
  challengeRatio?: number
}
export type WordSessionSource = 'practice' | 'retry' | 'scheduled-review'

export function getLevelPolicy(profile: PlacementProfileInput): LevelPolicy {
  if (profile.level === 'A1') return { preferredLevels: ['A1', 'A2', 'B1'] }
  if (profile.level === 'B1' || (Number.isFinite(profile.overallScore) && profile.overallScore! >= 85)) {
    return { preferredLevels: ['A2', 'B1', 'A1'], challengeRatio: 0.25 }
  }
  return { preferredLevels: ['A2', 'A1', 'B1'] }
}

function dedupeById(words: Word[]) {
  const seen = new Set<string>()
  return words.filter(word => {
    if (seen.has(word.id)) return false
    seen.add(word.id)
    return true
  })
}

function ratioValue(value: number) {
  return Number.isFinite(value) ? Math.max(0, value) : 0
}

export function getDailyNewWordsForProfile(
  all: Word[],
  count: number,
  dateKey: string,
  progress: Record<string, WordProgress>,
  profile: PlacementProfileInput
) {
  const targetCount = Number.isFinite(count) ? Math.max(0, Math.min(Math.floor(count), all.length)) : 0
  if (!targetCount) return []

  const newWords = dedupeById(all).filter(word => !progress[word.id] || progress[word.id].status === 'new')
  const ranked = rankForDay(newWords, dateKey)
  const isPlacementProfile = profile.level !== undefined || profile.overallScore !== undefined
  const policy = getLevelPolicy(profile)
  const rankByLevel = (words: Word[]) => policy.preferredLevels.flatMap(level => words.filter(word => word.level === level))
  if (!isPlacementProfile) {
    const dailyWords = ranked.filter(word => word.track === 'daily')
    const examWords = ranked.filter(word => word.track === 'exam')
    const sharedWords = ranked.filter(word => !word.track || word.track === 'shared')
    const safeDailyRatio = ratioValue(profile.dailyRatio)
    const safeExamRatio = ratioValue(profile.examRatio)
    const ratioTotal = safeDailyRatio + safeExamRatio
    const dailyTarget = ratioTotal ? Math.round(targetCount * safeDailyRatio / ratioTotal) : 0
    const examTarget = ratioTotal ? targetCount - dailyTarget : 0
    const selected: Word[] = []
    const selectedIds = new Set<string>()
    const take = (pool: Word[], limit: number) => {
      for (const word of pool) {
        if (selected.length >= targetCount || selectedIds.has(word.id) || limit <= 0) continue
        selected.push(word)
        selectedIds.add(word.id)
        limit -= 1
      }
    }
    take(dailyWords, dailyTarget)
    take(examWords, examTarget)
    take(sharedWords, targetCount - selected.length)
    take(ranked, targetCount - selected.length)
    return selected.slice(0, targetCount)
  }
  const dailyWords = rankByLevel(ranked.filter(word => word.track === 'daily'))
  const examWords = rankByLevel(ranked.filter(word => word.track === 'exam'))
  const sharedWords = rankByLevel(ranked.filter(word => !word.track || word.track === 'shared'))
  const safeDailyRatio = ratioValue(profile.dailyRatio)
  const safeExamRatio = ratioValue(profile.examRatio)
  const ratioTotal = safeDailyRatio + safeExamRatio
  const dailyTarget = ratioTotal ? Math.round(targetCount * safeDailyRatio / ratioTotal) : 0
  const examTarget = ratioTotal ? targetCount - dailyTarget : 0
  const selected: Word[] = []
  const selectedIds = new Set<string>()
  let remainingDaily = dailyTarget
  let remainingExam = examTarget

  const take = (pool: Word[], limit: number) => {
    let remaining = limit
    if (remaining <= 0) return
    for (const word of pool) {
      if (selected.length >= targetCount || remaining <= 0) break
      if (selectedIds.has(word.id)) continue
      selected.push(word)
      selectedIds.add(word.id)
      remaining -= 1
    }
  }

  const takeLevel = (level: Word['level'], limit: number) => {
    const takeTrack = (pool: Word[], track: 'daily' | 'exam') => {
      const target = track === 'daily' ? remainingDaily : remainingExam
      const before = selected.length
      take(pool.filter(word => word.level === level), Math.min(limit, target))
      const taken = selected.length - before
      if (track === 'daily') remainingDaily -= taken
      else remainingExam -= taken
      return taken
    }
    limit -= takeTrack(dailyWords, 'daily')
    limit -= takeTrack(examWords, 'exam')
    const beforeShared = selected.length
    take(sharedWords.filter(word => word.level === level), limit)
    limit -= selected.length - beforeShared
    take(rankByLevel(ranked).filter(word => word.level === level), limit)
  }

  const challengeCount = policy.challengeRatio ? Math.max(1, Math.round(targetCount * policy.challengeRatio)) : 0
  for (const level of policy.preferredLevels) {
    takeLevel(level, level === 'A2' && challengeCount ? targetCount - challengeCount : level === 'B1' && challengeCount ? challengeCount : targetCount)
  }
  // Once a track quota is exhausted, preserve level order while using shared and
  // remaining track pools to reach the requested count.
  take(sharedWords, targetCount - selected.length)
  take(rankByLevel(ranked), targetCount - selected.length)

  return selected.slice(0, targetCount)
}

export function isDue(progress: WordProgress | undefined, now = new Date()) {
  if (!progress || progress.status === 'new') return false
  if (!progress.nextReviewAt) return true
  return new Date(progress.nextReviewAt).getTime() <= now.getTime()
}

export function getDueWords(all: Word[], progress: Record<string, WordProgress>, now = new Date()) {
  return all.filter(word => isDue(progress[word.id], now))
}

export function markFamiliarity(progress: WordProgress | undefined, familiarity: Familiarity): WordProgress {
  const base = progress ?? { status: 'new', correct: 0, wrong: 0 }
  return { ...base, familiarity }
}

const REVIEW_INTERVALS_MS = [
  10 * 60 * 1000,
  24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
  14 * 24 * 60 * 60 * 1000,
  30 * 24 * 60 * 60 * 1000
]

export function rateWord(
  progress: WordProgress | undefined,
  correct: boolean,
  now = new Date(),
  source: WordSessionSource = 'scheduled-review'
): WordProgress {
  const base = progress ?? { status: 'new', correct: 0, wrong: 0 }
  if (source === 'practice' && correct) return base
  const correctCount = base.correct + (correct ? 1 : 0)
  const wrongCount = base.wrong + (correct ? 0 : 1)
  const previousStreak = base.correctStreak ?? (base.status === 'known' ? 4 : Math.min(base.correct, 3))
  const correctStreak = source === 'retry' && correct ? 1 : correct ? previousStreak + 1 : 0
  const status: WordProgress['status'] = correct && correctStreak >= 4 ? 'known' : 'learning'
  const interval = source === 'retry'
    ? REVIEW_INTERVALS_MS[0]
    : correct
    ? REVIEW_INTERVALS_MS[Math.min(Math.max(correctStreak - 1, 0), REVIEW_INTERVALS_MS.length - 1)]
    : REVIEW_INTERVALS_MS[0]
  const next = new Date(now.getTime() + interval)

  return {
    ...base,
    status,
    correct: correctCount,
    wrong: wrongCount,
    correctStreak,
    lastReviewedAt: now.toISOString(),
    nextReviewAt: next.toISOString()
  }
}

export default getDailyNewWordsForProfile
