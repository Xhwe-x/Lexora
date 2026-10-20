import { expect, test } from 'vitest'
import { sentenceLessons } from '../../features/sentences/data'
import { getSentenceAnalysis } from './sentenceAnalysis'

test('all six shipped sentence lessons have explicit source-matched static analysis', () => {
  expect(sentenceLessons).toHaveLength(6)
  for (const lesson of sentenceLessons) {
    const analysis = getSentenceAnalysis(lesson.en)
    expect(analysis?.spans.length).toBeGreaterThan(0)
    expect(analysis?.reviewed).toBe(false)
    expect(analysis?.spans.every(part => part.text.trim() && part.kind && part.meaning?.trim() && lesson.en.slice(part.start, part.end) === part.text)).toBe(true)
  }
  expect(getSentenceAnalysis('I study English every week.')).toBeUndefined()
  expect(getSentenceAnalysis('__proto__')).toBeUndefined()
})

test('sentence analysis keeps human-authored grammar labels and does not infer unknown text', () => {
  expect(getSentenceAnalysis('I study English every day.')).toEqual(
    { sentence: 'I study English every day.', reviewed: false, spans: [
      { id: 'subject', start: 0, end: 1, text: 'I', kind: 'subject', meaning: '我' },
      { id: 'predicate', start: 2, end: 7, text: 'study', kind: 'predicate', meaning: '学习' },
      { id: 'object', start: 8, end: 15, text: 'English', kind: 'object', meaning: '英语' },
      { id: 'adverbial', start: 16, end: 25, text: 'every day', kind: 'adverbial', meaning: '每天' }
    ] }
  )
  expect(getSentenceAnalysis('Unknown words should not be analyzed.')).toBeUndefined()
})
