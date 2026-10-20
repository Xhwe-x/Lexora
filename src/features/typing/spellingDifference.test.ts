import { expect, test } from 'vitest'
import { spellingDifference } from './spellingDifference'

test('reports missing and extra words with normalized comparison', () => {
  expect(spellingDifference('Give me a book.', 'Give me a')).toBe('少了 1 个单词，请补全后再试。')
  expect(spellingDifference('Give me a book.', 'Give me a book now')).toBe('多了 1 个单词，请检查后再试。')
  expect(spellingDifference('Give me a book.', 'give me a BOOK.')).toBe('')
})

test('punctuation optional comparison ignores punctuation only when enabled', () => {
  expect(spellingDifference("I study English.", 'I study English', true)).toBe('')
  expect(spellingDifference("I study English.", 'I study English')).toBe('')
})
