import { describe, expect, test } from 'vitest'
import { exportStudyLibrary, parseStudyLibrary, previewStudyLibraryImport } from './libraryTransfer'
import type { StudyEntry, StudySnapshot } from './library'

const word: StudyEntry = { id: 'word-1', type: 'word', en: 'ability', zh: '能力', chunks: [{ text: 'ability', kind: 'word', meaning: '能力' }] }
const sentence: StudyEntry = { id: 'sentence-1', type: 'sentence', en: 'Use ability.', zh: '使用能力。', sourceWordId: 'word-1' }
const snapshot = (entries: StudyEntry[]): StudySnapshot => ({ version: 1, entries })

describe('study library transfer', () => {
  test('round-trips entries and chunks without exporting a current run', () => {
    const original: StudySnapshot = { ...snapshot([word, sentence]), run: { entries: [word], index: 0, results: [], draft: '', assists: [], stage: 'test' } }
    const file = exportStudyLibrary(original)
    expect(Object.keys(file)).toEqual(['version', 'entries'])
    expect(parseStudyLibrary(JSON.stringify(file))).toEqual(snapshot([word, sentence]))
    expect(previewStudyLibraryImport(snapshot([]), file).snapshot.entries).toEqual([word, sentence])
  })

  test('rejects invalid JSON, versions, unknown fields, malformed chunks and more than 500 entries', () => {
    expect(() => parseStudyLibrary('{broken')).toThrow(/JSON/)
    for (const file of [{ version: 2, entries: [] }, { version: 1, entries: [], run: {} }, { version: 1, entries: [{ ...word, chunks: [{ text: '', kind: 'word' }] }] }, { version: 1, entries: Array.from({ length: 501 }, (_, i) => ({ ...word, id: `id-${i}` })) }]) {
      expect(() => parseStudyLibrary(JSON.stringify(file))).toThrow()
    }
  })

  test('previews duplicate merge and preserves the existing snapshot and frozen run', () => {
    const current: StudySnapshot = { ...snapshot([word]), run: { entries: [word], index: 0, results: [], draft: '', assists: [], stage: 'test' } }
    const result = previewStudyLibraryImport(current, snapshot([{ ...word, id: 'foreign' }, sentence]))
    expect(result).toMatchObject({ added: 1, duplicates: 1 })
    expect(result.snapshot.entries[1].sourceWordId).toBe('word-1')
    expect(result.snapshot.run).toEqual(current.run)
    expect(current.entries).toEqual([word])
  })

  test('remaps colliding IDs and related phrase source without altering local entries', () => {
    const local = snapshot([{ id: 'word-1', type: 'word', en: 'different', zh: '不同' }])
    const result = previewStudyLibraryImport(local, snapshot([word, sentence]))
    const imported = result.snapshot.entries.find(entry => entry.en === 'ability')!
    expect(imported.id).not.toBe('word-1')
    expect(result.snapshot.entries.find(entry => entry.type === 'sentence')?.sourceWordId).toBe(imported.id)
    expect(local.entries[0].id).toBe('word-1')
  })

  test('rejects a merge that would exceed capacity without changing the current library', () => {
    const local = snapshot(Array.from({ length: 500 }, (_, i) => ({ id: `id-${i}`, type: 'word', en: `word-${i}`, zh: '词' })))
    expect(() => previewStudyLibraryImport(local, snapshot([word]))).toThrow(/超过 500/)
    expect(local.entries).toHaveLength(500)
  })
})
