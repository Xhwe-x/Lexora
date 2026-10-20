import { afterEach, beforeEach, expect, test, vi } from 'vitest'

type MockNode = { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }

class MockOscillator implements MockNode {
  type = ''
  frequency = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
  connect = vi.fn((node: MockNode | object) => node)
  start = vi.fn()
  stop = vi.fn()
  addEventListener = vi.fn()
  disconnect = vi.fn()
}

class MockGain implements MockNode {
  gain = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
  connect = vi.fn((node: MockNode | object) => node)
  disconnect = vi.fn()
}

class MockBuffer {
  readonly data: Float32Array
  constructor(length: number) { this.data = new Float32Array(length) }
  getChannelData = vi.fn(() => this.data)
}

class MockBufferSource implements MockNode {
  buffer: MockBuffer | undefined
  playbackRate = { setValueAtTime: vi.fn() }
  connect = vi.fn((node: MockNode | object) => node)
  start = vi.fn()
  stop = vi.fn()
  addEventListener = vi.fn()
  disconnect = vi.fn()
}

class BufferAudioContext {
  static instances: BufferAudioContext[] = []
  state: AudioContextState = 'running'
  readonly currentTime = 1
  readonly sampleRate = 1000
  readonly destination = {}
  readonly resume = vi.fn(() => Promise.resolve())
  readonly buffers: MockBuffer[] = []
  readonly sources: MockBufferSource[] = []
  readonly gains: MockGain[] = []
  readonly createBuffer = vi.fn((_: number, length: number) => {
    const buffer = new MockBuffer(length)
    this.buffers.push(buffer)
    return buffer
  })
  readonly createBufferSource = vi.fn(() => {
    const source = new MockBufferSource()
    this.sources.push(source)
    return source
  })
  readonly createGain = vi.fn(() => {
    const gain = new MockGain()
    this.gains.push(gain)
    return gain
  })
  constructor() { BufferAudioContext.instances.push(this) }
}

class MockAudioContext {
  static instances: MockAudioContext[] = []
  readonly currentTime = 1
  readonly destination = {}
  readonly resume = vi.fn(() => Promise.resolve())
  readonly oscillators: MockOscillator[] = []
  readonly gains: MockGain[] = []
  readonly createOscillator = vi.fn(() => {
    const oscillator = new MockOscillator()
    this.oscillators.push(oscillator)
    return oscillator
  })
  readonly createGain = vi.fn(() => {
    const gain = new MockGain()
    this.gains.push(gain)
    return gain
  })
  constructor() { MockAudioContext.instances.push(this) }
}

const originalAudioContext = window.AudioContext
const originalWebkitAudioContext = (window as Window & { webkitAudioContext?: unknown }).webkitAudioContext

beforeEach(() => {
  MockAudioContext.instances = []
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: MockAudioContext })
  Object.defineProperty(window, 'webkitAudioContext', { configurable: true, value: undefined })
})

afterEach(() => {
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: originalAudioContext })
  Object.defineProperty(window, 'webkitAudioContext', { configurable: true, value: originalWebkitAudioContext })
})

async function loadSounds() {
  vi.resetModules()
  return import('./typingSounds')
}

async function loadBufferSounds() {
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: BufferAudioContext })
  vi.resetModules()
  return import('./typingSounds')
}

test('preparing from a gesture resumes lazily without creating an audio source', async () => {
  const { prepareTypingSounds } = await loadSounds()

  prepareTypingSounds()
  await Promise.resolve()

  const context = MockAudioContext.instances[0]
  expect(context.resume).toHaveBeenCalledTimes(1)
  expect(context.createOscillator).not.toHaveBeenCalled()
  expect(context.createGain).not.toHaveBeenCalled()
})

test('playing a sound creates a short source and disconnects both nodes after ended', async () => {
  const { playTypingSound } = await loadSounds()

  playTypingSound('success', .5)
  await Promise.resolve()

  const context = MockAudioContext.instances[0]
  const oscillator = context.oscillators[0]
  const gain = context.gains[0]
  expect(oscillator).toBeDefined()
  expect(gain).toBeDefined()
  expect(oscillator.type).toBe('sine')
  expect(gain.gain.setValueAtTime).toHaveBeenCalledWith(.06, 1)
  const ended = oscillator.addEventListener.mock.calls[0]?.[1] as (() => void) | undefined
  ended?.()
  expect(oscillator.disconnect).toHaveBeenCalledTimes(1)
  expect(gain.disconnect).toHaveBeenCalledTimes(1)
})

test('zero volume does not create a source after a prepared context, including while resume is pending', async () => {
  let resolveResume!: () => void
  const resume = vi.fn(() => new Promise<void>(resolve => { resolveResume = resolve }))
  class PendingAudioContext extends MockAudioContext { override resume = resume }
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: PendingAudioContext })
  const { playTypingSound, prepareTypingSounds } = await loadSounds()

  prepareTypingSounds()
  playTypingSound('key', 0)
  resolveResume()
  await Promise.resolve()

  const context = MockAudioContext.instances[0]
  expect(context.createOscillator).not.toHaveBeenCalled()
  expect(context.createGain).not.toHaveBeenCalled()
})

test('muting cancels a pending nonzero sound before resume can create a source', async () => {
  let resolveResume!: () => void
  const resume = vi.fn(() => new Promise<void>(resolve => { resolveResume = resolve }))
  class PendingAudioContext extends MockAudioContext { override resume = resume }
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: PendingAudioContext })
  const { playTypingSound, setTypingSoundEnabled } = await loadSounds()

  playTypingSound('key', .5)
  setTypingSoundEnabled(false)
  resolveResume()
  await Promise.resolve()

  const context = MockAudioContext.instances[0]
  expect(context.createOscillator).not.toHaveBeenCalled()
  expect(context.createGain).not.toHaveBeenCalled()
})

test('muting disconnects an active source and stops it safely', async () => {
  const { playTypingSound, setTypingSoundEnabled } = await loadSounds()

  playTypingSound('key', .5)
  await Promise.resolve()
  const context = MockAudioContext.instances[0]
  const oscillator = context.oscillators[0]
  const gain = context.gains[0]
  expect(oscillator).toBeDefined()
  oscillator.stop.mockClear()
  oscillator.disconnect.mockClear()
  gain.disconnect.mockClear()
  setTypingSoundEnabled(false)

  expect(oscillator.stop).toHaveBeenCalledTimes(1)
  expect(oscillator.disconnect).toHaveBeenCalledTimes(1)
  expect(gain.disconnect).toHaveBeenCalledTimes(1)
})

test('resume denial and missing WebAudio fail closed without affecting callers', async () => {
  const resume = vi.fn(() => Promise.reject(new Error('gesture denied')))
  class DeniedAudioContext extends MockAudioContext { override resume = resume }
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: DeniedAudioContext })
  const denied = await loadSounds()
  expect(() => denied.prepareTypingSounds()).not.toThrow()
  denied.playTypingSound('key')
  await Promise.resolve()
  expect(MockAudioContext.instances[0].createOscillator).not.toHaveBeenCalled()

  Object.defineProperty(window, 'AudioContext', { configurable: true, value: undefined })
  Object.defineProperty(window, 'webkitAudioContext', { configurable: true, value: undefined })
  const unsupported = await loadSounds()
  expect(() => unsupported.prepareTypingSounds()).not.toThrow()
  expect(() => unsupported.playTypingSound('key')).not.toThrow()
})

test('buffer sources reuse cached buffers while style and sound kind select separate buffers', async () => {
  BufferAudioContext.instances = []
  const { playTypingSound, playTypingPreview } = await loadBufferSounds()
  const now = vi.spyOn(performance, 'now')
  now.mockReturnValue(100)

  playTypingSound('key', .5, 'soft')
  playTypingSound('success', .5, 'soft')
  now.mockReturnValue(200)
  playTypingPreview('mechanical', .5, 'key')
  await Promise.resolve()

  const context = BufferAudioContext.instances[0]
  expect(context.buffers).toHaveLength(3)
  expect(context.sources).toHaveLength(3)

  now.mockReturnValue(230)
  playTypingSound('key', .5, 'soft')
  await Promise.resolve()
  expect(context.buffers).toHaveLength(3)
  expect(context.sources).toHaveLength(4)
  now.mockRestore()
})

test('keyboard calls are throttled at 25ms but feedback calls are not', async () => {
  BufferAudioContext.instances = []
  const { KEYBOARD_THROTTLE_MS, playTypingSound } = await loadBufferSounds()
  const now = vi.spyOn(performance, 'now')
  now.mockReturnValue(100)
  playTypingSound('key')
  now.mockReturnValue(100 + KEYBOARD_THROTTLE_MS - 1)
  playTypingSound('backspace')
  now.mockReturnValue(100 + KEYBOARD_THROTTLE_MS)
  playTypingSound('space')
  playTypingSound('success')
  playTypingSound('error')
  await Promise.resolve()

  expect(BufferAudioContext.instances[0]?.sources).toHaveLength(4)
  now.mockRestore()
})

test('master mute gates keyboard and feedback before and after resume', async () => {
  BufferAudioContext.instances = []
  const { playTypingSound, setTypingSoundEnabled } = await loadBufferSounds()
  setTypingSoundEnabled(false)
  playTypingSound('key')
  playTypingSound('success')
  await Promise.resolve()
  expect(BufferAudioContext.instances).toHaveLength(0)

  setTypingSoundEnabled(true)
  playTypingSound('key')
  await Promise.resolve()
  expect(BufferAudioContext.instances[0]?.sources).toHaveLength(1)
  setTypingSoundEnabled(false)
  expect(BufferAudioContext.instances[0]?.sources[0]?.stop).toHaveBeenCalledTimes(1)
})

test('feedback mute only cancels feedback voices and pending feedback requests', async () => {
  BufferAudioContext.instances = []
  const { playTypingSound, setTypingFeedbackSoundEnabled } = await loadBufferSounds()
  const now = vi.spyOn(performance, 'now').mockReturnValue(100)
  playTypingSound('key')
  playTypingSound('success')
  await Promise.resolve()
  const context = BufferAudioContext.instances[0]
  expect(context.sources).toHaveLength(2)

  const keyboardSource = context.sources[0]
  const feedbackSource = context.sources[1]
  setTypingFeedbackSoundEnabled(false)
  expect(keyboardSource.stop).not.toHaveBeenCalled()
  expect(feedbackSource.stop).toHaveBeenCalledTimes(1)

  playTypingSound('error')
  await Promise.resolve()
  expect(context.sources).toHaveLength(2)
  now.mockRestore()
})

test('feedback mute preserves a pending keyboard voice while cancelling pending feedback', async () => {
  BufferAudioContext.instances = []
  let resolveResume!: () => void
  class PendingBufferAudioContext extends BufferAudioContext {
    override state: AudioContextState = 'suspended'
    override resume = vi.fn(() => new Promise<void>(resolve => {
      resolveResume = () => { this.state = 'running'; resolve() }
    }))
  }
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: PendingBufferAudioContext })
  vi.resetModules()
  const { playTypingSound, setTypingFeedbackSoundEnabled } = await import('./typingSounds')
  const now = vi.spyOn(performance, 'now').mockReturnValue(100)

  playTypingSound('key')
  playTypingSound('success')
  setTypingFeedbackSoundEnabled(false)
  resolveResume()
  await Promise.resolve()

  expect(BufferAudioContext.instances[0]?.sources).toHaveLength(1)
  now.mockRestore()
})

test('hidden documents do not initialize or queue audio', async () => {
  BufferAudioContext.instances = []
  const { playTypingSound, prepareTypingSounds } = await loadBufferSounds()
  const descriptor = Object.getOwnPropertyDescriptor(document, 'hidden')
  Object.defineProperty(document, 'hidden', { configurable: true, value: true })
  try {
    prepareTypingSounds()
    playTypingSound('key')
    await Promise.resolve()
    expect(BufferAudioContext.instances[0]?.sources).toHaveLength(0)
  } finally {
    if (descriptor) Object.defineProperty(document, 'hidden', descriptor)
    else Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  }
})

test('typewriter Enter is longer than Space while Space remains a distinct sound kind', async () => {
  BufferAudioContext.instances = []
  const { playTypingPreview } = await loadBufferSounds()
  const now = vi.spyOn(performance, 'now')
  now.mockReturnValue(100)
  playTypingPreview('typewriter', 1, 'space')
  now.mockReturnValue(200)
  playTypingPreview('typewriter', 1, 'return')
  await Promise.resolve()
  const context = BufferAudioContext.instances[0]
  expect(context.buffers).toHaveLength(2)
  expect(context.buffers[0]?.data.length).toBeLessThan(context.buffers[1]?.data.length ?? 0)
  now.mockRestore()
})
