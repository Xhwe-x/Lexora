import { STORAGE_KEYS } from '../../lib/storageKeys'
import { STUDY_MAX_ENTRIES, blankSnapshot, parseStudySnapshot, type StudySnapshot } from './library'

export type StudyStorage = Pick<Storage, 'getItem' | 'setItem'>
export type StudyLoad = { snapshot: StudySnapshot; issue?: string; errorCode?: 'invalid' | 'unavailable'; writeBlocked: boolean }

export function loadStudy(storage?: StudyStorage): StudyLoad {
  let raw: string | null
  try { raw = (storage ?? globalThis.localStorage).getItem(STORAGE_KEYS.studyLibrary) }
  catch { return { snapshot: blankSnapshot(), errorCode: 'unavailable', issue: '无法读取浏览器中的学习列表，已暂停写入。请保留当前页面内容并检查浏览器存储。', writeBlocked: true } }
  if (raw === null) return { snapshot: blankSnapshot(), writeBlocked: false }
  let value: unknown
  try { value = JSON.parse(raw) }
  catch { return { snapshot: blankSnapshot(), errorCode: 'invalid', issue: '学习列表的 JSON 无法读取；原始记录已保留，已暂停写入。', writeBlocked: true } }
  const snapshot = parseStudySnapshot(value)
  return snapshot ? { snapshot, writeBlocked: false } : { snapshot: blankSnapshot(), errorCode: 'invalid', issue: '学习列表的格式无效；原始记录已保留，已暂停写入。', writeBlocked: true }
}

export type StudySaveResult =
  | { ok: true }
  | { ok: false; code: 'quota' | 'limit' | 'conflict' | 'invalid' | 'unavailable'; message: string }

export function saveStudy(snapshot: StudySnapshot, storage?: StudyStorage, expected?: StudySnapshot): StudySaveResult {
  if (snapshot?.entries?.length > STUDY_MAX_ENTRIES || (snapshot?.run?.entries?.length ?? 0) > STUDY_MAX_ENTRIES) {
    return { ok: false, code: 'limit', message: `学习列表最多保存 ${STUDY_MAX_ENTRIES} 条，请减少条目。` }
  }
  const valid = parseStudySnapshot(snapshot)
  if (!valid) return { ok: false, code: 'invalid', message: '学习列表格式无效，未保存。' }
  const loaded = loadStudy(storage)
  if (loaded.writeBlocked) return { ok: false, code: loaded.errorCode ?? 'unavailable', message: loaded.issue ?? '学习列表无法读取。' }
  if (expected !== undefined) {
    const previous = parseStudySnapshot(expected)
    if (!previous) return { ok: false, code: 'invalid', message: '原学习列表格式无效，未保存。' }
    if (JSON.stringify(previous) !== JSON.stringify(loaded.snapshot)) {
      return { ok: false, code: 'conflict', message: '学习列表已在其他页面改变。请重新打开列表再尝试。' }
    }
  }
  try {
    ;(storage ?? globalThis.localStorage).setItem(STORAGE_KEYS.studyLibrary, JSON.stringify(valid))
    return { ok: true }
  } catch (error) {
    if (error instanceof Error && (/^(QuotaExceededError|NS_ERROR_DOM_QUOTA_REACHED)$/.test(error.name) || /quota/i.test(error.message))) {
      return { ok: false, code: 'quota', message: '浏览器存储配额已满，请先导出备份，再释放空间。' }
    }
    return { ok: false, code: 'unavailable', message: '无法写入浏览器存储，请检查存储权限。' }
  }
}
