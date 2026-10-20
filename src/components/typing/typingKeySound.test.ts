import { describe, expect, test } from 'vitest'
import { getTypingKeySound } from './typingKeySound'

describe('getTypingKeySound', () => {
  test.each([
    ['a', 'key'],
    ['Backspace', 'backspace'],
    ['Enter', 'return'],
    [' ', 'space']
  ] as const)('maps %j to %s', (key, sound) => {
    expect(getTypingKeySound({ key })).toBe(sound)
  })

  test.each([
    { repeat: true },
    { ctrlKey: true },
    { metaKey: true },
    { altKey: true },
    { isComposing: true },
    { compositionActive: true }
  ])('suppresses modified or composing input: %o', flags => {
    expect(getTypingKeySound({ key: 'a', ...flags })).toBeNull()
    expect(getTypingKeySound({ key: 'Enter', ...flags })).toBeNull()
  })

  test('suppresses Process and a separately tracked local composition', () => {
    expect(getTypingKeySound({ key: 'Process' })).toBeNull()
    expect(getTypingKeySound({ key: 'a' }, true)).toBeNull()
  })

  test.each(['ArrowLeft', 'Tab', 'Escape', 'Dead'])('ignores non-typing key %s', key => {
    expect(getTypingKeySound({ key })).toBeNull()
  })
})
