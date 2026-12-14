import { expect, test } from 'vitest'
import { characterDiff, getLiveCharacterStates, MAX_CHARACTER_DIFF_INPUT, MAX_LIVE_CHARACTER_INPUT } from './characterDiff'

test('characterDiff uses normalized answers and keeps one insertion/deletion aligned', () => {
  expect(characterDiff(' Hello,  World! ', 'hello world')).toEqual({
    normalizedExpected: 'hello world',
    normalizedSubmitted: 'hello world',
    segments: [{ kind: 'equal', expected: 'hello world', submitted: 'hello world' }],
    truncated: false
  })
  expect(characterDiff('abcd', 'abXcd').segments).toEqual([
    { kind: 'equal', expected: 'ab', submitted: 'ab' },
    { kind: 'insert', expected: '', submitted: 'x' },
    { kind: 'equal', expected: 'cd', submitted: 'cd' }
  ])
  expect(characterDiff('abcd', 'acd').segments).toEqual([
    { kind: 'equal', expected: 'a', submitted: 'a' },
    { kind: 'delete', expected: 'b', submitted: '' },
    { kind: 'equal', expected: 'cd', submitted: 'cd' }
  ])
})

test('characterDiff simplifies alignment at the matrix limit without claiming input was cut', () => {
  const expected = 'a'.repeat(MAX_CHARACTER_DIFF_INPUT / 2)
  const result = characterDiff(expected, expected)

  expect(result.truncated).toBe(false)
  expect(result.simplified).toBe(true)
  expect(result.normalizedExpected).toBe(expected)
  expect(result.normalizedSubmitted).toBe(expected)
  expect(result.segments).toEqual([{ kind: 'equal', expected, submitted: expected }])
})

test('characterDiff truncation is a bounded display preview after preserving the normalization prefix', () => {
  const result = characterDiff('a'.repeat(MAX_CHARACTER_DIFF_INPUT + 40), 'a'.repeat(MAX_CHARACTER_DIFF_INPUT + 40) + 'b')

  expect(result.truncated).toBe(true)
  expect(result.normalizedExpected).toHaveLength(MAX_CHARACTER_DIFF_INPUT)
  expect(result.normalizedSubmitted).toHaveLength(MAX_CHARACTER_DIFF_INPUT)
  expect(result.segments).toEqual([{ kind: 'equal', expected: 'a'.repeat(MAX_CHARACTER_DIFF_INPUT), submitted: 'a'.repeat(MAX_CHARACTER_DIFF_INPUT) }])
})

test('live character states are neutral by default and optionally mark matches, mismatches and ignored punctuation', () => {
  expect(getLiveCharacterStates('cat', 'c,at')).toEqual([
    { raw: 'c', normalizedIndex: 0, state: 'normal' },
    { raw: ',', state: 'normal' },
    { raw: 'a', normalizedIndex: 1, state: 'normal' },
    { raw: 't', normalizedIndex: 2, state: 'normal' }
  ])
  expect(getLiveCharacterStates('cat', 'c,bt', true)).toEqual([
    { raw: 'c', normalizedIndex: 0, state: 'match' },
    { raw: ',', state: 'ignored' },
    { raw: 'b', normalizedIndex: 1, state: 'mismatch' },
    { raw: 't', normalizedIndex: 2, state: 'match' }
  ])
  expect(getLiveCharacterStates('cat dog', 'cat dog', true).every(item => item.state === 'match')).toBe(true)
})

test('live character states use a finite 256-glyph preview window', () => {
  const longInput = 'a'.repeat(MAX_LIVE_CHARACTER_INPUT + 44)
  const states = getLiveCharacterStates(longInput, longInput, true)

  expect(states).toHaveLength(MAX_LIVE_CHARACTER_INPUT)
  expect(states.every(item => item.state === 'match')).toBe(true)
})

