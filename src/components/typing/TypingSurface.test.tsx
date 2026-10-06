import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { TypingSurface } from './TypingSurface'

test('TypingSurface does not submit while an IME composition is active', async () => {
  const onSubmit = vi.fn()
  const user = userEvent.setup()
  render(<TypingSurface value="ability" expected="ability" label="输入英文单词" onChange={() => undefined} onSubmit={onSubmit}/>)

  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  const form = input.closest('form')!
  fireEvent.compositionStart(input)
  await user.keyboard('{Enter}')
  expect(onSubmit).not.toHaveBeenCalled()

  fireEvent.compositionEnd(input)
  fireEvent.submit(form)
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('TypingSurface blocks blank and disabled submissions', () => {
  const onSubmit = vi.fn()
  const { rerender } = render(<TypingSurface value="" expected="ability" label="输入英文单词" onChange={() => undefined} onSubmit={onSubmit}/>)
  const form = screen.getByRole('textbox', { name: '输入英文单词' }).closest('form')!

  expect((screen.getByRole('button', { name: /检查答案/ }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.submit(form)
  expect(onSubmit).not.toHaveBeenCalled()

  rerender(<TypingSurface value="ability" expected="ability" disabled label="输入英文单词" onChange={() => undefined} onSubmit={onSubmit}/>)
  expect((screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement).disabled).toBe(true)
  fireEvent.submit(screen.getByRole('textbox', { name: '输入英文单词' }).closest('form')!)
  expect(onSubmit).not.toHaveBeenCalled()
})
