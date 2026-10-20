import { STORAGE_KEYS } from '../../lib/storageKeys'
import { blankSnapshot, parseStudySnapshot, type StudySnapshot } from './library'

export type StudyStorage = Pick<Storage, 'getItem' | 'setItem'>
export type StudyLoad = { snapshot: StudySnapshot; issue?: string; writeBlocked: boolean }

export function loadStudy(storage?: StudyStorage): StudyLoad {
  let raw: string | null
  try { raw = (storage ?? globalThis.localStorage).getItem(STORAGE_KEYS.studyLibrary) }
  catch { return { snapshot: blankSnapshot(), issue: '无法读取浏览器中的学习列表，已暂停写入。请保留当前页面内容并检查浏览器存储。', writeBlocked: true } }
  if (raw === null) return { snapshot: blankSnapshot(), writeBlocked: false }
  let value: unknown
  try { value = JSON.parse(raw) }
  catch { return { snapshot: blankSnapshot(), issue: '学习列表的 JSON 无法读取；原始记录已保留，已暂停写入。', writeBlocked: true } }
  const snapshot = parseStudySnapshot(value)
  return snapshot ? { snapshot, writeBlocked: false } : { snapshot: blankSnapshot(), issue: '学习列表的格式无效；原始记录已保留，已暂停写入。', writeBlocked: true }
}

export function saveStudy(snapshot: StudySnapshot, storage?: StudyStorage, expected?: StudySnapshot) {
  const valid = parseStudySnapshot(snapshot)
  const loaded = loadStudy(storage)
  if (!valid || loaded.writeBlocked) return false
  if (expected !== undefined) {
    const previous = parseStudySnapshot(expected)
    if (!previous || JSON.stringify(previous) !== JSON.stringify(loaded.snapshot)) return false
  }
  try { (storage ?? globalThis.localStorage).setItem(STORAGE_KEYS.studyLibrary, JSON.stringify(valid)); return true }
  catch { return false }
}
