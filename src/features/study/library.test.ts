import { describe, expect, test } from 'vitest'
import {
  STUDY_MAX_ENTRIES,
  blankSnapshot,
  gradeStudy,
  mergeStudyEntries,
  parseStudyEntry,
  parseStudySnapshot,
  studyKey,
  type StudyEntry,
  type StudySnapshot
} from './library'
import type { Chunk } from '../typing/types'

const word: StudyEntry = { id: 'word-1', type: 'word', en: 'ability', zh: '能力', sourceWordId: 'ability' }
const phrase: StudyEntry = { id: 'phrase-1', type: 'phrase', en: 'take, a break', zh: '休息一下', context: 'Take a break.' }
const sentence: StudyEntry = { id: 'sentence-1', type: 'sentence', en: 'Practice improves your ability.', zh: '练习提高你的能力。', sourceWordId: 'ability' }

function runSnapshot(overrides: Partial<NonNullable<StudySnapshot['run']>> = {}, entries: StudyEntry[] = [word, phrase, sentence]): StudySnapshot {
  return {
    version: 1,
    entries,
    run: {
      entries: entries.map(entry => ({ ...entry })),
      index: 0,
      results: [],
      draft: '',
      assists: [],
      stage: 'test',
      ...overrides
    }
  }
}

describe('study library contracts', () => {
  test('parses the three entry types and rejects malformed or unknown fields', () => {
    expect(parseStudyEntry(word)).toEqual(word)
    expect(parseStudyEntry(phrase)).toEqual(phrase)
    expect(parseStudyEntry(sentence)).toEqual(sentence)
    expect(parseStudyEntry({ ...word, en: ' ability' })).toBeNull()
    expect(parseStudyEntry({ ...word, type: 'note' })).toBeNull()
    expect(parseStudyEntry({ ...word, sourceWordId: 'bad id' })).toBeNull()
    expect(parseStudyEntry({ ...word, extra: true })).toBeNull()
  })

  test('grades words exactly and ignores punctuation for phrases and sentences', () => {
    expect(gradeStudy('ability', ' Ability ', 'word')).toBe(true)
    expect(gradeStudy('ability', 'ability!', 'word')).toBe(true)
    expect(gradeStudy('take, a break', 'take a break', 'phrase')).toBe(true)
    expect(gradeStudy('Practice improves.', 'practice improves', 'sentence')).toBe(true)
  })

  test('merges normalized duplicates, preserves source associations, and reports overflow', () => {
    const existing = [word]
    const incoming: StudyEntry[] = [
      { ...word, id: 'duplicate', en: ' Ability ' },
      { ...word, id: 'different-source', sourceWordId: 'other-word' },
      { ...phrase, id: 'new-phrase' }
    ]
    const merged = mergeStudyEntries(existing, incoming)
    expect(merged.entries.map(entry => entry.id)).toEqual(['word-1', 'different-source', 'new-phrase'])
    expect(merged.added).toBe(2)
    expect(merged.duplicates).toBe(1)

    const full = Array.from({ length: STUDY_MAX_ENTRIES }, (_, index) => ({ ...word, id: `full-${index}`, en: `word-${index}` }))
    const overflow = mergeStudyEntries(full, [{ ...phrase, id: 'overflow' }])
    expect(overflow.entries).toHaveLength(STUDY_MAX_ENTRIES)
    expect(overflow.overflow).toBe(1)
  })

  test('accepts a frozen run after live entries are deleted and enforces result prefix coherence', () => {
    const frozen = runSnapshot({ entries: [word], index: 0 }, [])
    expect(parseStudySnapshot(frozen)).toEqual(frozen)

    const completed = runSnapshot({
      entries: [word], index: 0, stage: 'reading', draft: 'ability', assists: [],
      results: [{ id: word.id, answer: 'ability', correct: true, revealed: false, assists: [] }]
    }, [])
    expect(parseStudySnapshot(completed)).toEqual(completed)

    expect(parseStudySnapshot({ ...frozen, run: { ...frozen.run!, results: [{ id: 'outside', answer: 'ability', correct: true, revealed: false, assists: [] }] } })).toBeNull()
    expect(parseStudySnapshot({ ...frozen, run: { ...frozen.run!, entries: [word, { ...word, id: 'duplicate-frozen' }] } })).toBeNull()
  })

  test('rejects incomplete, empty non-revealed, contradictory reveal, and out-of-order runs', () => {
    const validResult = { id: word.id, answer: 'ability', correct: true, revealed: false, assists: [] }
    const base = runSnapshot({ entries: [word], index: 0, results: [validResult], draft: 'ability' })
    expect(parseStudySnapshot({ ...base, run: { ...base.run!, results: [], stage: 'results' } })).toBeNull()
    expect(parseStudySnapshot({ ...base, run: { ...base.run!, results: [{ ...validResult, answer: '', correct: false }], draft: '' } })).toBeNull()
    expect(parseStudySnapshot({ ...base, run: { ...base.run!, results: [{ ...validResult, correct: true, revealed: true, assists: ['answer'] }], draft: 'ability', assists: ['answer'] } })).toBeNull()
    expect(parseStudySnapshot({ ...base, run: { ...base.run!, results: [{ ...validResult, id: 'other' }] } })).toBeNull()
  })

  test('keeps canonical result metadata and accepts a revealed failed result', () => {
    const snapshot = runSnapshot({
      entries: [word], index: 0, stage: 'reading', draft: 'ability', assists: ['answer'],
      results: [{ id: word.id, answer: 'ability', correct: false, revealed: true, assists: ['answer'] }]
    }, [])
    expect(parseStudySnapshot(snapshot)).toEqual(snapshot)
  })

  test('allows normalized duplicate content in editable entries while frozen runs stay unique', () => {
    const duplicateEntries = [{ ...word }, { ...word, id: 'word-2' }]
    expect(parseStudySnapshot({ version: 1, entries: duplicateEntries })).toEqual({ version: 1, entries: duplicateEntries })
    expect(studyKey(duplicateEntries[0])).toBe(studyKey(duplicateEntries[1]))
    expect(parseStudySnapshot(runSnapshot({ entries: duplicateEntries }))).toBeNull()
    expect(blankSnapshot()).toEqual({ version: 1, entries: [] })
  })

  test('accepts an empty Chinese meaning only for words', () => {
    expect(parseStudyEntry({ ...word, zh: '' })).toEqual({ ...word, zh: '' })
    expect(parseStudyEntry({ ...word, zh: '   ' })).toBeNull()
    expect(parseStudyEntry({ ...phrase, zh: '' })).toBeNull()
    expect(parseStudyEntry({ ...sentence, zh: '' })).toBeNull()
  })

  test('round-trips optional chunks in version-one entries and snapshots', () => {
    const chunks: readonly Chunk[] = [
      { text: 'practice', kind: 'word', pos: 'verb', phonetic: '/ˈpræktɪs/', meaning: '练习' },
      { text: 'every day', kind: 'phrase' },
    ]
    const entry: StudyEntry = { ...word, chunks }
    const snapshot = { version: 1 as const, entries: [entry] }

    expect(parseStudyEntry(entry)).toEqual(entry)
    expect(parseStudySnapshot(snapshot)).toEqual(snapshot)
    expect(parseStudySnapshot(snapshot)?.version).toBe(1)
  })

  test('rejects malformed chunks on entries rather than dropping them', () => {
    expect(parseStudyEntry({ ...word, chunks: [{ text: 'word', kind: 'noun' }] })).toBeNull()
    expect(parseStudyEntry({ ...word, chunks: [{ text: '' , kind: 'word' }] })).toBeNull()
    expect(parseStudyEntry({ ...word, chunks: [{ text: 'word', kind: 'word', unknown: true }] })).toBeNull()
  })

  test('keeps default duplicate skipping and its four merge result fields', () => {
    const incoming = [{ ...word, id: 'new-id', zh: '新释义', chunks: [{ text: 'ability', kind: 'word' as const }] }]
    const merged = mergeStudyEntries([word], incoming)

    expect(Object.keys(merged).sort()).toEqual(['added', 'duplicates', 'entries', 'overflow'])
    expect(merged.entries).toEqual([word])
    expect(merged.duplicates).toBe(1)
    expect(merged.added).toBe(0)
  })

  test('updates an existing duplicate only when explicitly requested, preserving its id', () => {
    const existing: StudyEntry = { ...word, context: 'old context' }
    const incoming: StudyEntry = {
      ...word,
      id: 'incoming-id',
      zh: '更新释义',
      context: 'new context',
      chunks: [{ text: 'ability', kind: 'word' }],
    }
    const merged = mergeStudyEntries([existing], [incoming], { updateExisting: true })

    expect(merged.entries).toEqual([{ ...incoming, id: existing.id }])
    expect(merged.entries[0].id).toBe(existing.id)
    expect(merged.added).toBe(0)
    expect(merged.duplicates).toBe(1)
  })

  test('updates duplicates at capacity without overflowing and does not mutate live or frozen run entries', () => {
    const live = Array.from({ length: STUDY_MAX_ENTRIES }, (_, index) => ({ ...word, id: `live-${index}`, en: `word-${index}` }))
    const frozen = live.map(entry => ({ ...entry }))
    const incoming = { ...live[0], id: 'analysis-id', zh: '新释义', chunks: [{ text: 'word-0', kind: 'word' as const }] }
    const merged = mergeStudyEntries(live, [incoming], { updateExisting: true })

    expect(merged.entries).toHaveLength(STUDY_MAX_ENTRIES)
    expect(merged.overflow).toBe(0)
    expect(merged.entries[0]).toMatchObject({ id: live[0].id, zh: '新释义' })
    expect(live[0]).toEqual({ ...word, id: 'live-0', en: 'word-0' })
    expect(frozen[0]).toEqual({ ...word, id: 'live-0', en: 'word-0' })
  })

  test('preserves a frozen run while live entry metadata is updated in a snapshot copy', () => {
    const live = { ...word }
    const snapshot = runSnapshot({ entries: [{ ...live }] }, [live])
    const updated = { ...live, zh: '更新释义', chunks: [{ text: 'ability', kind: 'word' as const }] }
    const merged = mergeStudyEntries(snapshot.entries, [updated], { updateExisting: true })
    const copiedSnapshot = { ...snapshot, entries: merged.entries }

    expect(copiedSnapshot.entries[0]).toMatchObject({ id: live.id, zh: '更新释义' })
    expect(copiedSnapshot.run?.entries[0]).toEqual(live)
    expect(snapshot.run?.entries[0]).toEqual(live)
  })
})
