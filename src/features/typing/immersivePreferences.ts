import { useEffect, useState } from 'react'

export type ImmersiveMode = 'easy' | 'normal' | 'hard'
export type ImmersivePreferences = { mode: ImmersiveMode; autoNext: boolean; showHints?: boolean }

export const IMMERSIVE_PREFERENCES_KEY = 'lexora.practice.immersive.v1'
/** Hints are opt-in: a remembered “normal” mode no longer leaks its first letter by default. */
export const DEFAULT_IMMERSIVE_PREFERENCES: ImmersivePreferences = { mode: 'normal', autoNext: true, showHints: false }

export function readImmersivePreferences(storage?: Storage): ImmersivePreferences {
  try {
    const source = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    const parsed: unknown = JSON.parse(source?.getItem(IMMERSIVE_PREFERENCES_KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return DEFAULT_IMMERSIVE_PREFERENCES
    const value = parsed as Record<string, unknown>
    return {
      mode: value.mode === 'easy' || value.mode === 'hard' || value.mode === 'normal' ? value.mode : DEFAULT_IMMERSIVE_PREFERENCES.mode,
      autoNext: typeof value.autoNext === 'boolean' ? value.autoNext : DEFAULT_IMMERSIVE_PREFERENCES.autoNext,
      showHints: typeof value.showHints === 'boolean' ? value.showHints : DEFAULT_IMMERSIVE_PREFERENCES.showHints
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
    setAutoNext: (autoNext: boolean) => setPreferences(value => ({ ...value, autoNext })),
    setShowHints: (showHints: boolean) => setPreferences(value => ({ ...value, showHints }))
  }
}
