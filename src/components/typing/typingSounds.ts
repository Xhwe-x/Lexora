export type TypingSound = 'key' | 'backspace' | 'space' | 'return' | 'success' | 'error'
export type TypingSoundStyle = 'soft' | 'mechanical' | 'typewriter'

declare global {
  interface ImportMeta { env?: { DEV?: boolean } }
}

type AudioContextConstructor = new (options?: AudioContextOptions) => AudioContext
type VoiceCategory = 'keyboard' | 'feedback'
type ActiveVoice = { source: AudioScheduledSourceNode; gain: GainNode; category: VoiceCategory }

export const TYPING_SOUND_STYLES: Readonly<Record<TypingSoundStyle, { keyMs: number; gain: number; clickHz: number; thunkHz: number }>> = {
  soft: { keyMs: 50, gain: .35, clickHz: 2200, thunkHz: 140 },
  mechanical: { keyMs: 60, gain: .5, clickHz: 4000, thunkHz: 220 },
  typewriter: { keyMs: 80, gain: .46, clickHz: 3200, thunkHz: 230 }
}
export const MAX_TYPING_VOICES = 6
export const KEYBOARD_THROTTLE_MS = 25

let context: AudioContext | undefined
let enabled = true
let feedbackEnabled = true
let configuredVolume = .6
let generation = 0
let feedbackGeneration = 0
let resumePromise: Promise<void> | undefined
let lastKeyboardAt = -Infinity
let initializedLogged = false
let resumedLogged = false
const activeVoices = new Set<ActiveVoice>()
const bufferCaches = new WeakMap<AudioContext, Map<string, AudioBuffer>>()

function debugState(reason: string) {
  if (import.meta.env?.DEV) console.debug(`[typing-audio] ${reason}`, normalizeAudioState(context))
}

function normalizeAudioState(audio: AudioContext | undefined): AudioContextState | 'unsupported' {
  switch (audio?.state) {
    case 'running':
    case 'suspended':
    case 'closed': return audio.state
    default: return 'unsupported'
  }
}

function getContext() {
  if (context && context.state !== 'closed') return context
  context = undefined
  if (typeof window === 'undefined') return undefined
  const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  if (!AudioContextClass) return undefined
  try {
    context = new AudioContextClass({ latencyHint: 'interactive' })
    if (!initializedLogged) { initializedLogged = true; debugState('initialized') }
    return context
  } catch { return undefined }
}

function resume(audio: AudioContext) {
  if (audio.state === 'running') return Promise.resolve()
  if (!resumePromise) {
    const request = audio.resume()
    resumePromise = request
    void request.then(() => {
      if (!resumedLogged) { resumedLogged = true; debugState('resumed') }
    }, () => undefined).finally(() => { if (resumePromise === request) resumePromise = undefined })
  }
  return resumePromise
}

function isRunning(audio: AudioContext) {
  // Minimal WebAudio shims used by older embedded browsers omit `state`.
  return audio.state === 'running' || !('state' in audio)
}

function bufferDuration(style: TypingSoundStyle, kind: TypingSound) {
  if (kind === 'return' && style === 'typewriter') return .42
  if (kind === 'success') return .12
  if (kind === 'error') return .1
  return TYPING_SOUND_STYLES[style].keyMs / 1000
}

function buildBuffer(audio: AudioContext, style: TypingSoundStyle, kind: TypingSound) {
  const cache = bufferCaches.get(audio) ?? new Map<string, AudioBuffer>()
  bufferCaches.set(audio, cache)
  const cacheKey = `${style}:${kind}`
  const existing = cache.get(cacheKey)
  if (existing) return existing
  const duration = bufferDuration(style, kind)
  const sampleRate = audio.sampleRate || 44100
  const buffer = audio.createBuffer(1, Math.max(1, Math.ceil(duration * sampleRate)), sampleRate)
  const data = buffer.getChannelData(0)
  const settings = TYPING_SOUND_STYLES[style]
  for (let index = 0; index < data.length; index += 1) {
    const time = index / sampleRate
    const progress = time / duration
    const decay = Math.exp(-6 * progress)
    const noise = (Math.random() * 2 - 1) * decay
    let sample: number
    if (kind === 'success') sample = Math.sin(2 * Math.PI * (620 + 240 * progress) * time) * decay
    else if (kind === 'error') sample = Math.sin(2 * Math.PI * (220 - 70 * progress) * time) * decay
    else {
      const low = Math.sin(2 * Math.PI * Math.max(65, settings.thunkHz * (1 - .5 * progress)) * time) * Math.exp(-8 * progress)
      const clickTone = Math.sin(2 * Math.PI * settings.clickHz * time) * .12 * Math.exp(-15 * progress)
      const click = noise * (style === 'mechanical' ? 1 : .78) + clickTone
      const metal = style === 'typewriter' ? (Math.sin(2 * Math.PI * 2300 * time) + Math.sin(2 * Math.PI * 3100 * time)) * .16 * Math.exp(-5 * progress) : 0
      const chime = style === 'mechanical' ? Math.sin(2 * Math.PI * 1800 * time) * .13 * Math.exp(-13 * progress) : 0
      const bell = kind === 'return' && style === 'typewriter' ? Math.sin(2 * Math.PI * 2600 * time) * Math.exp(-5 * progress) * .45 : 0
      sample = click + low + metal + chime + bell
    }
    data[index] = Math.max(-1, Math.min(1, sample))
  }
  cache.set(cacheKey, buffer)
  return buffer
}

function stopVoice(voice: ActiveVoice) {
  try { voice.source.stop() } catch { /* A completed voice cannot be stopped again. */ }
  voice.source.disconnect()
  voice.gain.disconnect()
  activeVoices.delete(voice)
}

function playBuffered(audio: AudioContext, sound: TypingSound, volume: number, style: TypingSoundStyle, category: VoiceCategory) {
  if (typeof audio.createBuffer !== 'function' || typeof audio.createBufferSource !== 'function') return false
  while (activeVoices.size >= MAX_TYPING_VOICES) stopVoice(activeVoices.values().next().value as ActiveVoice)
  const source = audio.createBufferSource()
  const gain = audio.createGain()
  const now = audio.currentTime
  source.buffer = buildBuffer(audio, style, sound)
  source.playbackRate.setValueAtTime(1 + (Math.random() * .16 - .08), now)
  const scaled = Math.min(1, Math.max(0, volume * TYPING_SOUND_STYLES[style].gain * (1 + (Math.random() * .2 - .1))))
  gain.gain.setValueAtTime(scaled, now)
  source.connect(gain).connect(audio.destination)
  const voice = { source, gain, category }
  activeVoices.add(voice)
  source.addEventListener('ended', () => stopVoice(voice), { once: true })
  source.start(now)
  return true
}

// A narrow compatibility path for WebAudio shims that cannot allocate buffers.
function playLegacyOscillator(audio: AudioContext, sound: TypingSound, volume: number, category: VoiceCategory) {
  const oscillator = audio.createOscillator()
  const gain = audio.createGain()
  const now = audio.currentTime
  const settings = sound === 'key' ? [310, .025] : sound === 'backspace' ? [170, .035] : sound === 'return' || sound === 'space' ? [260, .06] : sound === 'success' ? [620, .11] : [220, .09]
  oscillator.type = sound === 'success' ? 'sine' : 'triangle'
  oscillator.frequency.setValueAtTime(settings[0], now)
  if (sound === 'success') oscillator.frequency.exponentialRampToValueAtTime(860, now + settings[1])
  gain.gain.setValueAtTime(Math.min(.12, volume * .12), now)
  gain.gain.exponentialRampToValueAtTime(.001, now + settings[1])
  oscillator.connect(gain).connect(audio.destination)
  const voice = { source: oscillator, gain, category }
  activeVoices.add(voice)
  oscillator.addEventListener('ended', () => stopVoice(voice), { once: true })
  oscillator.start(now)
  oscillator.stop(now + settings[1])
}

function play(sound: TypingSound, volume: number, style: TypingSoundStyle, bypassMasterEnabled: boolean) {
  if (typeof document !== 'undefined' && document.hidden) return
  const isFeedback = sound === 'success' || sound === 'error'
  const category: VoiceCategory = isFeedback ? 'feedback' : 'keyboard'
  if ((!bypassMasterEnabled && !enabled) || (isFeedback && !feedbackEnabled) || volume <= 0) return
  const now = typeof performance === 'undefined' ? Date.now() : performance.now()
  if (!isFeedback && now - lastKeyboardAt < KEYBOARD_THROTTLE_MS) return
  if (!isFeedback) lastKeyboardAt = now
  const audio = getContext()
  if (!audio) return
  const requestGeneration = generation
  const requestFeedbackGeneration = feedbackGeneration
  void resume(audio).then(() => {
    if (requestGeneration !== generation || !isRunning(audio)) return
    if ((isFeedback && requestFeedbackGeneration !== feedbackGeneration) || (!bypassMasterEnabled && !enabled) || (isFeedback && !feedbackEnabled) || volume <= 0) return
    if (!playBuffered(audio, sound, volume, style, category)) playLegacyOscillator(audio, sound, volume, category)
  }, () => undefined)
}

/** Backwards-compatible sound API. The optional style applies to keyboard sounds. */
export function playTypingSound(sound: TypingSound, volume = configuredVolume, style: TypingSoundStyle = 'soft') {
  play(sound, volume, style, false)
}

export function playTypingPreview(style: TypingSoundStyle, volume = configuredVolume, kind: Extract<TypingSound, 'key' | 'backspace' | 'space' | 'return'> = 'key') {
  play(kind, volume, style, true)
}

export function setTypingSoundEnabled(next: boolean) {
  enabled = next
  if (!next) stopTypingSounds()
}

export function setTypingFeedbackSoundEnabled(next: boolean) {
  feedbackEnabled = next
  if (!next) {
    feedbackGeneration += 1
    for (const voice of [...activeVoices]) if (voice.category === 'feedback') stopVoice(voice)
  }
}

export function setTypingSoundVolume(next: number) {
  configuredVolume = Math.min(1, Math.max(0, next))
  if (configuredVolume === 0) stopTypingSounds()
}

export function stopTypingSounds() {
  generation += 1
  feedbackGeneration += 1
  for (const voice of [...activeVoices]) stopVoice(voice)
}

/** Call only from a user gesture; this creates no source or buffer. */
export function prepareTypingSounds() {
  const audio = getContext()
  if (audio) void resume(audio)
}

export function getTypingAudioState(): Readonly<{ supported: boolean; initialized: boolean; state: AudioContextState | 'unsupported'; activeVoices: number }> {
  const supported = typeof window !== 'undefined' && Boolean(window.AudioContext ?? (window as Window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext)
  return Object.freeze({ supported, initialized: Boolean(context), state: normalizeAudioState(context), activeVoices: activeVoices.size })
}
