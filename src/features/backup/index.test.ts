import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  applyBackup,
  confirmBackupSaved,
  createBackup,
  createBackupRecovery,
  createStorageFingerprint,
  getBackupMetadata,
  getStorageMigrationGate,
  hasBackupRecovery,
  loadBackupRecovery,
  markBackupExportRequested,
  mergeBackup,
  parseBackup,
  readBackupSnapshot,
  restoreBackupRecovery,
  type BackupFile,
  type StorageLike
} from './index'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import type { SyncState } from '../sync/client'

const readerDocument = {
  id: 'reader-local',
  title: 'A short text',
  text: 'Read this.',
  updatedAt: '2026-08-30T10:00:00.000Z',
  scrollProgress: 25,
  settings: { fontSize: 20, lineHeight: 'comfortable', width: 'standard', font: 'serif' },
  source: 'custom',
  format: 'plain-text',
  cues: [{ id: 'cue-1', startMs: 0, endMs: 1200, text: 'Read this.' }]
} as const

const reviewPack = {
  version: 1,
  contentId: 'reader-local',
  title: 'A short text',
  savedWordIds: ['ability'],
  prompts: [{ id: 'reader-local-understanding', type: 'comprehension', prompt: 'What is this about?' }],
  completedAt: '2026-08-30T10:00:00.000Z',
  progress: 100
} as const

const baseState = (): SyncState => ({
  version: 1,
  placementProfile: null,
  progress: { ability: { status: 'learning', correct: 1, wrong: 0 } },
  settings: { dailyCount: 8 },
  dailyPlan: { date: '2026-08-30', count: 1, wordIds: ['ability'] },
  dailyCompletion: { date: '2026-08-30', completed: false },
  reviewHistory: [],
  learningHistory: [],
  readerInteractions: [],
  readerReviewPack: null,
  activeSession: null
})

function withDocument(state = baseState()): SyncState {
  return { ...state, readerDocument, readerReviewPack: reviewPack }
}

class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>()
  readonly calls: string[] = []

  getItem(key: string) {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.calls.push(`set:${key}`)
    this.values.set(key, value)
  }

  removeItem(key: string) {
    this.calls.push(`remove:${key}`)
    this.values.delete(key)
  }

  put(key: string, value: string) {
    this.values.set(key, value)
  }

  snapshot() {
    return [...this.values.entries()].sort()
  }
}

const stateStorageKeys: Array<[keyof SyncState, string]> = [
  ['placementProfile', STORAGE_KEYS.placementProfile],
  ['progress', STORAGE_KEYS.progress],
  ['settings', STORAGE_KEYS.settings],
  ['dailyPlan', STORAGE_KEYS.dailyPlan],
  ['dailyCompletion', STORAGE_KEYS.dailyCompletion],
  ['reviewHistory', STORAGE_KEYS.reviewHistory],
  ['learningHistory', STORAGE_KEYS.learningHistory],
  ['readerInteractions', STORAGE_KEYS.readerInteractions],
  ['readerDocument', STORAGE_KEYS.readerDocument],
  ['readerReviewPack', STORAGE_KEYS.readerReviewPack],
  ['activeSession', STORAGE_KEYS.activeSession]
]

function seedState(storage: MemoryStorage, state: SyncState) {
  for (const [field, key] of stateStorageKeys) {
    const value = state[field]
    if (value !== undefined && value !== null) storage.put(key, JSON.stringify(value))
  }
}

function fixtureBackup(state = baseState()): BackupFile {
  return createBackup(state, { soundEnabled: true, soundVolume: 0.8, sentenceInputMode: 'guided' }, new Date('2026-08-30T10:00:00.000Z'))
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('strict v2 backup files', () => {
  test('exports the complete state and optional UI preferences while excluding service secrets', () => {
    const backup = createBackup(withDocument(), undefined, new Date('2026-08-30T10:00:00.000Z'))
    expect(backup).toMatchObject({ format: 'lexora-backup', schemaVersion: 2, exportedAt: '2026-08-30T10:00:00.000Z' })
    expect(backup.state.readerDocument).toEqual(readerDocument)
    expect(backup).not.toHaveProperty('token')
    expect(backup).not.toHaveProperty('serviceUrl')
    expect(backup.state).not.toHaveProperty('recovery')
    expect(parseBackup(JSON.stringify(backup))).toEqual(backup)
  })

  test('accepts legacy three-field preferences and round-trips the new optional fields', () => {
    const legacy = fixtureBackup()
    expect(parseBackup(JSON.stringify(legacy)).practicePreferences).toEqual({ soundEnabled: true, soundVolume: 0.8, sentenceInputMode: 'guided' })

    const preferences = {
      soundEnabled: false, soundVolume: .72, sentenceInputMode: 'guided' as const, soundStyle: 'typewriter' as const,
      feedbackSoundEnabled: false, autoPronounce: false, speechRate: 'slow' as const, wordLengthHint: false, firstLetterHint: true, liveColorHint: true
    }
    const full = createBackup(baseState(), preferences)
    expect(parseBackup(JSON.stringify(full)).practicePreferences).toEqual(preferences)
  })

  test('rejects null, future, missing, unknown, and malformed backup fields before storage writes', () => {
    const valid = fixtureBackup()
    const invalidCases: unknown[] = [
      null,
      { ...valid, schemaVersion: 3 },
      { ...valid, exportedAt: 'not-a-date' },
      { ...valid, state: null },
      { ...valid, state: { ...valid.state, settings: undefined } },
      { ...valid, unexpected: true },
      { ...valid, state: { ...valid.state, progress: { madeUpWord: { status: 'known', correct: 1, wrong: 0 } } } }
    ]
    for (const value of invalidCases) expect(() => parseBackup(value)).toThrow()

    const storage = new MemoryStorage()
    expect(() => applyBackup(invalidCases[0], 'replace', storage)).toThrow()
    expect(storage.calls).toEqual([])
  })

  test('rejects unknown and invalid optional preference fields strictly', () => {
    const valid = fixtureBackup()
    const preferences = { ...valid.practicePreferences! }
    const invalidCases = [
      { ...preferences, soundStyle: 'arcade' },
      { ...preferences, feedbackSoundEnabled: 'yes' },
      { ...preferences, autoPronounce: 1 },
      { ...preferences, speechRate: 'fast' },
      { ...preferences, wordLengthHint: 'yes' },
      { ...preferences, firstLetterHint: 1 },
      { ...preferences, liveColorHint: null },
      { ...preferences, unexpected: true }
    ]
    for (const practicePreferences of invalidCases) expect(() => parseBackup({ ...valid, practicePreferences })).toThrow()
  })

  test('does not synthesize undefined required sections while normalizing a constructor input', () => {
    const incomplete = { ...baseState(), settings: undefined } as unknown as SyncState
    expect(() => createBackup(incomplete)).toThrow()
  })

  test('round-trips practice evidence and current assistance in a backup', () => {
    const item = {
      id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const,
      reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true
    }
    const state: SyncState = {
      ...baseState(),
      reviewHistory: [{
        id: 'review-evidence', wordId: 'ability', at: '2026-08-30T10:00:00.000Z', source: 'practice', reviewReason: 'manual',
        exerciseType: 'typing', result: 'pass', attempt: 0,
        assists: ['length'], independent: false, revealed: false
      }],
      activeSession: {
        version: 1, id: 'evidence-session', date: '2026-08-30', mode: 'review', reviewReason: 'manual', queue: [item],
        coreTotal: 1, completedCore: 0, step: 0, results: {},
        currentAssistance: { itemId: item.id, assists: ['length'] },
        pendingFeedback: { itemId: item.id, result: 'right', evidence: { assists: ['length'], independent: false, revealed: false } },
        startedAt: '2026-08-30T10:00:00.000Z', updatedAt: '2026-08-30T10:00:00.000Z'
      }
    }
    const backup = createBackup(state, undefined, new Date('2026-08-30T10:00:00.000Z'))
    const parsed = parseBackup(JSON.stringify(backup))
    const parsedReviewHistory = parsed.state.reviewHistory
    expect(Array.isArray(parsedReviewHistory)).toBe(true)
    if (!Array.isArray(parsedReviewHistory)) throw new Error('parsed review history should be an array')
    expect(parsedReviewHistory[0]).toMatchObject({ assists: ['length'], independent: false, revealed: false })
    expect(parsed.state.activeSession).toBeNull()
    expect(parsed.manualSession).toMatchObject({
      currentAssistance: { itemId: item.id, assists: ['length'] },
      pendingFeedback: { evidence: { assists: ['length'], independent: false, revealed: false } }
    })
  })

  test('round-trips the three extended manual hint kinds through backup state', () => {
    const item = {
      id: 'practice:ability:typing:0:1', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const,
      reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true
    }
    const assists = ['part-of-speech', 'context', 'sentence-role'] as const
    const state: SyncState = {
      ...baseState(),
      reviewHistory: [{
        id: 'extended-review', wordId: 'ability', at: '2026-08-30T10:00:00.000Z', source: 'practice', reviewReason: 'manual',
        exerciseType: 'typing', result: 'pass', attempt: 0, assists, independent: false, revealed: false
      }],
      activeSession: {
        version: 1, id: 'extended-session', date: '2026-08-30', mode: 'review', reviewReason: 'manual', queue: [item],
        coreTotal: 1, completedCore: 0, step: 0, results: {},
        currentAssistance: { itemId: item.id, assists },
        pendingFeedback: { itemId: item.id, result: 'right', evidence: { assists, independent: false, revealed: false } },
        startedAt: '2026-08-30T10:00:00.000Z', updatedAt: '2026-08-30T10:00:00.000Z'
      }
    }
    const parsed = parseBackup(JSON.stringify(createBackup(state, undefined, new Date('2026-08-30T10:00:00.000Z'))))
    const parsedReviewHistory = parsed.state.reviewHistory
    expect(Array.isArray(parsedReviewHistory)).toBe(true)
    if (!Array.isArray(parsedReviewHistory)) throw new Error('parsed review history should be an array')
    expect(parsedReviewHistory[0]).toMatchObject({ assists, independent: false, revealed: false })
    expect(parsed.state.activeSession).toBeNull()
    expect(parsed.manualSession).toMatchObject({
      currentAssistance: { itemId: item.id, assists },
      pendingFeedback: { evidence: { assists, independent: false, revealed: false } }
    })
  })
})

describe('legacy-safe merge', () => {
  test('keeps local settings, active session, reader document and associated pack on collisions', () => {
    const local = withDocument({ ...baseState(), settings: { dailyCount: 8 }, activeSession: null })
    const incoming = withDocument({ ...baseState(), settings: { dailyCount: 12 }, activeSession: {
      version: 1,
      id: 'incoming-session',
      date: '2026-08-30',
      mode: 'review',
      queue: [],
      coreTotal: 0,
      completedCore: 0,
      step: 0,
      results: {},
      startedAt: '2026-08-30T10:00:00.000Z',
      updatedAt: '2026-08-30T10:00:00.000Z'
    } } as SyncState)
    const result = mergeBackup(local, incoming)
    expect(result.state.settings).toEqual({ dailyCount: 8 })
    expect(result.state.activeSession).toBeNull()
    expect(result.state.readerDocument).toEqual(readerDocument)
    expect(result.state.readerReviewPack).toEqual(reviewPack)
    expect(result.conflictCount).toBeGreaterThanOrEqual(2)
  })

  test('unions reviews by id, sorts by timestamp instant, caps at 500, and preserves duplicate days', () => {
    const localEvents = Array.from({ length: 500 }, (_, index) => ({
      id: `local-${index}`,
      wordId: 'ability',
      at: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
      source: 'new',
      exerciseType: 'typing',
      result: 'pass',
      attempt: 0
    }))
    const local = { ...baseState(), reviewHistory: localEvents, learningHistory: [{ date: '2026-08-30', coreExercises: 1, reviewEvents: 1, learnedWordIds: ['ability'], readerWordIds: [] }] } as SyncState
    const incoming = { ...baseState(), reviewHistory: [
      { id: 'instant-before', wordId: 'ability', at: '2026-01-01T00:30:00+01:00', source: 'new', exerciseType: 'typing', result: 'pass', attempt: 0 },
      { id: 'order-a', wordId: 'ability', at: '2026-08-31T00:00:00Z', source: 'new', exerciseType: 'typing', result: 'pass', attempt: 0 },
      { id: 'order-b', wordId: 'ability', at: '2026-08-31T00:30:00+01:00', source: 'new', exerciseType: 'typing', result: 'pass', attempt: 0 },
      { id: 'newest', wordId: 'ability', at: '2030-01-01T00:00:00Z', source: 'new', exerciseType: 'typing', result: 'pass', attempt: 0 }
    ], learningHistory: [{ date: '2026-08-30', coreExercises: 99, reviewEvents: 99, learnedWordIds: ['ability'], readerWordIds: [] }] } as SyncState
    const result = mergeBackup(local, incoming)
    const history = result.state.reviewHistory as Array<{ id: string; at: string }>
    expect(history).toHaveLength(500)
    expect(history.map(item => item.id)).not.toContain('instant-before')
    expect(history.at(-1)?.id).toBe('newest')
    expect(history.findIndex(item => item.id === 'order-b')).toBeLessThan(history.findIndex(item => item.id === 'order-a'))
    expect(history.every((item, index) => index === 0 || Date.parse(history[index - 1].at) <= Date.parse(item.at))).toBe(true)
    expect(result.state.learningHistory).toEqual(local.learningHistory)
    expect(mergeBackup(result.state, incoming).state).toEqual(result.state)
  })

  test('merge preserves optional evidence metadata on non-conflicting review events', () => {
    const local = { ...baseState(), reviewHistory: [{
      id: 'local-event', wordId: 'ability', at: '2026-08-30T10:00:00.000Z', source: 'new', exerciseType: 'typing', result: 'pass', attempt: 0
    }] } as SyncState
    const incoming = { ...baseState(), reviewHistory: [{
      id: 'assisted-event', wordId: 'ability', at: '2026-08-30T10:01:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', result: 'fail', attempt: 0,
      assists: ['first-letter'], independent: false, revealed: false
    }] } as SyncState
    const merged = mergeBackup(local, incoming)
    expect(merged.state.reviewHistory).toContainEqual(expect.objectContaining({
      id: 'assisted-event', assists: ['first-letter'], independent: false, revealed: false
    }))
  })
})

describe('transactional storage application', () => {
  test('reads fresh storage with canonical settings defaults, but rejects missing daily plan or completion', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    storage.values.delete(STORAGE_KEYS.settings)
    storage.values.delete(STORAGE_KEYS.dailyPlan)
    expect(() => readBackupSnapshot(storage)).toThrow(/每日计划/)

    storage.put(STORAGE_KEYS.dailyPlan, JSON.stringify(baseState().dailyPlan))
    const snapshot = readBackupSnapshot(storage)
    expect(snapshot.state.settings).toEqual({ dailyCount: 8 })
    storage.values.delete(STORAGE_KEYS.dailyCompletion)
    expect(() => readBackupSnapshot(storage)).toThrow(/每日完成状态/)
  })

  test('replace preserves existing local preferences when the backup omits them, while merge always keeps local preferences', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    const localPreferences = JSON.stringify({
      soundEnabled: false, soundVolume: .32, sentenceInputMode: 'guided', soundStyle: 'mechanical',
      feedbackSoundEnabled: false, autoPronounce: false, speechRate: 'slow', wordLengthHint: false, firstLetterHint: true, liveColorHint: true
    })
    storage.put('lexora.practice.ui.v1', localPreferences)

    applyBackup(createBackup(baseState()), 'replace', storage)
    expect(storage.getItem('lexora.practice.ui.v1')).toBe(localPreferences)

    applyBackup(fixtureBackup(), 'merge', storage)
    expect(storage.getItem('lexora.practice.ui.v1')).toBe(localPreferences)
  })

  test('fails closed for present malformed raw records and never resurrects absent reader data', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    expect(readBackupSnapshot(storage).state).not.toHaveProperty('readerDocument')
    storage.put(STORAGE_KEYS.progress, '{broken')
    expect(() => readBackupSnapshot(storage)).toThrow('已损坏')
  })

  test('blocks a new import while a pending recovery exists before writing any state', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    const pending = JSON.stringify({
      version: 1,
      capturedAt: '2026-08-30T10:00:00.000Z',
      values: Object.fromEntries([
        ...stateStorageKeys.map(([, key]) => [key, storage.getItem(key)] as const),
        ['lexora.practice.ui.v1', null] as const
      ]),
      pending: true
    })
    storage.put(STORAGE_KEYS.backupRecovery, pending)
    const before = storage.snapshot()
    expect(() => applyBackup(fixtureBackup(), 'replace', storage)).toThrow('未完成')
    expect(storage.snapshot()).toEqual(before)
  })

  test('saves recovery before any state write and aborts if that save fails', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    const before = storage.snapshot()
    const originalSet = storage.setItem.bind(storage)
    vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.backupRecovery) throw new Error('quota')
      originalSet(key, value)
    })
    expect(() => applyBackup(fixtureBackup({ ...baseState(), progress: {} }), 'replace', storage)).toThrow('恢复点')
    const stateOnly = (entries: Array<[string, string]>) => entries.filter(([key]) => key !== STORAGE_KEYS.backupRecovery)
    expect(stateOnly(storage.snapshot())).toEqual(stateOnly(before))
    expect(storage.calls.some(call => call.startsWith('set:') && !call.includes(STORAGE_KEYS.backupRecovery))).toBe(false)
  })

  test('preserves an existing recovery point when a later import fails and rolls back its writes', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    const previousRecovery = JSON.stringify({
      version: 1,
      capturedAt: '2026-08-29T10:00:00.000Z',
      values: Object.fromEntries([
        ...stateStorageKeys.map(([, key]) => [key, storage.getItem(key)] as const),
        ['lexora.practice.ui.v1', null] as const
      ])
    })
    storage.put(STORAGE_KEYS.backupRecovery, previousRecovery)
    const before = storage.snapshot()
    const originalSet = storage.setItem.bind(storage)
    vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.settings) throw new Error('simulated write failure')
      originalSet(key, value)
    })
    expect(() => applyBackup(fixtureBackup({ ...baseState(), progress: {} }), 'replace', storage)).toThrow()
    const stateOnly = (entries: Array<[string, string]>) => entries.filter(([key]) => key !== STORAGE_KEYS.backupRecovery)
    expect(stateOnly(storage.snapshot())).toEqual(stateOnly(before))
    expect(storage.getItem(STORAGE_KEYS.backupRecovery)).toBe(previousRecovery)
  })

  test('attempts every rollback key even when one forward and one rollback write fail', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    const before = storage.snapshot()
    const originalSet = storage.setItem.bind(storage)
    let settingsFailures = 0
    vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.settings && settingsFailures < 2) {
        settingsFailures += 1
        throw new Error('simulated write failure')
      }
      originalSet(key, value)
    })
    expect(() => applyBackup(fixtureBackup({ ...baseState(), progress: {} }), 'replace', storage)).toThrow('恢复原有本地数据不完整')
    const stateOnly = (entries: Array<[string, string]>) => entries.filter(([key]) => key !== STORAGE_KEYS.backupRecovery)
    expect(stateOnly(storage.snapshot())).toEqual(stateOnly(before))
    const rollbackCalls = storage.calls.slice(storage.calls.findIndex(call => call === `set:${STORAGE_KEYS.backupRecovery}`) + 1)
    expect(rollbackCalls.some(call => call === `set:${STORAGE_KEYS.dailyPlan}` || call === `remove:${STORAGE_KEYS.dailyPlan}`)).toBe(true)
  })

  test('rollback does not remove managed keys that were unchanged by the failed import', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    const originalSet = storage.setItem.bind(storage)
    let forwardFailureCallIndex = -1
    vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.settings) {
        if (forwardFailureCallIndex === -1) forwardFailureCallIndex = storage.calls.length
        throw new Error('simulated write failure')
      }
      originalSet(key, value)
    })
    expect(() => applyBackup(fixtureBackup({ ...baseState(), progress: {} }), 'replace', storage)).toThrow()
    expect(storage.calls[forwardFailureCallIndex]).toBe(`remove:${STORAGE_KEYS.progress}`)
  })

  test('rejects a stale tab fingerprint before creating a recovery point', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    const stale = createStorageFingerprint(storage)
    storage.put(STORAGE_KEYS.settings, JSON.stringify({ dailyCount: 9 }))
    expect(() => applyBackup(fixtureBackup(), 'replace', storage, { expectedCurrentFingerprint: stale })).toThrow('已变化')
    expect(storage.getItem(STORAGE_KEYS.backupRecovery)).toBeNull()
  })

  test('refuses merge when an owned local record is corrupt', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    storage.put(STORAGE_KEYS.progress, '{broken')
    expect(() => applyBackup(fixtureBackup(), 'merge', storage)).toThrow('已损坏')
  })

  test('does not report a post-commit fingerprint read failure without rolling back the landed writes', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    storage.put('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: true, soundVolume: 0.8, sentenceInputMode: 'guided' }))
    const before = storage.snapshot()
    const originalSet = storage.setItem.bind(storage)
    const originalGet = storage.getItem.bind(storage)
    let failReads = false
    vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
      originalSet(key, value)
      if (key === STORAGE_KEYS.dailyPlan) failReads = true
    })
    vi.spyOn(storage, 'getItem').mockImplementation(key => {
      if (failReads) throw new Error('post-commit read failure')
      return originalGet(key)
    })
    expect(() => applyBackup(fixtureBackup({ ...baseState(), progress: {} }), 'replace', storage)).toThrow()
    const stateOnly = (entries: Array<[string, string]>) => entries.filter(([key]) => key !== STORAGE_KEYS.backupRecovery)
    expect(stateOnly(storage.snapshot())).toEqual(stateOnly(before))
  })

  test('retains the newest recovery point and rolls back exactly when recovery data is invalid', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    const recoveryValues = Object.fromEntries([
      ...stateStorageKeys.map(([, key]) => [key, key === STORAGE_KEYS.progress ? '{broken' : storage.getItem(key)] as const),
      ['lexora.practice.ui.v1', null] as const
    ])
    const recovery = { version: 1, capturedAt: '2026-08-30T10:00:00.000Z', values: recoveryValues }
    storage.put(STORAGE_KEYS.backupRecovery, JSON.stringify(recovery))
    const before = storage.snapshot()
    expect(() => restoreBackupRecovery(storage)).toThrow()
    expect(storage.snapshot()).toEqual(before)
    expect(storage.getItem(STORAGE_KEYS.backupRecovery)).toBe(JSON.stringify(recovery))
    expect(hasBackupRecovery(storage)).toBe(true)
    expect(loadBackupRecovery(storage)).toEqual(recovery)
  })

  test('successful restore resolves a pending point to the prior recovery when one exists', () => {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    const priorRecovery = JSON.stringify({ version: 1, capturedAt: '2026-08-28T10:00:00.000Z', values: Object.fromEntries(stateStorageKeys.map(([, key]) => [key, storage.getItem(key)])) })
    const pendingValues = Object.fromEntries([
      ...stateStorageKeys.map(([, key]) => [key, storage.getItem(key)] as const),
      ['lexora.practice.ui.v1', null] as const
    ])
    storage.put(STORAGE_KEYS.backupRecovery, JSON.stringify({ version: 1, capturedAt: '2026-08-30T10:00:00.000Z', values: pendingValues, pending: true, previousRecovery: priorRecovery }))
    restoreBackupRecovery(storage)
    expect(storage.getItem(STORAGE_KEYS.backupRecovery)).toBe(priorRecovery)
  })
})

describe('backup metadata and migration gate', () => {
  test('confirmation is pending only after a request and cannot be repeated', () => {
    const storage = new MemoryStorage()
    expect(() => confirmBackupSaved(new Date('2026-08-30T10:00:00.000Z'), storage)).toThrow()
    markBackupExportRequested(new Date('2026-08-30T10:00:00.000Z'), storage)
    expect(confirmBackupSaved(new Date('2026-08-30T10:00:00.000Z'), storage).lastConfirmedBackupAt).toBe('2026-08-30T10:00:00.000Z')
    expect(() => confirmBackupSaved(new Date('2026-08-30T10:00:01.000Z'), storage)).toThrow()
    expect(getBackupMetadata(storage)).toEqual({ lastExportRequestedAt: '2026-08-30T10:00:00.000Z', lastConfirmedBackupAt: '2026-08-30T10:00:00.000Z' })
  })

  test('migration remains disabled for every metadata and recovery combination', () => {
    for (const metadata of [{}, { lastConfirmedBackupAt: '2026-08-30T10:00:00.000Z' }]) {
      for (const unresolved of [false, true]) expect(getStorageMigrationGate(metadata, unresolved).allowed).toBe(false)
    }
  })
})

describe('v2 local-only backup contract', () => {
  const entry = { id: 'same', type: 'word' as const, en: 'local', zh: '本地' }
  const local = { version: 1, entries: [entry], run: { entries: [entry], index: 0, stage: 'test', assists: [], draft: 'lo', results: [] } }
  const manual = {
    version: 1 as const, id: 'manual', date: '2026-08-30', mode: 'review' as const, reviewReason: 'manual' as const, queue: [],
    coreTotal: 0, completedCore: 0, step: 0, results: {},
    startedAt: '2026-08-30T10:00:00.000Z', updatedAt: '2026-08-30T10:00:00.000Z'
  }
  const incoming = createBackup(baseState(), undefined, new Date(), {
    studyLibrary: { version: 1, entries: [{ ...entry, en: 'cloud', zh: '云' }, { id: 'suffix', type: 'phrase', en: 'a cloud', zh: '一朵云', sourceWordId: 'same' }] },
    sentenceReading: { version: 1, records: [{ sentence: 'Hi!', translation: '你好！' }] },
    immersivePreferences: { mode: 'hard', autoNext: false },
    manualSession: manual
  })
  function initial() {
    const storage = new MemoryStorage()
    seedState(storage, baseState())
    storage.put(STORAGE_KEYS.studyLibrary, JSON.stringify(local))
    storage.put(STORAGE_KEYS.sentenceReading, JSON.stringify({ version: 1, records: [{ sentence: 'Hi!', translation: '嗨！' }] }))
    storage.put(STORAGE_KEYS.immersivePreferences, JSON.stringify({ mode: 'easy', autoNext: true }))
    return storage
  }
  test('strips only the volatile run on export; merges IDs and preserves a frozen run and colliding local data', () => {
    const storage = initial()
    const before = readBackupSnapshot(storage)
    const backup = createBackup(before.state, before.practicePreferences, new Date(), before)
    expect(backup.studyLibrary).toEqual({ version: 1, entries: [entry] })
    expect(backup.state).not.toHaveProperty('studyLibrary')
    expect(parseBackup(JSON.stringify(incoming))).toEqual(incoming)
    applyBackup(incoming, 'merge', storage)
    const after = JSON.parse(storage.getItem(STORAGE_KEYS.studyLibrary)!)
    expect(after.entries).toHaveLength(3)
    expect(after.entries[1].id).not.toBe(entry.id)
    expect(after.entries[2].sourceWordId).toBe(after.entries[1].id)
    expect(after.run).toEqual(local.run)
    expect(readBackupSnapshot(storage)).toMatchObject({ sentenceReading: before.sentenceReading, immersivePreferences: before.immersivePreferences, manualSession: manual })
    restoreBackupRecovery(storage)
    expect(storage.getItem(STORAGE_KEYS.studyLibrary)).toBe(JSON.stringify(local))
    expect(storage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  })
  test('replaces all four sections, then restores the exact prior data including the local run', () => {
    const storage = initial()
    const prior = storage.snapshot()
    applyBackup(incoming, 'replace', storage)
    expect(loadBackupRecovery(storage)?.version).toBe(2)
    for (const key of ['studyLibrary', 'sentenceReading', 'immersivePreferences', 'manualSession'] as const) {
      expect(JSON.parse(storage.getItem(STORAGE_KEYS[key])!)).toEqual(incoming[key])
    }
    restoreBackupRecovery(storage)
    expect(storage.snapshot().filter(([key]) => key !== STORAGE_KEYS.backupRecovery)).toEqual(prior)
  })
  test('v1 backup and recovery preserve local-only data; a legacy manual session is moved, not synced', () => {
    const storage = initial()
    const oldValues = Object.fromEntries([...stateStorageKeys.map(([, key]) => [key, storage.getItem(key)]), ['lexora.practice.ui.v1', null]])
    // Build the historical wire format directly. createBackup() now deliberately splits manual into a v2-only field.
    const v1 = { ...fixtureBackup(), state: { ...baseState(), activeSession: manual }, schemaVersion: 1 as const }
    expect(v1).not.toHaveProperty('manualSession')
    applyBackup(v1, 'replace', storage)
    expect(storage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.manualSession)!)).toEqual(manual)
    expect(storage.getItem(STORAGE_KEYS.studyLibrary)).toBe(JSON.stringify(local))
    storage.put(STORAGE_KEYS.backupRecovery, JSON.stringify({ version: 1, capturedAt: incoming.exportedAt, values: oldValues }))
    restoreBackupRecovery(storage)
    expect(storage.getItem(STORAGE_KEYS.studyLibrary)).toBe(JSON.stringify(local))
    expect(readBackupSnapshot(storage)).toMatchObject({ manualSession: manual, immersivePreferences: { mode: 'easy' }, sentenceReading: { records: [{ translation: '嗨！' }] } })
  })
  test('rejects malformed local sections, over-limit merges and study-only changes before writing', () => {
    const storage = initial()
    for (const invalid of [
      { schemaVersion: 1 }, { manualSession: { ...manual, reviewReason: 'scheduled' } },
      { studyLibrary: local }, { sentenceReading: { version: 1, records: [false] } },
      { immersivePreferences: { mode: 'other', autoNext: false } }
    ]) expect(() => applyBackup({ ...incoming, ...invalid }, 'replace', storage)).toThrow()
    const expectedCurrentFingerprint = createStorageFingerprint(storage)
    const entries = Array.from({ length: 500 }, (_, i) => ({ ...entry, id: 'id-' + i, en: 'local ' + i }))
    storage.put(STORAGE_KEYS.studyLibrary, JSON.stringify({ version: 1, entries }))
    expect(() => applyBackup(incoming, 'replace', storage, { expectedCurrentFingerprint })).toThrow('已变化')
    expect(() => applyBackup(incoming, 'merge', storage)).toThrow('500')
    expect(storage.calls).toEqual([])
  })
  test('rolls back all earlier v2 writes exactly on a late failure and keeps the prior sync recovery', () => {
    const storage = initial()
    createBackupRecovery(storage)
    const before = storage.snapshot()
    const original = storage.setItem.bind(storage)
    vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.manualSession) throw new Error('full')
      original(key, value)
    })
    expect(() => applyBackup(incoming, 'replace', storage)).toThrow('已恢复')
    expect(storage.snapshot()).toEqual(before)
    storage.put(STORAGE_KEYS.studyLibrary, '{"version":1,"entries":[]}')
    restoreBackupRecovery(storage)
    expect(storage.getItem(STORAGE_KEYS.studyLibrary)).toBe(JSON.stringify(local))
  })
  test('emergency v2 preserves a healthy omitted manual draft, but honors explicit null and valid replacements', () => {
    const storage = initial()
    const raw = ' ' + JSON.stringify(manual) + ' '
    storage.put(STORAGE_KEYS.manualSession, raw)
    const file = createBackup(baseState())
    applyBackup(file, 'replace', storage, { skipRecovery: true })
    expect(storage.getItem(STORAGE_KEYS.manualSession)).toBe(raw)
    expect(storage.calls).not.toContain('remove:' + STORAGE_KEYS.manualSession)
    applyBackup({ ...file, manualSession: null }, 'replace', storage, { skipRecovery: true })
    expect(storage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
    storage.put(STORAGE_KEYS.manualSession, '{"mode":"invalid"}')
    applyBackup({ ...file, manualSession: manual }, 'replace', storage, { skipRecovery: true })
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.manualSession)!)).toEqual(manual)
  })

  test('emergency replacement cannot merge and never writes a recovery copy', () => {
    const storage = initial()
    expect(() => applyBackup(incoming, 'merge', storage, { skipRecovery: true })).toThrow()
    applyBackup(incoming, 'replace', storage, { skipRecovery: true })
    expect(storage.calls).not.toContain('set:' + STORAGE_KEYS.backupRecovery)
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.studyLibrary)!)).toEqual(incoming.studyLibrary)
  })
})

test('merge moves a legacy local manual draft off the old active-session key without losing it', () => {
  const storage = new MemoryStorage()
  const manual = { version: 1, id: 'legacy-draft', date: '2026-08-30', mode: 'review', reviewReason: 'manual', queue: [], coreTotal: 0, completedCore: 0, step: 0, results: {}, startedAt: '2026-08-30T10:00:00.000Z', updatedAt: '2026-08-30T10:00:00.000Z' }
  seedState(storage, { ...baseState(), activeSession: manual })
  applyBackup(fixtureBackup(), 'merge', storage)
  expect(storage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
  expect(storage.getItem(STORAGE_KEYS.manualSession)).toBe(JSON.stringify(manual))
})

test('omitted corrupt local-only data requires an explicit emergency override with no rewrite of the omitted bytes', () => {
  const storage = new MemoryStorage()
  seedState(storage, baseState())
  const raw = '{corrupt local-only data'
  storage.put(STORAGE_KEYS.studyLibrary, raw)
  const backup = { ...fixtureBackup(), schemaVersion: 1 }
  expect(() => applyBackup(backup, 'replace', storage)).toThrow(/损坏|无效/)
  expect(storage.calls).toEqual([])
  storage.put('fixture-other-app', 'untouched')
  applyBackup(backup, 'replace', storage, { skipRecovery: true })
  expect(storage.getItem(STORAGE_KEYS.studyLibrary)).toBe(raw)
  expect(storage.calls).not.toContain('set:' + STORAGE_KEYS.studyLibrary)
  expect(storage.calls).not.toContain('remove:' + STORAGE_KEYS.studyLibrary)
  expect(storage.getItem('fixture-other-app')).toBe('untouched')
})

test('emergency rollback does not reinsert malformed JSON from a managed key it already replaced', () => {
  const storage = new MemoryStorage()
  seedState(storage, baseState())
  const corrupt = '{broken emergency progress'
  storage.put(STORAGE_KEYS.progress, corrupt)
  const save = storage.setItem.bind(storage)
  const set = vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
    if (key === STORAGE_KEYS.settings && value === '{"dailyCount":4}') throw new Error('simulated late write failure')
    save(key, value)
  })
  const backup = fixtureBackup({ ...baseState(), settings: { dailyCount: 4 } })
  expect(() => applyBackup(backup, 'replace', storage, { skipRecovery: true })).toThrow()
  expect(set).not.toHaveBeenCalledWith(STORAGE_KEYS.progress, corrupt)
  expect(storage.getItem(STORAGE_KEYS.settings)).toBe('{"dailyCount":8}')
})

test.each(['{broken-legacy-prefs', '{"soundEnabled":true,"soundVolume":"not-a-number"}'])('normal replace rejects omitted invalid local practice preferences before writing its recovery point (%s)', raw => {
  const storage = new MemoryStorage()
  seedState(storage, baseState())
  storage.put(STORAGE_KEYS.practicePreferences, raw)
  const backup = createBackup({ ...baseState(), settings: { dailyCount: 5 } })
  const previous = storage.snapshot()
  expect(() => applyBackup(backup, 'replace', storage)).toThrow(/练习偏好.*(损坏|无效)/)
  expect(storage.snapshot()).toEqual(previous)
  expect(storage.calls).toEqual([])
})

test.each([1, 2] as const)('emergency v%s import removes only the bad omitted manual draft blocking startup and preserves unrelated or healthy values', schemaVersion => {
  const storage = new MemoryStorage()
  seedState(storage, baseState())
  storage.put(STORAGE_KEYS.manualSession, JSON.stringify({ version: 1, mode: 'corrupt-fixture' }))
  const healthy = '{ "version":1, "records":[] }'
  storage.put(STORAGE_KEYS.sentenceReading, healthy)
  storage.put(STORAGE_KEYS.studyLibrary, '{unrelated-corruption-not-a-bootstrap-key')
  const backup = { ...fixtureBackup(), schemaVersion }
  applyBackup(backup, 'replace', storage, { skipRecovery: true })
  expect(storage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  expect(storage.getItem(STORAGE_KEYS.sentenceReading)).toBe(healthy)
  expect(storage.getItem(STORAGE_KEYS.studyLibrary)).toBe('{unrelated-corruption-not-a-bootstrap-key')
  expect(storage.calls).not.toContain('set:' + STORAGE_KEYS.manualSession)
  expect(storage.calls).not.toContain('set:' + STORAGE_KEYS.backupRecovery)
})

test.each([1, 2] as const)('emergency v%s startup repair clears a corrupt onboarding marker and leaves a healthy marker untouched', schemaVersion => {
  const storage = new MemoryStorage()
  seedState(storage, baseState())
  const key = STORAGE_KEYS.onboardingComplete
  const backup = { ...fixtureBackup(), schemaVersion }
  storage.put(key, '{"not":"a boolean"}')
  applyBackup(backup, 'replace', storage, { skipRecovery: true })
  expect(storage.getItem(key)).toBeNull()
  storage.put(key, ' true ')
  storage.calls.length = 0
  applyBackup(backup, 'replace', storage, { skipRecovery: true })
  expect(storage.getItem(key)).toBe(' true ')
  expect(storage.calls).not.toContain('set:' + key)
  expect(storage.calls).not.toContain('remove:' + key)
})

test('v2 emergency rollback never restores syntactically valid but invalid startup values after a later write fails', () => {
  const storage = new MemoryStorage()
  seedState(storage, baseState())
  const corrupt = '{"not":"a valid startup value"}'
  storage.put(STORAGE_KEYS.manualSession, corrupt)
  storage.put(STORAGE_KEYS.onboardingComplete, corrupt)
  const write = storage.setItem.bind(storage)
  let failedOnce = false
  const spy = vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
    if (!failedOnce && key === STORAGE_KEYS.settings) {
      failedOnce = true
      throw new Error('fixture quota refusal')
    }
    write(key, value)
  })
  const file = createBackup({ ...baseState(), settings: { dailyCount: 9 } })
  expect(() => applyBackup(file, 'replace', storage, { skipRecovery: true })).toThrow(/回滚不完整/)
  expect(storage.getItem(STORAGE_KEYS.settings)).toBe('{"dailyCount":8}')
  expect(storage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  expect(storage.getItem(STORAGE_KEYS.onboardingComplete)).toBeNull()
  expect(spy).not.toHaveBeenCalledWith(STORAGE_KEYS.manualSession, corrupt)
  expect(spy).not.toHaveBeenCalledWith(STORAGE_KEYS.onboardingComplete, corrupt)
})
