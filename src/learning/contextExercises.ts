import type { ContextExercisePayload } from './types'

function escapedWord(word: string) { return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }

/** Returns a prompt only when the supplied sentence contains the exact target token. */
export function makeContextExercise(sentence: string, answer: string, type: ContextExercisePayload['type'] = 'context-choice'): ContextExercisePayload | null {
  const normalizedSentence = sentence.trim()
  const normalizedAnswer = answer.trim()
  if (!normalizedSentence || !normalizedAnswer) return null
  const target = new RegExp(`\\b${escapedWord(normalizedAnswer)}\\b`, 'i')
  if (!target.test(normalizedSentence)) return null
  return { sentence: normalizedSentence, answer: normalizedAnswer, type }
}

export function makeClozePrompt(context: ContextExercisePayload) {
  const target = new RegExp(`\\b${escapedWord(context.answer)}\\b`, 'i')
  return context.sentence.replace(target, '_____')
}
