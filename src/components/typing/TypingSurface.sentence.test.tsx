import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { TypingSurface } from './TypingSurface'

test('sentence rerenders keep one native input and preserve tab and extra words', () => {
  const props = { value: 'one\ttwo\tthree four', expected: 'one two three', label: '输入英文目标句', onChange: () => undefined, onSubmit: () => undefined }
  const { rerender } = render(<TypingSurface mode="sentence" {...props}/>)
  const input = screen.getByRole('textbox', { name: /^输入英文目标句/ }) as HTMLInputElement

  rerender(<TypingSurface mode="sentence" {...props}/>)
  const fields = screen.getAllByRole('textbox') as HTMLInputElement[]
  expect(fields).toHaveLength(1)
  expect(fields[0]).toBe(input)
  expect(fields[0].value).toBe(props.value)
  expect(document.querySelectorAll('.guidedSentenceField')).toHaveLength(0)
})


test('sentence Enter submits once while Space does not submit', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  const onChange = vi.fn()
  render(<TypingSurface mode="sentence" value="one two" expected="one two" label="输入英文目标句" onChange={onChange} onSubmit={onSubmit}/>)
  const input = screen.getByRole('textbox', { name: /^输入英文目标句/ }) as HTMLInputElement
  input.focus()

  await user.keyboard('{Enter}')
  expect(onSubmit).toHaveBeenCalledTimes(1)
  await user.keyboard(' ')
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(input)
  expect(screen.getAllByRole('textbox')).toHaveLength(1)

})

test('sentence IME Enter and Space do not submit or move focus', () => {
  const onSubmit = vi.fn()
  render(<TypingSurface mode="sentence" value="one two" expected="one two" label="输入英文目标句" onChange={() => undefined} onSubmit={onSubmit}/>)
  const input = screen.getByRole('textbox', { name: '输入英文目标句' }) as HTMLInputElement
  input.focus()
  fireEvent.compositionStart(input)
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
  fireEvent.keyDown(input, { key: ' ', isComposing: true })
  expect(onSubmit).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(input)
  fireEvent.submit(input.closest('form')!)
  expect(onSubmit).not.toHaveBeenCalled()
  fireEvent.compositionEnd(input)
})

test('sentence grid has one accessible native input and receives initial focus', () => {
  const { container } = render(<TypingSurface mode="sentence" value="one " expected="one two three" label="输入英文目标句" onChange={() => undefined} onSubmit={() => undefined}/>)
  const fields = screen.getAllByRole('textbox', { name: /^输入英文目标句/ }) as HTMLInputElement[]

  expect(fields).toHaveLength(1)
  expect(fields[0].getAttribute('autocomplete')).toBe('off')
  expect(fields[0].getAttribute('lang')).toBe('en')
  expect(document.activeElement).toBe(fields[0])
  expect(container.querySelectorAll('.wordCellCard')).toHaveLength(1)
  expect(container.querySelectorAll('.guidedSentenceField')).toHaveLength(0)
})

test('sentence grid keeps keyboard focus on the shared input without field hopping', async () => {
  const user = userEvent.setup()
  render(<TypingSurface mode="sentence" value="one " expected="one two three" label="输入英文目标句" onChange={() => undefined} onSubmit={() => undefined}/>)
  const input = screen.getByRole('textbox', { name: /^输入英文目标句/ }) as HTMLInputElement
  input.focus()

  fireEvent.keyDown(input, { key: ' ' })
  expect(document.activeElement).toBe(input)
  await user.tab()
  expect(screen.getAllByRole('textbox')).toHaveLength(1)
  input.focus()
  fireEvent.keyDown(input, { key: 'Backspace' })
  expect(document.activeElement).toBe(input)
})

test('shared native input forwards final native value and key sounds', () => {
  const onSound = vi.fn()
  const onSubmit = vi.fn()
  render(<TypingSurface mode="sentence" value="one two" expected="one two" label="输入英文目标句" onChange={() => undefined} onSubmit={onSubmit} onSound={onSound}/>)
  const fields = screen.getAllByRole('textbox')

  fireEvent.keyDown(fields[0], { key: 'a' })
  fireEvent.keyDown(fields[0], { key: 'Backspace' })
  fireEvent.keyDown(fields[0], { key: ' ' })
  fireEvent.keyDown(fields[0], { key: 'Enter' })
  fireEvent.keyDown(fields[0], { key: 'a', repeat: true })
  fireEvent.keyDown(fields[0], { key: 'a', ctrlKey: true })

  expect(onSound.mock.calls.map(([sound]) => sound)).toEqual(['key', 'backspace', 'space', 'return'])
  expect(onSubmit).toHaveBeenCalledTimes(1)
})
