import test from 'node:test'
import assert from 'node:assert/strict'
import { isActiveSessionSnapshot } from '../../src/learning/activeSession.ts'

type QueueModule = typeof import('../../src/learning/sessionQueue.ts')

async function loadModule(): Promise<Partial<QueueModule>> {
  try {
    return await import('../../src/learning/sessionQueue.ts')
  } catch {
    return {}
  }
}

const newWord = { id: 'ability', en: 'ability', zh: '能力', example: '', exampleZh: '', level: 'A2', category: '学习' } as const
const secondWord = { id: 'achieve', en: 'achieve', zh: '达到', example: '', exampleZh: '', level: 'A2', category: '动作' } as const
const thirdWord = { id: 'improve', en: 'improve', zh: '提高', example: '', exampleZh: '', level: 'A2', category: '学习' } as const

test('new words are introduced before productive typing', async () => {
  const mod = await loadModule()
  assert.equal(typeof mod.createDailySessionItems, 'function', 'createDailySessionItems should exist')
  const items = mod.createDailySessionItems!([], [newWord, secondWord, thirdWord])
  const abilityItems = items.filter(item => item.wordId === 'ability')
  assert.deepEqual(abilityItems.map(item => item.exerciseType), ['intro', 'choice', 'typing'])
  assert.ok(items.findIndex(item => item.wordId === 'ability' && item.exerciseType === 'typing') - items.findIndex(item => item.wordId === 'ability' && item.exerciseType === 'intro') >= 2)
})

test('failed work is delayed when other eligible items exist', async () => {
  const mod = await loadModule()
  assert.equal(typeof mod.enqueueRetry, 'function', 'enqueueRetry should exist')
  assert.equal(typeof mod.selectNextItem, 'function', 'selectNextItem should exist')
  const base = mod.createDailySessionItems!([], [newWord, secondWord, thirdWord])
  const failed = base.find(item => item.wordId === 'ability' && item.exerciseType === 'typing')!
  const queue = mod.enqueueRetry!(base.filter(item => item.id !== failed.id), failed, 4)
  const next = mod.selectNextItem!(queue, 4, 'ability')
  assert.notEqual(next?.source, 'retry')
  assert.notEqual(next?.wordId, 'ability')
})

test('a word receives at most two retry items', async () => {
  const mod = await loadModule()
  assert.equal(typeof mod.enqueueRetry, 'function', 'enqueueRetry should exist')
  const original = { id: 'x', wordId: 'ability', exerciseType: 'typing', source: 'new', attempt: 0, earliestStep: 0, core: true } as const
  let queue = mod.enqueueRetry!([], original, 2)
  const retry1 = queue[0]
  queue = mod.enqueueRetry!(queue, retry1, 5)
  const retry2 = queue.find(item => item.attempt === 2)!
  queue = mod.enqueueRetry!(queue, retry2, 8)
  assert.equal(queue.filter(item => item.wordId === 'ability' && item.source === 'retry').length, 2)
})

test('core items keep attempt zero while retry items carry the retry attempt', async () => {
  const mod = await loadModule()
  const core = mod.createDailySessionItems!([], [newWord]).find(item => item.exerciseType === 'typing')!
  const queue = mod.enqueueRetry!([], core, 2)

  assert.equal(core.attempt, 0)
  assert.equal(queue[0].source, 'retry')
  assert.equal(queue[0].attempt, 1)
  assert.equal(queue[0].core, false)
})

test('retry cap applies across multiple failed core exercises for the same word', async () => {
  const mod = await loadModule()
  const choice = { id: 'choice-core', wordId: 'ability', exerciseType: 'choice', source: 'new', attempt: 0, earliestStep: 0, core: true } as const
  const typing = { id: 'typing-core', wordId: 'ability', exerciseType: 'typing', source: 'new', attempt: 0, earliestStep: 0, core: true } as const
  let queue = mod.enqueueRetry!([typing], choice, 2)
  const retry1 = queue.find(item => item.source === 'retry')!
  const queuedTyping = queue.find(item => item.id === 'typing-core')!
  queue = queue.filter(item => item.id !== queuedTyping.id)
  queue = mod.enqueueRetry!(queue, queuedTyping, 4)
  const retry2 = queue.find(item => item.source === 'retry' && item.id !== retry1.id)!
  queue = queue.filter(item => item.id !== retry1.id)
  queue = mod.enqueueRetry!(queue, retry1, 6)
  assert.equal(queue.filter(item => item.wordId === 'ability' && item.source === 'retry').length, 1)
  assert.equal(retry2.attempt, 2)
})

test('retry items never increase the core progress denominator', async () => {
  const mod = await loadModule()
  assert.equal(typeof mod.coreProgress, 'function', 'coreProgress should exist')
  const base = mod.createDailySessionItems!([], [newWord, secondWord])
  const originalTotal = mod.coreProgress!(base, new Set()).total
  const failed = base.find(item => item.exerciseType === 'typing')!
  const withRetry = mod.enqueueRetry!(base, failed, 3)
  assert.equal(mod.coreProgress!(withRetry, new Set()).total, originalTotal)
})

test('selectNextItem does not return a retry before its earliestStep', async () => {
  const mod = await loadModule()
  assert.equal(typeof mod.selectNextItem, 'function', 'selectNextItem should exist')
  const retry = { id: 'retry-before-ready', wordId: 'ability', exerciseType: 'typing', source: 'retry', attempt: 1, earliestStep: 5, core: false } as const
  assert.equal(mod.selectNextItem!([retry], 4), undefined)
})

test('empty daily sessions report a complete zero-item core progress state', async () => {
  const mod = await loadModule()
  assert.equal(typeof mod.coreProgress, 'function', 'coreProgress should exist')
  const progress = mod.coreProgress!([], new Set())
  assert.deepEqual(progress, { completed: 0, total: 0 })
  assert.equal(progress.completed, progress.total)
})

test('empty daily and review inputs produce no queue item or next item', async () => {
  const mod = await loadModule()
  assert.equal(typeof mod.createDailySessionItems, 'function', 'createDailySessionItems should exist')
  assert.equal(typeof mod.createReviewSessionItems, 'function', 'createReviewSessionItems should exist')
  assert.equal(typeof mod.selectNextItem, 'function', 'selectNextItem should exist')

  assert.deepEqual(mod.createDailySessionItems!([], []), [])
  assert.deepEqual(mod.createReviewSessionItems!([]), [])
  assert.equal(mod.selectNextItem!([], 0), undefined)
})

test('review session items distinguish scheduled review from manual practice', async () => {
  const mod = await loadModule()
  assert.equal(typeof mod.createReviewSessionItems, 'function', 'createReviewSessionItems should exist')
  const scheduled = mod.createReviewSessionItems!([newWord], { reason: 'scheduled' } as any)
  const practice = mod.createReviewSessionItems!([newWord], { reason: 'manual' } as any)

  assert.equal(scheduled[0].source, 'scheduled-review')
  assert.equal(practice[0].source, 'practice')
  assert.equal(practice[0].reviewReason, 'manual')
})

test('reader review selects a reliable context task and records the context skill', async () => {
  const mod = await loadModule()
  const context = { sentence: 'Practice improves your ability.', answer: 'ability', type: 'context-choice' as const }
  const items = mod.createReviewSessionItems!([newWord], { reason: 'reader', contextByWordId: { ability: context } })

  assert.equal(items.length, 1)
  assert.equal(items[0].exerciseType, 'context-choice')
  assert.equal(items[0].skill, 'context')
  assert.deepEqual(items[0].context, context)
})

test('reader review skips a context payload whose answer does not match the word', async () => {
  const mod = await loadModule()
  const items = mod.createReviewSessionItems!([newWord], {
    reason: 'reader',
    contextByWordId: { ability: { sentence: 'Practice improves your advice.', answer: 'advice', type: 'cloze' } }
  })

  assert.equal(items[0].exerciseType, 'typing')
  assert.equal(items[0].skill, 'recall')
  assert.equal(items[0].context, undefined)
})

test('a recent choice mistake gets a meaning task before falling back to typing', async () => {
  const mod = await loadModule()
  const history = [{
    id: 'mistake-1', wordId: 'ability', at: '2026-08-31T10:00:00.000Z', source: 'practice' as const,
    reviewReason: 'manual' as const, exerciseType: 'choice' as const, skill: 'meaning' as const,
    result: 'fail' as const, attempt: 0
  }]
  const items = mod.createReviewSessionItems!([newWord], { reason: 'mistake', history })
  assert.equal(items[0].exerciseType, 'choice')
  assert.equal(items[0].skill, 'meaning')
})

test('queue producers create a retry queue accepted by the persisted session snapshot validator', async () => {
  const mod = await loadModule()
  const core = mod.createReviewSessionItems!([newWord], { reason: 'manual' })[0]
  const queue = mod.enqueueRetry!([core], core, 0)
  const snapshot = {
    version: 1 as const,
    id: 'producer-snapshot',
    date: '2026-10-15',
    mode: 'review' as const,
    reviewReason: 'manual' as const,
    queue,
    coreTotal: 1,
    completedCore: 0,
    step: 0,
    results: {},
    startedAt: '2026-10-15T00:00:00.000Z',
    updatedAt: '2026-10-15T00:00:00.000Z'
  }

  assert.equal(isActiveSessionSnapshot(snapshot), true)
})
