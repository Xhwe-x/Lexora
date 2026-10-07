import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { usePracticePreferences } from './usePracticePreferences'
import { expect, test, beforeEach } from 'vitest'

function Harness() {
  const preferences = usePracticePreferences()
  return <>
    <output aria-label="音效状态">{String(preferences.soundEnabled)}</output>
    <output aria-label="音量">{preferences.soundVolume}</output>
    <output aria-label="句子输入">{preferences.sentenceInputMode}</output>
    <button type="button" onClick={() => preferences.setSoundEnabled(!preferences.soundEnabled)}>切换音效</button>
    <button type="button" onClick={() => preferences.setSentenceInputMode(preferences.sentenceInputMode === 'full' ? 'guided' : 'full')}>切换输入模式</button>
    <input aria-label="调整音量" type="range" min="0.05" max="1" step="0.05" value={preferences.soundVolume} onChange={event => preferences.setSoundVolume(Number(event.target.value))}/>
  </>
}

beforeEach(() => localStorage.clear())

test('practice preferences clamp persisted values, update independently, and stay outside learning snapshots', async () => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: false, soundVolume: 2, sentenceInputMode: 'guided', extra: 'ignored' }))
  render(<Harness />)

  expect(screen.getByLabelText('音效状态').textContent).toBe('false')
  expect(screen.getByLabelText('音量').textContent).toBe('1')
  expect(screen.getByLabelText('句子输入').textContent).toBe('guided')
  expect(localStorage.getItem('lexora:active-session')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '切换音效' }))
  fireEvent.click(screen.getByRole('button', { name: '切换输入模式' }))
  fireEvent.change(screen.getByRole('slider', { name: '调整音量' }), { target: { value: '0.7' } })

  await waitFor(() => {
    expect(JSON.parse(localStorage.getItem('lexora.practice.ui.v1') ?? '{}')).toEqual({ soundEnabled: true, soundVolume: .7, sentenceInputMode: 'full' })
  })
  expect(localStorage.getItem('lexora:active-session')).toBeNull()
})

test('malformed practice preference storage fails closed to safe defaults', () => {
  localStorage.setItem('lexora.practice.ui.v1', '{not-json')
  render(<Harness />)

  expect(screen.getByLabelText('音效状态').textContent).toBe('true')
  expect(screen.getByLabelText('音量').textContent).toBe('0.32')
  expect(screen.getByLabelText('句子输入').textContent).toBe('full')
})
