import test from 'node:test'
import assert from 'node:assert/strict'

type SyncSchemaModule = typeof import('../../src/features/sync/schema.ts')

async function loadSyncSchema(): Promise<Partial<SyncSchemaModule>> {
  try {
    return await import('../../src/features/sync/schema.ts')
  } catch {
    return {}
  }
}

const validSettings = {
  fontSize: 20,
  lineHeight: 'comfortable',
  width: 'standard',
  font: 'serif'
} as const

const validCues = [{ id: 'cue-1', startMs: 0, endMs: 1200, text: 'Read this.' }] as const

const validReaderDocument = {
  id: 'reader-custom',
  title: 'A short text',
  text: 'Read this.',
  updatedAt: '2026-08-30T10:00:00.000Z',
  scrollProgress: 25,
  settings: validSettings,
  source: 'custom',
  format: 'plain-text',
  cues: validCues,
  audioUrl: 'https://example.test/audio.mp3',
  audioProgress: 0.25,
  audioTimeMs: 300,
  examId: 'general'
} as const

const validProgress = {
  ability: {
    status: 'learning',
    correct: 2,
    wrong: 1,
    correctStreak: 1,
    familiarity: 'fuzzy',
    nextReviewAt: '2026-08-31T10:00:00.000Z',
    lastReviewedAt: '2026-08-30T10:00:00.000Z'
  }
} as const

const validDailyPlan = {
  date: '2026-08-30',
  count: 1,
  wordIds: ['ability']
} as const

const validReviewHistory = [{
  id: 'review-1',
  wordId: 'ability',
  at: '2026-08-30T10:00:00.000Z',
  source: 'new',
  exerciseType: 'typing',
  result: 'pass',
  attempt: 0
}] as const

const validActiveSession = {
  version: 1,
  id: 'review-2026-08-30',
  date: '2026-08-30',
  mode: 'review',
  queue: [],
  coreTotal: 0,
  completedCore: 0,
  step: 0,
  results: {},
  startedAt: '2026-08-30T10:00:00.000Z',
  updatedAt: '2026-08-30T10:00:00.000Z'
} as const

const completeSyncState = {
  version: 1,
  progress: validProgress,
  settings: { dailyCount: 8 },
  dailyPlan: validDailyPlan,
  dailyCompletion: { date: '2026-08-30', completed: false },
  learningHistory: [{
    date: '2026-08-30',
    coreExercises: 1,
    reviewEvents: 1,
    learnedWordIds: ['ability'],
    readerWordIds: []
  }],
  readerInteractions: [{
    token: 'ability',
    wordId: 'ability',
    documentId: 'reader-custom',
    occurrenceStart: 0,
    contextSentence: 'Read this.',
    lookedUpAt: '2026-08-30T10:00:00.000Z',
    savedToVocabulary: true
  }],
  readerDocument: validReaderDocument,
  readerReviewPack: null,
  placementProfile: null,
  activeSession: validActiveSession
} as const

function assertAccepted(mod: Partial<SyncSchemaModule>, value: unknown) {
  assert.equal(typeof mod.validateSyncState, 'function', 'validateSyncState should exist')
  assert.equal(typeof mod.parseSyncState, 'function', 'parseSyncState should exist')
  assert.equal(mod.validateSyncState!(value), true)
  assert.deepEqual(mod.parseSyncState!(value), value)
}

function assertRejected(mod: Partial<SyncSchemaModule>, value: unknown) {
  assert.equal(typeof mod.validateSyncState, 'function', 'validateSyncState should exist')
  assert.equal(typeof mod.parseSyncState, 'function', 'parseSyncState should exist')
  assert.equal(mod.validateSyncState!(value), false)
  assert.equal(mod.parseSyncState!(value), null)
}

test('complete SyncState passes validation and round-trips without losing fields', async () => {
  const mod = await loadSyncSchema()
  assertAccepted(mod, completeSyncState)
})

test('partial SyncState passes when omitted sections are absent rather than malformed', async () => {
  const mod = await loadSyncSchema()
  assertAccepted(mod, { version: 1, progress: {} })
})

test('readerDocument null or malformed settings and cues fail closed', async () => {
  const mod = await loadSyncSchema()
  const cases = [
    { ...completeSyncState, readerDocument: null },
    { ...completeSyncState, readerDocument: { ...validReaderDocument, settings: { ...validSettings, fontSize: 'large' } } },
    { ...completeSyncState, readerDocument: { ...validReaderDocument, cues: [{ ...validCues[0], endMs: -1 }] } }
  ]

  for (const value of cases) assertRejected(mod, value)
})

test('an invalid progress map fails closed instead of accepting a partial map', async () => {
  const mod = await loadSyncSchema()
  assertRejected(mod, { ...completeSyncState, progress: { ability: { status: 'known', correct: '2', wrong: 0 } } })
  assertRejected(mod, { ...completeSyncState, progress: { ability: null } })
})

test('an invalid daily plan fails closed instead of applying other valid sections', async () => {
  const mod = await loadSyncSchema()
  assertRejected(mod, { ...completeSyncState, dailyPlan: { ...validDailyPlan, count: -1 } })
  assertRejected(mod, { ...completeSyncState, dailyPlan: { ...validDailyPlan, wordIds: ['ability', 'ability'] } })
})

test('an invalid review history fails closed instead of applying other valid sections', async () => {
  const mod = await loadSyncSchema()
  assertRejected(mod, { ...completeSyncState, reviewHistory: [{ ...validReviewHistory[0], result: 'unknown' }] })
  assertRejected(mod, { ...completeSyncState, reviewHistory: [{ ...validReviewHistory[0], attempt: -1 }] })
})

test('an invalid active session fails closed instead of applying other valid sections', async () => {
  const mod = await loadSyncSchema()
  assertRejected(mod, { ...completeSyncState, activeSession: { ...validActiveSession, mode: 'invalid' } })
  assertRejected(mod, { ...completeSyncState, activeSession: { ...validActiveSession, queue: [{ id: 'broken' }] } })
})

test('legacy review events without skill remain valid and new skill evidence round-trips', async () => {
  const mod = await loadSyncSchema()
  assertAccepted(mod, {
    version: 1,
    reviewHistory: validReviewHistory
  })
  const withSkill = {
    version: 1,
    reviewHistory: [{ ...validReviewHistory[0], exerciseType: 'choice' as const, skill: 'meaning' as const }]
  }
  assertAccepted(mod, withSkill)
  assertRejected(mod, {
    version: 1,
    reviewHistory: [{ ...validReviewHistory[0], exerciseType: 'choice' as const, skill: 'recall' as const }]
  })
})

test('new context and cloze session items validate while invalid skill/type values fail closed', async () => {
  const mod = await loadSyncSchema()
  const contextItem = {
    id: 'practice:ability:context-choice:0:0', wordId: 'ability', exerciseType: 'context-choice', source: 'practice',
    reviewReason: 'reader', skill: 'context', context: { sentence: 'Practice improves your ability.', answer: 'ability', type: 'context-choice' },
    attempt: 0, earliestStep: 0, core: true
  }
  assertAccepted(mod, {
    version: 1,
    activeSession: { ...validActiveSession, reviewReason: 'reader', queue: [contextItem], coreTotal: 1 }
  })
  assertRejected(mod, { version: 1, activeSession: { ...validActiveSession, queue: [{ ...contextItem, exerciseType: 'spelling' }] } })
  assertRejected(mod, { version: 1, activeSession: { ...validActiveSession, queue: [{ ...contextItem, skill: 'meaning' }] } })
})
