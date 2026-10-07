import { expect, test } from 'vitest'
import { wordDiff } from './wordDiff'

test('wordDiff marks only changed words while preserving matching context and whitespace', () => {
  const diff = wordDiff('I study English every day.', 'I study French every day.')
  expect(diff.expected.map(part => part.text).join('')).toBe('I study English every day.')
  expect(diff.submitted.map(part => part.text).join('')).toBe('I study French every day.')
  expect(diff.expected.filter(part => part.different).map(part => part.text)).toEqual(['English'])
  expect(diff.submitted.filter(part => part.different).map(part => part.text)).toEqual(['French'])
  expect(diff.expected.filter(part => !part.different).map(part => part.text).join('')).toContain('I study ')
  expect(diff.submitted.filter(part => !part.different).map(part => part.text).join('')).toContain(' every day.')
})

test('wordDiff handles inserted and removed words without underlining the whole reference', () => {
  const diff = wordDiff('I study English.', 'I English.')
  expect(diff.expected.filter(part => part.different).map(part => part.text)).toEqual(['study'])
  expect(diff.submitted.filter(part => part.different)).toEqual([])
})
