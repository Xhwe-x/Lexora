import { describe, expect, test } from 'vitest'
import { parseQuickStudyImport } from './import'

describe('quick study import contracts', () => {
  test('accepts 500 non-empty word rows and ignores blank physical lines', () => {
    const input = Array.from({ length: 500 }, (_, index) => `word-${index}\t词${index}`).join('\n')
    const result = parseQuickStudyImport(`${input}\n\n` , 'word')

    expect(result.errors).toEqual([])
    expect(result.entries).toHaveLength(500)
    expect(result.rows).toHaveLength(500)
    expect(result.rows[0]).toMatchObject({ line: 1, raw: 'word-0\t词0', entry: result.entries[0] })
    expect(result.rows.at(-1)).toMatchObject({ line: 500, raw: 'word-499\t词499' })
  })

  test('reports the 501st non-empty row without silently truncating it', () => {
    const input = Array.from({ length: 501 }, (_, index) => `word-${index}\t词${index}`).join('\n')
    const result = parseQuickStudyImport(input, 'word')
    const overflow = result.rows.at(-1)

    expect(result.entries).toHaveLength(500)
    expect(result.errors.length).toBeGreaterThan(0)
    expect(overflow).toMatchObject({ line: 501, raw: 'word-500\t词500' })
    expect(overflow?.error).toBeTruthy()
  })

  test('splits a word at the first Unicode whitespace and accepts fullwidth spaces', () => {
    const result = parseQuickStudyImport('  hello\u3000你好 world ignored', 'word')

    expect(result.entries).toHaveLength(1)
    expect(result.entries[0]).toMatchObject({ type: 'word', en: 'hello', zh: '你好 world ignored' })
    expect(result.rows[0]).toMatchObject({ line: 1, raw: '  hello\u3000你好 world ignored' })
  })

  test('allows an English-only word with an empty Chinese meaning', () => {
    const result = parseQuickStudyImport('hello', 'word')

    expect(result.errors).toEqual([])
    expect(result.entries[0]).toMatchObject({ type: 'word', en: 'hello', zh: '' })
  })

  test('deduplicates entries within the batch using normalized study keys', () => {
    const result = parseQuickStudyImport('Apple 苹果\napple 苹果\nbanana 香蕉', 'word')

    expect(result.entries).toHaveLength(2)
    expect(result.duplicates).toBe(1)
    expect(result.rows[1]).toMatchObject({ line: 2, duplicate: true, raw: 'apple 苹果' })
    expect(result.rows[1].entry).toBeUndefined()
  })

  test('parses Chinese-English sentences with ASCII or fullwidth separators', () => {
    const result = parseQuickStudyImport('你好|Hello there\n再见｜Goodbye', 'sentence')

    expect(result.errors).toEqual([])
    expect(result.entries.map(({ type, en, zh }) => ({ type, en, zh }))).toEqual([
      { type: 'sentence', en: 'Hello there', zh: '你好' },
      { type: 'sentence', en: 'Goodbye', zh: '再见' },
    ])
  })

  test('rejects sentence rows with missing fields or more than one separator', () => {
    const result = parseQuickStudyImport('你好|\n|Hello\n你好|Hello|extra', 'sentence')

    expect(result.entries).toEqual([])
    expect(result.rows).toHaveLength(3)
    expect(result.rows.every(row => row.error)).toBe(true)
    expect(result.rows.map(row => row.raw)).toEqual(['你好|', '|Hello', '你好|Hello|extra'])
    expect(result.errors).toHaveLength(3)
  })

  test('reports a physical row over 300 characters and retains its raw text', () => {
    const raw = `${'a'.repeat(301)} 词`
    const result = parseQuickStudyImport(raw, 'word')

    expect(result.entries).toEqual([])
    expect(result.rows).toEqual([expect.objectContaining({ line: 1, raw, error: expect.any(String) })])
    expect(result.errors[0]).toContain('300')
  })
})

test('word quick import treats a tab as a column delimiter rather than whitespace between words', () => {
  const parsed = parseQuickStudyImport('take notes\t记笔记', 'word')
  expect(parsed.errors).toEqual([])
  expect(parsed.entries[0]).toMatchObject({ en: 'take notes', zh: '记笔记' })
})
