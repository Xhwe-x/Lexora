import { isActiveSessionSnapshot, type ActiveSessionSnapshot } from '../../learning/activeSession'
import { parseReadingSnapshot, type ReadingSnapshot } from '../sentences/reading'
import { blankSnapshot, parseStudySnapshot } from '../study/library'
import { exportStudyLibrary, previewStudyLibraryImport, type StudyLibraryFile } from '../study/libraryTransfer'
import { isImmersivePreferences, type ImmersivePreferences } from '../typing/immersivePreferences'
import type { SyncState } from '../sync/client'
import { parseSyncState } from '../sync/schema'
import { STORAGE_KEYS } from '../../lib/storageKeys'

export type PracticePreferences = {
  soundEnabled: boolean
  soundVolume: number
  sentenceInputMode?: 'full' | 'guided'
  soundStyle?: 'soft' | 'mechanical' | 'typewriter'
  feedbackSoundEnabled?: boolean
  autoPronounce?: boolean
  speechRate?: 'slow' | 'normal'
  wordLengthHint?: boolean
  firstLetterHint?: boolean
  liveColorHint?: boolean
}

type LocalSections = {
  studyLibrary?: StudyLibraryFile
  sentenceReading?: ReadingSnapshot
  immersivePreferences?: ImmersivePreferences
  manualSession?: ActiveSessionSnapshot | null
}

export type BackupFile = LocalSections & {
  format: 'lexora-backup'
  schemaVersion: 1 | 2
  exportedAt: string
  state: SyncState
  practicePreferences?: PracticePreferences
}

export type BackupSummary = {
  exportedAt: string
  wordCount: number
  reviewEventCount: number
  learningDayCount: number
  hasReaderDocument: boolean
  hasActiveSession: boolean
  studyEntryCount: number
  sentenceCount: number
}

export type MergeResult = {
  state: SyncState
  conflictCount: number
  warnings: string[]
}

export type BackupApplyMode = 'replace' | 'merge'
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

type RecoverySnapshot = {
  version: 1 | 2
  scope?: 'sync'
  capturedAt: string
  values: Record<string, string | null>
  previousRecovery?: string
  pending?: boolean
}

export type BackupMetadata = {
  lastExportRequestedAt?: string
  lastConfirmedBackupAt?: string
}

export type ApplyBackupOptions = {
  expectedCurrentFingerprint?: string
  skipRecovery?: boolean
}

export type ApplyBackupResult = {
  state: SyncState
  merged: boolean
  conflictCount: number
  warnings: string[]
  fingerprint: string
}

export type BackupSnapshot = LocalSections & {
  state: SyncState
  practicePreferences?: PracticePreferences
}

const PRACTICE_PREFERENCES_KEY = STORAGE_KEYS.practicePreferences
const STATE_KEYS = [
  'version', 'placementProfile', 'progress', 'settings', 'dailyPlan', 'dailyCompletion',
  'reviewHistory', 'learningHistory', 'readerInteractions', 'readerDocument', 'readerReviewPack', 'activeSession'
] as const
const REQUIRED_STATE_KEYS = STATE_KEYS.filter(key => key !== 'readerDocument')
const STORAGE_STATE_KEYS: Record<Exclude<typeof STATE_KEYS[number], 'version'>, string> = {
  placementProfile: STORAGE_KEYS.placementProfile,
  progress: STORAGE_KEYS.progress,
  settings: STORAGE_KEYS.settings,
  dailyPlan: STORAGE_KEYS.dailyPlan,
  dailyCompletion: STORAGE_KEYS.dailyCompletion,
  reviewHistory: STORAGE_KEYS.reviewHistory,
  learningHistory: STORAGE_KEYS.learningHistory,
  readerInteractions: STORAGE_KEYS.readerInteractions,
  readerDocument: STORAGE_KEYS.readerDocument,
  readerReviewPack: STORAGE_KEYS.readerReviewPack,
  activeSession: STORAGE_KEYS.activeSession
}
const V1_STORAGE_KEYS = [...Object.values(STORAGE_STATE_KEYS), PRACTICE_PREFERENCES_KEY]
const LOCAL_FIELDS = ['studyLibrary', 'sentenceReading', 'immersivePreferences', 'manualSession'] as const
const SNAPSHOT_STORAGE_KEYS = [...V1_STORAGE_KEYS, ...LOCAL_FIELDS.map(field => STORAGE_KEYS[field])]

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value))
}

export function isPracticePreferences(value: unknown): value is PracticePreferences {
  const allowed = ['soundEnabled', 'soundVolume', 'sentenceInputMode', 'soundStyle', 'feedbackSoundEnabled', 'autoPronounce', 'speechRate', 'wordLengthHint', 'firstLetterHint', 'liveColorHint']
  return isRecord(value) && Object.keys(value).every(key => allowed.includes(key))
    && typeof value.soundEnabled === 'boolean'
    && typeof value.soundVolume === 'number' && Number.isFinite(value.soundVolume) && value.soundVolume >= 0 && value.soundVolume <= 1
    && (value.sentenceInputMode === undefined || value.sentenceInputMode === 'full' || value.sentenceInputMode === 'guided')
    && (value.soundStyle === undefined || value.soundStyle === 'soft' || value.soundStyle === 'mechanical' || value.soundStyle === 'typewriter')
    && (value.feedbackSoundEnabled === undefined || typeof value.feedbackSoundEnabled === 'boolean')
    && (value.autoPronounce === undefined || typeof value.autoPronounce === 'boolean')
    && (value.speechRate === undefined || value.speechRate === 'slow' || value.speechRate === 'normal')
    && (value.wordLengthHint === undefined || typeof value.wordLengthHint === 'boolean')
    && (value.firstLetterHint === undefined || typeof value.firstLetterHint === 'boolean')
    && (value.liveColorHint === undefined || typeof value.liveColorHint === 'boolean')
}

function normalizeState(snapshot: SyncState): SyncState {
  return {
    version: 1,
    placementProfile: snapshot.placementProfile ?? null,
    progress: snapshot.progress ?? {},
    settings: snapshot.settings,
    dailyPlan: snapshot.dailyPlan,
    dailyCompletion: snapshot.dailyCompletion,
    reviewHistory: snapshot.reviewHistory ?? [],
    learningHistory: snapshot.learningHistory ?? [],
    readerInteractions: snapshot.readerInteractions ?? [],
    ...(snapshot.readerDocument === undefined ? {} : { readerDocument: snapshot.readerDocument }),
    readerReviewPack: snapshot.readerReviewPack ?? null,
    activeSession: snapshot.activeSession ?? null
  }
}

function isFullState(value: unknown): value is SyncState {
  if (!isRecord(value) || !parseSyncState(value)) return false
  if (!Object.keys(value).every(key => STATE_KEYS.includes(key as typeof STATE_KEYS[number]))) return false
  return REQUIRED_STATE_KEYS.every(key => Object.prototype.hasOwnProperty.call(value, key) && value[key] !== undefined)
}

function requireFullState(value: unknown): SyncState {
  if (!isFullState(value)) throw new Error('备份包含的学习状态不完整或不受当前版本支持。')
  return value
}

function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T }

function localSections(value: Record<string, unknown>, allowRun = false): LocalSections {
  const out: LocalSections = {}
  if (value.studyLibrary !== undefined) {
    const parsed = parseStudySnapshot(value.studyLibrary)
    if (!parsed || !allowRun && isRecord(value.studyLibrary) && Object.hasOwn(value.studyLibrary, 'run')) {
      throw new Error('自定义学习库无效，或超过 500 条。')
    }
    out.studyLibrary = exportStudyLibrary(parsed)
  }
  if (value.sentenceReading !== undefined) {
    const parsed = parseReadingSnapshot(value.sentenceReading)
    if (!parsed) throw new Error('句子阅读记录无效，或超过 300 条。')
    out.sentenceReading = parsed
  }
  if (value.immersivePreferences !== undefined) {
    if (!isImmersivePreferences(value.immersivePreferences)) throw new Error('沉浸练习偏好无效。')
    out.immersivePreferences = value.immersivePreferences
  }
  if (value.manualSession !== undefined) {
    const session = value.manualSession
    if (session !== null && (!isActiveSessionSnapshot(session) || session.mode !== 'review' || session.reviewReason !== 'manual')) throw new Error('手动练习会话无效。')
    out.manualSession = session
  }
  return out
}

function splitManual(snapshot: BackupSnapshot): BackupSnapshot {
  const legacy = snapshot.state.activeSession
  if (!isActiveSessionSnapshot(legacy) || legacy.reviewReason !== 'manual') return snapshot
  const manual = snapshot.manualSession
  return { ...snapshot, state: { ...snapshot.state, activeSession: null }, manualSession: manual && manual.updatedAt >= legacy.updatedAt ? manual : legacy }
}

/** The file's local-only sections are never placed inside the remote sync envelope. */
export function createBackup(snapshot: SyncState, practicePreferences?: PracticePreferences, now = new Date(), local: LocalSections = {}): BackupFile {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('导出时间无效。')
  const state = requireFullState(normalizeState(snapshot))
  if (practicePreferences !== undefined && !isPracticePreferences(practicePreferences)) throw new Error('练习偏好无效。')
  const data = splitManual({ state, ...localSections(local, true), ...(practicePreferences ? { practicePreferences } : {}) })
  return { format: 'lexora-backup', schemaVersion: 2, exportedAt: now.toISOString(), ...clone(data) }
}

/** Parses untrusted file text or objects without performing any storage writes. */
export function parseBackup(input: unknown): BackupFile {
  let value = input
  if (typeof input === 'string') {
    try { value = JSON.parse(input) } catch { throw new Error('备份文件不是有效的 JSON。') }
  }
  const required = ['format', 'schemaVersion', 'exportedAt', 'state']
  if (!isRecord(value) || !required.every(key => Object.hasOwn(value, key))) throw new Error('备份文件缺少必需字段。')
  const allowed = [...required, 'practicePreferences', ...(value.schemaVersion === 2 ? LOCAL_FIELDS : [])]
  if (!Object.keys(value).every(key => allowed.includes(key))) throw new Error('备份文件包含不受支持的字段。')
  if (value.format !== 'lexora-backup' || (value.schemaVersion !== 1 && value.schemaVersion !== 2) || !isTimestamp(value.exportedAt)) throw new Error('备份文件版本或导出时间无效。')
  if (value.practicePreferences !== undefined && !isPracticePreferences(value.practicePreferences)) throw new Error('备份文件中的练习偏好无效。')
  const data: BackupSnapshot = {
    state: requireFullState(value.state),
    ...(value.practicePreferences === undefined ? {} : { practicePreferences: value.practicePreferences }),
    ...(value.schemaVersion === 2 ? localSections(value) : {})
  }
  return { format: 'lexora-backup', schemaVersion: value.schemaVersion, exportedAt: value.exportedAt, ...clone(data) }
}

export function summarizeBackup(file: BackupFile): BackupSummary {
  const backup = parseBackup(file)
  const state = backup.state as Record<string, unknown>
  return {
    exportedAt: backup.exportedAt,
    wordCount: Object.keys(state.progress as Record<string, unknown>).length,
    reviewEventCount: (state.reviewHistory as unknown[]).length,
    learningDayCount: (state.learningHistory as unknown[]).length,
    hasReaderDocument: state.readerDocument !== undefined,
    hasActiveSession: state.activeSession !== null || !!backup.manualSession,
    studyEntryCount: backup.studyLibrary?.entries.length ?? 0,
    sentenceCount: backup.sentenceReading?.records.length ?? 0
  }
}

function stableIdentity(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableIdentity).join(',')}]`
  if (isRecord(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableIdentity(value[key])}`).join(',')}}`
  return JSON.stringify(value)
}

function reviewHistoryUnion(local: unknown[], incoming: unknown[]): { values: unknown[]; conflicts: number } {
  const byId = new Map<string, unknown>()
  for (const event of local) byId.set((event as { id: string }).id, event)
  let conflicts = 0
  for (const event of incoming) {
    const id = (event as { id: string }).id
    if (byId.has(id)) { if (stableIdentity(byId.get(id)) !== stableIdentity(event)) conflicts += 1; continue }
    byId.set(id, event)
  }
  return {
    values: [...byId.values()].sort((a, b) => {
      const left = a as { at: string; id: string }
      const right = b as { at: string; id: string }
      return Date.parse(left.at) - Date.parse(right.at) || left.id.localeCompare(right.id)
    }).slice(-500),
    conflicts
  }
}

function interactionIdentity(value: Record<string, unknown>) {
  return typeof value.documentId === 'string' && typeof value.occurrenceStart === 'number' && typeof value.token === 'string'
    ? `modern:${value.documentId}:${value.occurrenceStart}:${value.token}`
    : `legacy:${stableIdentity(value)}`
}

/** Conservative legacy merge: records without a general revision timestamp never overwrite local collisions. */
export function mergeBackup(local: SyncState, incoming: SyncState): MergeResult {
  const current = requireFullState(normalizeState(local)) as Record<string, unknown>
  const imported = requireFullState(normalizeState(incoming)) as Record<string, unknown>
  let conflictCount = 0
  const warnings = ['无法证明旧版记录的新旧顺序；冲突保留本地数据。']
  const keepLocal = (field: string, label: string, selected = current[field]) => {
    if (stableIdentity(selected) === stableIdentity(imported[field])) return
    conflictCount += 1
    warnings.push(`${label} 与导入数据不同，已保留本地数据。`)
  }
  keepLocal('placementProfile', '测评档案')
  keepLocal('settings', '学习设置')
  keepLocal('dailyPlan', '每日计划')
  keepLocal('dailyCompletion', '每日完成状态')
  keepLocal('activeSession', '进行中的学习会话')
  const progress = { ...(current.progress as Record<string, unknown>) }
  for (const [wordId, value] of Object.entries(imported.progress as Record<string, unknown>)) {
    if (Object.prototype.hasOwnProperty.call(progress, wordId)) { if (stableIdentity(progress[wordId]) !== stableIdentity(value)) conflictCount += 1; continue }
    progress[wordId] = value
  }
  const history = reviewHistoryUnion(current.reviewHistory as unknown[], imported.reviewHistory as unknown[])
  conflictCount += history.conflicts
  const days = new Map<string, unknown>()
  for (const day of current.learningHistory as unknown[]) days.set((day as { date: string }).date, day)
  for (const day of imported.learningHistory as unknown[]) {
    const date = (day as { date: string }).date
    if (days.has(date)) { if (stableIdentity(days.get(date)) !== stableIdentity(day)) conflictCount += 1; continue }
    days.set(date, day)
  }
  const interactions = new Map<string, unknown>()
  for (const item of current.readerInteractions as Record<string, unknown>[]) interactions.set(interactionIdentity(item), item)
  for (const item of imported.readerInteractions as Record<string, unknown>[]) {
    const key = interactionIdentity(item)
    if (interactions.has(key)) { if (stableIdentity(interactions.get(key)) !== stableIdentity(item)) conflictCount += 1; continue }
    interactions.set(key, item)
  }
  const hasLocalDocument = current.readerDocument !== undefined
  if (hasLocalDocument && imported.readerDocument !== undefined) keepLocal('readerDocument', '阅读文档')
  const selectedReaderPack = hasLocalDocument ? current.readerReviewPack : imported.readerDocument === undefined ? null : imported.readerReviewPack
  if (stableIdentity(selectedReaderPack) !== stableIdentity(imported.readerReviewPack)) keepLocal('readerReviewPack', '阅读复习包', selectedReaderPack)
  const state: SyncState = {
    version: 1,
    placementProfile: current.placementProfile,
    progress,
    settings: current.settings,
    dailyPlan: current.dailyPlan,
    dailyCompletion: current.dailyCompletion,
    reviewHistory: history.values,
    learningHistory: [...days.values()].sort((a, b) => String((a as { date: string }).date).localeCompare(String((b as { date: string }).date))),
    readerInteractions: [...interactions.values()],
    ...(hasLocalDocument ? { readerDocument: current.readerDocument } : imported.readerDocument === undefined ? {} : { readerDocument: imported.readerDocument }),
    readerReviewPack: selectedReaderPack,
    activeSession: current.activeSession
  }
  requireFullState(state)
  return { state, conflictCount, warnings }
}

/** Merge uses the same ID mapping and capacity checks as the stand-alone library transfer. */
export function previewBackupMerge(current: BackupSnapshot, incoming: BackupFile) {
  const local = splitManual(current)
  const file = splitManual(incoming)
  const result = mergeBackup(local.state, file.state)
  const sections: LocalSections = {}
  if (file.studyLibrary) {
    const library = previewStudyLibraryImport(local.studyLibrary ?? blankSnapshot(), file.studyLibrary)
    sections.studyLibrary = library.snapshot
    if (library.duplicates) result.warnings.push('已跳过 ' + library.duplicates + ' 条重复学习内容。')
  }
  if (file.sentenceReading) {
    const records = new Map((local.sentenceReading?.records ?? []).map(entry => [entry.sentence, entry]))
    for (const entry of file.sentenceReading.records) {
      const prior = records.get(entry.sentence)
      if (!prior) records.set(entry.sentence, entry)
      else if (JSON.stringify(prior) !== JSON.stringify(entry)) result.conflictCount++
    }
    const merged = parseReadingSnapshot({ version: 1, records: [...records.values()] })
    if (!merged) throw new Error('合并后句子阅读记录超过 300 条，未应用此次导入。')
    sections.sentenceReading = merged
  }
  if (local.manualSession && local.manualSession !== current.manualSession) sections.manualSession = local.manualSession
  if (!local.manualSession && file.manualSession) sections.manualSession = file.manualSession
  else if (local.manualSession && file.manualSession && stableIdentity(local.manualSession) !== stableIdentity(file.manualSession)) result.conflictCount++
  if (!local.immersivePreferences && file.immersivePreferences) sections.immersivePreferences = file.immersivePreferences
  else if (local.immersivePreferences && file.immersivePreferences && stableIdentity(local.immersivePreferences) !== stableIdentity(file.immersivePreferences)) result.conflictCount++
  return { ...result, sections }
}

function readLocalSections(values: Record<string, string | null>): LocalSections {
  const data: Record<string, unknown> = {}
  for (const field of LOCAL_FIELDS) {
    const raw = values[STORAGE_KEYS[field]]
    if (raw == null) continue
    try { data[field] = JSON.parse(raw) } catch { throw new Error('本地记录已损坏；未改动本地数据。') }
  }
  return localSections(data, true)
}

function rawValues(storage: StorageLike) {
  return Object.fromEntries(SNAPSHOT_STORAGE_KEYS.map(key => [key, storage.getItem(key)])) as Record<string, string | null>
}

export function createStorageFingerprint(storage: StorageLike = localStorage): string {
  return stableIdentity(rawValues(storage))
}

/**
 * Reads only owned storage values. Present malformed values are fatal; absent
 * values receive fresh defaults so an old in-memory App snapshot cannot revive
 * deleted reader or collection records.
 */
export function readBackupSnapshot(storage: StorageLike = localStorage): BackupSnapshot {
  return splitManual(readStoredBackupSnapshot(storage))
}

function readStoredBackupSnapshot(storage: StorageLike): BackupSnapshot {
  const state: Record<string, unknown> = { version: 1 }
  for (const [field, key] of Object.entries(STORAGE_STATE_KEYS)) {
    const raw = storage.getItem(key)
    if (raw === null) continue
    try { state[field] = JSON.parse(raw) } catch { throw new Error(`本地存储 ${field} 已损坏；为避免覆盖，未导入备份。`) }
  }
  for (const field of REQUIRED_STATE_KEYS) {
    if (state[field] !== undefined) continue
    if (field === 'placementProfile' || field === 'readerReviewPack' || field === 'activeSession') state[field] = null
    else if (field === 'progress') state[field] = {}
    else if (field === 'reviewHistory' || field === 'learningHistory' || field === 'readerInteractions') state[field] = []
    else if (field === 'settings') state[field] = { dailyCount: 8 }
    else throw new Error(`本地存储缺少${field === 'dailyPlan' ? '每日计划' : '每日完成状态'}；请重新加载页面以创建新的本地状态，未改动本地数据。`)
  }
  const practicePreferences = readStoredPracticePreferences(storage.getItem(PRACTICE_PREFERENCES_KEY))
  const local = readLocalSections(rawValues(storage))
  try {
    return {
      state: requireFullState(normalizeState(state)),
      ...(practicePreferences === undefined ? {} : { practicePreferences }),
      studyLibrary: blankSnapshot(), sentenceReading: { version: 1, records: [] }, manualSession: null,
      ...local
    }
  } catch { throw new Error('当前本地状态不完整或无效；为避免覆盖，未导入备份。') }
}

function readStoredPracticePreferences(raw: string | null): PracticePreferences | undefined {
  if (raw === null) return undefined
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { throw new Error('本地存储练习偏好已损坏；为避免覆盖，未导入备份。') }
  if (!isPracticePreferences(parsed)) throw new Error('本地存储练习偏好无效；为避免覆盖，未导入备份。')
  return parsed
}

function writeRawValues(storage: StorageLike, values: Record<string, string | null>, onWritten?: (key: string) => void, keys: readonly string[] = SNAPSHOT_STORAGE_KEYS) {
  for (const key of keys) {
    const value = values[key]
    if (value === null) storage.removeItem(key)
    else storage.setItem(key, value)
    onWritten?.(key)
  }
}

function validateRecoveryValues(values: Record<string, string | null>) {
  const state: Record<string, unknown> = { version: 1 }
  for (const [field, key] of Object.entries(STORAGE_STATE_KEYS)) {
    const raw = values[key]
    if (raw === null) continue
    try { state[field] = JSON.parse(raw) } catch { throw new Error('恢复点包含已损坏的本地数据，未执行恢复。') }
  }
  if (!parseSyncState(state)) throw new Error('恢复点包含无效的本地数据，未执行恢复。')
  readLocalSections(values)
  const preferences = values[PRACTICE_PREFERENCES_KEY]
  if (preferences !== null) {
    try { if (!isPracticePreferences(JSON.parse(preferences))) throw new Error() } catch { throw new Error('恢复点包含无效的练习偏好，未执行恢复。') }
  }
}

function rollbackRawValues(storage: StorageLike, before: Record<string, string | null>, changed: ReadonlySet<string>) {
  let hadErrors = false
  // Removing only values known to have changed can free quota for restoring the old values.
  for (const key of changed) {
    try { storage.removeItem(key) } catch { hadErrors = true }
  }
  for (const key of SNAPSHOT_STORAGE_KEYS) {
    try {
      const value = before[key]
      if (value === null) storage.removeItem(key)
      else storage.setItem(key, value)
    } catch { hadErrors = true }
  }
  try { return { restored: SNAPSHOT_STORAGE_KEYS.every(key => storage.getItem(key) === before[key]), hadErrors } } catch { return { restored: false, hadErrors: true } }
}

function isJson(value: string | null) {
  try { if (value !== null) JSON.parse(value); return true } catch { return false }
}

function rollbackChangedValues(storage: StorageLike, before: Record<string, string | null>, keys: readonly string[], skipMalformed = false, invalidStartup?: ReadonlySet<string>) {
  // Free quota only where this operation wrote a new value. An unchanged raw
  // record must never be removed or rewritten, even if its data is malformed.
  const repairs = new Set<string>()
  let hadErrors = false
  for (const key of keys) {
    try {
      const current = storage.getItem(key)
      if (current === before[key]) continue
      // Emergency proceeds only after raw export. Do not replace a new valid
      // record with malformed JSON when an emergency write later fails.
      if (invalidStartup?.has(key) || skipMalformed && !isJson(before[key])) continue
      repairs.add(key)
      if (current !== null) storage.removeItem(key)
    } catch { hadErrors = true }
  }
  for (const key of repairs) if (before[key] !== null) {
    try { storage.setItem(key, before[key]) } catch { hadErrors = true }
  }
  try { return { restored: keys.every(key => storage.getItem(key) === before[key]), hadErrors } }
  catch { return { restored: false, hadErrors: true } }
}

const BACKUP_SECTION_LABELS: Record<Exclude<typeof STATE_KEYS[number], 'version'> | typeof LOCAL_FIELDS[number] | 'practicePreferences', string> = {
  placementProfile: '测评结果', progress: '单词进度', settings: '学习设置', dailyPlan: '每日计划',
  dailyCompletion: '每日完成状态', reviewHistory: '复习记录', learningHistory: '学习记录',
  readerInteractions: '阅读互动', readerDocument: '阅读文章', readerReviewPack: '文章复习包',
  activeSession: '日常学习会话', studyLibrary: '自定义学习库', sentenceReading: '句子阅读记录',
  immersivePreferences: '沉浸练习偏好', manualSession: '手动练习会话', practicePreferences: '练习界面偏好'
}

/** Describe the actual replacement policy, including a legacy draft promoted during parsing. */
export function describeBackupReplacement(file: BackupFile) {
  const backup = splitManual(file)
  const impact: { overwrite: string[]; clear: string[]; keep: string[] } = { overwrite: [], clear: [], keep: [] }
  for (const field of Object.keys(STORAGE_STATE_KEYS) as (keyof typeof STORAGE_STATE_KEYS)[]) {
    const value = backup.state[field]
    impact[value == null ? 'clear' : 'overwrite'].push(BACKUP_SECTION_LABELS[field])
  }
  for (const field of [...LOCAL_FIELDS, 'practicePreferences'] as const) {
    const value = backup[field]
    impact[value === undefined ? 'keep' : value === null ? 'clear' : 'overwrite'].push(BACKUP_SECTION_LABELS[field])
  }
  return impact
}

function stateValues(state: SyncState, preferences: PracticePreferences | undefined, existingPracticePreferences: string | null) {
  const values = Object.fromEntries(SNAPSHOT_STORAGE_KEYS.map(key => [key, null])) as Record<string, string | null>
  const record = state as Record<string, unknown>
  for (const [field, key] of Object.entries(STORAGE_STATE_KEYS)) {
    const removesNull = field === 'placementProfile' || field === 'readerDocument' || field === 'readerReviewPack' || field === 'activeSession'
    const value = record[field]
    if (value !== undefined && (!removesNull || value !== null)) values[key] = JSON.stringify(value)
  }
  values[PRACTICE_PREFERENCES_KEY] = preferences ? JSON.stringify(preferences) : existingPracticePreferences
  return values
}

/** The download and import paths share the same rolling, locally restorable checkpoint. */
export function createBackupRecovery(storage: StorageLike = localStorage) {
  if (loadBackupRecovery(storage)?.pending) throw new Error('请先完成上次本地恢复，再下载同步状态。')
  const values = rawValues(storage)
  validateRecoveryValues(values)
  const checkpoint: RecoverySnapshot = { version: 2, capturedAt: new Date().toISOString(), values }
  try { storage.setItem(STORAGE_KEYS.backupRecovery, JSON.stringify(checkpoint)) }
  catch { throw new Error('无法保存同步前的本地恢复点，未应用下载内容。') }
}

const SYNC_RECOVERY_KEYS = [...Object.values(STORAGE_STATE_KEYS), STORAGE_KEYS.manualSession] as readonly string[]

function validateSyncRecoveryValues(values: Record<string, string | null>) {
  for (const [field, key] of Object.entries(STORAGE_STATE_KEYS)) {
    const raw = values[key]
    if (raw == null) continue
    try { if (!parseSyncState({ version: 1, [field]: JSON.parse(raw) })) throw new Error() }
    catch { throw new Error('本地同步记录 ' + key + ' 已损坏或无效，未应用同步数据。') }
  }
  const manual = values[STORAGE_KEYS.manualSession]
  if (manual != null) {
    try { localSections({ manualSession: JSON.parse(manual) }) }
    catch { throw new Error('本地同步记录 ' + STORAGE_KEYS.manualSession + ' 已损坏或无效，未应用同步数据。') }
  }
}

/**
 * Apply only explicitly provided sync keys and let the caller update React state
 * only after storage commits. The rolling checkpoint records exactly this scope.
 */
export function applySyncStorage(state: SyncState, manualSession?: ActiveSessionSnapshot, storage: StorageLike = localStorage) {
  if (!parseSyncState(state)) throw new Error('同步状态校验失败，未应用任何远程数据。')
  const next: Record<string, string | null> = {}
  for (const [field, key] of Object.entries(STORAGE_STATE_KEYS)) {
    const value = state[field]
    if (value !== undefined) next[key] = value === null ? null : JSON.stringify(value)
  }
  if (manualSession) next[STORAGE_KEYS.manualSession] = JSON.stringify(manualSession)
  const keys = Object.keys(next)
  if (!keys.length) return
  const prior = storage.getItem(STORAGE_KEYS.backupRecovery)
  if (loadBackupRecovery(storage)?.pending) throw new Error('请先完成上次本地恢复，再下载同步状态。')
  const before = Object.fromEntries(keys.map(key => [key, storage.getItem(key)])) as Record<string, string | null>
  validateSyncRecoveryValues(before)
  const changed = keys.filter(key => next[key] !== before[key])
  if (!changed.length) return
  const values = Object.fromEntries(changed.map(key => [key, before[key]])) as Record<string, string | null>
  const recovery: RecoverySnapshot = { version: 2, scope: 'sync', capturedAt: new Date().toISOString(), values }
  const pendingRaw = JSON.stringify({ ...recovery, pending: true, ...(prior === null ? {} : { previousRecovery: prior }) })
  try { storage.setItem(STORAGE_KEYS.backupRecovery, pendingRaw) }
  catch { throw new Error('无法保存同步前的本地恢复点，未应用下载内容。') }
  const attempted: string[] = []
  try {
    for (const key of changed) {
      attempted.push(key)
      writeRawValues(storage, next, undefined, [key])
    }
    storage.setItem(STORAGE_KEYS.backupRecovery, JSON.stringify(recovery))
  } catch (error) {
    const rollback = rollbackChangedValues(storage, before, attempted)
    if (rollback.restored) {
      try {
        if (prior === null) storage.removeItem(STORAGE_KEYS.backupRecovery)
        else storage.setItem(STORAGE_KEYS.backupRecovery, prior)
      } catch {
        throw new Error('同步应用失败，本地数据已回滚，但未能恢复先前的恢复点。请保留外部备份。', { cause: error })
      }
      throw new Error('同步应用失败，已恢复原有本地数据。', { cause: error })
    }
    throw new Error('同步应用失败，回滚不完整。请使用保留的同步恢复点。', { cause: error })
  }
}

/** Saves a recoverable raw snapshot before a best-effort update; localStorage is neither atomic nor cross-tab transactional. */
export function applyBackup(file: BackupFile | string | unknown, mode: BackupApplyMode, storage: StorageLike = localStorage, options: ApplyBackupOptions = {}): ApplyBackupResult {
  if (mode !== 'replace' && mode !== 'merge') throw new Error('不支持的导入模式。')
  if (options.skipRecovery && mode !== 'replace') throw new Error('只有紧急覆盖才允许跳过恢复点。')
  const parsed = parseBackup(file)
  const backup = splitManual(parsed)
  if (!options.skipRecovery && loadBackupRecovery(storage)?.pending) throw new Error('存在未完成的本地恢复操作；请先恢复数据后再导入备份。')
  const before = rawValues(storage)
  const fingerprint = stableIdentity(before)
  if (options.expectedCurrentFingerprint !== undefined && options.expectedCurrentFingerprint !== fingerprint) throw new Error('本地数据已变化，请重新预览备份后再导入。')
  const merged = mode === 'merge'
    ? previewBackupMerge(readStoredBackupSnapshot(storage), parsed)
    : { state: backup.state, conflictCount: 0, warnings: [], sections: backup }
  const preferences = mode === 'merge' ? undefined : backup.practicePreferences
  const repairStartup = Boolean(options.skipRecovery)
  const invalidStartup = new Set<string>()
  if (mode === 'replace' && !options.skipRecovery && preferences === undefined) {
    readStoredPracticePreferences(before[PRACTICE_PREFERENCES_KEY])
  }
  const nextValues = stateValues(merged.state, preferences, before[PRACTICE_PREFERENCES_KEY])
  for (const field of LOCAL_FIELDS) {
    const key = STORAGE_KEYS[field]
    const value = merged.sections[field]
    const raw = before[key]
    // The omitted manual draft is checked by App bootstrap. Emergency
    // recovery clears a broken draft, but retains exact bytes for a healthy one.
    const repairBlockedStartup = repairStartup && field === 'manualSession'
    // Outside emergency recovery, an omitted section must already be valid
    // before replacement can claim it will be preserved.
    const validateOmitted = value === undefined && mode === 'replace' && !options.skipRecovery
    if (raw !== null && (repairBlockedStartup || validateOmitted)) {
      try { localSections({ [field]: JSON.parse(raw) }, true) }
      catch {
        if (!repairBlockedStartup) throw new Error('本地记录 ' + key + ' 已损坏或无效；未导入备份。请先导出原始记录。')
        invalidStartup.add(key)
        if (value === undefined) {
          nextValues[key] = null
          continue
        }
      }
    }
    nextValues[key] = value === undefined ? raw : value === null ? null : JSON.stringify(value)
  }
  const emergencyKeys = [...SNAPSHOT_STORAGE_KEYS]
  if (repairStartup) {
    // The onboarding marker isn't a portable backup field, but App boot also
    // validates it. Clear an invalid marker only in this raw-export-gated path.
    const key = STORAGE_KEYS.onboardingComplete
    const raw = storage.getItem(key)
    if (raw !== null) {
      let valid = false
      try { valid = typeof JSON.parse(raw) === 'boolean' } catch { /* preserve through raw export only */ }
      if (!valid) {
        before[key] = raw
        nextValues[key] = null
        invalidStartup.add(key)
        emergencyKeys.push(key)
      }
    }
  }
  // A frozen local exercise may survive a merge, but never leaves the device.
  if (mode === 'merge' && merged.sections.studyLibrary && before[STORAGE_KEYS.studyLibrary]) {
    const local = parseStudySnapshot(JSON.parse(before[STORAGE_KEYS.studyLibrary]!))
    if (local?.run) {
      const next = parseStudySnapshot({ ...merged.sections.studyLibrary, run: local.run })
      if (!next) throw new Error('无法保留进行中的学习练习，未应用合并。')
      nextValues[STORAGE_KEYS.studyLibrary] = JSON.stringify(next)
    }
  }
  const recovery: RecoverySnapshot = { version: 2, capturedAt: new Date().toISOString(), values: before }
  const priorRecovery = storage.getItem(STORAGE_KEYS.backupRecovery)
  const pendingRecovery: RecoverySnapshot = priorRecovery === null
    ? { ...recovery, pending: true }
    : { ...recovery, previousRecovery: priorRecovery, pending: true }
  const pendingRecoveryRaw = JSON.stringify(pendingRecovery)
  if (!options.skipRecovery) {
    try { storage.setItem(STORAGE_KEYS.backupRecovery, pendingRecoveryRaw) } catch { throw new Error('无法先保存本地恢复点；未导入备份。') }
  }
  const changed = new Set<string>()
  const writeKeys = options.skipRecovery ? emergencyKeys.filter(key => nextValues[key] !== before[key]) : SNAPSHOT_STORAGE_KEYS
  try {
    if (options.skipRecovery) {
      // Release space before restoring a smaller file. Keep the previous values in memory until commit.
      for (const key of writeKeys) {
        if (before[key] === null) continue
        storage.removeItem(key)
        changed.add(key)
      }
      storage.removeItem(STORAGE_KEYS.backupRecovery)
    }
    writeRawValues(storage, nextValues, key => { if (nextValues[key] !== before[key]) changed.add(key) }, writeKeys)
    // A successful import needs only one rolling recovery point, never a chain.
    if (!options.skipRecovery) storage.setItem(STORAGE_KEYS.backupRecovery, JSON.stringify(recovery))
    const committedFingerprint = createStorageFingerprint(storage)
    return { state: merged.state, merged: mode === 'merge', conflictCount: merged.conflictCount, warnings: merged.warnings, fingerprint: committedFingerprint }
  } catch (error) {
    const rollback = options.skipRecovery
      ? rollbackChangedValues(storage, before, writeKeys, true, invalidStartup)
      : rollbackRawValues(storage, before, changed)
    if (options.skipRecovery) {
      const restorePriorRecovery = isJson(priorRecovery)
      try { if (priorRecovery !== null && restorePriorRecovery && storage.getItem(STORAGE_KEYS.backupRecovery) !== priorRecovery) storage.setItem(STORAGE_KEYS.backupRecovery, priorRecovery) }
      catch { throw new Error('紧急覆盖失败，无法还原原恢复点；请保留已下载的原始记录。') }
      throw new Error(rollback.restored && restorePriorRecovery ? '覆盖失败，已恢复原有本地数据。' : '覆盖失败，回滚不完整；请保留已下载的原始记录。', { cause: error })
    }
    let recoveryRestored = true
    // If an older point existed and every managed value is back in place, retain
    // that exact point even when a redundant rollback write reported an error.
    if (rollback.restored && (priorRecovery !== null || !rollback.hadErrors)) {
      try {
        if (priorRecovery === null) storage.removeItem(STORAGE_KEYS.backupRecovery)
        else storage.setItem(STORAGE_KEYS.backupRecovery, priorRecovery)
      } catch { recoveryRestored = false }
    } else {
      try { storage.setItem(STORAGE_KEYS.backupRecovery, pendingRecoveryRaw) } catch { recoveryRestored = false }
    }
    throw new Error(rollback.restored && recoveryRestored && !rollback.hadErrors
      ? '导入失败，已恢复原有本地数据。'
      : '导入失败，且恢复原有本地数据不完整；请使用恢复点并检查浏览器存储。', { cause: error })
  }
}

export function loadBackupRecovery(storage: StorageLike = localStorage): RecoverySnapshot | null {
  const raw = storage.getItem(STORAGE_KEYS.backupRecovery)
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as unknown
    if (!isRecord(value) || (value.version !== 1 && value.version !== 2) || !isTimestamp(value.capturedAt) || !isRecord(value.values)
      || value.previousRecovery !== undefined && typeof value.previousRecovery !== 'string'
      || value.pending !== undefined && typeof value.pending !== 'boolean') return null
    const values = value.values
    if (value.scope !== undefined && (value.version !== 2 || value.scope !== 'sync')) return null
    const allowedKeys = value.scope === 'sync' ? SYNC_RECOVERY_KEYS : value.version === 1 ? V1_STORAGE_KEYS : SNAPSHOT_STORAGE_KEYS
    const keys = Object.keys(values)
    if (!keys.every(key => allowedKeys.includes(key) && (values[key] === null || typeof values[key] === 'string')) || (value.scope === 'sync' ? !keys.length : keys.length !== allowedKeys.length)) return null
    return value as RecoverySnapshot
  } catch { return null }
}

export function hasBackupRecovery(storage: StorageLike = localStorage) { return loadBackupRecovery(storage) !== null }

/** Restoring never replaces the existing recovery point; it is retained for manual remediation. */
export function restoreBackupRecovery(storage: StorageLike = localStorage) {
  const recovery = loadBackupRecovery(storage)
  if (!recovery) throw new Error('没有可用的本地恢复点。')
  if (recovery.scope === 'sync') {
    validateSyncRecoveryValues(recovery.values)
    const keys = Object.keys(recovery.values)
    const before = Object.fromEntries(keys.map(key => [key, storage.getItem(key)])) as Record<string, string | null>
    try { writeRawValues(storage, recovery.values, undefined, keys.filter(key => before[key] !== recovery.values[key])) }
    catch (error) {
      const rollback = rollbackChangedValues(storage, before, keys)
      throw new Error(rollback.restored ? '恢复失败，已回滚到恢复前的本地数据。' : '恢复失败，且回滚不完整；请保留恢复点并检查浏览器存储。', { cause: error })
    }
    finishRecovery(storage, recovery)
    return
  }
  validateRecoveryValues(recovery.values)
  const before = rawValues(storage)
  const restored = { ...before, ...recovery.values }
  const session = JSON.parse(restored[STORAGE_KEYS.activeSession] ?? 'null') as unknown
  if (isActiveSessionSnapshot(session) && session.reviewReason === 'manual') {
    restored[STORAGE_KEYS.manualSession] = restored[STORAGE_KEYS.activeSession]
    restored[STORAGE_KEYS.activeSession] = null
  }
  const changed = new Set<string>()
  try { writeRawValues(storage, restored, key => changed.add(key)) } catch (error) {
    const rollback = rollbackRawValues(storage, before, changed)
    throw new Error(rollback.restored && !rollback.hadErrors ? '恢复失败，已回滚到恢复前的本地数据。' : '恢复失败，且回滚不完整；请保留恢复点并检查浏览器存储。', { cause: error })
  }
  finishRecovery(storage, recovery)
}

function finishRecovery(storage: StorageLike, recovery: RecoverySnapshot) {
  if (recovery.previousRecovery !== undefined) {
    try { storage.setItem(STORAGE_KEYS.backupRecovery, recovery.previousRecovery) } catch (error) {
      throw new Error('恢复数据已写入，但无法恢复较早的本地恢复点；请检查浏览器存储。', { cause: error })
    }
  } else if (recovery.pending) {
    try { storage.setItem(STORAGE_KEYS.backupRecovery, JSON.stringify({ version: recovery.version, ...(recovery.scope ? { scope: recovery.scope } : {}), capturedAt: recovery.capturedAt, values: recovery.values })) } catch (error) {
      throw new Error('恢复数据已写入，但无法更新本地恢复点；请检查浏览器存储。', { cause: error })
    }
  }
}

function loadMetadata(storage: StorageLike): BackupMetadata {
  try {
    const value = JSON.parse(storage.getItem(STORAGE_KEYS.backupMetadata) ?? '{}') as unknown
    if (!isRecord(value) || !Object.keys(value).every(key => key === 'lastExportRequestedAt' || key === 'lastConfirmedBackupAt')) return {}
    return { ...(isTimestamp(value.lastExportRequestedAt) ? { lastExportRequestedAt: value.lastExportRequestedAt } : {}), ...(isTimestamp(value.lastConfirmedBackupAt) ? { lastConfirmedBackupAt: value.lastConfirmedBackupAt } : {}) }
  } catch { return {} }
}

export function getBackupMetadata(storage: StorageLike = localStorage) { return loadMetadata(storage) }
export function markBackupExportRequested(now = new Date(), storage: StorageLike = localStorage) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('导出时间无效。')
  const metadata = { ...loadMetadata(storage), lastExportRequestedAt: now.toISOString() }
  storage.setItem(STORAGE_KEYS.backupMetadata, JSON.stringify(metadata))
  return metadata
}
export function confirmBackupSaved(now = new Date(), storage: StorageLike = localStorage) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('确认时间无效。')
  const previous = loadMetadata(storage)
  const requestedAt = previous.lastExportRequestedAt
  if (!requestedAt || previous.lastConfirmedBackupAt !== undefined && Date.parse(requestedAt) <= Date.parse(previous.lastConfirmedBackupAt) || now.getTime() < Date.parse(requestedAt)) throw new Error('请先发起新的备份下载，再确认文件已保存。')
  const metadata = { ...previous, lastConfirmedBackupAt: now.toISOString() }
  storage.setItem(STORAGE_KEYS.backupMetadata, JSON.stringify(metadata))
  return metadata
}

/** Stage 0 deliberately cannot authorize a migration, even after backup confirmation. */
export function getStorageMigrationGate(metadata: BackupMetadata, unresolvedRecovery: boolean): { allowed: false; reason: string } {
  if (unresolvedRecovery) return { allowed: false, reason: '存在未处理的本地恢复点；Stage 0 不允许迁移。' }
  if (!metadata.lastConfirmedBackupAt) return { allowed: false, reason: '尚未确认外部备份；Stage 0 不允许迁移。' }
  return { allowed: false, reason: 'Stage 0 尚未启用迁移；Stage 3 必须重新导出当前完整数据后再验证。' }
}
