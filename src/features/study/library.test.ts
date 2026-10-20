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
})
