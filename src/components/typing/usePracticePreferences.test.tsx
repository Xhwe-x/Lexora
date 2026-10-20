import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { usePracticePreferences } from './usePracticePreferences'
import { expect, test, beforeEach } from 'vitest'

function Harness() {
  const preferences = usePracticePreferences()
  return <>
    <output aria-label="音效状态">{String(preferences.soundEnabled)}</output>
    <output aria-label="音量">{preferences.soundVolume}</output>
    <output aria-label="句子输入">{preferences.sentenceInputMode}</output>
    <output aria-label="音效风格">{preferences.soundStyle}</output>
    <output aria-label="提示音">{String(preferences.feedbackSoundEnabled)}</output>
    <output aria-label="自动朗读">{String(preferences.autoPronounce)}</output>
    <output aria-label="朗读语速">{preferences.speechRate}</output>
    <output aria-label="显示长度">{String(preferences.wordLengthHint)}</output>
    <output aria-label="显示首字母">{String(preferences.firstLetterHint)}</output>
    <output aria-label="即时判色">{String(preferences.liveColorHint)}</output>
    <button type="button" onClick={() => preferences.setSoundEnabled(!preferences.soundEnabled)}>切换音效</button>
    <button type="button" onClick={() => preferences.setSentenceInputMode(preferences.sentenceInputMode === 'full' ? 'guided' : 'full')}>切换输入模式</button>
    <button type="button" onClick={() => preferences.setSoundStyle('typewriter')}>切换风格</button>
    <button type="button" onClick={() => preferences.setFeedbackSoundEnabled(!preferences.feedbackSoundEnabled)}>切换提示音</button>
    <button type="button" onClick={() => preferences.setAutoPronounce(!preferences.autoPronounce)}>切换朗读</button>
    <button type="button" onClick={() => preferences.setSpeechRate('slow')}>慢速朗读</button>
    <button type="button" onClick={() => preferences.setWordLengthHint(!preferences.wordLengthHint)}>切换长度</button>
    <button type="button" onClick={() => preferences.setFirstLetterHint(!preferences.firstLetterHint)}>切换首字母</button>
    <button type="button" onClick={() => preferences.setLiveColorHint(!preferences.liveColorHint)}>切换判色</button>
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
  fireEvent.click(screen.getByRole('button', { name: '切换风格' }))
  fireEvent.click(screen.getByRole('button', { name: '切换提示音' }))
  fireEvent.click(screen.getByRole('button', { name: '切换朗读' }))
  fireEvent.click(screen.getByRole('button', { name: '慢速朗读' }))
  fireEvent.click(screen.getByRole('button', { name: '切换长度' }))
  fireEvent.click(screen.getByRole('button', { name: '切换首字母' }))
  fireEvent.click(screen.getByRole('button', { name: '切换判色' }))
  fireEvent.change(screen.getByRole('slider', { name: '调整音量' }), { target: { value: '0.7' } })

  await waitFor(() => {
    expect(JSON.parse(localStorage.getItem('lexora.practice.ui.v1') ?? '{}')).toEqual({
      soundEnabled: true, soundVolume: .7, sentenceInputMode: 'full', soundStyle: 'typewriter', feedbackSoundEnabled: false,
      autoPronounce: false, speechRate: 'slow', wordLengthHint: false, firstLetterHint: true, liveColorHint: true
    })
  })
  expect(localStorage.getItem('lexora:active-session')).toBeNull()
})

test('malformed practice preference storage fails closed to safe defaults', () => {
  localStorage.setItem('lexora.practice.ui.v1', '{not-json')
  render(<Harness />)

  expect(screen.getByLabelText('音效状态').textContent).toBe('true')
  expect(screen.getByLabelText('音量').textContent).toBe('0.6')
  expect(screen.getByLabelText('句子输入').textContent).toBe('full')
})

test('legacy three-field preferences preserve an existing .32 volume and normalize new fields on remount', async () => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: false, soundVolume: .32, sentenceInputMode: 'guided' }))
  const first = render(<Harness />)

  expect(screen.getByLabelText('音效状态').textContent).toBe('false')
  expect(screen.getByLabelText('音量').textContent).toBe('0.32')
  expect(screen.getByLabelText('音效风格').textContent).toBe('soft')
  expect(screen.getByLabelText('朗读语速').textContent).toBe('normal')
  await waitFor(() => expect(JSON.parse(localStorage.getItem('lexora.practice.ui.v1') ?? '{}')).toMatchObject({ soundEnabled: false, soundVolume: .32, sentenceInputMode: 'guided', soundStyle: 'soft' }))

  first.unmount()
  render(<Harness />)
  expect(screen.getByLabelText('音效状态').textContent).toBe('false')
  expect(screen.getByLabelText('音量').textContent).toBe('0.32')
  expect(screen.getByLabelText('句子输入').textContent).toBe('guided')
})
