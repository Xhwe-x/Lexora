export type SpeechCallbacks = {
  localOnly?: boolean
  onStart?: () => void
  onEnd?: () => void
  onError?: () => void
}

let stopActive: (() => void) | undefined
let activeToken = 0
let preferredRate = 0.9
const VOICE_WAIT_MS = 350

// WebView2 and Chromium may populate the inventory only after the first read.
if (typeof window !== 'undefined') {
  try { window.speechSynthesis?.getVoices?.() } catch { /* Retry on user request. */ }
}

function localVoice(voices: SpeechSynthesisVoice[], lang: string) {
  const locale = lang.toLowerCase().replace('_', '-')
  const language = locale.split('-')[0]
  const candidates = voices.filter(voice => voice.localService && voice.lang.toLowerCase().split(/[-_]/)[0] === language)
  return candidates.find(voice => voice.lang.toLowerCase().replace('_', '-') === locale) ?? candidates[0]
}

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
  const synth = window.speechSynthesis
  let timer: number | undefined
  const stopWaiting = () => {
    if (timer === undefined) return
    window.clearTimeout(timer)
    timer = undefined
    synth.removeEventListener?.('voiceschanged', voicesChanged)
  }
  const finish = (kind: 'end' | 'error') => {
    if (settled) return
    settled = true
    stopWaiting()
    if (token !== activeToken) return
    stopActive = undefined
    if (kind === 'error') callbacks.onError?.()
    else callbacks.onEnd?.()
  }
  const play = (voice?: SpeechSynthesisVoice) => {
    if (settled || token !== activeToken) return
    stopWaiting()
    // Never use a possibly cloud-backed default for private text.
    if (callbacks.localOnly && !voice) return finish('error')
    if (voice) utterance.voice = voice
    synth.speak(utterance)
  }
  function voicesChanged() {
    if (timer === undefined || settled || token !== activeToken) return
    try {
      const voice = localVoice(synth.getVoices(), lang)
      if (voice) play(voice)
    } catch {
      finish('error')
    }
  }

  utterance.onstart = () => { if (token === activeToken && !settled) callbacks.onStart?.() }
  utterance.onend = () => finish('end')
  utterance.onerror = () => finish('error')
  stopActive = () => finish('end')
  try {
    if (callbacks.localOnly) {
      const voices = synth.getVoices()
      if (voices.length) play(localVoice(voices, lang))
      else {
        timer = window.setTimeout(() => {
          voicesChanged() // Some hosts populate the inventory without firing an event.
          if (timer !== undefined) finish('error')
        }, VOICE_WAIT_MS)
        synth.addEventListener?.('voiceschanged', voicesChanged)
      }
    } else play()
  } catch {
    finish('error')
  }
  return settled ? undefined : { token, started: true }
}
