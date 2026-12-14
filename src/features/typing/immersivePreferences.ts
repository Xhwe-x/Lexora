import { useRef, useState } from 'react'

export type ImmersiveMode = 'easy' | 'normal' | 'hard'
export type AnswerMode = 'follow' | 'free'
export type ImmersivePreferences = { mode: ImmersiveMode; autoNext: boolean; showHints?: boolean; answerMode?: AnswerMode; reviewDelayMs?: 300 | 1800 }

export const IMMERSIVE_PREFERENCES_KEY = 'lexora.practice.immersive.v1'
/** Hints are opt-in: a remembered “normal” mode no longer leaks its first letter by default. */
export const DEFAULT_IMMERSIVE_PREFERENCES: ImmersivePreferences = { mode: 'normal', autoNext: true, showHints: false, answerMode: 'follow' }

export function isImmersivePreferences(value: unknown): value is ImmersivePreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const data = value as Record<string, unknown>
  return Object.keys(data).every(key => ['mode', 'autoNext', 'showHints', 'answerMode', 'reviewDelayMs'].includes(key))
    && (data.mode === 'easy' || data.mode === 'normal' || data.mode === 'hard')
    && typeof data.autoNext === 'boolean'
    && (data.showHints === undefined || typeof data.showHints === 'boolean')
    && (data.answerMode === undefined || data.answerMode === 'free' || data.answerMode === 'follow')
    && (data.reviewDelayMs === undefined || data.reviewDelayMs === 300 || data.reviewDelayMs === 1800)
}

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
      ...(value.reviewDelayMs === 300 || value.reviewDelayMs === 1800 ? { reviewDelayMs: value.reviewDelayMs } : {}),
      answerMode: value.answerMode === 'free' || value.answerMode === 'follow' ? value.answerMode : DEFAULT_IMMERSIVE_PREFERENCES.answerMode
    }
  } catch { return DEFAULT_IMMERSIVE_PREFERENCES }
}

export function useImmersivePreferences() {
  const [preferences, setPreferences] = useState<ImmersivePreferences>(readImmersivePreferences)
  const current = useRef(preferences)
  const change = (update: (value: ImmersivePreferences) => ImmersivePreferences) => {
    const next = update(current.current)
    const serialized = JSON.stringify(next)
    if (serialized === JSON.stringify(current.current)) return
    current.current = next
    setPreferences(next)
    try { window.localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, serialized) } catch { /* Keep this tab usable if storage is unavailable. */ }
  }
  return {
    preferences,
    setMode: (mode: ImmersiveMode) => change(value => ({ ...value, mode })),
    setAnswerMode: (answerMode: AnswerMode) => change(value => ({ ...value, answerMode })),
    setReviewDelay: (delay: 300 | 1800 | 'manual') => change(value => delay === 'manual' ? { ...value, autoNext: false } : { ...value, autoNext: true, reviewDelayMs: delay }),
    setAutoNext: (autoNext: boolean) => change(value => ({ ...value, autoNext })),
    setShowHints: (showHints: boolean) => change(value => ({ ...value, showHints }))
  }
}
