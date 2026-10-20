import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  applyBackup,
  confirmBackupSaved,
  createBackup,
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

describe('strict Stage 0 backup files', () => {
  test('exports the complete state and optional UI preferences while excluding service secrets', () => {
    const backup = createBackup(withDocument(), undefined, new Date('2026-08-30T10:00:00.000Z'))
    expect(backup).toMatchObject({ format: 'lexora-backup', schemaVersion: 1, exportedAt: '2026-08-30T10:00:00.000Z' })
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
      { ...valid, schemaVersion: 2 },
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
    expect(parsed.state.activeSession).toMatchObject({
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
    expect(parsed.state.activeSession).toMatchObject({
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
