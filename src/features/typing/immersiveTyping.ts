import type { Item } from './types'
import { applyTyperInput, createTyperState, expectedCharacters, selectAnswer, selectCompleted, selectCurrentChar, selectSubmittedAnswer, typerReducer, typingSlots, type TyperState } from './typerReducer'

export type ImmersiveTypingState = { words: readonly string[]; accepted: readonly string[]; currentWordIndex: number; currentCharIndex: number; errors: number; typedCount: number; completed: boolean }
export type ImmersiveInputResult = { state: ImmersiveTypingState; mismatch: boolean; completedNow: boolean; rejected?: { character: string; wordIndex: number } }

function itemFor(expected: string): Item { return { id: expected, cue: '', target: expected } }
function compact(state: ImmersiveTypingState): TyperState { return { wi: state.currentWordIndex, typed: state.accepted, errors: state.errors } }
function view(item: Item, state: TyperState, typedCount: number, punctuationOptional: boolean): ImmersiveTypingState {
  const words = typingSlots(item)
  return { words, accepted: state.typed, currentWordIndex: state.wi, currentCharIndex: selectCurrentChar(item, state, punctuationOptional), errors: state.errors, typedCount, completed: selectCompleted(item, state) }
}

export function splitImmersiveWords(expected: string) { return typingSlots(itemFor(expected)) }
export function createImmersiveTypingState(expected: string, punctuationOptional = false): ImmersiveTypingState {
  const item = itemFor(expected)
  return view(item, createTyperState(item, punctuationOptional), 0, punctuationOptional)
}
export function immersiveAnswer(state: ImmersiveTypingState) { return selectAnswer(compact(state)) }
/** Returns the buffer that legacy graders expect, including optional target punctuation. */
export function immersiveSubmittedAnswer(state: ImmersiveTypingState, punctuationOptional = false) {
  return selectSubmittedAnswer({ id: state.words.join(' '), cue: '', target: state.words.join(' ') }, compact(state), punctuationOptional)
}
export function acceptsImmersiveCharacter(expected: string, accepted: string, raw: string, punctuationOptional = false) {
  const input = expectedCharacters(raw, punctuationOptional)
  if (input.length === 0) return { accepted, matched: true }
  if (input.length > 1 || expectedCharacters(accepted, punctuationOptional).length >= expectedCharacters(expected, punctuationOptional).length) return { accepted, matched: false }
  const item = itemFor(expected)
  const result = applyTyperInput(item, { wi: 0, typed: [accepted], errors: 0 }, raw, punctuationOptional)
  return { accepted: result.state.typed[0] ?? accepted, matched: !result.rejected }
}
export function applyImmersiveText(state: ImmersiveTypingState, text: string, punctuationOptional = false): ImmersiveInputResult {
  const item: Item = { id: state.words.join(' '), cue: '', target: state.words.join(' ') }
  const result = applyTyperInput(item, compact(state), text, punctuationOptional)
  return { state: view(item, result.state, state.typedCount + result.acceptedDelta, punctuationOptional), mismatch: Boolean(result.rejected), completedNow: result.completedNow, ...(result.rejected ? { rejected: result.rejected } : {}) }
}
export function backspaceImmersiveText(state: ImmersiveTypingState, punctuationOptional = false): ImmersiveTypingState {
  const item: Item = { id: state.words.join(' '), cue: '', target: state.words.join(' ') }
  return view(item, typerReducer(item, compact(state), { type: 'backspace' }, punctuationOptional), state.typedCount, punctuationOptional)
}
