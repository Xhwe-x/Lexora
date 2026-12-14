import { describe, expect, test } from 'vitest'
import {
  applyTyperInput,
  createTyperState,
  selectAnswer,
  selectCompleted,
  selectCurrentChar,
  selectRest,
  selectSubmittedAnswer,
  selectTypedCount,
  typerReducer,
  typingSlots,
  type TyperState
} from './typerReducer'
import { acceptsImmersiveCharacter } from './immersiveTyping'
import type { Item } from './types'

const item: Item = { id: 'cat-dog', cue: '猫狗', target: 'cat dog' }

describe('pure typer reducer', () => {
  test('keeps exactly the three authoritative state fields and derives selectors', () => {
    const state = createTyperState(item)
    expect(state).toEqual({ wi: 0, typed: ['', ''], errors: 0 })
    expect(Object.keys(state)).toEqual(['wi', 'typed', 'errors'])
    expect(selectCompleted(item, state)).toBe(false)
    expect(selectCurrentChar(item, state)).toBe(0)
    expect(selectTypedCount(state)).toBe(0)
    expect(selectAnswer(state)).toBe('')
    expect(selectRest(item, state)).toEqual(['cat', 'dog'])
  })

  test('accepts correct input, auto-jumps, and reports completion exactly once', () => {
    const first = applyTyperInput(item, createTyperState(item), 'cat')
    expect(first).toMatchObject({ acceptedDelta: 3, completedNow: false, state: { wi: 1, typed: ['cat', ''], errors: 0 } })

    const complete = applyTyperInput(item, first.state, ' dog')
    expect(complete).toMatchObject({ acceptedDelta: 3, completedNow: true, state: { wi: 2, typed: ['cat', 'dog'], errors: 0 } })
    expect(selectCompleted(item, complete.state)).toBe(true)
    expect(applyTyperInput(item, complete.state, 'x')).toEqual({ state: complete.state, acceptedDelta: 0, completedNow: false })
  })

  test('rejects wrong input with metadata without changing the accepted buffer', () => {
    const before = createTyperState(item)
    const result = applyTyperInput(item, before, 'x')
    expect(result).toEqual({ state: { wi: 0, typed: ['', ''], errors: 1 }, rejected: { character: 'x', wordIndex: 0 }, acceptedDelta: 0, completedNow: false })
    expect(before).toEqual({ wi: 0, typed: ['', ''], errors: 0 })
  })

  test('backspace crosses a completed word boundary and supports a single word', () => {
    const complete = applyTyperInput(item, createTyperState(item), 'cat dog').state
    const reopened = typerReducer(item, complete, { type: 'backspace' })
    expect(reopened).toEqual({ wi: 1, typed: ['cat', 'do'], errors: 0 })
    expect(typerReducer(item, reopened, { type: 'backspace' })).toEqual({ wi: 1, typed: ['cat', 'd'], errors: 0 })

    const single: Item = { id: 'single', cue: '', target: 'cat' }
    const singleComplete = applyTyperInput(single, createTyperState(single), 'cat').state
    expect(typerReducer(single, singleComplete, { type: 'backspace' })).toEqual({ wi: 0, typed: ['ca'], errors: 0 })
  })

  test('reset returns a fresh state and replace accepts an externally supplied state', () => {
    const progressed = applyTyperInput(item, createTyperState(item), 'cat').state
    const reset = typerReducer(item, progressed, { type: 'reset' })
    expect(reset).toEqual({ wi: 0, typed: ['', ''], errors: 0 })
    expect(reset).not.toBe(progressed)
    const replacement: TyperState = { wi: 1, typed: ['cat', ''], errors: 2 }
    expect(typerReducer(item, progressed, { type: 'replace', state: replacement })).toBe(replacement)
  })

  test('normalizes case and optional punctuation, including Unicode punctuation', () => {
    const punctuated: Item = { id: 'punctuated', cue: '', target: "I'm well-known" }
    const state = createTyperState(punctuated, true)
    const result = applyTyperInput(punctuated, state, 'Im wellknown', true)
    expect(result.completedNow).toBe(true)
    expect(selectAnswer(result.state)).toBe('Im wellknown')
    expect(selectSubmittedAnswer(punctuated, result.state, true)).toBe("I'm well-known")

    const unicode: Item = { id: 'unicode', cue: '', target: 'café' }
    const unicodeState = applyTyperInput(unicode, createTyperState(unicode), 'CAFÉ')
    expect(unicodeState.completedNow).toBe(true)
    expect(selectTypedCount(unicodeState.state)).toBe(4)
  })

  test('does not mutate readonly item/state data and derives slots from target rather than chunks', () => {
    const withPhrase: Item = Object.freeze({
      id: 'chunked', cue: '提示', target: 'cat dog',
      chunks: Object.freeze([{ text: 'cat dog', kind: 'phrase' as const }])
    })
    const state = Object.freeze({ wi: 0, typed: Object.freeze(['', '']), errors: 0 }) as TyperState
    expect(typingSlots(withPhrase)).toEqual(['cat', 'dog'])
    const next = applyTyperInput(withPhrase, state, 'cat dog')
    expect(next.state.typed).toEqual(['cat', 'dog'])
    expect(state).toEqual({ wi: 0, typed: ['', ''], errors: 0 })
    expect(withPhrase.chunks).toHaveLength(1)
  })

  test('all-punctuation targets require exact typing; mixed targets still skip punctuation-only slots', () => {
    const item = { id: 'marks', cue: '', target: '?! …' }
    const fresh = createTyperState(item, true)
    expect(selectCompleted(item, fresh)).toBe(false)
    const partial = applyTyperInput(item, fresh, '?', true).state
    expect(selectCurrentChar(item, partial, true)).toBe(1)
    expect(selectSubmittedAnswer(item, partial, true)).toBe('?')
    const completed = applyTyperInput(item, partial, '!…', true)
    expect(completed.completedNow).toBe(true)
    expect(selectSubmittedAnswer(item, completed.state, true)).toBe('?! …')
    expect(typerReducer(item, completed.state, { type: 'backspace' }, true).wi).toBe(1)
    const mixed = { ...item, target: '… hello !' }
    expect(applyTyperInput(mixed, createTyperState(mixed, true), 'hello', true).completedNow).toBe(true)
  })

  test('legacy character guard rejects input after the target is already accepted', () => {
    expect(acceptsImmersiveCharacter('cat', 'cat', 'x')).toEqual({ accepted: 'cat', matched: false })
  })
})
