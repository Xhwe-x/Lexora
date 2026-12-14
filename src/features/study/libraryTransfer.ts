import {
  STUDY_MAX_ENTRIES,
  mergeStudyEntries,
  parseStudySnapshot,
  studyKey,
  type StudyEntry,
  type StudySnapshot,
} from './library'

// Keep standalone files close to browser storage budgets; full backups use a separate limit.
export const STUDY_LIBRARY_MAX_BYTES = 4 * 1024 * 1024
export const STUDY_LIBRARY_SIZE_LABEL = `${STUDY_LIBRARY_MAX_BYTES / 1024 / 1024} MiB`

export type StudyLibraryFile = { version: 1; entries: StudyEntry[] }
export type StudyLibraryImportPreview = {
  snapshot: StudySnapshot
  added: number
  duplicates: number
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function importError(message: string): never {
  throw new Error(message)
}

function safeIncomingId(originalId: string, usedIds: Set<string>) {
  if (!usedIds.has(originalId)) {
    usedIds.add(originalId)
    return originalId
  }
  let suffix = 1
  let candidate = `study-import-${suffix}`
  while (usedIds.has(candidate)) candidate = `study-import-${++suffix}`
  usedIds.add(candidate)
  return candidate
}

function validSnapshot(snapshot: StudySnapshot, message: string) {
  const parsed = parseStudySnapshot(snapshot)
  return parsed ?? importError(message)
}

function validLibraryFile(file: StudyLibraryFile, message: string) {
  if (!record(file) || file.version !== 1 || !Object.keys(file).every(key => key === 'version' || key === 'entries')) {
    return importError(message)
  }
  return validSnapshot(file, message)
}

/** Exports only durable library entries; an in-progress run is intentionally omitted. */
export function exportStudyLibrary(snapshot: StudySnapshot): StudyLibraryFile {
  const parsed = validSnapshot(snapshot, '学习列表格式无效，无法导出备份。')
  return { version: 1, entries: parsed.entries }
}

/** Parses the deliberately narrow, entry-only backup format. */
export function parseStudyLibrary(text: string): StudyLibraryFile {
  if (typeof text !== 'string') importError('学习库备份必须是文本。')
  if (new TextEncoder().encode(text).byteLength > STUDY_LIBRARY_MAX_BYTES) {
    importError(`词单超过 ${STUDY_LIBRARY_SIZE_LABEL} 上限。`)
  }

  let value: unknown
  try { value = JSON.parse(text) }
  catch { return importError('学习库备份不是有效的 JSON。') }
  if (!record(value) || value.version !== 1 || !Object.keys(value).every(key => key === 'version' || key === 'entries')) {
    importError('学习库备份格式无效：只支持 version 和 entries，且不能包含练习记录。')
  }
  const parsed = parseStudySnapshot(value)
  if (!parsed) importError(`学习库备份中的条目无效、ID 重复，或超过 ${STUDY_MAX_ENTRIES} 条。`)
  return { version: 1, entries: parsed.entries }
}

/**
 * Builds an all-or-nothing import preview. Existing entries and any frozen run
 * are retained; incoming entries are deduplicated by studyKey.
 */
export function previewStudyLibraryImport(current: StudySnapshot, file: StudyLibraryFile): StudyLibraryImportPreview {
  const local = validSnapshot(current, '当前学习列表格式无效，无法导入备份。')
  const incoming = validLibraryFile(file, '学习库备份格式无效，无法导入。')
  const existingEntries = local.entries
  const usedIds = new Set(existingEntries.map(entry => entry.id))

  // Plan word IDs first so phrase/sentence sourceWordId values keep pointing to
  // either the retained local word or the safely remapped imported word.
  const wordIdMap = new Map<string, string>()
  const retainedWords = new Map<string, string>()
  for (const entry of existingEntries) {
    if (entry.type === 'word') retainedWords.set(studyKey(entry), entry.id)
  }
  for (const entry of incoming.entries) {
    if (entry.type !== 'word') continue
    const key = studyKey(entry)
    const retainedId = retainedWords.get(key)
    if (retainedId !== undefined) {
      wordIdMap.set(entry.id, retainedId)
      continue
    }
    const id = safeIncomingId(entry.id, usedIds)
    wordIdMap.set(entry.id, id)
    retainedWords.set(key, id)
  }

  const candidates = incoming.entries.map(entry => {
    const sourceWordId = entry.sourceWordId === undefined ? undefined : wordIdMap.get(entry.sourceWordId) ?? entry.sourceWordId
    const id = entry.type === 'word' ? wordIdMap.get(entry.id)! : safeIncomingId(entry.id, usedIds)
    return {
      ...entry,
      id,
      ...(sourceWordId === undefined ? {} : { sourceWordId }),
    }
  })

  const merged = mergeStudyEntries(existingEntries, candidates)
  if (merged.overflow > 0) {
    importError(`导入后将超过 ${STUDY_MAX_ENTRIES} 条学习内容，未应用此次导入。`)
  }
  const snapshot = parseStudySnapshot({ version: 1, entries: merged.entries, ...(local.run ? { run: local.run } : {}) })
  if (!snapshot) importError('学习库中的词条关联或 ID 冲突，未应用此次导入。')
  return {
    snapshot,
    added: merged.added,
    duplicates: merged.duplicates,
  }
}
