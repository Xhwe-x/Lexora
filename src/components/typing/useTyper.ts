import { useEffect, useReducer, useRef } from 'react'
import { applyImmersiveText, backspaceImmersiveText, createImmersiveTypingState, splitImmersiveWords, type ImmersiveInputResult, type ImmersiveTypingState } from '../../features/typing/immersiveTyping'

/** The only authoritative input state. The expanded shape below is a read-only adapter for old graders. */
type MinimalState = { wi: number; typed: readonly string[]; errors: number }
const compact = (state: ImmersiveTypingState): MinimalState => ({ wi: state.currentWordIndex, typed: state.accepted, errors: state.errors })
function view(state: MinimalState, expected: string, punctuationOptional: boolean, acceptedCount: number): ImmersiveTypingState {
  const seed = createImmersiveTypingState(expected, punctuationOptional)
  const words = splitImmersiveWords(expected)
  const current = Math.min(state.wi, words.length)
  return { ...seed, accepted: state.typed, currentWordIndex: current, currentCharIndex: Array.from(state.typed[current] ?? '').length, errors: state.errors, typedCount: acceptedCount, completed: current >= words.length }
}

export function useTyper(expected: string, initialValue = '', punctuationOptional = false, itemKey = expected) {
  const makeInitial = () => compact(applyImmersiveText(createImmersiveTypingState(expected, punctuationOptional), initialValue, punctuationOptional).state)
  const [renderState, dispatch] = useReducer((_state: MinimalState, next: MinimalState) => next, undefined, makeInitial)
  const current = useRef(renderState)
  const acceptedCount = useRef(renderState.typed.reduce((sum, text) => sum + Array.from(text).length, 0))
  const commit = (next: MinimalState) => { current.current = next; dispatch(next) }
  const currentView = () => view(current.current, expected, punctuationOptional, acceptedCount.current)
  const reset = (nextValue = '') => {
    const next = compact(applyImmersiveText(createImmersiveTypingState(expected, punctuationOptional), nextValue, punctuationOptional).state)
    acceptedCount.current = next.typed.reduce((sum, text) => sum + Array.from(text).length, 0); commit(next); return view(next, expected, punctuationOptional, acceptedCount.current)
  }
  useEffect(() => { reset(initialValue) /* replay/target only */
  }, [expected, itemKey, punctuationOptional])
  const input = (text: string): ImmersiveInputResult => {
    const before = currentView(); const result = applyImmersiveText(before, text, punctuationOptional)
    acceptedCount.current += Math.max(0, result.state.typedCount - before.typedCount)
    commit(compact(result.state)); return { ...result, state: view(compact(result.state), expected, punctuationOptional, acceptedCount.current) }
  }
  const backspace = () => { const next = backspaceImmersiveText(currentView(), punctuationOptional); commit(compact(next)); return view(compact(next), expected, punctuationOptional, acceptedCount.current) }
  /** Native replacement never subtracts accepted keystrokes; it only adds newly accepted characters. */
  const replace = (next: ImmersiveTypingState, acceptedDelta = 0) => { acceptedCount.current += Math.max(0, acceptedDelta); commit(compact(next)); return view(compact(next), expected, punctuationOptional, acceptedCount.current) }
  return { state: view(renderState, expected, punctuationOptional, acceptedCount.current), input, backspace, replace, reset, acceptedCount }
}
