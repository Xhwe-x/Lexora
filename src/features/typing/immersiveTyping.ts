import { normalizeAnswer } from '../../learning/exercises'

export type ImmersiveTypingState = {
  words: readonly string[]
  accepted: readonly string[]
  currentWordIndex: number
  currentCharIndex: number
  errors: number
  typedCount: number
  completed: boolean
}

export type ImmersiveInputResult = {
  state: ImmersiveTypingState
  mismatch: boolean
  completedNow: boolean
  rejected?: { character: string; wordIndex: number }
}

function comparable(value: string, punctuationOptional: boolean) {
  return normalizeAnswer(punctuationOptional ? value.replace(/\p{P}/gu, '') : value)
}

export function splitImmersiveWords(expected: string) {
  return expected.trim().split(/\s+/u).filter(Boolean)
}

export function createImmersiveTypingState(expected: string, punctuationOptional = false): ImmersiveTypingState {
  const words = splitImmersiveWords(expected)
  const accepted = words.map(() => '')
  const currentWordIndex = nextTypableWord(words, 0, punctuationOptional)
  return { words, accepted, currentWordIndex, currentCharIndex: 0, errors: 0, typedCount: 0, completed: currentWordIndex === words.length }
}

function nextTypableWord(words: readonly string[], index: number, punctuationOptional: boolean) {
  while (index < words.length && expectedCharacters(words[index], punctuationOptional).length === 0) index += 1
  return index
}

function expectedCharacters(word: string, punctuationOptional: boolean) {
  return Array.from(comparable(word, punctuationOptional))
}

function acceptedCharacters(value: string, punctuationOptional: boolean) {
  return Array.from(comparable(value, punctuationOptional))
}

export function immersiveAnswer(state: ImmersiveTypingState) {
  return state.accepted.filter(Boolean).join(' ')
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

/** Returns the buffer that legacy graders expect, including optional target punctuation. */
export function immersiveSubmittedAnswer(state: ImmersiveTypingState, punctuationOptional = false) {
  const lastTyped = state.accepted.reduce((last, value, index) => value ? index : last, -1)
  if (lastTyped < 0) return ''
  const end = state.completed ? state.words.length : lastTyped + 1
  return state.words.slice(0, end).map((word, index) => {
    if (!punctuationOptional) return state.accepted[index]
    return expectedCharacters(word, true).length === 0 ? word : restorePunctuation(word, state.accepted[index])
  }).join(' ')
}

export function acceptsImmersiveCharacter(expected: string, accepted: string, raw: string, punctuationOptional = false) {
  const target = expectedCharacters(expected, punctuationOptional)
  const typed = acceptedCharacters(accepted, punctuationOptional)
  const input = acceptedCharacters(raw, punctuationOptional)
  if (input.length === 0) return { accepted, matched: true }
  if (input.length !== 1 || typed.length >= target.length || target[typed.length] !== input[0]) return { accepted, matched: false }
  return { accepted: `${accepted}${raw}`, matched: true }
}

export function applyImmersiveText(state: ImmersiveTypingState, text: string, punctuationOptional = false): ImmersiveInputResult {
  if (state.completed || !text) return { state, mismatch: false, completedNow: false }
  const accepted = [...state.accepted]
  let currentWordIndex = state.currentWordIndex
  let errors = state.errors
  let typedCount = state.typedCount
  let mismatch = false
  let rejected: ImmersiveInputResult['rejected']
  for (const raw of Array.from(text)) {
    if (currentWordIndex >= state.words.length) break
    // Returning to an already accepted word permits Space (or the next letter) to leave it again.
    if (acceptedCharacters(accepted[currentWordIndex], punctuationOptional).length === expectedCharacters(state.words[currentWordIndex], punctuationOptional).length) {
      currentWordIndex = nextTypableWord(state.words, currentWordIndex + 1, punctuationOptional)
      if (currentWordIndex >= state.words.length) break
    }
    if (/\s/u.test(raw)) continue
    const result = acceptsImmersiveCharacter(state.words[currentWordIndex], accepted[currentWordIndex], raw, punctuationOptional)
    if (!result.matched) { errors += 1; mismatch = true; rejected = { character: raw, wordIndex: currentWordIndex }; continue }
    if (result.accepted === accepted[currentWordIndex]) continue
    accepted[currentWordIndex] = result.accepted
    typedCount += 1
    if (acceptedCharacters(result.accepted, punctuationOptional).length === expectedCharacters(state.words[currentWordIndex], punctuationOptional).length) currentWordIndex = nextTypableWord(state.words, currentWordIndex + 1, punctuationOptional)
  }
  const completed = currentWordIndex >= state.words.length
  const currentCharIndex = completed ? 0 : acceptedCharacters(accepted[currentWordIndex], punctuationOptional).length
  return {
    state: { ...state, accepted, currentWordIndex, currentCharIndex, errors, typedCount, completed },
    mismatch,
    completedNow: completed && !state.completed,
    ...(rejected ? { rejected } : {})
  }
}

export function backspaceImmersiveText(state: ImmersiveTypingState, punctuationOptional = false): ImmersiveTypingState {
  if (state.words.length === 0) return state
  const accepted = [...state.accepted]
  let currentWordIndex = state.completed ? state.words.length - 1 : state.currentWordIndex
  if (!accepted[currentWordIndex] && currentWordIndex > 0) {
    do { currentWordIndex -= 1 } while (currentWordIndex > 0 && expectedCharacters(state.words[currentWordIndex], punctuationOptional).length === 0)
    const raw = Array.from(accepted[currentWordIndex])
    raw.pop()
    accepted[currentWordIndex] = raw.join('')
    return { ...state, accepted, currentWordIndex, currentCharIndex: acceptedCharacters(accepted[currentWordIndex], punctuationOptional).length, completed: false }
  }
  const raw = Array.from(accepted[currentWordIndex])
  raw.pop()
  accepted[currentWordIndex] = raw.join('')
  return {
    ...state,
    accepted,
    currentWordIndex,
    currentCharIndex: acceptedCharacters(accepted[currentWordIndex], punctuationOptional).length,
    completed: false
  }
}
