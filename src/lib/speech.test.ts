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
