import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { SpeechButton } from './SpeechButton'

const { speakWithRequest, cancelSpeechRequest } = vi.hoisted(() => ({ speakWithRequest: vi.fn(), cancelSpeechRequest: vi.fn() }))
vi.mock('../../lib/speech', () => ({ speakWithRequest, cancelSpeechRequest }))

test('unmount cancels only the button-owned speech token', async () => {
  speakWithRequest.mockReset()
  cancelSpeechRequest.mockReset()
  speakWithRequest.mockReturnValueOnce({ token: 11, started: true }).mockReturnValueOnce({ token: 22, started: true })
  const user = userEvent.setup()
  const { unmount } = render(<><SpeechButton text="ability"/><SpeechButton text="advice"/></>)
  const buttons = screen.getAllByRole('button')

  await user.click(buttons[0]!)
  await user.click(buttons[1]!)
  unmount()

  expect(cancelSpeechRequest).toHaveBeenCalledWith(11)
  expect(cancelSpeechRequest).toHaveBeenCalledWith(22)
  expect(cancelSpeechRequest).toHaveBeenCalledTimes(2)
})

test('manual playback sends the exact English text and does not use a global cancel API', async () => {
  speakWithRequest.mockReset()
  cancelSpeechRequest.mockReset()
  speakWithRequest.mockReturnValue({ token: 7, started: true })
  const user = userEvent.setup()
  render(<SpeechButton text="Practice improves ability."/>)

  await user.click(screen.getByRole('button', { name: '播放 Practice improves ability. 发音' }))

  expect(speakWithRequest).toHaveBeenCalledWith('Practice improves ability.', 'en-US', expect.any(Object))
  expect(cancelSpeechRequest).not.toHaveBeenCalled()
})

test('synchronous onerror does not leave a button playing or retain a stale token', async () => {
  speakWithRequest.mockReset()
  cancelSpeechRequest.mockReset()
  speakWithRequest.mockImplementationOnce((_text, _lang, callbacks) => {
    callbacks.onError()
    return { token: 99, started: true }
  })
  const user = userEvent.setup()
  render(<SpeechButton text="sample" localOnly/>)
  const button = screen.getByRole('button')
  await user.click(button)
  expect(button.getAttribute('aria-pressed')).toBe('false')
  expect(button.getAttribute('aria-label')).toContain('本地发音暂不可用')
  expect(screen.getByRole('status').textContent).toMatch(/系统.*英语.*语音/)
  await user.click(button)
  expect(speakWithRequest).toHaveBeenCalledTimes(2)
  expect(cancelSpeechRequest).not.toHaveBeenCalled()
})
