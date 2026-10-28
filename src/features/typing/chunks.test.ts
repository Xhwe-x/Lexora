import { describe, expect, test } from 'vitest'
import { parseChunks } from './chunks'

const validChunk = {
  text: 'practice',
  kind: 'word' as const,
  pos: 'verb',
  phonetic: '/ˈpræktɪs/',
  meaning: '练习',
}

describe('chunk parsing contracts', () => {
  test('parses valid chunks and returns a defensive clone', () => {
    const input = [validChunk, { text: 'every day', kind: 'phrase' as const }]
    const parsed = parseChunks(input)

    expect(parsed).toEqual(input)
    expect(parsed).not.toBe(input)
    expect(parsed?.[0]).not.toBe(input[0])
    input[0].text = 'changed'
    expect(parsed?.[0].text).toBe('practice')
  })

  test('requires a non-empty array with between one and fifty chunks', () => {
    expect(parseChunks([])).toBeNull()
    expect(parseChunks(Array.from({ length: 51 }, () => validChunk))).toBeNull()
    expect(parseChunks({ chunks: [validChunk] })).toBeNull()
  })

  test('requires text and a word or phrase kind', () => {
    expect(parseChunks([{ kind: 'word' }])).toBeNull()
    expect(parseChunks([{ text: '', kind: 'word' }])).toBeNull()
    expect(parseChunks([{ text: 'word', kind: 'noun' }])).toBeNull()
    expect(parseChunks([{ text: 'a'.repeat(201), kind: 'word' }])).toBeNull()
  })

  test('limits optional metadata to strings of at most one hundred characters', () => {
    expect(parseChunks([{ ...validChunk, meaning: 3 }])).toBeNull()
    expect(parseChunks([{ ...validChunk, pos: 'p'.repeat(101) }])).toBeNull()
    expect(parseChunks([{ ...validChunk, phonetic: null }])).toBeNull()
  })

  test('rejects unknown keys instead of silently accepting unsupported metadata', () => {
    expect(parseChunks([{ ...validChunk, lemma: 'practice' }])).toBeNull()
  })
})
