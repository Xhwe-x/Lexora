import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cancelSpeech, cancelSpeechRequest, setSpeechRate, speakWithRequest } from './speech'

class FakeUtterance {
  onstart?: () => void
  onend?: () => void
  onerror?: () => void
  lang = ''
  rate = 0
  constructor(public text: string) {}
}

let speech: { speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> }

beforeEach(() => {
  speech = { speak: vi.fn(), cancel: vi.fn() }
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: speech })
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
})

afterEach(() => {
  cancelSpeech()
  vi.useRealTimers()
  setSpeechRate('normal')
  vi.unstubAllGlobals()
})

test('speakWithRequest exposes a token and delivers English utterance callbacks', () => {
  const onStart = vi.fn()
  const onEnd = vi.fn()
  const request = speakWithRequest('ability', 'en-US', { onStart, onEnd })
  const utterance = speech.speak.mock.calls[0]?.[0] as FakeUtterance

  expect(request?.started).toBe(true)
  expect(request?.token).toEqual(expect.any(Number))
  expect(utterance.text).toBe('ability')
  expect(utterance.lang).toBe('en-US')
  utterance.onstart?.()
  utterance.onend?.()
  expect(onStart).toHaveBeenCalledTimes(1)
  expect(onEnd).toHaveBeenCalledTimes(1)
})

test.each([
  ['slow', .75],
  ['normal', .9]
] as const)('uses the selected speech rate: %s', (rate, expectedRate) => {
  setSpeechRate(rate)
  speakWithRequest('ability')
  const utterance = speech.speak.mock.calls[0]?.[0] as FakeUtterance
  expect(utterance.rate).toBe(expectedRate)
})

test('late callbacks from an old owner cannot alter the newer request', () => {
  const oldEnd = vi.fn()
  const currentEnd = vi.fn()
  const old = speakWithRequest('old', 'en-US', { onEnd: oldEnd })!
  const oldUtterance = speech.speak.mock.calls[0]?.[0] as FakeUtterance
  speakWithRequest('current', 'en-US', { onEnd: currentEnd })
  const currentUtterance = speech.speak.mock.calls[1]?.[0] as FakeUtterance

  cancelSpeechRequest(old.token)
  oldUtterance.onend?.()
  expect(oldEnd).toHaveBeenCalledTimes(1)
  expect(currentEnd).not.toHaveBeenCalled()

  currentUtterance.onend?.()
  expect(currentEnd).toHaveBeenCalledTimes(1)
})

test('cancelSpeechRequest only cancels the request that currently owns playback', () => {
  const first = speakWithRequest('first')!
  const second = speakWithRequest('second')!
  speech.cancel.mockClear()

  cancelSpeechRequest(first.token)
  expect(speech.cancel).not.toHaveBeenCalled()
  cancelSpeechRequest(second.token)
  expect(speech.cancel).toHaveBeenCalledTimes(1)
})

test('speech synthesis failures clean up the request and report an error without poisoning the next request', () => {
  const onError = vi.fn()
  speech.speak.mockImplementationOnce(() => { throw new Error('speech unavailable') })

  expect(speakWithRequest('broken', 'en-US', { onError })).toBeUndefined()
  expect(onError).toHaveBeenCalledTimes(1)

  const next = speakWithRequest('recovered')
  expect(next?.started).toBe(true)
  expect(speech.speak).toHaveBeenCalledTimes(2)
})

test('local-only reader speech chooses a local English voice, never a remote default', () => {
  const localVoice = { localService: true, lang: 'en-GB' }
  Object.assign(speech, { getVoices: () => [{ localService: false, lang: 'en-US' }, localVoice] })
  speakWithRequest('Private text', 'en-US', { localOnly: true })
  expect(speech.speak.mock.calls[0][0].voice).toBe(localVoice)
})

test('local-only reader speech fails closed without a local English voice', () => {
  Object.assign(speech, { getVoices: () => [{ localService: true, lang: 'zh-CN' }, { localService: false, lang: 'en-US' }] })
  const onError = vi.fn()
  expect(speakWithRequest('Private text', 'en-US', { localOnly: true, onError })).toBeUndefined()
  expect(speech.speak).not.toHaveBeenCalled()
  expect(onError).toHaveBeenCalledOnce()
})

function coldVoices() {
  vi.useFakeTimers()
  const getVoices = vi.fn((): { localService: boolean; lang: string }[] => [])
  const bus = new EventTarget()
  Object.assign(speech, {
    getVoices,
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus)
  })
  return { getVoices, changed: () => bus.dispatchEvent(new Event('voiceschanged')) }
}

test('warms the native voice list at module load without starting audio', async () => {
  const getVoices = vi.fn(() => [])
  Object.assign(speech, { getVoices })
  vi.resetModules()
  await import('./speech')
  expect(getVoices).toHaveBeenCalled()
  expect(speech.speak).not.toHaveBeenCalled()
})

test('a cold local request waits through an empty event, then selects only the matching offline voice once', () => {
  const { getVoices, changed } = coldVoices()
  const onError = vi.fn()
  const request = speakWithRequest('private sample', 'en-US', { localOnly: true, onError })
  expect(request?.token).toEqual(expect.any(Number))
  changed()
  vi.advanceTimersByTime(290)
  expect(onError).not.toHaveBeenCalled()
  expect(speech.speak).not.toHaveBeenCalled()
  const local = { localService: true, lang: 'en-US' }
  getVoices.mockReturnValue([{ localService: false, lang: 'en-US' }, { localService: true, lang: 'en-GB' }, local])
  changed()
  changed()
  vi.advanceTimersByTime(500)
  expect(speech.speak).toHaveBeenCalledOnce()
  expect(speech.speak.mock.calls[0][0].voice).toBe(local)
  expect(onError).not.toHaveBeenCalled()
})

test('a cold local request fails closed at its deadline and ignores late events', () => {
  const { getVoices, changed } = coldVoices()
  const onError = vi.fn()
  speakWithRequest('offline', 'en-US', { localOnly: true, onError })
  vi.advanceTimersByTime(299)
  expect(onError).not.toHaveBeenCalled()
  vi.advanceTimersByTime(101)
  expect(onError).toHaveBeenCalledOnce()
  getVoices.mockReturnValue([{ localService: true, lang: 'en-US' }])
  changed()
  expect(speech.speak).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})

test('superseding a waiting owner releases its listener and timeout without replaying private text', () => {
  const { getVoices, changed } = coldVoices()
  const onEnd = vi.fn()
  const onError = vi.fn()
  speakWithRequest('discard', 'en-US', { localOnly: true, onEnd, onError })
  speakWithRequest('current')
  const reads = getVoices.mock.calls.length
  changed()
  vi.advanceTimersByTime(500)
  expect(onEnd).toHaveBeenCalledOnce()
  expect(onError).not.toHaveBeenCalled()
  expect(getVoices).toHaveBeenCalledTimes(reads)
  expect(speech.speak.mock.calls.map(([u]) => u.text)).toEqual(['current'])
})

test('a voice inventory exception fails closed rather than leaking text or throwing', () => {
  Object.assign(speech, { getVoices: () => { throw new Error('No native voices') } })
  const onError = vi.fn()
  expect(speakWithRequest('private', 'en-US', { localOnly: true, onError })).toBeUndefined()
  expect(onError).toHaveBeenCalledOnce()
  expect(speech.speak).not.toHaveBeenCalled()
})
