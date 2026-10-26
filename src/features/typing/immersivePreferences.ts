import { useEffect, useState } from 'react'

export type ImmersiveMode = 'easy' | 'normal' | 'hard'
export type AnswerMode = 'follow' | 'free'
export type ImmersivePreferences = { mode: ImmersiveMode; autoNext: boolean; showHints?: boolean; answerMode?: AnswerMode }

export const IMMERSIVE_PREFERENCES_KEY = 'lexora.practice.immersive.v1'
/** Hints are opt-in: a remembered “normal” mode no longer leaks its first letter by default. */
export const DEFAULT_IMMERSIVE_PREFERENCES: ImmersivePreferences = { mode: 'normal', autoNext: true, showHints: false, answerMode: 'follow' }

export function readImmersivePreferences(storage?: Storage): ImmersivePreferences {
  try {
    const source = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    const parsed: unknown = JSON.parse(source?.getItem(IMMERSIVE_PREFERENCES_KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return DEFAULT_IMMERSIVE_PREFERENCES
    const value = parsed as Record<string, unknown>
    return {
      mode: value.mode === 'easy' || value.mode === 'hard' || value.mode === 'normal' ? value.mode : DEFAULT_IMMERSIVE_PREFERENCES.mode,
      autoNext: typeof value.autoNext === 'boolean' ? value.autoNext : DEFAULT_IMMERSIVE_PREFERENCES.autoNext,
      showHints: typeof value.showHints === 'boolean' ? value.showHints : DEFAULT_IMMERSIVE_PREFERENCES.showHints,
      answerMode: value.answerMode === 'free' || value.answerMode === 'follow' ? value.answerMode : DEFAULT_IMMERSIVE_PREFERENCES.answerMode
    }
  } catch { return DEFAULT_IMMERSIVE_PREFERENCES }
}

export function useImmersivePreferences() {
  const [preferences, setPreferences] = useState<ImmersivePreferences>(readImmersivePreferences)
  useEffect(() => {
    try { window.localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, JSON.stringify(preferences)) } catch { /* UI settings are optional. */ }
  }, [preferences])
  return {
    preferences,
    setMode: (mode: ImmersiveMode) => setPreferences(value => ({ ...value, mode })),
    setAnswerMode: (answerMode: AnswerMode) => setPreferences(value => ({ ...value, answerMode })),
    setAutoNext: (autoNext: boolean) => setPreferences(value => ({ ...value, autoNext })),
    setShowHints: (showHints: boolean) => setPreferences(value => ({ ...value, showHints }))
  }
}
