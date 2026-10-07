import { useEffect, useState } from 'react'

export type SentenceInputMode = 'full' | 'guided'
export type PracticePreferences = { soundEnabled: boolean; soundVolume: number; sentenceInputMode: SentenceInputMode }

const KEY = 'lexora.practice.ui.v1'
const defaults: PracticePreferences = { soundEnabled: true, soundVolume: .32, sentenceInputMode: 'full' }

function readPreferences(): PracticePreferences {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<PracticePreferences>
    return { soundEnabled: value.soundEnabled !== false, soundVolume: typeof value.soundVolume === 'number' ? Math.min(1, Math.max(0, value.soundVolume)) : defaults.soundVolume, sentenceInputMode: value.sentenceInputMode === 'guided' ? 'guided' : 'full' }
  } catch { return defaults }
}

export function usePracticePreferences() {
  const [preferences, setPreferences] = useState<PracticePreferences>(readPreferences)
  useEffect(() => { try { window.localStorage.setItem(KEY, JSON.stringify(preferences)) } catch { /* Personal UI preferences remain optional. */ } }, [preferences])
  return { ...preferences, setSoundEnabled: (soundEnabled: boolean) => setPreferences(value => ({ ...value, soundEnabled })), setSoundVolume: (soundVolume: number) => setPreferences(value => ({ ...value, soundVolume })), setSentenceInputMode: (sentenceInputMode: SentenceInputMode) => setPreferences(value => ({ ...value, sentenceInputMode })) }
}
