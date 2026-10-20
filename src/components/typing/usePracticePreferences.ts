import { useEffect, useState } from 'react'

export type SentenceInputMode = 'full' | 'guided'
export type TypingSoundStyle = 'soft' | 'mechanical' | 'typewriter'
export type SpeechRate = 'slow' | 'normal'
export type PracticePreferences = {
  soundEnabled: boolean
  soundVolume: number
  sentenceInputMode: SentenceInputMode
  soundStyle: TypingSoundStyle
  feedbackSoundEnabled: boolean
  autoPronounce: boolean
  speechRate: SpeechRate
  wordLengthHint: boolean
  firstLetterHint: boolean
  liveColorHint: boolean
}

const KEY = 'lexora.practice.ui.v1'
export const PRACTICE_PREFERENCES_KEY = KEY
export const DEFAULT_PRACTICE_PREFERENCES: PracticePreferences = {
  soundEnabled: true, soundVolume: .6, sentenceInputMode: 'full', soundStyle: 'soft', feedbackSoundEnabled: true,
  autoPronounce: true, speechRate: 'normal', wordLengthHint: true, firstLetterHint: false, liveColorHint: false
}

function volume(value: unknown) { return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_PRACTICE_PREFERENCES.soundVolume }

function readPreferences(): PracticePreferences {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<PracticePreferences>
    return {
      soundEnabled: typeof value.soundEnabled === 'boolean' ? value.soundEnabled : DEFAULT_PRACTICE_PREFERENCES.soundEnabled,
      soundVolume: volume(value.soundVolume),
      sentenceInputMode: value.sentenceInputMode === 'guided' ? 'guided' : 'full',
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
  useEffect(() => { try { window.localStorage.setItem(KEY, JSON.stringify(preferences)) } catch { /* Personal UI preferences remain optional. */ } }, [preferences])
  return {
    ...preferences,
    setSoundEnabled: (soundEnabled: boolean) => setPreferences(value => ({ ...value, soundEnabled })),
    setSoundVolume: (soundVolume: number) => setPreferences(value => ({ ...value, soundVolume: volume(soundVolume) })),
    setSentenceInputMode: (sentenceInputMode: SentenceInputMode) => setPreferences(value => ({ ...value, sentenceInputMode })),
    setSoundStyle: (soundStyle: TypingSoundStyle) => setPreferences(value => ({ ...value, soundStyle })),
    setFeedbackSoundEnabled: (feedbackSoundEnabled: boolean) => setPreferences(value => ({ ...value, feedbackSoundEnabled })),
    setAutoPronounce: (autoPronounce: boolean) => setPreferences(value => ({ ...value, autoPronounce })),
    setSpeechRate: (speechRate: SpeechRate) => setPreferences(value => ({ ...value, speechRate })),
    setWordLengthHint: (wordLengthHint: boolean) => setPreferences(value => ({ ...value, wordLengthHint })),
    setFirstLetterHint: (firstLetterHint: boolean) => setPreferences(value => ({ ...value, firstLetterHint })),
    setLiveColorHint: (liveColorHint: boolean) => setPreferences(value => ({ ...value, liveColorHint }))
  }
}
