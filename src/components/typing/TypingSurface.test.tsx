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
  const { container, rerender } = render(<TypingSurface value="" expected="ability" label="输入英文单词" onChange={() => undefined} onSubmit={onSubmit}/>)
  const form = screen.getByRole('textbox', { name: '输入英文单词' }).closest('form')!

  expect((screen.getByRole('button', { name: /检查答案/ }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.submit(form)
  expect(onSubmit).not.toHaveBeenCalled()

  rerender(<TypingSurface value="ability" expected="ability" disabled label="输入英文单词" onChange={() => undefined} onSubmit={onSubmit}/>)
  const hiddenInput = container.querySelector('#typing-surface-input') as HTMLInputElement
  expect(hiddenInput).not.toBeNull()
  expect(hiddenInput.disabled).toBe(true)
  expect(hiddenInput.closest('form')).toHaveProperty('hidden', true)
  fireEvent.submit(hiddenInput.closest('form')!)
  expect(onSubmit).not.toHaveBeenCalled()
})

test('word mode keeps live slots neutral and exposes the English no-autocorrect contract', () => {
  const { container } = render(<TypingSurface value="abilty" expected="ability" label="输入英文单词" onChange={() => undefined} onSubmit={() => undefined}/>)

  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  expect(input.tagName).toBe('INPUT')
  expect(input.getAttribute('autoCorrect')).toBe('off')
  expect(input.getAttribute('lang')).toBe('en')
  expect(container.querySelector('.typingSlots')).not.toBeNull()
  expect([...container.querySelectorAll('.typingSlot')].every(slot => !slot.classList.contains('right') && !slot.classList.contains('wrong'))).toBe(true)
})

test('sentence mode uses a textarea, blocks IME Enter, and submits once after composition', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  const { container } = render(<TypingSurface mode="sentence" value="I study English." expected="I study English." label="输入英文目标句" onChange={() => undefined} onSubmit={onSubmit}/>)

  const textarea = screen.getByRole('textbox', { name: '输入英文目标句' })
  expect(textarea.tagName).toBe('TEXTAREA')
  expect(textarea.getAttribute('autoCorrect')).toBe('off')
  expect(textarea.getAttribute('lang')).toBe('en')
  expect(container.querySelector('.typingSlots')).toBeNull()
  fireEvent.compositionStart(textarea)
  await user.keyboard('{Enter}')
  expect(onSubmit).not.toHaveBeenCalled()
  fireEvent.compositionEnd(textarea)
  await user.keyboard('{Enter}')
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('a submitted surface hides duplicate-submit affordances while its form remains guarded', () => {
  const onSubmit = vi.fn()
  const { container } = render(<TypingSurface value="ability" expected="ability" disabled label="输入英文单词" onChange={() => undefined} onSubmit={onSubmit}/>)
  expect(screen.queryByRole('button', { name: /检查答案/ })).toBeNull()
  expect(container.querySelector('.typingKeyboardHelp')).toBeNull()
  const hiddenInput = container.querySelector('#typing-surface-input') as HTMLInputElement
  expect(hiddenInput).not.toBeNull()
  fireEvent.submit(hiddenInput.closest('form')!)
  expect(onSubmit).not.toHaveBeenCalled()
})
