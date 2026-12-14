import test from 'node:test'
import assert from 'node:assert/strict'

type ActiveSessionModule = typeof import('../../src/learning/activeSession.ts')

async function loadActiveSession(): Promise<Partial<ActiveSessionModule>> {
  try {
    return await import('../../src/learning/activeSession.ts')
  } catch {
    return {}
  }
}

class MemoryStorage {
  data = new Map<string, string>()
  getItem(key: string) { return this.data.get(key) ?? null }
  setItem(key: string, value: string) { this.data.set(key, value) }
  removeItem(key: string) { this.data.delete(key) }
}

const snapshot = {
  version: 1,
  id: 'daily-2026-08-30',
  date: '2026-08-30',
  mode: 'daily' as const,
  queue: [
    { id: 'new:ability:intro:0:0', wordId: 'ability', exerciseType: 'intro' as const, source: 'new' as const, attempt: 0, earliestStep: 0, core: true },
    { id: 'retry:ability:typing:1:4', wordId: 'ability', exerciseType: 'typing' as const, source: 'retry' as const, attempt: 1, earliestStep: 6, core: false }
  ],
  coreTotal: 1,
  completedCore: 0,
  step: 4,
  lastWordId: 'ability',
  results: {
    ability: {
      wordId: 'ability', coreAttempts: 1, corePasses: 0, retryAttempts: 0, retryPasses: 0,
      errorAttempts: 1, hadError: true, finalState: 'needs-review' as const
    }
  },
  startedAt: '2026-08-30T09:00:00.000Z',
  updatedAt: '2026-08-30T09:05:00.000Z'
}

function localDate(year: number, month: number, day: number, hour = 12, minute = 0) {
  return new Date(year, month - 1, day, hour, minute)
}

test('active session snapshot validates its schema and preserves retry/results state', async () => {
  const mod = await loadActiveSession()
  assert.equal(typeof mod.isActiveSessionSnapshot, 'function', 'isActiveSessionSnapshot should exist')
  assert.equal(mod.isActiveSessionSnapshot!(snapshot), true)
  assert.equal(snapshot.mode, 'daily')
  assert.deepEqual(snapshot.queue[1].source, 'retry')
  assert.equal(snapshot.results.ability.finalState, 'needs-review')
})

test('same-day active session restores queue, retry state and results', async () => {
  const mod = await loadActiveSession()
  assert.equal(typeof mod.restoreActiveSession, 'function', 'restoreActiveSession should exist')
  const restored = mod.restoreActiveSession!(snapshot, localDate(2026, 8, 30, 23, 59), new Set(['ability']))

  assert.deepEqual(restored, snapshot)
})

test('daily active session is discarded when the local date changes', async () => {
  const mod = await loadActiveSession()
  assert.equal(typeof mod.restoreActiveSession, 'function', 'restoreActiveSession should exist')
  assert.equal(mod.restoreActiveSession!(snapshot, localDate(2026, 8, 31, 0, 1), new Set(['ability'])), null)
})

test('active session fails closed when a snapshot references an invalid word ID', async () => {
  const mod = await loadActiveSession()
  assert.equal(typeof mod.restoreActiveSession, 'function', 'restoreActiveSession should exist')
  const malformed = { ...snapshot, queue: [...snapshot.queue, { ...snapshot.queue[0], id: 'new:missing:intro:0:2', wordId: 'missing' }] }

  assert.equal(mod.restoreActiveSession!(malformed, localDate(2026, 8, 30, 12), new Set(['ability'])), null)
})

test('completing a session clears the persisted active-session snapshot', async () => {
  const mod = await loadActiveSession()
  assert.equal(typeof mod.saveActiveSession, 'function', 'saveActiveSession should exist')
  assert.equal(typeof mod.clearActiveSession, 'function', 'clearActiveSession should exist')
  const storage = new MemoryStorage()
  mod.saveActiveSession!(storage, snapshot)
  assert.notEqual(storage.getItem('lexora:active-session'), null)

  mod.clearActiveSession!(storage)
  assert.equal(storage.getItem('lexora:active-session'), null)
})

const manualSnapshotForStorage = {
  ...snapshot,
  id: 'manual-2026-08-30',
  mode: 'review' as const,
  reviewReason: 'manual' as const,
  queue: [
    { ...snapshot.queue[0], id: 'practice:ability:typing:0:0', exerciseType: 'typing' as const,
      source: 'practice' as const, reviewReason: 'manual' as const, skill: 'spelling' as const }
  ]
}

test('manual and daily drafts coexist; completing either only clears its own storage key', async () => {
  const mod = await loadActiveSession()
  const storage = new MemoryStorage()
  const activeKey = 'lexora:active-session'
  const manualKey = 'lexora:manual-practice-session'
  assert.equal(mod.saveActiveSession!(storage, snapshot), true)
  assert.equal(mod.saveActiveSession!(storage, manualSnapshotForStorage), true)
  assert.deepEqual(JSON.parse(storage.getItem(activeKey)!), snapshot)
  assert.deepEqual(JSON.parse(storage.getItem(manualKey)!), manualSnapshotForStorage)
  mod.clearActiveSession!(storage, true)
  assert.equal(storage.getItem(manualKey), null)
  assert.deepEqual(JSON.parse(storage.getItem(activeKey)!), snapshot)
  assert.equal(mod.saveActiveSession!(storage, manualSnapshotForStorage), true)
  mod.clearActiveSession!(storage)
  assert.equal(storage.getItem(activeKey), null)
  assert.deepEqual(JSON.parse(storage.getItem(manualKey)!), manualSnapshotForStorage)
})

test('legacy manual draft migration is retryable on write failure and never replaces a newer manual draft', async () => {
  const mod = await loadActiveSession()
  const storage = new MemoryStorage()
  const activeKey = 'lexora:active-session'
  const manualKey = 'lexora:manual-practice-session'
  const raw = JSON.stringify(manualSnapshotForStorage)
  storage.setItem(activeKey, raw)
  const write = storage.setItem.bind(storage)
  storage.setItem = () => { throw new Error('mock quota') }
  assert.equal(mod.migrateLegacyManualSession!(storage), false)
  assert.equal(storage.getItem(activeKey), raw)
  assert.equal(storage.getItem(manualKey), null)
  storage.setItem = write
  assert.equal(mod.migrateLegacyManualSession!(storage), true)
  assert.equal(storage.getItem(activeKey), null)
  assert.equal(storage.getItem(manualKey), raw)
  storage.setItem(activeKey, raw)
  const newer = JSON.stringify({ ...manualSnapshotForStorage, updatedAt: '2026-08-30T10:00:00.000Z' })
  storage.setItem(manualKey, newer)
  assert.equal(mod.migrateLegacyManualSession!(storage), true)
  assert.equal(storage.getItem(activeKey), null)
  assert.equal(storage.getItem(manualKey), newer)
})

test('active session JSON round-trip preserves first-pass statistics', async () => {
  const mod = await loadActiveSession()
  assert.equal(typeof mod.isActiveSessionSnapshot, 'function', 'isActiveSessionSnapshot should exist')
  assert.equal(typeof mod.saveActiveSession, 'function', 'saveActiveSession should exist')
  const storage = new MemoryStorage()
  const withStats = {
    ...snapshot,
    results: {
      ability: { ...snapshot.results.ability, gradedAttempts: 2, firstGradedCorrect: true }
    }
  }
  assert.equal(mod.isActiveSessionSnapshot!(withStats), true)
  mod.saveActiveSession!(storage, withStats)
  const saved = JSON.parse(storage.getItem('lexora:active-session')!)
  assert.equal(saved.results.ability.gradedAttempts, 2)
  assert.equal(saved.results.ability.firstGradedCorrect, true)
})

test('active session restores context and cloze items with their optional skill metadata', async () => {
  const mod = await loadActiveSession()
  const contextSnapshot = {
    ...snapshot,
    queue: [
      {
        id: 'practice:ability:context-choice:0:0', wordId: 'ability', exerciseType: 'context-choice' as const,
        source: 'practice' as const, reviewReason: 'reader' as const, skill: 'context' as const,
        context: { sentence: 'Practice improves your ability.', answer: 'ability', type: 'context-choice' as const },
        attempt: 0, earliestStep: 0, core: true
      },
      {
        id: 'practice:ability:cloze:0:1', wordId: 'ability', exerciseType: 'cloze' as const,
        source: 'practice' as const, reviewReason: 'reader' as const, skill: 'context' as const,
        context: { sentence: 'Practice improves your _____.', answer: 'ability', type: 'cloze' as const },
        attempt: 0, earliestStep: 0, core: true
      }
    ],
    coreTotal: 2,
    reviewReason: 'reader' as const
  }
  assert.equal(mod.isActiveSessionSnapshot!(contextSnapshot), true)
  assert.deepEqual(mod.restoreActiveSession!(contextSnapshot, localDate(2026, 8, 30, 12), new Set(['ability'])), contextSnapshot)
})

test('pending feedback is valid and survives restore so a graded item cannot be submitted twice', async () => {
  const mod = await loadActiveSession()
  const withFeedback = {
    ...snapshot,
    pendingFeedback: { itemId: snapshot.queue[0].id, result: 'wrong' as const, submittedAnswer: 'wrong answer' }
  }
  assert.equal(mod.isActiveSessionSnapshot!(withFeedback), true)
  const restored = mod.restoreActiveSession!(withFeedback, localDate(2026, 8, 30, 12), new Set(['ability']))
  assert.equal(restored?.pendingFeedback?.itemId, snapshot.queue[0].id)
  assert.equal(restored?.pendingFeedback?.result, 'wrong')
})

test('active session round-trips current assistance and pending practice evidence without changing it', async () => {
  const mod = await loadActiveSession()
  const manualItems = [
    { id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const, reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true },
    { id: 'practice:ability:typing:0:1', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const, reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true }
  ]
  const withEvidence = {
    ...snapshot,
    mode: 'review' as const,
    reviewReason: 'manual' as const,
    queue: manualItems,
    coreTotal: 2,
    lastWordId: undefined,
    currentAssistance: { itemId: manualItems[0].id, assists: ['length', 'first-letter'] as const },
    pendingFeedback: {
      itemId: manualItems[0].id,
      result: 'right' as const,
      submittedAnswer: 'ability',
      evidence: { assists: ['length'] as const, independent: false, revealed: false }
    }
  }
  assert.equal(mod.isActiveSessionSnapshot!(withEvidence), true)
  const restored = mod.restoreActiveSession!(withEvidence, localDate(2026, 8, 30, 12), new Set(['ability']))
  assert.deepEqual(restored?.currentAssistance, withEvidence.currentAssistance)
  assert.deepEqual(restored?.pendingFeedback?.evidence, withEvidence.pendingFeedback.evidence)

  const retryItem = { ...manualItems[0], id: 'retry:ability:typing:1:0', source: 'retry' as const, reviewReason: undefined, attempt: 1, earliestStep: 0, retryCount: 1, core: false }
  const legacyRetry = { ...withEvidence, queue: [retryItem], coreTotal: 0, currentAssistance: { itemId: retryItem.id, assists: ['length'] as const }, pendingFeedback: { itemId: retryItem.id, result: 'right' as const, evidence: { assists: ['length'] as const, independent: false, revealed: false } } }
  assert.equal(mod.isActiveSessionSnapshot!(legacyRetry), true, 'retry metadata remains valid inside an explicit manual review session')
})

test('active session rejects contradictory evidence and references outside the queue', async () => {
  const mod = await loadActiveSession()
  const evidence = { assists: [] as const, independent: true, revealed: false }
  assert.equal(mod.isActiveSessionSnapshot!({
    ...snapshot,
    pendingFeedback: { itemId: snapshot.queue[0].id, result: 'wrong' as const, evidence }
  }), false)
  assert.equal(mod.isActiveSessionSnapshot!({
    ...snapshot,
    currentAssistance: { itemId: 'missing-item', assists: [] as const }
  }), false)
  assert.equal(mod.isActiveSessionSnapshot!({
    ...snapshot,
    pendingFeedback: { itemId: 'missing-item', result: 'right' as const, evidence: { assists: [], independent: true, revealed: false } }
  }), false)
  assert.equal(mod.isActiveSessionSnapshot!({
    ...snapshot,
    pendingFeedback: { itemId: snapshot.queue[0].id, result: 'fail' as never }
  }), false)
  assert.equal(mod.isActiveSessionSnapshot!({
    ...snapshot,
    currentAssistance: { itemId: snapshot.queue[0].id, assists: ['answer', 'length'] as const }
  }), false)

  const manualItems = [
    { id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const, reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true },
    { id: 'practice:ability:typing:0:1', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const, reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true }
  ]
  const manualSnapshot = { ...snapshot, mode: 'review' as const, reviewReason: 'manual' as const, queue: manualItems, coreTotal: 2, lastWordId: undefined }
  assert.equal(mod.isActiveSessionSnapshot!({
    ...manualSnapshot,
    pendingFeedback: { itemId: manualItems[0].id, result: 'wrong' as const, evidence: { assists: ['answer'], independent: false, revealed: false } }
  }), false, 'answer assistance must also be recorded as an answer reveal')
  assert.equal(mod.isActiveSessionSnapshot!({
    ...manualSnapshot,
    currentAssistance: { itemId: manualItems[1].id, assists: ['length'] as const }
  }), false, 'assistance must point to the item selected at the saved step')
  assert.equal(mod.isActiveSessionSnapshot!({
    ...manualSnapshot,
    pendingFeedback: { itemId: manualItems[1].id, result: 'right' as const, evidence: { assists: ['length'], independent: false, revealed: false } }
  }), false, 'pending evidence must point to the item selected at the saved step')
})

test('active session rejects an unsupported exercise type or skill value', async () => {
  const mod = await loadActiveSession()
  assert.equal(mod.isActiveSessionSnapshot!({ ...snapshot, queue: [{ ...snapshot.queue[0], exerciseType: 'spelling' }] }), false)
  assert.equal(mod.isActiveSessionSnapshot!({ ...snapshot, queue: [{ ...snapshot.queue[0], skill: 'spelling' }] }), false)
  assert.equal(mod.isActiveSessionSnapshot!({
    ...snapshot,
    queue: [{ ...snapshot.queue[0], exerciseType: 'cloze', skill: 'context' }]
  }), false, 'a cloze item cannot be restored without its deterministic context payload')
})

test('active session round-trips the extended hint evidence kinds without changing their canonical order', async () => {
  const mod = await loadActiveSession()
  const item = { id: 'practice:ability:typing:0:9', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const, reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true }
  const extended = {
    ...snapshot,
    mode: 'review' as const,
    reviewReason: 'manual' as const,
    queue: [item],
    coreTotal: 1,
    currentAssistance: { itemId: item.id, assists: ['answer', 'part-of-speech', 'context', 'sentence-role'] as const },
    pendingFeedback: { itemId: item.id, result: 'wrong' as const, evidence: { assists: ['answer', 'part-of-speech', 'context', 'sentence-role'] as const, independent: false, revealed: true } }
  }
  assert.equal(mod.isActiveSessionSnapshot!(extended), true)
  const restored = mod.restoreActiveSession!(extended, localDate(2026, 8, 30, 12), new Set(['ability']))
  assert.deepEqual(restored?.currentAssistance?.assists, ['answer', 'part-of-speech', 'context', 'sentence-role'])
  assert.deepEqual(restored?.pendingFeedback?.evidence?.assists, ['answer', 'part-of-speech', 'context', 'sentence-role'])
})
