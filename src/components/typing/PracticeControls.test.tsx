import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { PracticeControls } from './PracticeControls'
import type { PracticePreferences } from './usePracticePreferences'

vi.mock('./typingSounds', () => ({
  prepareTypingSounds: vi.fn(),
  playTypingPreview: vi.fn(),
  getTypingAudioState: vi.fn(() => ({ supported: false, initialized: false, state: 'unsupported', activeVoices: 0 }))
}))

const preferences: PracticePreferences = {
  soundEnabled: true,
  soundVolume: .32,
  sentenceInputMode: 'full',
  soundStyle: 'soft',
  feedbackSoundEnabled: true,
  autoPronounce: true,
  speechRate: 'normal',
  wordLengthHint: true,
  firstLetterHint: false,
  liveColorHint: false
}

function renderControls(overrides: Partial<PracticePreferences> = {}, onCloseFocus = vi.fn(), wordMode = true) {
  const onChange = {
    soundEnabled: vi.fn(), soundVolume: vi.fn(), soundStyle: vi.fn(), feedbackSoundEnabled: vi.fn(),
    autoPronounce: vi.fn(), speechRate: vi.fn(), sentenceInputMode: vi.fn(), wordLengthHint: vi.fn(), firstLetterHint: vi.fn(), liveColorHint: vi.fn()
  }
  const view = render(<>
    <input aria-label="练习输入" />
    <PracticeControls preferences={{ ...preferences, ...overrides }} onChange={onChange} wordMode={wordMode} onCloseFocus={onCloseFocus}/>
  </>)
  return { ...view, onChange, onCloseFocus }
}

test('preference trigger opens a nonmodal dock with tabbed sound, pronunciation, and assist groups', async () => {
  const user = userEvent.setup()
  const { container } = renderControls()
  const trigger = screen.getByRole('button', { name: '练习偏好' })

  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(trigger.getAttribute('aria-controls')).toBe('practice-preferences-panel')
  await user.click(trigger)

  const panel = screen.getByRole('complementary', { name: '练习偏好' })
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(within(panel).getByRole('button', { name: '音效' }).getAttribute('aria-pressed')).toBe('true')
  expect(within(panel).getByRole('checkbox', { name: '音效总开关' })).toBeTruthy()
  expect(within(panel).queryByRole('checkbox', { name: '自动朗读单词' })).toBeNull()
  await user.click(within(panel).getByRole('button', { name: '发音' }))
  expect(within(panel).getByRole('checkbox', { name: '自动朗读单词' })).toBeTruthy()
  await user.click(within(panel).getByRole('button', { name: '辅助' }))
  expect(within(panel).getByRole('checkbox', { name: '显示长度' })).toBeTruthy()
  expect(container.querySelector('.modalScrim')).toBeNull()
  expect(panel.getAttribute('role')).toBeNull()
})

test('Escape closes the dock and restores focus to the active practice input', async () => {
  const user = userEvent.setup()
  const onCloseFocus = vi.fn(() => screen.getByRole('textbox', { name: '练习输入' }).focus())
  renderControls({}, onCloseFocus)
  const trigger = screen.getByRole('button', { name: '练习偏好' })
  await user.click(trigger)
  await user.keyboard('{Escape}')

  expect(screen.queryByRole('complementary', { name: '练习偏好' })).toBeNull()
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(onCloseFocus).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: '练习输入' }))
})

test('reclicking the trigger closes the dock and restores focus through the same path', async () => {
  const user = userEvent.setup()
  const onCloseFocus = vi.fn(() => screen.getByRole('textbox', { name: '练习输入' }).focus())
  renderControls({}, onCloseFocus)
  const trigger = screen.getByRole('button', { name: '练习偏好' })
  await user.click(trigger)
  await user.click(trigger)

  expect(screen.queryByRole('complementary', { name: '练习偏好' })).toBeNull()
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(onCloseFocus).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: '练习输入' }))
})

test('Tab and Shift+Tab stay within the dock and clicking the practice input does not dismiss it', async () => {
  const user = userEvent.setup()
  renderControls()
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  const panel = screen.getByRole('complementary', { name: '练习偏好' })
  const focusables = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex="0"]')]
  expect(focusables.length).toBeGreaterThan(2)

  focusables.at(-1)!.focus()
  fireEvent.keyDown(panel, { key: 'Tab' })
  expect(document.activeElement).toBe(focusables[0])

  fireEvent.keyDown(panel, { key: 'Tab', shiftKey: true })
  expect(document.activeElement).toBe(focusables.at(-1))

  await user.click(screen.getByRole('textbox', { name: '练习输入' }))
  expect(screen.getByRole('complementary', { name: '练习偏好' })).toBeTruthy()
})

test('preference controls expose and forward the full preference set', async () => {
  const user = userEvent.setup()
  const { onChange } = renderControls()
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  const panel = screen.getByRole('complementary', { name: '练习偏好' })

  await user.click(within(panel).getByRole('checkbox', { name: '音效总开关' }))
  await user.click(within(panel).getByRole('radio', { name: '机械键盘' }))
  await user.click(within(panel).getByRole('checkbox', { name: '答对答错提示音' }))
  await user.click(within(panel).getByRole('button', { name: '发音' }))
  await user.click(within(panel).getByRole('checkbox', { name: '自动朗读单词' }))
  await user.click(within(panel).getByRole('radio', { name: '慢' }))
  await user.click(within(panel).getByRole('button', { name: '辅助' }))
  await user.click(within(panel).getByRole('checkbox', { name: '显示首字母' }))
  await user.click(within(panel).getByRole('checkbox', { name: '即时判色' }))

  expect(onChange.soundEnabled).toHaveBeenCalledWith(false)
  expect(onChange.soundStyle).toHaveBeenCalledWith('mechanical')
  expect(onChange.feedbackSoundEnabled).toHaveBeenCalledWith(false)
  expect(onChange.autoPronounce).toHaveBeenCalledWith(false)
  expect(onChange.speechRate).toHaveBeenCalledWith('slow')
  expect(onChange.firstLetterHint).toHaveBeenCalledWith(true)
  expect(onChange.liveColorHint).toHaveBeenCalledWith(true)
})

test('speech tab keeps speech settings and exposes no removed sentence mode switch', async () => {
  const user = userEvent.setup()
  const { onChange } = renderControls({ sentenceInputMode: 'full' }, vi.fn(), false)
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  const panel = screen.getByRole('complementary', { name: '练习偏好' })
  await user.click(within(panel).getByRole('button', { name: '发音' }))

  expect(within(panel).getByRole('checkbox', { name: '自动朗读单词' })).toBeTruthy()
  expect(within(panel).getByRole('radio', { name: '正常' })).toBeTruthy()
  expect(within(panel).queryByRole('radio', { name: '完整输入' })).toBeNull()
  expect(within(panel).queryByRole('radio', { name: '词位引导' })).toBeNull()
  expect(onChange.sentenceInputMode).not.toHaveBeenCalled()
  expect(within(panel).queryByRole('button', { name: '辅助' })).toBeNull()
})

test('preview buttons play without changing the selected style', async () => {
  const user = userEvent.setup()
  const { onChange } = renderControls()
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  const panel = screen.getByRole('complementary', { name: '练习偏好' })
  const preview = within(panel).getByRole('button', { name: '试听机械键盘' })
  await user.click(preview)

  expect(onChange.soundStyle).not.toHaveBeenCalled()
  expect((within(panel).getByRole('radio', { name: '轻敲' }) as HTMLInputElement).checked).toBe(true)
})

test('development sound matrix is disclosed on demand instead of stacking in the sound group', async () => {
  const user = userEvent.setup()
  renderControls()
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  const panel = screen.getByRole('complementary', { name: '练习偏好' })
  const details = panel.querySelector('details') as HTMLDetailsElement
  expect(details.open).toBe(false)

  await user.click(within(panel).getByText('开发音效矩阵'))
  expect(details.open).toBe(true)
  expect(within(panel).getByRole('region', { name: '开发音效试听' })).toBeTruthy()
  expect(within(panel).getAllByRole('button').filter(button => ['20%', '60%', '100%'].includes(button.textContent ?? '')).length).toBe(9)

  await user.click(within(panel).getByText('开发音效矩阵'))
  expect(details.open).toBe(false)
})

test('production mode omits the development sound matrix disclosure entirely', async () => {
  vi.stubEnv('DEV', false)
  try {
    const user = userEvent.setup()
    renderControls()
    await user.click(screen.getByRole('button', { name: '练习偏好' }))

    expect(screen.getByRole('complementary', { name: '练习偏好' }).querySelector('details')).toBeNull()
  } finally {
    vi.unstubAllEnvs()
  }
})
