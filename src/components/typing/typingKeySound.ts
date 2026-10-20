import type { TypingSound } from './typingSounds'

export type TypingKeySoundInput = {
  key: string
  repeat?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
  isComposing?: boolean
  compositionActive?: boolean
}

/** Maps a physical typing gesture to a sound without changing the input or its grading. */
export function getTypingKeySound({ key, repeat = false, ctrlKey = false, metaKey = false, altKey = false, isComposing = false, compositionActive = false }: TypingKeySoundInput, localCompositionActive = false): TypingSound | null {
  if (repeat || ctrlKey || metaKey || altKey || isComposing || compositionActive || localCompositionActive || key === 'Process') return null
  if (key === 'Backspace') return 'backspace'
  if (key === 'Enter') return 'return'
  if (key === ' ') return 'space'
  return key.length === 1 ? 'key' : null
}
