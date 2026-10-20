import { beforeEach, describe, expect, test, vi } from 'vitest'
import { parseStudyImport, STUDY_MAX_IMPORT_LINES, STUDY_MAX_IMPORT_TEXT } from './import'

beforeEach(() => {
  vi.stubGlobal('crypto', { randomUUID: vi.fn(() => `id-${Math.random()}`) })
})

describe('study import', () => {
  test('parses quoted CSV commas, escaped quotes, TSV, pipe, and explicit type prefixes', () => {
    const input = [
      'word:ability,能力',
      'phrase:"take, a break","休息一下","他说 ""休息""。"',
      'sentence:\tPractice improves your ability.\t练习提高你的能力。\t课堂语境',
      'phrase:useful phrase|实用短语|对话'
    ].join('\n')
    const result = parseStudyImport(input, 'word')
    expect(result.errors).toEqual([])
    expect(result.entries.map(entry => ({ type: entry.type, en: entry.en, zh: entry.zh, context: entry.context }))).toEqual([
      { type: 'word', en: 'ability', zh: '能力', context: undefined },
      { type: 'phrase', en: 'take, a break', zh: '休息一下', context: '他说 "休息"。'},
      { type: 'sentence', en: 'Practice improves your ability.', zh: '练习提高你的能力。', context: '课堂语境' },
      { type: 'phrase', en: 'useful phrase', zh: '实用短语', context: '对话' }
    ])
  })

  test('reports physical line errors while retaining valid rows and rejects malformed quoting', () => {
    const result = parseStudyImport('ability\t能力\nmissing-only\n"unterminated,中文\nword:ability\t能力', 'word')
    expect(result.entries).toHaveLength(2)
    expect(result.errors).toEqual(expect.arrayContaining([
      expect.stringContaining('第 2 行'),
      expect.stringContaining('第 3 行')
    ]))
  })

  test('enforces non-empty line and character caps without processing later rows', () => {
    const many = Array.from({ length: STUDY_MAX_IMPORT_LINES + 1 }, (_, index) => `word-${index}\t词${index}`).join('\n')
    const limited = parseStudyImport(many, 'word')
    expect(limited.entries).toHaveLength(STUDY_MAX_IMPORT_LINES)
    expect(limited.errors.at(-1)).toContain('最多处理 300 个非空行')

    const oversized = parseStudyImport('x'.repeat(STUDY_MAX_IMPORT_TEXT + 1), 'word')
    expect(oversized.entries).toEqual([])
    expect(oversized.errors[0]).toContain('120 万字符')
  })
})
