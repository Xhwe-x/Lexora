import { describe, expect, test } from 'vitest'
import { sentenceLessons } from './data'
import { getReviewedAnalysis, type SentenceAnalysis } from './analysis'
import { getExampleAnalysis } from './exampleAnalysis'
import { getSentenceAnalysis } from '../../components/typing/sentenceAnalysis'

const reviewedAnalysis: SentenceAnalysis = {
  sentence: 'I study English every day.',
  reviewed: true,
  spans: [
    { id: 'subject', start: 0, end: 1, text: 'I', kind: 'subject', meaning: '我' },
    { id: 'predicate', start: 2, end: 7, text: 'study', kind: 'predicate', meaning: '学习' },
    { id: 'object', start: 8, end: 15, text: 'English', kind: 'object', meaning: '英语' },
    { id: 'adverbial', start: 16, end: 25, text: 'every day', kind: 'adverbial', meaning: '每天' }
  ],
  targets: [{ wordId: 'study', start: 2, end: 7, roleId: 'predicate' }],
  review: { reviewedBy: 'lexora-reviewer', reviewedAt: '2026-10-11T09:00:00.000Z' }
}

describe('getReviewedAnalysis', () => {
  test('returns a reviewed analysis only when its sentence, spans, and target binding are valid', () => {
    expect(getReviewedAnalysis(reviewedAnalysis, reviewedAnalysis.sentence)).toEqual(reviewedAnalysis)
  })

  test('keeps every example and sentence lesson as a draft without exposing grammar roles', () => {
    const exampleSentences = [
      'Practice improves your ability to speak.',
      'I accept your suggestion.',
      'Small steps help you achieve big goals.',
      'She gave me useful advice.',
      'Do not be afraid to make mistakes.',
      'I agree with your idea.'
    ]
    const drafts = [
      ...exampleSentences.map(sentence => getExampleAnalysis(sentence)),
      ...sentenceLessons.map(lesson => getSentenceAnalysis(lesson.en))
    ]

    expect(drafts).toHaveLength(exampleSentences.length + sentenceLessons.length)
    for (const raw of drafts) {
      if (!raw) throw new Error('expected every shipped sentence to have analysis')
      expect(raw.reviewed).toBe(false)
      expect(raw.spans.length).toBeGreaterThan(0)
      expect(raw.spans.every(span => raw.sentence.slice(span.start, span.end) === span.text)).toBe(true)
      expect(getReviewedAnalysis(raw, raw.sentence)).toBeUndefined()
    }
  })

  test('rejects sentence mismatch, missing review metadata, invalid spans, and unbound or misplaced targets', () => {
    expect(getReviewedAnalysis(reviewedAnalysis, 'I study English every week.')).toBeUndefined()
    expect(getReviewedAnalysis({ ...reviewedAnalysis, review: undefined }, reviewedAnalysis.sentence)).toBeUndefined()
    expect(getReviewedAnalysis({ ...reviewedAnalysis, review: { reviewedBy: '', reviewedAt: '2026-10-11T09:00:00.000Z' } }, reviewedAnalysis.sentence)).toBeUndefined()
    expect(getReviewedAnalysis({ ...reviewedAnalysis, review: { reviewedBy: 'reviewer', reviewedAt: 'not-a-date' } }, reviewedAnalysis.sentence)).toBeUndefined()
    expect(getReviewedAnalysis({ ...reviewedAnalysis, spans: [{ ...reviewedAnalysis.spans[0], end: 2 }] }, reviewedAnalysis.sentence)).toBeUndefined()
    expect(getReviewedAnalysis({ ...reviewedAnalysis, spans: [{ ...reviewedAnalysis.spans[0], text: 'wrong' }, ...reviewedAnalysis.spans.slice(1)] }, reviewedAnalysis.sentence)).toBeUndefined()
    expect(getReviewedAnalysis({ ...reviewedAnalysis, targets: [{ wordId: 'study', start: 2, end: 7, roleId: 'missing' }] }, reviewedAnalysis.sentence)).toBeUndefined()
    expect(getReviewedAnalysis({ ...reviewedAnalysis, targets: [{ wordId: 'study', start: 1, end: 7, roleId: 'predicate' }] }, reviewedAnalysis.sentence)).toBeUndefined()
  })
})
