import { describe, expect, test } from 'vitest'
import {
  acceptsImmersiveCharacter,
  applyImmersiveText,
  backspaceImmersiveText,
  createImmersiveTypingState,
  immersiveAnswer,
  immersiveSubmittedAnswer,
  splitImmersiveWords
} from './immersiveTyping'

function typeAll(expected: string, input = expected, punctuationOptional = false) {
  const state = createImmersiveTypingState(expected, punctuationOptional)
  const result = applyImmersiveText(state, input, punctuationOptional)
  return result
}

describe('immersive typing engine', () => {
  test('splits words without creating empty slots and skips whitespace while advancing words', () => {
    expect(splitImmersiveWords('  cat   dog  ')).toEqual(['cat', 'dog'])
    const result = typeAll('cat dog', 'cat   dog')

    expect(result.mismatch).toBe(false)
    expect(result.completedNow).toBe(true)
    expect(result.state.accepted).toEqual(['cat', 'dog'])
    expect(result.state.currentWordIndex).toBe(2)
    expect(result.state.typedCount).toBe(6)
    expect(immersiveAnswer(result.state)).toBe('cat dog')
  })

  test('rejects wrong characters without changing accepted text or advancing', () => {
    const first = applyImmersiveText(createImmersiveTypingState('cat'), 'c')
    const wrong = applyImmersiveText(first.state, 'x')

    expect(wrong.mismatch).toBe(true)
    expect(wrong.completedNow).toBe(false)
    expect(wrong.state.accepted).toEqual(['c'])
    expect(wrong.state.currentWordIndex).toBe(0)
    expect(wrong.state.currentCharIndex).toBe(1)
    expect(wrong.state.errors).toBe(1)
    expect(wrong.state.typedCount).toBe(1)
  })

  test('backspace on an empty current word returns to the previous word and makes it editable', () => {
    const completed = typeAll('cat dog').state
    const afterComplete = backspaceImmersiveText(completed)
    const afterDelete = backspaceImmersiveText(afterComplete)

    expect(afterComplete.completed).toBe(false)
    expect(afterComplete.currentWordIndex).toBe(1)
    expect(afterComplete.accepted).toEqual(['cat', 'do'])
    expect(afterDelete.currentWordIndex).toBe(1)
    expect(afterDelete.accepted).toEqual(['cat', 'd'])

    const emptyCurrent = backspaceImmersiveText(afterDelete)
    const previous = backspaceImmersiveText(emptyCurrent)
    expect(emptyCurrent.accepted).toEqual(['cat', ''])
    expect(previous.accepted).toEqual(['ca', ''])
    expect(previous.currentWordIndex).toBe(0)

    const previousWord = backspaceImmersiveText(previous)
    expect(previousWord.accepted).toEqual(['c', ''])
    expect(previousWord.currentWordIndex).toBe(0)

    const firstWordOnly = applyImmersiveText(createImmersiveTypingState('cat dog'), 'cat').state
    const returnedToPrevious = backspaceImmersiveText(firstWordOnly)
    expect(returnedToPrevious.currentWordIndex).toBe(0)
    expect(returnedToPrevious.accepted).toEqual(['ca', ''])
    expect(backspaceImmersiveText(returnedToPrevious).accepted).toEqual(['c', ''])
  })

  test('punctuation optional answers preserve target punctuation for the legacy grader', () => {
    const result = typeAll("I'm well-known", 'Im wellknown', true)

    expect(result.mismatch).toBe(false)
    expect(result.completedNow).toBe(true)
    expect(result.state.accepted).toEqual(['Im', 'wellknown'])
    expect(immersiveAnswer(result.state)).toBe('Im wellknown')
    expect(immersiveSubmittedAnswer(result.state, true)).toBe("I'm well-known")
    expect(acceptsImmersiveCharacter("I'm", 'I', "'", true)).toEqual({ accepted: 'I', matched: true })
  })

  test('punctuation-optional partial submissions contain only the typed prefix', () => {
    const partial = applyImmersiveText(createImmersiveTypingState("I'm ready.", true), 'I', true)

    expect(partial.state.accepted).toEqual(['I', ''])
    expect(partial.completedNow).toBe(false)
    expect(immersiveSubmittedAnswer(partial.state, true)).toBe('I')
  })

  test('punctuation-only optional tokens complete and restore the legal target sentence', () => {
    const result = typeAll('Hi - there', 'Hi there', true)

    expect(result.mismatch).toBe(false)
    expect(result.completedNow).toBe(true)
    expect(result.state.accepted).toEqual(['Hi', '', 'there'])
    expect(immersiveSubmittedAnswer(result.state, true)).toBe('Hi - there')
  })

  test('backspace from an empty next word returns to the previous word and removes its last character', () => {
    const firstWord = applyImmersiveText(createImmersiveTypingState('cat dog'), 'cat').state
    const previous = backspaceImmersiveText(firstWord)

    expect(previous).toMatchObject({ accepted: ['ca', ''], currentWordIndex: 0, completed: false })
    const retyped = applyImmersiveText(previous, 't dog')
    expect(retyped.completedNow).toBe(true)
    expect(retyped.state.accepted).toEqual(['cat', 'dog'])

    const normalAutoJump = applyImmersiveText(firstWord, ' ')
    expect(normalAutoJump.state.currentWordIndex).toBe(1)
    expect(normalAutoJump.state.accepted).toEqual(['cat', ''])
  })

  test('supports Unicode code points and reports completion only after the final character', () => {
    let state = createImmersiveTypingState('café')
    for (const character of ['c', 'a', 'f']) {
      const result = applyImmersiveText(state, character)
      expect(result.completedNow).toBe(false)
      state = result.state
    }
    const final = applyImmersiveText(state, 'é')

    expect(final.completedNow).toBe(true)
    expect(final.state.accepted).toEqual(['café'])
    expect(final.state.typedCount).toBe(4)
  })

  test('keeps the existing ASCII comma tolerance while apostrophe and hyphen remain required when optional mode is off', () => {
    const comma = typeAll('cat,', 'cat', false)
    expect(comma.completedNow).toBe(true)
    expect(comma.mismatch).toBe(false)

    const apostrophe = typeAll("I'm", 'Im', false)
    expect(apostrophe.completedNow).toBe(false)
    expect(apostrophe.mismatch).toBe(true)
    expect(apostrophe.state.accepted).toEqual(['I'])
    expect(typeAll("I'm", "I'm", false).completedNow).toBe(true)

    const hyphen = typeAll('well-known', 'wellknown', false)
    expect(hyphen.completedNow).toBe(false)
    expect(hyphen.mismatch).toBe(true)
    expect(typeAll('well-known', 'well-known', false).completedNow).toBe(true)
  })

  test('duplicate and empty text do not mutate the current accepted buffer', () => {
    const initial = createImmersiveTypingState('cat')
    const empty = applyImmersiveText(initial, '')
    const typed = applyImmersiveText(empty.state, 'c')
    const duplicate = applyImmersiveText(typed.state, '')

    expect(empty).toEqual({ state: initial, mismatch: false, completedNow: false })
    expect(duplicate.state).toEqual(typed.state)
    expect(duplicate.mismatch).toBe(false)
    expect(duplicate.completedNow).toBe(false)
  })
})
