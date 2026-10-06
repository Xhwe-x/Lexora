import test from 'node:test'
import assert from 'node:assert/strict'
import getDailyNewWordsForProfile from '../../src/features/words/scheduler.ts'

type SchedulerModule = typeof import('../../src/features/words/scheduler.ts')

async function loadScheduler(): Promise<Partial<SchedulerModule>> {
  try {
    return await import('../../src/features/words/scheduler.ts')
  } catch {
    return {}
  }
}

type Track = 'daily' | 'exam' | 'shared'
type Level = 'A1' | 'A2' | 'B1'
type TrackedWord = {
  id: string
  en: string
  zh: string
  example: string
  exampleZh: string
  level: Level
  category: '日常'
  track: Track
}

function word(id: string, track: Track, level: Level = 'A2'): TrackedWord {
  return {
    id,
    en: id,
    zh: id,
    example: `Practice ${id}.`,
    exampleZh: `练习 ${id}。`,
    level,
    category: '日常',
    track
  }
}

test('profile scheduler deduplicates shared words and prioritizes the 60/40 daily/exam split', () => {
  const all = [
    word('daily-1', 'daily'),
    word('daily-2', 'daily'),
    word('daily-3', 'daily'),
    word('daily-4', 'daily'),
    word('daily-5', 'daily'),
    word('daily-6', 'daily'),
    word('exam-1', 'exam'),
    word('exam-2', 'exam'),
    word('exam-3', 'exam'),
    word('exam-4', 'exam'),
    word('shared-1', 'shared'),
    word('shared-2', 'shared')
  ]

  const result = getDailyNewWordsForProfile(
    all,
    10,
    '2026-08-27',
    {},
    { dailyRatio: 60, examRatio: 40 }
  )

  assert.equal(result.length, 10)
  assert.equal(new Set(result.map(item => item.id)).size, result.length)
  assert.equal(result.filter(item => item.track === 'daily').length, 6)
  assert.equal(result.filter(item => item.track === 'exam').length, 4)
  assert.equal(result.filter(item => item.track === 'shared').length, 0)
})

function profile(overrides: Partial<{ dailyRatio: number; examRatio: number; overallScore: number; level: Level }> = {}) {
  return {
    dailyRatio: 60,
    examRatio: 40,
    overallScore: 70,
    level: 'A2' as const,
    ...overrides
  }
}

test('A1 placement policy excludes B1 while enough A1 words are new', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.getLevelPolicy, 'function', 'getLevelPolicy should exist')
  const result = mod.getDailyNewWordsForProfile!([
    word('a1-daily-1', 'daily', 'A1'),
    word('a1-exam-1', 'exam', 'A1'),
    word('b1-daily-1', 'daily', 'B1'),
    word('b1-exam-1', 'exam', 'B1')
  ], 2, '2026-08-30', {}, profile({ dailyRatio: 100, examRatio: 0, overallScore: 20, level: 'A1' }))

  assert.equal(result.length, 2)
  assert.ok(result.every(item => item.level === 'A1'))
})

test('A2 placement policy prefers A2 words over available A1 and B1 words', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.getLevelPolicy, 'function', 'getLevelPolicy should exist')
  const result = mod.getDailyNewWordsForProfile!([
    word('a1-daily', 'daily', 'A1'),
    word('a2-daily-1', 'daily', 'A2'),
    word('a2-daily-2', 'daily', 'A2'),
    word('b1-daily', 'daily', 'B1')
  ], 2, '2026-08-30', {}, profile({ dailyRatio: 100, examRatio: 0 }))

  assert.deepEqual(result.map(item => item.level), ['A2', 'A2'])
})

test('high-score B1 policy falls back to A2 when its B1 pool is too small', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.getLevelPolicy, 'function', 'getLevelPolicy should exist')
  const result = mod.getDailyNewWordsForProfile!([
    word('a2-daily-1', 'daily', 'A2'),
    word('a2-daily-2', 'daily', 'A2'),
    word('a2-exam-1', 'exam', 'A2'),
    word('a2-exam-2', 'exam', 'A2'),
    word('b1-exam-only', 'exam', 'B1'),
    word('a1-daily-fallback-must-not-win', 'daily', 'A1')
  ], 4, '2026-08-30', {}, profile({ overallScore: 95, level: 'B1' }))

  assert.deepEqual(result.map(item => item.level).sort(), ['A2', 'A2', 'A2', 'B1'])
})

test('track ratio and level policy both apply to the selected new words', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.getLevelPolicy, 'function', 'getLevelPolicy should exist')
  const result = mod.getDailyNewWordsForProfile!([
    word('a2-daily-1', 'daily', 'A2'),
    word('a2-daily-2', 'daily', 'A2'),
    word('a2-daily-3', 'daily', 'A2'),
    word('a2-daily-4', 'daily', 'A2'),
    word('a2-daily-5', 'daily', 'A2'),
    word('a2-daily-6', 'daily', 'A2'),
    word('a2-exam-1', 'exam', 'A2'),
    word('a2-exam-2', 'exam', 'A2'),
    word('a2-exam-3', 'exam', 'A2'),
    word('a2-exam-4', 'exam', 'A2'),
    word('b1-daily', 'daily', 'B1'),
    word('a1-exam', 'exam', 'A1')
  ], 10, '2026-08-30', {}, profile())

  assert.equal(result.filter(item => item.track === 'daily').length, 6)
  assert.equal(result.filter(item => item.track === 'exam').length, 4)
  assert.ok(result.every(item => item.level === 'A2'))
})

test('shared words fill a level and track shortage without reducing the requested count', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.getLevelPolicy, 'function', 'getLevelPolicy should exist')
  const result = mod.getDailyNewWordsForProfile!([
    word('a2-daily-only', 'daily', 'A2'),
    word('a2-shared-1', 'shared', 'A2'),
    word('a2-shared-2', 'shared', 'A2'),
    word('a1-shared-not-preferred', 'shared', 'A1')
  ], 3, '2026-08-30', {}, profile({ dailyRatio: 100, examRatio: 0 }))

  assert.equal(result.length, 3)
  assert.ok(result.some(item => item.track === 'shared'))
  assert.ok(result.every(item => item.level === 'A2'))
})

test('learned words are excluded even when they rank ahead of new words', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.getLevelPolicy, 'function', 'getLevelPolicy should exist')
  const result = mod.getDailyNewWordsForProfile!([
    word('learned-known', 'daily', 'A2'),
    word('learned-learning', 'daily', 'A2'),
    word('new-word', 'daily', 'A2')
  ], 3, '2026-08-30', {
    'learned-known': { status: 'known', correct: 5, wrong: 0 },
    'learned-learning': { status: 'learning', correct: 1, wrong: 1 }
  }, profile({ dailyRatio: 100, examRatio: 0 }))

  assert.deepEqual(result.map(item => item.id), ['new-word'])
})

test('due words change when the supplied clock crosses nextReviewAt', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.getDueWords, 'function', 'getDueWords should exist')
  const dueAt = '2026-08-30T10:00:00.000Z'
  const dueWord = word('due-word', 'daily')
  const progress = { 'due-word': { status: 'learning' as const, correct: 1, wrong: 0, nextReviewAt: dueAt } }

  assert.deepEqual(mod.getDueWords!([dueWord], progress, new Date('2026-08-30T09:59:59.000Z')), [])
  assert.deepEqual(mod.getDueWords!([dueWord], progress, new Date(dueAt)).map(item => item.id), ['due-word'])
})

test('manual practice answers do not advance a word through ten long-term intervals', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.rateWord, 'function', 'rateWord should exist')
  const original = {
    status: 'learning' as const,
    correct: 2,
    wrong: 0,
    correctStreak: 2,
    nextReviewAt: '2026-09-01T00:00:00.000Z'
  }
  let current = original
  for (let index = 0; index < 10; index += 1) {
    current = mod.rateWord!(current, true, new Date(`2026-08-30T${String(10 + index).padStart(2, '0')}:00:00.000Z`), 'practice' as any)
  }

  assert.equal(current.nextReviewAt, original.nextReviewAt)
  assert.equal(current.correctStreak, original.correctStreak)
})

test('reader-origin correct answers use normal scheduling while manual practice remains unchanged', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.rateWord, 'function', 'rateWord should exist')
  const now = new Date('2026-08-30T10:00:00.000Z')
  const original = {
    status: 'learning' as const,
    correct: 2,
    wrong: 0,
    correctStreak: 2,
    nextReviewAt: '2026-09-03T10:00:00.000Z'
  }

  const readerCorrect = mod.rateWord!(original, true, now, 'scheduled-review' as any)
  const manualCorrect = mod.rateWord!(original, true, now, 'practice' as any)

  assert.equal(readerCorrect.correct, 3)
  assert.equal(readerCorrect.correctStreak, 3)
  assert.equal(readerCorrect.nextReviewAt, '2026-09-02T10:00:00.000Z')
  assert.equal(manualCorrect.nextReviewAt, original.nextReviewAt)
  assert.equal(manualCorrect.correct, original.correct)
  assert.equal(manualCorrect.correctStreak, original.correctStreak)
})

test('a practice mistake schedules the short retry interval and clears the learning streak', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.rateWord, 'function', 'rateWord should exist')
  const now = new Date('2026-08-30T10:00:00.000Z')
  const existing = {
    status: 'learning' as const,
    correct: 4,
    wrong: 1,
    correctStreak: 3,
    nextReviewAt: '2026-09-03T10:00:00.000Z'
  }
  const result = mod.rateWord!(existing, false, now, 'practice' as any)

  assert.equal(result.nextReviewAt, '2026-08-30T10:10:00.000Z')
  assert.equal(result.correctStreak, 0)
})

test('scheduled review answers advance to the next interval or return to the short interval', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.rateWord, 'function', 'rateWord should exist')
  const now = new Date('2026-08-30T10:00:00.000Z')
  const base = { status: 'learning' as const, correct: 1, wrong: 0, correctStreak: 1, nextReviewAt: now.toISOString() }
  const correct = mod.rateWord!(base, true, now, 'scheduled-review' as any)
  const wrong = mod.rateWord!(base, false, now, 'scheduled-review' as any)

  assert.equal(correct.nextReviewAt, '2026-08-31T10:00:00.000Z')
  assert.equal(wrong.nextReviewAt, '2026-08-30T10:10:00.000Z')
})

test('retry correction cannot promote a word across multiple spaced intervals', async () => {
  const mod = await loadScheduler()
  assert.equal(typeof mod.rateWord, 'function', 'rateWord should exist')
  const now = new Date('2026-08-30T10:00:00.000Z')
  const failed = mod.rateWord!({ status: 'learning', correct: 2, wrong: 0, correctStreak: 2 }, false, now, 'scheduled-review' as any)
  const corrected = mod.rateWord!(failed, true, new Date('2026-08-30T10:01:00.000Z'), 'retry' as any)

  assert.equal(corrected.correctStreak, 1)
  assert.equal(corrected.nextReviewAt, '2026-08-30T10:11:00.000Z')
})
