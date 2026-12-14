import { useRef, useState } from 'react'
import { STORAGE_KEYS } from '../../lib/storageKeys'

export type TypingSoundStyle = 'soft' | 'mechanical' | 'typewriter'
export type SpeechRate = 'slow' | 'normal'
export type PracticePreferences = {
  soundEnabled: boolean
  soundVolume: number
  soundStyle: TypingSoundStyle
  feedbackSoundEnabled: boolean
  autoPronounce: boolean
  speechRate: SpeechRate
  wordLengthHint: boolean
  firstLetterHint: boolean
  liveColorHint: boolean
}

const KEY = STORAGE_KEYS.practicePreferences
export const PRACTICE_PREFERENCES_KEY = KEY
export const DEFAULT_PRACTICE_PREFERENCES: PracticePreferences = {
  soundEnabled: true, soundVolume: .6, soundStyle: 'soft', feedbackSoundEnabled: true,
  autoPronounce: true, speechRate: 'normal', wordLengthHint: false, firstLetterHint: false, liveColorHint: false
}

function volume(value: unknown) { return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_PRACTICE_PREFERENCES.soundVolume }

function readPreferences(): PracticePreferences {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<PracticePreferences>
    return {
      soundEnabled: typeof value.soundEnabled === 'boolean' ? value.soundEnabled : DEFAULT_PRACTICE_PREFERENCES.soundEnabled,
      soundVolume: volume(value.soundVolume),
      soundStyle: value.soundStyle === 'mechanical' || value.soundStyle === 'typewriter' ? value.soundStyle : 'soft',
      feedbackSoundEnabled: typeof value.feedbackSoundEnabled === 'boolean' ? value.feedbackSoundEnabled : DEFAULT_PRACTICE_PREFERENCES.feedbackSoundEnabled,
      autoPronounce: typeof value.autoPronounce === 'boolean' ? value.autoPronounce : DEFAULT_PRACTICE_PREFERENCES.autoPronounce,
      speechRate: value.speechRate === 'slow' ? 'slow' : 'normal',
      wordLengthHint: typeof value.wordLengthHint === 'boolean' ? value.wordLengthHint : DEFAULT_PRACTICE_PREFERENCES.wordLengthHint,
      firstLetterHint: typeof value.firstLetterHint === 'boolean' ? value.firstLetterHint : DEFAULT_PRACTICE_PREFERENCES.firstLetterHint,
      liveColorHint: typeof value.liveColorHint === 'boolean' ? value.liveColorHint : DEFAULT_PRACTICE_PREFERENCES.liveColorHint
    }
  } catch { return DEFAULT_PRACTICE_PREFERENCES }
}

export function usePracticePreferences() {
  const [preferences, setPreferences] = useState<PracticePreferences>(readPreferences)
  const current = useRef(preferences)
  const change = (update: (value: PracticePreferences) => PracticePreferences) => {
    const next = update(current.current)
    const serialized = JSON.stringify(next)
    if (serialized === JSON.stringify(current.current)) return
    current.current = next
    setPreferences(next)
    try { window.localStorage.setItem(KEY, serialized) } catch { /* Keep this tab usable if storage is unavailable. */ }
  }
  return {
    ...preferences,
    setSoundEnabled: (soundEnabled: boolean) => change(value => ({ ...value, soundEnabled })),
    setSoundVolume: (soundVolume: number) => change(value => ({ ...value, soundVolume: volume(soundVolume) })),
    setSoundStyle: (soundStyle: TypingSoundStyle) => change(value => ({ ...value, soundStyle })),
    setFeedbackSoundEnabled: (feedbackSoundEnabled: boolean) => change(value => ({ ...value, feedbackSoundEnabled })),
    setAutoPronounce: (autoPronounce: boolean) => change(value => ({ ...value, autoPronounce })),
    setSpeechRate: (speechRate: SpeechRate) => change(value => ({ ...value, speechRate })),
    setWordLengthHint: (wordLengthHint: boolean) => change(value => ({ ...value, wordLengthHint })),
    setFirstLetterHint: (firstLetterHint: boolean) => change(value => ({ ...value, firstLetterHint })),
    setLiveColorHint: (liveColorHint: boolean) => change(value => ({ ...value, liveColorHint }))
  }
}
