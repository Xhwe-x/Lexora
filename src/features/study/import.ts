import { CHUNK_MAX_TEXT } from '../typing/chunks'
import { makeStudyId, parseStudyEntry, studyKey, type StudyEntry, type StudyType } from './library'

export const STUDY_MAX_IMPORT_TEXT = 1_200_000
export const STUDY_MAX_IMPORT_LINES = 300

/** Preview and storage use the same normalized order. Ambiguous rows default to English first. */
function languageColumns(first: string, second: string) {
  const han = /\p{Script=Han}/u
  return han.test(first) && !han.test(second) ? [second, first] : [first, second]
}

// A quoted field belongs to one physical line; imports use one entry per line.
function fields(line: string, delimiter: string, limit = Number.POSITIVE_INFINITY): string[] | null {
  const values: string[] = []
  let value = ''
  let quoted = false
  let closed = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') { value += '"'; index += 1 }
      else if (char === '"') { quoted = false; closed = true }
      else value += char
    } else if (char === delimiter && values.length < limit - 1) {
      values.push(value.trim()); value = ''; closed = false
    } else if (char === '"') {
      if (closed || value.trim()) return null
      value = ''; quoted = true
    } else {
      if (closed && char.trim()) return null
      value += char
    }
  }
  if (quoted) return null
  values.push(value.trim())
  return values
}
function delimiterOf(line: string) {
  let quoted = false
  const delimiters = new Map<string, number>()
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '"') {
      if (quoted && line[index + 1] === '"') index += 1
      else quoted = !quoted
    } else if (!quoted && ['\t', '|', '｜', ','].includes(line[index]) && !delimiters.has(line[index])) {
      delimiters.set(line[index], index)
    }
  }
  if (delimiters.has('\t')) return '\t'
  if (delimiters.has('|')) return '|'
  // Legacy full-width separators split only the first column; preserve the
  // same punctuation inside a meaning or after the comma in a CSV row.
  const wide = delimiters.get('｜')
  return wide !== undefined && wide < (delimiters.get(',') ?? Infinity) ? '｜' : ','
}
export function parseStudyImport(input: string, defaultType: StudyType) {
  const entries: StudyEntry[] = []
  const errors: string[] = []
  if (input.length > STUDY_MAX_IMPORT_TEXT) return { entries, errors: ['第 1 行：批量文本最多 120 万字符，请分批导入。'] }
  let processed = 0
  input.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return
    processed += 1
    if (processed > STUDY_MAX_IMPORT_LINES) {
      if (processed === STUDY_MAX_IMPORT_LINES + 1) errors.push(`第 ${index + 1} 行：单次最多处理 300 个非空行，后续内容未处理，请分批导入。`)
      return
    }
    const fail = (message: string) => errors.push(`第 ${index + 1} 行：${message}`)
    let type = defaultType
    let content = line.trim()
    const linePrefix = content.match(/^(word|phrase|sentence):\s*/i)
    if (linePrefix) {
      type = linePrefix[1].toLowerCase() as StudyType
      content = content.slice(linePrefix[0].length)
    }
    const separator = delimiterOf(content)
    const parts = fields(content, separator, separator === '｜' ? 2 : undefined)
    if (!parts) { fail('引号未闭合或字段引号格式错误。'); return }
    if ((parts.length < 2 && type !== 'word') || parts.length > 3) { fail('需要英文、中文和可选语境；单词可仅填写英文。'); return }
    const [en, zh] = parts.length === 1 ? [parts[0], ''] : languageColumns(parts[0], parts[1])
    const context = parts[2]
    const entry = parseStudyEntry({ id: makeStudyId(), type, en, zh, ...(context ? { context } : {}) })
    if (!entry) { fail('英文必填，短语和句子需填写中文；英文和中文最多各 800 字符，语境最多 2000 字符。'); return }
    entries.push(entry)
  })
  return { entries, errors }
}

export type QuickStudyImportRow = {
  line: number
  raw: string
  entry?: StudyEntry
  error?: string
  duplicate?: boolean
}

export function parseQuickStudyImport(input: string, type: 'word' | 'sentence') {
  const entries: StudyEntry[] = []
  const rows: QuickStudyImportRow[] = []
  const errors: string[] = []
  if (input.length > STUDY_MAX_IMPORT_TEXT) {
    return { entries, rows, duplicates: 0, errors: ['第 1 行：批量文本最多 120 万字符，请分批导入。'] }
  }
  const keys = new Set<string>()
  let nonEmpty = 0
  const addError = (row: QuickStudyImportRow, message: string) => {
    row.error = message
    errors.push(`第 ${row.line} 行：${message}`)
  }
  for (const [index, raw] of input.split(/\r?\n/).entries()) {
    if (!raw.trim()) continue
    nonEmpty += 1
    const row: QuickStudyImportRow = { line: index + 1, raw }
    rows.push(row)
    if (nonEmpty > 500) {
      addError(row, '单次最多导入 500 个非空行，后续内容未处理。')
      break
    }
    if (raw.length > CHUNK_MAX_TEXT) { addError(row, `每行最多 ${CHUNK_MAX_TEXT} 个字符。`); continue }
    let en: string
    let zh: string
    if (type === 'word' && !/[|｜\t]/u.test(raw)) {
      const match = raw.trim().match(/^(\S+)(?:\s+([\s\S]*))?$/u)
      if (!match) { addError(row, '单词行需要英文单词。'); continue }
      ;[en, zh] = languageColumns(match[1], (match[2] ?? '').trim())
    } else {
      const separators = Array.from(raw.matchAll(/[|｜\t]/gu))
      if (separators.length !== 1) { addError(row, '请使用一个竖线 | 或 TAB 分隔英文和中文。'); continue }
      const position = separators[0].index!
      ;[en, zh] = languageColumns(raw.slice(0, position).trim(), raw.slice(position + 1).trim())
      if (!en || (!zh && type === 'sentence')) { addError(row, '请填写英文；句子还需填写中文。'); continue }
    }
    const entry = parseStudyEntry({ id: makeStudyId(), type, en, zh })
    if (!entry) { addError(row, '内容格式无效或超过长度限制。'); continue }
    const key = studyKey(entry)
    if (keys.has(key)) { row.duplicate = true; continue }
    keys.add(key)
    row.entry = entry
    entries.push(entry)
  }
  return { entries, rows, duplicates: rows.filter(row => row.duplicate).length, errors }
}
