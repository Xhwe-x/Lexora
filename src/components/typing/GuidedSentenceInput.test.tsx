import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import { GuidedSentenceInput } from './GuidedSentenceInput'
import { TypingSurface } from './TypingSurface'

function GuidedHarness({ initial = '', expected = 'one two three', onChange = vi.fn() }: { initial?: string; expected?: string; onChange?: ReturnType<typeof vi.fn> }) {
  const [value, setValue] = useState(initial)
  return <GuidedSentenceInput value={value} expected={expected} disabled={false} label="输入英文目标句" onChange={next => { onChange(next); setValue(next) }}/>
}

test('guided compatibility wrapper preserves the raw native buffer including blank spacing', () => {
  const onChange = vi.fn()
  render(<GuidedHarness initial="one  three" onChange={onChange}/>)
  const input = screen.getByRole('textbox') as HTMLInputElement

  expect(input.value).toBe('one  three')
  fireEvent.change(input, { target: { value: 'one  THREE' } })
  expect(onChange).toHaveBeenLastCalledWith('one  THREE')
})

test('guided edits preserve extra pasted words in the shared native input', () => {
  const onChange = vi.fn()
  render(<GuidedHarness initial="one two three four" onChange={onChange}/>)
  const input = screen.getByRole('textbox') as HTMLInputElement

  fireEvent.change(input, { target: { value: 'one TWO three four' } })
  expect(onChange).toHaveBeenLastCalledWith('one TWO three four')
})

test('guided multi-word paste remains one native final value without duplication', () => {
  const onChange = vi.fn()
  render(<GuidedHarness initial="one two three four" onChange={onChange}/>)
  const input = screen.getByRole('textbox') as HTMLInputElement

  fireEvent.change(input, { target: { value: 'one TWO THREE four' } })

  expect(onChange).toHaveBeenLastCalledWith('one TWO THREE four')
  expect(input.value).toBe('one TWO THREE four')
})

test('sentence input mode props keep one native input and preserve tab and extra words', () => {
  const props = { value: 'one\ttwo\tthree four', expected: 'one two three', label: '输入英文目标句', onChange: () => undefined, onSubmit: () => undefined }
  const { rerender } = render(<TypingSurface mode="sentence" sentenceInputMode="full" {...props}/>)
  const input = screen.getByRole('textbox', { name: /^输入英文目标句/ }) as HTMLInputElement

  rerender(<TypingSurface mode="sentence" sentenceInputMode="guided" {...props}/>)
  const fields = screen.getAllByRole('textbox') as HTMLInputElement[]
  expect(fields).toHaveLength(1)
  expect(fields[0]).toBe(input)
  expect(fields[0].value).toBe(props.value)
  expect(document.querySelectorAll('.guidedSentenceField')).toHaveLength(0)
})

test('guided blur keeps the native buffer without collapsing blanks', () => {
  const onChange = vi.fn()
  render(<GuidedHarness initial="one  three" onChange={onChange}/>)
  const input = screen.getByRole('textbox') as HTMLInputElement

  fireEvent.blur(input)
  expect(input.value).toBe('one  three')
  expect(onChange).not.toHaveBeenCalled()
})

test('guided Enter submits once while Space does not submit', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  const onChange = vi.fn()
  render(<TypingSurface mode="sentence" sentenceInputMode="guided" value="one two" expected="one two" label="输入英文目标句" onChange={onChange} onSubmit={onSubmit}/>)
  const input = screen.getByRole('textbox', { name: /^输入英文目标句/ }) as HTMLInputElement
  input.focus()

  await user.keyboard('{Enter}')
  expect(onSubmit).toHaveBeenCalledTimes(1)
  await user.keyboard(' ')
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(input)
  expect(screen.getAllByRole('textbox')).toHaveLength(1)

})

test('guided IME Enter and Space do not submit or move focus', () => {
  const onSubmit = vi.fn()
  render(<TypingSurface mode="sentence" sentenceInputMode="guided" value="one two" expected="one two" label="输入英文目标句" onChange={() => undefined} onSubmit={onSubmit}/>)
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
  const { container } = render(<TypingSurface mode="sentence" sentenceInputMode="guided" value="one " expected="one two three" label="输入英文目标句" onChange={() => undefined} onSubmit={() => undefined}/>)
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
  render(<TypingSurface mode="sentence" sentenceInputMode="guided" value="one " expected="one two three" label="输入英文目标句" onChange={() => undefined} onSubmit={() => undefined}/>)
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

test('shared guided compatibility input forwards final native value and key sounds', () => {
  const onSound = vi.fn()
  const onSubmit = vi.fn()
  render(<TypingSurface mode="sentence" sentenceInputMode="guided" value="one two" expected="one two" label="输入英文目标句" onChange={() => undefined} onSubmit={onSubmit} onSound={onSound}/>)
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

test('composition cleanup reports false when the guided input unmounts or changes item', () => {
  const onComposingChange = vi.fn()
  const { rerender, unmount } = render(<GuidedSentenceInput value="one" expected="one two" disabled={false} label="输入英文目标句" onChange={() => undefined} onComposingChange={onComposingChange}/>)
  const input = screen.getByRole('textbox')
  fireEvent.compositionStart(input)
  expect(onComposingChange).toHaveBeenLastCalledWith(true)
  rerender(<GuidedSentenceInput value="next" expected="next item" disabled={false} label="输入英文目标句" onChange={() => undefined} onComposingChange={onComposingChange}/>)
  expect(onComposingChange).toHaveBeenLastCalledWith(false)
  fireEvent.compositionStart(screen.getByRole('textbox'))
  unmount()
  expect(onComposingChange).toHaveBeenLastCalledWith(false)
})
