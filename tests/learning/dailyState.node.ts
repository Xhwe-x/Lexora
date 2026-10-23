import test from 'node:test'
import assert from 'node:assert/strict'
import { getPlacementQuestions, scorePlacement } from '../../src/learning/placement.ts'

type DailyStateModule = typeof import('../../src/learning/dailyState.ts')

async function loadDailyState(): Promise<Partial<DailyStateModule>> {
  try {
    return await import('../../src/learning/dailyState.ts')
  } catch {
    return {}
  }
}

const stablePlan = { date: '2026-08-30', count: 2, wordIds: ['ability', 'common'] }
const incomplete = { date: '2026-08-30', completed: false }
const placementQuestions = getPlacementQuestions()
const bothGoalProfile = scorePlacement(
  placementQuestions,
  placementQuestions.map(question => ({ questionId: question.id, answer: question.answer, correct: true, elapsedMs: 1 })),
  'both',
  '2026-08-30T00:00:00.000Z'
)
const dailyGoalProfile = { ...bothGoalProfile, goal: 'daily' as const, primaryTrack: 'daily' as const, dailyRatio: 100, examRatio: 0 }

function localDate(year: number, month: number, day: number, hour = 12, minute = 0) {
  return new Date(year, month - 1, day, hour, minute)
}

function input(overrides: Record<string, unknown> = {}) {
  return {
    now: localDate(2026, 8, 30, 23, 59),
    plan: stablePlan,
    completion: incomplete,
    dailyCount: 2,
    progress: {},
    readerPriorityIds: [],
    placementProfile: null,
    ...overrides
  }
}

test('same-day daily reconciliation keeps an existing plan stable', async () => {
  const mod = await loadDailyState()
  assert.equal(typeof mod.reconcileDailyState, 'function', 'reconcileDailyState should exist')
  const result = mod.reconcileDailyState!(input())

  assert.deepEqual(result.plan, stablePlan)
  assert.deepEqual(result.completion, incomplete)
  assert.equal(result.changed, false)
})

test('daily reconciliation rebuilds the plan and resets completion after midnight', async () => {
  const mod = await loadDailyState()
  assert.equal(typeof mod.reconcileDailyState, 'function', 'reconcileDailyState should exist')
  const result = mod.reconcileDailyState!(input({ now: localDate(2026, 8, 31, 0, 1) }))

  assert.equal(result.changed, true)
  assert.equal(result.plan.date, '2026-08-31')
  assert.equal(result.plan.count, 2)
  assert.equal(result.plan.wordIds.length, 2)
  assert.deepEqual(result.completion, { date: '2026-08-31', completed: false })
})

test('changing dailyCount does not revoke a completed same-day plan', async () => {
  const mod = await loadDailyState()
  assert.equal(typeof mod.reconcileDailyState, 'function', 'reconcileDailyState should exist')
  const completed = { date: '2026-08-30', completed: true }
  const result = mod.reconcileDailyState!(input({ dailyCount: 5, completion: completed }))

  assert.deepEqual(result.plan, stablePlan)
  assert.deepEqual(result.completion, completed)
  assert.equal(result.completion.completed, true)
})

test('visibility resume on the next day uses the new date instead of stale in-memory state', async () => {
  const mod = await loadDailyState()
  assert.equal(typeof mod.reconcileDailyState, 'function', 'reconcileDailyState should exist')
  const result = mod.reconcileDailyState!(input({ now: localDate(2026, 8, 31, 8) }))

  assert.equal(result.plan.date, '2026-08-31')
  assert.equal(result.completion.date, '2026-08-31')
})

test('malformed stored plan falls back to a valid plan for the current day', async () => {
  const mod = await loadDailyState()
  assert.equal(typeof mod.reconcileDailyState, 'function', 'reconcileDailyState should exist')
  const malformedPlan = { date: '2026-08-30', count: -1, wordIds: [42] }
  const result = mod.reconcileDailyState!(input({ plan: malformedPlan }))

  assert.equal(result.changed, true)
  assert.equal(result.plan.date, '2026-08-30')
  assert.equal(result.plan.count, 2)
  assert.equal(result.plan.wordIds.length, 2)
  assert.ok(result.plan.wordIds.every(wordId => typeof wordId === 'string'))
})

test('an all-known one-word catalogue does not create a new-word fallback plan', async () => {
  const mod = await loadDailyState()
  assert.equal(typeof mod.reconcileDailyState, 'function', 'reconcileDailyState should exist')
  const knownWord = {
    id: 'known-only',
    en: 'known',
    zh: '已知',
    example: 'Known.',
    exampleZh: '已知。',
    level: 'A2',
    category: '学习',
    track: 'shared'
  }
  const result = mod.reconcileDailyState!(input({
    plan: null,
    dailyCount: 2,
    allWords: [knownWord],
    progress: { 'known-only': { status: 'known', correct: 6, wrong: 0 } }
  }))

  assert.deepEqual(result.plan.wordIds, [])
})

test('an empty catalogue creates an empty but valid plan for the current day', async () => {
  const mod = await loadDailyState()
  assert.equal(typeof mod.reconcileDailyState, 'function', 'reconcileDailyState should exist')
  const result = mod.reconcileDailyState!(input({ allWords: [], dailyCount: 8, plan: null, completion: null }))

  assert.deepEqual(result.plan, { date: '2026-08-30', count: 0, wordIds: [] })
  assert.deepEqual(result.completion, { date: '2026-08-30', completed: false })
  assert.equal(result.changed, true)
})

test('changing the placement goal does not revoke a completed same-day plan', async () => {
  const mod = await loadDailyState()
  assert.equal(typeof mod.reconcileDailyState, 'function', 'reconcileDailyState should exist')
  const completed = { date: '2026-08-30', completed: true }
  const result = mod.reconcileDailyState!(input({
    placementProfile: dailyGoalProfile,
    completion: completed
  }))

  assert.deepEqual(result.plan, stablePlan)
  assert.deepEqual(result.completion, completed)
  assert.equal(result.completion.completed, true)
  assert.equal(result.changed, false)
})
