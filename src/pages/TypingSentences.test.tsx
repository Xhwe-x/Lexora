import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { TypingSentences } from './TypingSentences'
import { sentenceLessons } from '../features/sentences/data'

vi.mock('../lib/speech', () => ({
  cancelSpeechRequest: vi.fn(),
  speakWithRequest: vi.fn(() => ({ token: 88, started: true })),
  setSpeechRate: vi.fn()
}))
import { speakWithRequest } from '../lib/speech'

async function revealAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '更多操作' }))
  const dialog = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(dialog).getByRole('button', { name: '显示答案' }))
  const input = await screen.findByRole('textbox', { name: /^输入英文目标句/ })
  await waitFor(() => expect(document.activeElement).toBe(input))
  await user.keyboard('{Enter}')
}

async function advanceSentenceFollowup(user: ReturnType<typeof userEvent.setup>) {
  const skip = screen.queryByRole('button', { name: '跳过到品读' })
  if (skip) await user.click(skip)
  else if (screen.queryByRole('textbox', { name: /^输入英文目标句/ })) {
    await revealAndSubmit(user)
  }
  await user.click(await waitFor(() => screen.getByRole('button', { name: /下一题/ })))
}

test('sentence typing focuses Next after grading and Enter advances to the next lesson', async () => {
  const user = userEvent.setup()
  render(<TypingSentences onExit={vi.fn()}/>)

  const input = screen.getByRole('textbox', { name: /^输入英文目标句/ })
  await user.type(input, sentenceLessons[0].en)
  await user.keyboard('{Enter}')

  const next = screen.getByRole('button', { name: /下一题/ })
  await waitFor(() => expect(document.activeElement).toBe(next))
  expect(screen.getByLabelText('已完成 1 / 6')).toBeTruthy()
  await user.keyboard('{Enter}')
  expect(screen.getByText(sentenceLessons[1].cn, { selector: '.immersiveChinese' })).toBeTruthy()
})

test('sentence retries each wrong core lesson at most once without exceeding core progress', async () => {
  const user = userEvent.setup()
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false }))
  render(<TypingSentences onExit={vi.fn()}/>)

  let input = screen.getByRole('textbox', { name: /^输入英文目标句/ })
  await user.type(input, 'not the target')
  await user.keyboard('{Enter}')
  await revealAndSubmit(user)
  await user.click(screen.getByRole('button', { name: /继续/ }))
  await advanceSentenceFollowup(user)

  for (let index = 1; index < sentenceLessons.length; index += 1) {
    input = screen.getByRole('textbox', { name: /^输入英文目标句/ })
    await user.click(input)
    await user.paste(sentenceLessons[index].en)
    await user.keyboard('{Enter}')
    await user.click(screen.getByRole('button', { name: /下一题/ }))
  }

  expect(screen.getByLabelText('已完成 6 / 6')).toBeTruthy()
  expect(screen.getByText('再试一次')).toBeTruthy()
  input = screen.getByRole('textbox', { name: /^输入英文目标句/ })
  await user.type(input, 'still not the target')
  await user.keyboard('{Enter}')
  await revealAndSubmit(user)
  await user.click(screen.getByRole('button', { name: /继续/ }))
  await advanceSentenceFollowup(user)

  expect(screen.getByText('句子练习完成')).toBeTruthy()
  expect(screen.getByText('答对 5 次，出现不同表达 2 次。参考表达已在每次提交后显示。')).toBeTruthy()
}, 10000)

test('sentence feedback speaks the exact English target and labels analysis as unreviewed', async () => {
  const user = userEvent.setup()
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false }))
  vi.mocked(speakWithRequest).mockClear()
  render(<TypingSentences onExit={vi.fn()}/>)

  const input = screen.getByRole('textbox', { name: /^输入英文目标句/ })
  await user.type(input, 'not the target')
  await user.keyboard('{Enter}')
  await revealAndSubmit(user)
  await user.click(screen.getByRole('button', { name: /继续/ }))
  await revealAndSubmit(user)

  expect(screen.getByRole('region', { name: '参考表达' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: `播放 ${sentenceLessons[0].en} 发音` }))
  expect(speakWithRequest).toHaveBeenCalledWith(sentenceLessons[0].en, 'en-US', expect.any(Object))
})

test.each([
  { mode: 'full' as const, label: '输入英文目标句' },
  { mode: 'guided' as const, label: '输入英文目标句' }
])('restores persisted $mode sentence input and focus after preference trigger close', async ({ mode, label }) => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: true, soundVolume: .32, sentenceInputMode: mode }))
  const user = userEvent.setup()
  render(<TypingSentences onExit={vi.fn()}/>)
  const initialInput = screen.getByRole('textbox', { name: new RegExp(`^${label}`) })
  expect(initialInput).toBeTruthy()

  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  const panel = screen.getByRole('complementary', { name: '练习偏好' })
  await user.click(within(panel).getByRole('button', { name: '发音' }))
  expect(within(panel).queryByRole('radio', { name: '完整输入' })).toBeNull()
  expect(within(panel).queryByRole('radio', { name: '词位引导' })).toBeNull()
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await new Promise(resolve => setTimeout(resolve, 0))

  expect(document.activeElement).toBe(initialInput)
  expect(screen.getByRole('textbox', { name: /^输入英文目标句/ })).toBeTruthy()
})

test('guided sentence preference close restores focus to the last editable field', async () => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: true, soundVolume: .32, sentenceInputMode: 'guided' }))
  const user = userEvent.setup()
  render(<TypingSentences onExit={vi.fn()}/>)
  const lastField = screen.getByRole('textbox', { name: /^输入英文目标句/ })
  lastField.focus()
  expect(document.activeElement).toBe(lastField)

  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await new Promise(resolve => setTimeout(resolve, 0))

  expect(document.activeElement).toBe(lastField)
})

test.each([
  { mode: 'full' as const, label: '输入英文目标句' },
  { mode: 'guided' as const, label: '输入英文目标句' }
])('graded $mode sentence restores focus to Next after preference close', async ({ mode, label }) => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: true, soundVolume: .32, sentenceInputMode: mode }))
  const user = userEvent.setup()
  render(<TypingSentences onExit={vi.fn()}/>)
  const input = screen.getByRole('textbox', { name: new RegExp(`^${label}`) })
  await user.type(input, 'wrong')
  await user.keyboard('{Enter}')
  await revealAndSubmit(user)

  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: /继续/ }))
})

test('sentence follow-up keeps the actual previous answer and starts at the shared spelling grid', async () => {
  const user = userEvent.setup()
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false }))
  render(<TypingSentences onExit={vi.fn()}/>)
  const input = screen.getByRole('textbox', { name: /^输入英文目标句/ })
  await user.type(input, 'not the target')
  await user.keyboard('{Enter}')
  await revealAndSubmit(user)
  await user.click(screen.getByRole('button', { name: /继续/ }))

  const previous = document.querySelector('.followupPreviousAnswer')!
  expect(previous.textContent).toContain('（未输入）')
  expect(screen.getByRole('textbox', { name: /^输入英文目标句/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: '显示答案' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '检查' })).toBeTruthy()
  expect(screen.queryByText('先记住这组搭配')).toBeNull()
})
