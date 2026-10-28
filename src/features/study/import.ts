import { isStudyType, makeStudyId, parseStudyEntry, studyKey, type StudyEntry, type StudyType } from './library'

export const STUDY_MAX_IMPORT_TEXT = 1_200_000
export const STUDY_MAX_IMPORT_LINES = 300

// A quoted field belongs to one physical line; imports use one entry per line.
function fields(line: string, delimiter: string): string[] | null {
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
    } else if (char === delimiter) {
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
  const delimiters = new Set<string>()
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '"') {
      if (quoted && line[index + 1] === '"') index += 1
      else quoted = !quoted
    } else if (!quoted && ['\t', '|', ','].includes(line[index])) delimiters.add(line[index])
  }
  return delimiters.has('\t') ? '\t' : delimiters.has('|') ? '|' : ','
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
    const linePrefix = content.match(/^([A-Za-z]+):\s*/)
    if (linePrefix) {
      const candidate = linePrefix[1].toLowerCase()
      if (!isStudyType(candidate)) { fail('类型前缀只能是 word:、phrase: 或 sentence:。'); return }
      type = candidate
      content = content.slice(linePrefix[0].length)
    }
    const parts = fields(content, delimiterOf(content))
    if (!parts) { fail('引号未闭合或字段引号格式错误。'); return }
    if (parts.length < 2 || parts.length > 3) { fail('需要英文、中文和可选语境，共 2 或 3 个字段。'); return }
    let en = parts[0]
    const [, zh, context] = parts
    if (en.startsWith(':')) { fail('类型前缀不能为空。'); return }
    const prefix = en.match(/^([A-Za-z]+):\s*/)
    if (prefix) {
      const candidate = prefix[1].toLowerCase()
      if (!isStudyType(candidate)) { fail('类型前缀只能是 word:、phrase: 或 sentence:。'); return }
      type = candidate
      en = en.slice(prefix[0].length).trim()
    }
    const entry = parseStudyEntry({ id: makeStudyId(), type, en, zh, ...(context ? { context } : {}) })
    if (!entry) { fail('英文、中文必填且各不超过 800 字符；语境最多 2000 字符。'); return }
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
    if (Array.from(raw).length > 300) { addError(row, '每行最多 300 个字符。'); continue }
    let en: string
    let zh: string
    if (type === 'word') {
      const match = raw.trim().match(/^(\S+)(?:\s+([\s\S]*))?$/u)
      if (!match) { addError(row, '单词行需要英文单词。'); continue }
      en = match[1]
      zh = (match[2] ?? '').trim()
    } else {
      const separators = Array.from(raw.matchAll(/[|｜]/gu))
      if (separators.length !== 1) { addError(row, '句子行需要且只能包含一个中英文分隔符（| 或 ｜）。'); continue }
      const position = separators[0].index!
      zh = raw.slice(0, position).trim()
      en = raw.slice(position + separators[0][0].length).trim()
      if (!zh || !en) { addError(row, '句子行的中文和英文都不能为空。'); continue }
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
