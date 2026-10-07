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
