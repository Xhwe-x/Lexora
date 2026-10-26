import { useEffect, useReducer, useRef } from 'react'
import type { ImmersiveInputResult, ImmersiveTypingState } from '../../features/typing/immersiveTyping'
import { applyTyperInput, createTyperState, selectCompleted, selectCurrentChar, typerReducer, typingSlots, type TyperAction, type TyperState } from '../../features/typing/typerReducer'
import type { Item } from '../../features/typing/types'

/** The only authoritative input state. The expanded shape below is a read-only adapter for old graders. */
type MinimalState = TyperState
function view(item: Item, state: MinimalState, punctuationOptional: boolean, acceptedCount: number): ImmersiveTypingState {
  return { words: typingSlots(item), accepted: state.typed, currentWordIndex: state.wi, currentCharIndex: selectCurrentChar(item, state, punctuationOptional), errors: state.errors, typedCount: acceptedCount, completed: selectCompleted(item, state) }
}

export function useTyper(item: Item, initialValue = '', punctuationOptional = false, itemKey?: string) {
  const resolvedKey = itemKey ?? item.id
  const makeInitial = () => applyTyperInput(item, createTyperState(item, punctuationOptional), initialValue, punctuationOptional).state
  const [renderState, dispatch] = useReducer((state: MinimalState, action: TyperAction) => typerReducer(item, state, action, punctuationOptional), undefined, makeInitial)
  const current = useRef(renderState)
  const acceptedCount = useRef(renderState.typed.reduce((sum, text) => sum + Array.from(text).length, 0))
  const commit = (action: TyperAction, next: MinimalState) => { current.current = next; dispatch(action) }
  const reset = (nextValue = '') => {
    const next = applyTyperInput(item, createTyperState(item, punctuationOptional), nextValue, punctuationOptional).state
    acceptedCount.current = next.typed.reduce((sum, text) => sum + Array.from(text).length, 0); commit({ type: 'replace', state: next }, next); return view(item, next, punctuationOptional, acceptedCount.current)
  }
  useEffect(() => { reset(initialValue) /* replay/target only */
  }, [item.id, item.target, resolvedKey, punctuationOptional])
  const input = (text: string): ImmersiveInputResult => {
    const result = applyTyperInput(item, current.current, text, punctuationOptional)
    acceptedCount.current += result.acceptedDelta
    commit({ type: 'input', text }, result.state); return { state: view(item, result.state, punctuationOptional, acceptedCount.current), mismatch: Boolean(result.rejected), completedNow: result.completedNow, ...(result.rejected ? { rejected: result.rejected } : {}) }
  }
  const backspace = () => { const next = typerReducer(item, current.current, { type: 'backspace' }, punctuationOptional); commit({ type: 'backspace' }, next); return view(item, next, punctuationOptional, acceptedCount.current) }
  /** Native replacement never subtracts accepted keystrokes; it only adds newly accepted characters. */
  const replace = (next: ImmersiveTypingState, acceptedDelta = 0) => { const compact: MinimalState = { wi: next.currentWordIndex, typed: next.accepted, errors: next.errors }; acceptedCount.current += Math.max(0, acceptedDelta); commit({ type: 'replace', state: compact }, compact); return view(item, compact, punctuationOptional, acceptedCount.current) }
  return { state: view(item, renderState, punctuationOptional, acceptedCount.current), input, backspace, replace, reset, acceptedCount }
}
