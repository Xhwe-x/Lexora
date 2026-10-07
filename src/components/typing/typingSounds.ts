export type TypingSound = 'key' | 'backspace' | 'success' | 'error'

type AudioContextConstructor = new () => AudioContext

let context: AudioContext | undefined
let enabled = true
let configuredVolume = .32
let generation = 0
const activeSources = new Set<{ oscillator: OscillatorNode; gain: GainNode }>()

function getContext() {
  if (context && context.state !== 'closed') return context
  context = undefined
  const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  if (!AudioContextClass) return undefined
  try {
    context = new AudioContextClass()
    return context
  } catch {
    return undefined
  }
}

export function playTypingSound(sound: TypingSound, volume = 0.32) {
  const audio = getContext()
  if (!audio) return
  if (!enabled || volume <= 0) { void audio.resume().catch(() => undefined); return }
  const requestGeneration = generation
  void audio.resume().then(() => {
    if (!enabled || volume <= 0 || requestGeneration !== generation) return
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    const now = audio.currentTime
    const settings = sound === 'key' ? [310, 0.025] : sound === 'backspace' ? [170, 0.035] : sound === 'success' ? [620, 0.11] : [220, 0.09]
    oscillator.type = sound === 'success' ? 'sine' : 'triangle'
    oscillator.frequency.setValueAtTime(settings[0], now)
    if (sound === 'success') oscillator.frequency.exponentialRampToValueAtTime(860, now + settings[1])
    gain.gain.setValueAtTime(Math.min(.12, volume * .12), now)
    gain.gain.exponentialRampToValueAtTime(.001, now + settings[1])
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start(now)
    oscillator.stop(now + settings[1])
    const source = { oscillator, gain }
    activeSources.add(source)
    oscillator.addEventListener('ended', () => { activeSources.delete(source); oscillator.disconnect(); gain.disconnect() }, { once: true })
  }).catch(() => undefined)
}

export function setTypingSoundEnabled(next: boolean) {
  enabled = next
  if (!next) stopTypingSounds()
}

export function setTypingSoundVolume(next: number) {
  configuredVolume = Math.min(1, Math.max(0, next))
  if (configuredVolume === 0) stopTypingSounds()
}

export function stopTypingSounds() {
  generation += 1
  for (const { oscillator, gain } of activeSources) {
    try { oscillator.stop() } catch { /* The source may already have ended. */ }
    oscillator.disconnect()
    gain.disconnect()
  }
  activeSources.clear()
}

/** Call only from a user gesture; this creates no source or buffer. */
export function prepareTypingSounds() {
  if (!enabled || configuredVolume <= 0) return
  const audio = getContext()
  if (audio) void audio.resume().catch(() => undefined)
}
