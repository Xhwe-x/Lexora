import { normalizeAnswer } from '../../learning/exercises'
import type { Item } from './types'

/** The complete mutable typing state; all other values are derived selectors. */
export type TyperState = { wi: number; typed: readonly string[]; errors: number }

export type TyperAction =
  | { type: 'input'; text: string }
  | { type: 'backspace' }
  | { type: 'reset' }
  | { type: 'replace'; state: TyperState }

export type TyperRejected = { character: string; wordIndex: number }
export type TyperInputResult = { state: TyperState; rejected?: TyperRejected; acceptedDelta: number; completedNow: boolean }

function comparable(value: string, punctuationOptional: boolean) {
  // Keep legacy ASCII sentence punctuation tolerance, but preserve literal punctuation-only prompts.
  if (punctuationOptional) return normalizeAnswer(value.replace(/\p{P}/gu, ''))
  return /[^\p{P}\s]/u.test(value) ? normalizeAnswer(value) : value.trim().toLowerCase()
}

export function typingSlots(item: Item) {
  return item.target.trim().split(/\s+/u).filter(Boolean)
}

export function expectedCharacters(value: string, punctuationOptional = false) {
  return Array.from(comparable(value, punctuationOptional))
}

function acceptedCharacters(value: string, punctuationOptional: boolean) {
  return Array.from(comparable(value, punctuationOptional))
}

// Mark-only custom prompts must remain typeable, not complete before the first keystroke.
function maySkipPunctuation(item: Item, optional: boolean) {
  return optional && /[^\p{P}\s]/u.test(item.target)
}

function nextTypableWord(slots: readonly string[], index: number, punctuationOptional: boolean) {
  while (index < slots.length && expectedCharacters(slots[index], punctuationOptional).length === 0) index += 1
  return index
}

export function createTyperState(item: Item, punctuationOptional = false): TyperState {
  const slots = typingSlots(item)
  return { wi: nextTypableWord(slots, 0, maySkipPunctuation(item, punctuationOptional)), typed: slots.map(() => ''), errors: 0 }
}

export function selectCompleted(item: Item, state: TyperState) {
  return state.wi >= typingSlots(item).length
}

export function selectCurrentChar(item: Item, state: TyperState, punctuationOptional = false) {
  return selectCompleted(item, state) ? 0 : acceptedCharacters(state.typed[state.wi] ?? '', maySkipPunctuation(item, punctuationOptional)).length
}

export function selectTypedCount(state: TyperState) {
  return state.typed.reduce((count, value) => count + Array.from(value).length, 0)
}

export function selectAnswer(state: TyperState) {
  return state.typed.filter(Boolean).join(' ')
}

/** Unentered target slots, derived from the item and cursor rather than state. */
export function selectRest(item: Item, state: TyperState) {
  return typingSlots(item).slice(state.wi)
}

function restorePunctuation(expected: string, accepted: string) {
  const typed = Array.from(accepted)
  let typedIndex = 0
  let restored = ''
  if (!typed.length) return ''
  const complete = typed.length === expectedCharacters(expected, true).length
  for (const character of Array.from(expected)) {
    if (/\p{P}/u.test(character)) {
      if (typedIndex < typed.length || complete) restored += character
    } else {
      if (typedIndex >= typed.length) break
      restored += typed[typedIndex++]
    }
  }
  return restored
}

/** Legacy-grade answer shape, including target punctuation when punctuation is optional. */
export function selectSubmittedAnswer(item: Item, state: TyperState, punctuationOptional = false) {
  const slots = typingSlots(item)
  const skipPunctuation = maySkipPunctuation(item, punctuationOptional)
  const lastTyped = state.typed.reduce((last, value, index) => value ? index : last, -1)
  if (lastTyped < 0) return ''
  const end = selectCompleted(item, state) ? slots.length : lastTyped + 1
  return slots.slice(0, end).map((slot, index) => {
    if (!skipPunctuation) return state.typed[index] ?? ''
    return expectedCharacters(slot, true).length === 0 ? slot : restorePunctuation(slot, state.typed[index] ?? '')
  }).join(' ')
}

function reduceInput(item: Item, state: TyperState, text: string, punctuationOptional: boolean): TyperInputResult {
  punctuationOptional = maySkipPunctuation(item, punctuationOptional)
  if (selectCompleted(item, state) || !text) return { state, acceptedDelta: 0, completedNow: false }
  const slots = typingSlots(item)
  const typed = [...state.typed]
  let wi = state.wi
  let errors = state.errors
  let acceptedDelta = 0
  let rejected: TyperRejected | undefined
  for (const raw of Array.from(text)) {
    if (wi >= slots.length) break
    if (acceptedCharacters(typed[wi] ?? '', punctuationOptional).length === expectedCharacters(slots[wi], punctuationOptional).length) {
      wi = nextTypableWord(slots, wi + 1, punctuationOptional)
      if (wi >= slots.length) break
    }
    if (/\s/u.test(raw)) continue
    const target = expectedCharacters(slots[wi], punctuationOptional)
    const accepted = typed[wi] ?? ''
    if (!punctuationOptional && /[^\p{P}\s]/u.test(slots[wi]) && !normalizeAnswer(raw)) continue
    const input = acceptedCharacters(raw, punctuationOptional)
    if (input.length === 0) continue
    if (input.length !== 1 || acceptedCharacters(accepted, punctuationOptional).length >= target.length || target[acceptedCharacters(accepted, punctuationOptional).length] !== input[0]) {
      errors += 1
      rejected = { character: raw, wordIndex: wi }
      continue
    }
    typed[wi] = `${accepted}${raw}`
    acceptedDelta += 1
    if (acceptedCharacters(typed[wi], punctuationOptional).length === target.length) wi = nextTypableWord(slots, wi + 1, punctuationOptional)
  }
  const next = { wi, typed, errors }
  return { state: next, acceptedDelta, completedNow: selectCompleted(item, next) && !selectCompleted(item, state), ...(rejected ? { rejected } : {}) }
}

function reduceBackspace(item: Item, state: TyperState, punctuationOptional: boolean): TyperState {
  const slots = typingSlots(item)
  punctuationOptional = maySkipPunctuation(item, punctuationOptional)
  if (!slots.length) return state
  const typed = [...state.typed]
  let wi = selectCompleted(item, state) ? slots.length - 1 : state.wi
  if (!(typed[wi] ?? '') && wi > 0) {
    do { wi -= 1 } while (wi > 0 && expectedCharacters(slots[wi], punctuationOptional).length === 0)
  }
  const characters = Array.from(typed[wi] ?? '')
  characters.pop()
  typed[wi] = characters.join('')
  return { ...state, wi, typed }
}

/** Pure state transition. Input metadata is available from applyTyperInput. */
export function typerReducer(item: Item, state: TyperState, action: TyperAction, punctuationOptional = false): TyperState {
  if (action.type === 'input') return reduceInput(item, state, action.text, punctuationOptional).state
  if (action.type === 'backspace') return reduceBackspace(item, state, punctuationOptional)
  if (action.type === 'replace') return action.state
  return createTyperState(item, punctuationOptional)
}

export function applyTyperInput(item: Item, state: TyperState, text: string, punctuationOptional = false) {
  return reduceInput(item, state, text, punctuationOptional)
}
