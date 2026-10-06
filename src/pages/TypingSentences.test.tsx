import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { TypingSentences } from './TypingSentences'
import { sentenceLessons } from '../features/sentences/data'

test('sentence typing focuses Next after grading and Enter advances to the next lesson', async () => {
  const user = userEvent.setup()
  render(<TypingSentences onExit={vi.fn()}/>)

  const input = screen.getByRole('textbox', { name: '输入英文目标句' })
  await user.type(input, sentenceLessons[0].en)
  await user.keyboard('{Enter}')

  const next = screen.getByRole('button', { name: /下一句/ })
  await waitFor(() => expect(document.activeElement).toBe(next))
  expect(screen.getByLabelText('已完成 1 / 6')).toBeTruthy()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('heading', { name: sentenceLessons[1].cn })).toBeTruthy()
})

test('sentence retries each wrong core lesson at most once without exceeding core progress', async () => {
  const user = userEvent.setup()
  render(<TypingSentences onExit={vi.fn()}/>)

  let input = screen.getByRole('textbox', { name: '输入英文目标句' })
  await user.type(input, 'not the target')
  await user.keyboard('{Enter}')
  await user.keyboard('{Enter}')

  for (let index = 1; index < sentenceLessons.length; index += 1) {
    input = screen.getByRole('textbox', { name: '输入英文目标句' })
    await user.type(input, sentenceLessons[index].en)
    await user.keyboard('{Enter}')
    await user.keyboard('{Enter}')
  }

  expect(screen.getByLabelText('已完成 6 / 6')).toBeTruthy()
  expect(screen.getByText('FIXED TARGET · 再试一次')).toBeTruthy()
  input = screen.getByRole('textbox', { name: '输入英文目标句' })
  await user.type(input, 'still not the target')
  await user.keyboard('{Enter}')
  await user.keyboard('{Enter}')

  expect(screen.getByText('句子练习完成')).toBeTruthy()
  expect(screen.getByText('答对 5 次，出现不同表达 2 次。参考表达已在每次提交后显示。')).toBeTruthy()
})
