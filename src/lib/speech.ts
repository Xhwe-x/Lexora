export type SpeechCallbacks = {
  onStart?: () => void
  onEnd?: () => void
  onError?: () => void
}

let stopActive: (() => void) | undefined
let activeToken = 0
let preferredRate = 0.9

export function setSpeechRate(rate: 'slow' | 'normal') {
  preferredRate = rate === 'slow' ? 0.75 : 0.9
}

export function cancelSpeech() {
  const stop = stopActive
  stopActive = undefined
  stop?.()
  activeToken += 1
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
}

export function cancelSpeechRequest(token: number) {
  if (token === activeToken) cancelSpeech()
}

export function speak(text: string, lang = 'en-US', callbacks: SpeechCallbacks = {}) {
  return speakWithRequest(text, lang, callbacks)?.started ?? false
}

/** Adds ownership for components that must not cancel a newer speaker on unmount. */
export function speakWithRequest(text: string, lang = 'en-US', callbacks: SpeechCallbacks = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    callbacks.onError?.()
    return undefined
  }

  cancelSpeech()
  const token = ++activeToken
  let settled = false
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = lang
  utterance.rate = preferredRate

  const finish = (kind: 'end' | 'error') => {
    if (settled) return
    settled = true
    if (token !== activeToken) return
    stopActive = undefined
    if (kind === 'error') callbacks.onError?.()
    else callbacks.onEnd?.()
  }

  utterance.onstart = () => { if (token === activeToken && !settled) callbacks.onStart?.() }
  utterance.onend = () => finish('end')
  utterance.onerror = () => finish('error')
  stopActive = () => {
    if (settled) return
    settled = true
    callbacks.onEnd?.()
  }
  try {
    window.speechSynthesis.speak(utterance)
  } catch {
    if (!settled) {
      settled = true
      if (token === activeToken) stopActive = undefined
      callbacks.onError?.()
    }
    return undefined
  }
  return { token, started: true }
}
