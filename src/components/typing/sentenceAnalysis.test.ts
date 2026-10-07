import { expect, test } from 'vitest'
import { sentenceLessons } from '../../features/sentences/data'
import { getSentenceAnalysis } from './sentenceAnalysis'

test('all six shipped sentence lessons have explicit source-matched static analysis', () => {
  expect(sentenceLessons).toHaveLength(6)
  for (const lesson of sentenceLessons) {
    const analysis = getSentenceAnalysis(lesson.en)
    expect(analysis?.length).toBeGreaterThan(0)
    expect(analysis?.every(part => part.text.trim() && part.role.trim() && part.meaning.trim())).toBe(true)
  }
  expect(getSentenceAnalysis('I study English every week.')).toBeUndefined()
  expect(getSentenceAnalysis('__proto__')).toBeUndefined()
})

test('sentence analysis keeps human-authored grammar labels and does not infer unknown text', () => {
  expect(getSentenceAnalysis('I study English every day.')).toEqual([
    { text: 'I', role: '主语', meaning: '我' },
    { text: 'study', role: '谓语', meaning: '学习' },
    { text: 'English', role: '宾语', meaning: '英语' },
    { text: 'every day', role: '状语', meaning: '每天' }
  ])
  expect(getSentenceAnalysis('Unknown words should not be analyzed.')).toBeUndefined()
})
