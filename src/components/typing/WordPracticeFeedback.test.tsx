import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { WordPracticeFeedback } from './WordPracticeFeedback'
import type { Word } from '../../features/words/types'

vi.mock('../../lib/speech', () => ({
  cancelSpeechRequest: vi.fn(),
  speakWithRequest: vi.fn(() => ({ token: 41, started: true }))
}))

import { cancelSpeechRequest, speakWithRequest } from '../../lib/speech'

const word: Word = {
  id: 'ability', en: 'ability', zh: '能力', example: 'Practice improves your ability to speak.', exampleZh: '练习提高你的能力。', level: 'A2', category: '学习'
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(cancelSpeechRequest).mockClear()
  vi.mocked(speakWithRequest).mockClear()
})

afterEach(() => vi.useRealTimers())

test('auto pronunciation waits for feedback delay and uses the English target only', () => {
  const { unmount } = render(<WordPracticeFeedback word={word} autoPronounce/>)

  expect(speakWithRequest).not.toHaveBeenCalled()
  vi.advanceTimersByTime(179)
  expect(speakWithRequest).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(speakWithRequest).toHaveBeenCalledWith('ability')

  unmount()
  expect(cancelSpeechRequest).toHaveBeenCalledWith(41)
})

test('does not auto-pronounce when the result is not eligible or when restore suppresses it', () => {
  const { unmount } = render(<WordPracticeFeedback word={word} autoPronounce={false}/>)
  vi.advanceTimersByTime(500)
  expect(speakWithRequest).not.toHaveBeenCalled()
  unmount()

  render(<WordPracticeFeedback word={word} autoPronounce suppressAuto/>)
  vi.advanceTimersByTime(500)
  expect(speakWithRequest).not.toHaveBeenCalled()
})

test('highlights only the complete target word and keeps surrounding sentence text intact', () => {
  const { container } = render(<WordPracticeFeedback word={{ ...word, en: 'ability', example: 'An inability is not ability.' }}/>)
  const marks = [...container.querySelectorAll('mark')]

  expect(marks).toHaveLength(1)
  expect(marks[0]?.textContent).toBe('ability')
  expect(container.querySelector('.sentenceAnswerCard b')?.textContent).toBe('An inability is not ability.')
})

test('speech controls send the displayed English phrase and cancel auto speech before manual playback', () => {
  render(<WordPracticeFeedback word={word}/>)

  fireEvent.click(screen.getByRole('button', { name: '播放 ability 发音' }))
  expect(speakWithRequest).toHaveBeenCalledWith('ability', 'en-US', expect.any(Object))
  fireEvent.click(screen.getByRole('button', { name: '播放 Practice improves your ability to speak. 发音' }))
  expect(speakWithRequest).toHaveBeenCalledWith('Practice improves your ability to speak.', 'en-US', expect.any(Object))
})

test('explicit pronunciation before the auto timer fires cancels the pending auto request', () => {
  render(<WordPracticeFeedback word={word} autoPronounce/>)

  fireEvent.click(screen.getByRole('button', { name: '播放 ability 发音' }))
  expect(speakWithRequest).toHaveBeenCalledTimes(1)
  expect(speakWithRequest).toHaveBeenCalledWith('ability', 'en-US', expect.any(Object))
  vi.advanceTimersByTime(500)
  expect(speakWithRequest).toHaveBeenCalledTimes(1)
})

test('sentence-role feedback keeps the unreviewed draft behind the shared review gate', () => {
  const { container } = render(<WordPracticeFeedback word={word}/>)

  expect(screen.getByRole('region', { name: '参考表达' })).toBeTruthy()
  expect(screen.queryByRole('list')).toBeNull()
  expect(screen.queryByRole('button', { name: /improves.*谓语/ })).toBeNull()
  expect(container.querySelectorAll('.sentenceAnswerCard').length).toBeGreaterThan(0)
})
