import { describe, expect, test } from 'vitest'
import type { Word } from '../words/types'
import { getPracticeHints } from './practiceHints'
import type { SentenceAnalysis } from '../sentences/analysis'

const word: Word = {
  id: 'ability',
  en: 'ability',
  zh: '能力',
  example: 'Practice improves your ability to speak.',
  exampleZh: '练习提高你的能力。',
  level: 'A2',
  category: '学习',
  meanings: [{ text: '能力', partOfSpeech: '名词' }],
  collocations: ['ability to do sth', 'improve your ability']
}

const reviewedSentence: SentenceAnalysis = {
  sentence: word.example,
  reviewed: true,
  spans: [
    { id: 'subject', start: 0, end: 8, text: 'Practice', kind: 'subject' },
    { id: 'predicate', start: 9, end: 17, text: 'improves', kind: 'predicate' },
    { id: 'object', start: 18, end: 30, text: 'your ability', kind: 'object' },
    { id: 'complement', start: 31, end: 40, text: 'to speak.', kind: 'complement' }
  ],
  targets: [{ wordId: word.id, start: 23, end: 30, roleId: 'object' }],
  review: { reviewedBy: 'lexora-reviewer', reviewedAt: '2026-10-11T09:00:00.000Z' }
}

const inflectedWord: Word = {
  ...word, id: 'improve', en: 'improve', zh: '提高', meanings: [{ text: '提高', partOfSpeech: '动词' }]
}
const inflectedReviewedSentence: SentenceAnalysis = {
  sentence: word.example,
  reviewed: true,
  spans: [{ id: 'predicate', start: 9, end: 17, text: 'improves', kind: 'predicate' }],
  targets: [{ wordId: inflectedWord.id, start: 9, end: 17, roleId: 'predicate' }],
  review: { reviewedBy: 'lexora-reviewer', reviewedAt: '2026-10-11T09:00:00.000Z' }
}

function hintMap(hints: ReturnType<typeof getPracticeHints>) {
  return new Map(hints.map(hint => [hint.level, hint]))
}

describe('getPracticeHints', () => {
  test('returns six ordered levels and records real word data without leaking the answer early', () => {
    const hints = getPracticeHints(word)
    expect(hints).toHaveLength(6)
    expect(hints.map(hint => [hint.level, hint.assist])).toEqual([
      [1, 'length'], [2, 'first-letter'], [3, 'part-of-speech'],
      [4, 'context'], [5, 'sentence-role'], [6, 'answer']
    ])

    const byLevel = hintMap(hints)
    expect(byLevel.get(1)?.available).toBe(true)
    expect(byLevel.get(2)?.available).toBe(true)
    expect(byLevel.get(3)).toMatchObject({ available: true, content: '名词' })
    expect(byLevel.get(4)?.available).toBe(true)
    expect(String(byLevel.get(4)?.content).toLowerCase()).not.toContain(word.en)
    expect(byLevel.get(5)?.available).toBe(false)
    expect(byLevel.get(5)?.unavailableReason).toBeTruthy()
    expect(byLevel.get(6)).toMatchObject({ available: true, content: word.en })
  })

  test('enables sentence-role only for a reviewed analysis with an explicit target binding', () => {
    const byLevel = hintMap(getPracticeHints(word, reviewedSentence))
    expect(byLevel.get(5)?.available).toBe(true)
    expect(String(byLevel.get(5)?.content)).toContain('宾语')
    expect(String(byLevel.get(5)?.content).toLowerCase()).not.toContain(word.en)

    const unreviewed = { ...reviewedSentence, reviewed: false }
    expect(hintMap(getPracticeHints(word, unreviewed)).get(5)?.available).toBe(false)
    expect(hintMap(getPracticeHints(word, { ...reviewedSentence, targets: [] })).get(5)?.available).toBe(false)
    expect(hintMap(getPracticeHints({ ...word, id: 'other-word' }, reviewedSentence)).get(5)?.available).toBe(false)
  })

test('uses an explicit word id and source occurrence for inflected or case-shifted sentence targets', () => {
  const hint = hintMap(getPracticeHints(inflectedWord, inflectedReviewedSentence)).get(5)
  expect(hint?.available).toBe(true)
  expect(hint?.content).toContain('谓语')
})

  test('marks missing part of speech and context data unavailable instead of inventing or exposing content', () => {
    const sparse: Word = { ...word, meanings: undefined, collocations: undefined, example: '', exampleZh: '' }
    const byLevel = hintMap(getPracticeHints(sparse))

    expect(byLevel.get(3)?.available).toBe(false)
    expect(byLevel.get(3)?.unavailableReason).toBeTruthy()
    expect(byLevel.get(4)?.available).toBe(false)
    expect(byLevel.get(4)?.unavailableReason).toBeTruthy()
    expect(byLevel.get(5)?.available).toBe(false)
  })
})
