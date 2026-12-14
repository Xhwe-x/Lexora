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

function manualTypingReview(overrides: Record<string, unknown> = {}) {
  return {
    id: 'manual-review',
    wordId: 'ability',
    at: '2026-08-30T10:00:00.000Z',
    source: 'practice',
    reviewReason: 'manual',
    exerciseType: 'typing',
    skill: 'recall',
    result: 'pass',
    attempt: 0,
    assists: [],
    independent: true,
    revealed: false,
    ...overrides
  }
}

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
  const value = { version: 1, progress: {} }
  assertAccepted(mod, value)
  assert.equal(Object.hasOwn(mod.parseSyncState!(value) as object, 'readerDocument'), false)
  assert.equal(Object.hasOwn(mod.parseSyncState!(value) as object, 'readerReviewPack'), false)
})

test('explicit null reader document and review pack round-trip as clear instructions', async () => {
  const mod = await loadSyncSchema()
  assertAccepted(mod, { version: 1, readerDocument: null })
  assertAccepted(mod, { version: 1, readerReviewPack: null })
  assertAccepted(mod, { version: 1, readerDocument: null, readerReviewPack: null })
})

test('reader document with malformed settings and cues still fails closed', async () => {
  const mod = await loadSyncSchema()
  const cases = [
    { ...completeSyncState, readerDocument: [] },
    { ...completeSyncState, readerReviewPack: { version: 1, prompts: [false] } },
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
  assertAccepted(mod, {
    version: 1,
    reviewHistory: [
      { ...validReviewHistory[0], exerciseType: 'choice' },
      { ...validReviewHistory[0], id: 'legacy-context', exerciseType: 'cloze' }
    ]
  })
})

test('optional practice evidence and active assistance round-trip through SyncState', async () => {
  const mod = await loadSyncSchema()
  const item = {
    id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing', source: 'practice', reviewReason: 'manual', skill: 'recall',
    attempt: 0, earliestStep: 0, core: true
  }
  assertAccepted(mod, {
    version: 1,
    reviewHistory: [
      manualTypingReview(),
      manualTypingReview({ id: 'manual-retry', source: 'retry', reviewReason: 'manual', assists: ['length'], independent: false }),
      manualTypingReview({ id: 'manual-revealed', result: 'fail', assists: ['answer'], independent: false, revealed: true })
    ],
    activeSession: {
      ...validActiveSession, mode: 'review', reviewReason: 'manual',
      queue: [item],
      coreTotal: 1,
      currentAssistance: { itemId: item.id, assists: ['length'] },
      pendingFeedback: {
        itemId: item.id,
        result: 'right',
        evidence: { assists: [], independent: true, revealed: false }
      }
    }
  })
})

test('review evidence requires all metadata fields and rejects unsupported contexts', async () => {
  const mod = await loadSyncSchema()
  const review = manualTypingReview()
  const invalidCases = [
    { ...review, assists: ['unknown'] },
    { ...review, assists: ['length', 'length'] },
    { ...review, assists: ['length', 'first-letter', 'live-color', 'answer', 'length'] },
    { ...review, assists: ['length', undefined] },
    { ...review, assists: ['answer'], revealed: false, independent: false },
    { ...review, assists: ['length'], revealed: true },
    { ...review, assists: [], independent: true, result: 'fail' },
    { ...review, assists: [], revealed: true },
    { ...review, assists: ['length'], independent: undefined },
    { ...review, source: 'scheduled-review', reviewReason: 'scheduled' },
    { ...review, source: 'new', reviewReason: undefined },
    { ...review, source: 'practice', reviewReason: 'reader' },
    { ...review, exerciseType: 'choice', skill: 'meaning' }
  ]
  for (const event of invalidCases) assertRejected(mod, { version: 1, reviewHistory: [event] })
  assertAccepted(mod, { version: 1, reviewHistory: [review, { ...review, id: 'manual-fail', result: 'fail', assists: [], independent: false }] })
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

test('new practice hint evidence appends after legacy assists and rejects unknown or out-of-order kinds', async () => {
  const mod = await loadSyncSchema()
  const extended = manualTypingReview({
    id: 'manual-extended-hints',
    result: 'fail',
    assists: ['length', 'answer', 'part-of-speech', 'context', 'sentence-role'],
    independent: false,
    revealed: true
  })
  assertAccepted(mod, { version: 1, reviewHistory: [manualTypingReview(), extended] })

  const invalidAssists = [
    ['length', 'answer', 'part-of-speech', 'part-of-speech'],
    ['length', 'answer', 'context', 'part-of-speech'],
    ['length', 'sentence-role', 'context'],
    ['length', 'answer', 'unknown'],
    ['length', 'answer', 'part-of-speech', undefined]
  ]
  for (const assists of invalidAssists) {
    assertRejected(mod, {
      version: 1,
      reviewHistory: [manualTypingReview({
        id: `invalid-${String(assists[2])}`,
        result: 'fail',
        assists,
        independent: false,
        revealed: assists.includes('answer')
      })]
    })
  }
})

test('spelling is a typing-only skill in both review evidence and restored queues', async () => {
  const mod = await loadSyncSchema()
  const item = {
    id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing', source: 'practice',
    reviewReason: 'manual', skill: 'spelling', attempt: 0, earliestStep: 0, core: true
  }
  const history = manualTypingReview({ skill: 'spelling' })
  const activeSession = { ...validActiveSession, reviewReason: 'manual', queue: [item], coreTotal: 1 }
  assertAccepted(mod, { version: 1, reviewHistory: [history], activeSession })
  for (const exerciseType of ['choice', 'intro', 'context-choice', 'cloze']) {
    assertRejected(mod, { version: 1, reviewHistory: [{ ...validReviewHistory[0], exerciseType, skill: 'spelling' }] })
    assertRejected(mod, { version: 1, activeSession: { ...activeSession, queue: [{ ...item, exerciseType }] } })
  }
})
