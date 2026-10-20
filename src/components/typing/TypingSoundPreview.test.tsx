import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { TypingSoundPreview } from './TypingSoundPreview'

const { prepareTypingSounds, playTypingPreview, getTypingAudioState } = vi.hoisted(() => ({
  prepareTypingSounds: vi.fn(),
  playTypingPreview: vi.fn(),
  getTypingAudioState: vi.fn(() => ({ supported: true, initialized: true, state: 'running' as const, activeVoices: 0 }))
}))

vi.mock('./typingSounds', () => ({ prepareTypingSounds, playTypingPreview, getTypingAudioState }))

test('development preview exposes three styles at three fixed volumes without changing preferences', () => {
  const { container } = render(<TypingSoundPreview />)
  const preview = screen.queryByRole('region', { name: '开发音效试听' })
  if (!import.meta.env?.DEV) {
    expect(preview).toBeNull()
    return
  }

  expect(preview).not.toBeNull()
  expect(within(preview!).getAllByRole('group')).toHaveLength(3)
  expect(within(preview!).getAllByRole('button')).toHaveLength(9)
  expect(container.textContent).toContain('活动声部：0')

  const firstStyle = within(preview!).getAllByRole('group')[0]!
  fireEvent.click(within(firstStyle).getByRole('button', { name: '60%' }))
  expect(prepareTypingSounds).toHaveBeenCalledTimes(1)
  expect(playTypingPreview).toHaveBeenCalledWith('soft', .6)
})
