import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import { GuidedSentenceInput } from './GuidedSentenceInput'
import { TypingSurface } from './TypingSurface'

function GuidedHarness({ initial = '', expected = 'one two three', onChange = vi.fn() }: { initial?: string; expected?: string; onChange?: ReturnType<typeof vi.fn> }) {
  const [value, setValue] = useState(initial)
  return <GuidedSentenceInput value={value} expected={expected} disabled={false} label="输入英文目标句" onChange={next => { onChange(next); setValue(next) }}/>
}

test('guided fields preserve blank slots and do not shift a later word', () => {
  const onChange = vi.fn()
  render(<GuidedHarness initial="one  three" onChange={onChange}/>)
  const fields = screen.getAllByRole('textbox') as HTMLInputElement[]

  expect(fields.map(field => field.value)).toEqual(['one', '', 'three'])
  fireEvent.change(fields[2], { target: { value: 'THREE' } })
  expect(onChange).toHaveBeenLastCalledWith('one  THREE')
})

test('guided edits preserve extra pasted words when the sentence has more words than fields', () => {
  const onChange = vi.fn()
  render(<GuidedHarness initial="one two three four" onChange={onChange}/>)
  const fields = screen.getAllByRole('textbox') as HTMLInputElement[]

  fireEvent.change(fields[1], { target: { value: 'TWO' } })
  expect(onChange).toHaveBeenLastCalledWith('one TWO three four')
})

test('guided multi-word paste overwrites following slots without duplicating their old values', () => {
  const onChange = vi.fn()
  render(<GuidedHarness initial="one two three four" onChange={onChange}/>)
  const fields = screen.getAllByRole('textbox') as HTMLInputElement[]

  fireEvent.change(fields[1], { target: { value: 'TWO THREE' } })

  expect(onChange).toHaveBeenLastCalledWith('one TWO THREE four')
  expect((screen.getAllByRole('textbox') as HTMLInputElement[]).map(field => field.value)).toEqual(['one', 'TWO', 'THREE', 'four'])
})

test('switching from full sentence input preserves newline, tab, and extra words in guided fields', () => {
  const props = { value: 'one\ntwo\tthree four', expected: 'one two three', label: '输入英文目标句', onChange: () => undefined, onSubmit: () => undefined }
  const { rerender } = render(<TypingSurface mode="sentence" sentenceInputMode="full" {...props}/>)

  rerender(<TypingSurface mode="sentence" sentenceInputMode="guided" {...props}/>)
  const fields = screen.getAllByRole('textbox') as HTMLInputElement[]
  expect(fields).toHaveLength(4)
  expect(fields.map(field => field.value)).toEqual(['one', 'two', 'three', 'four'])
})

test('guided blur serializes the current slots without collapsing blanks', () => {
  const onChange = vi.fn()
  render(<GuidedHarness initial="one  three" onChange={onChange}/>)
  const fields = screen.getAllByRole('textbox')

  fireEvent.blur(fields[0])
  expect(onChange).toHaveBeenLastCalledWith('one  three')
})

test('guided Enter submits once while Space does not submit', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  const onChange = vi.fn()
  render(<TypingSurface mode="sentence" sentenceInputMode="guided" value="one two" expected="one two" label="输入英文目标句" onChange={onChange} onSubmit={onSubmit}/>)
  const group = screen.getByRole('group', { name: '输入英文目标句' })
  const fields = within(group).getAllByRole('textbox') as HTMLInputElement[]
  fields[0].focus()

  await user.keyboard('{Enter}')
  expect(onSubmit).toHaveBeenCalledTimes(1)
  await user.keyboard(' ')
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(fields[1])

})

test('guided IME Enter and Space do not submit or move focus', () => {
  const onSubmit = vi.fn()
  render(<TypingSurface mode="sentence" sentenceInputMode="guided" value="one two" expected="one two" label="输入英文目标句" onChange={() => undefined} onSubmit={onSubmit}/>)
  const group = screen.getByRole('group', { name: '输入英文目标句' })
  const fields = within(group).getAllByRole('textbox') as HTMLInputElement[]
  fields[0].focus()
  fireEvent.compositionStart(fields[0])
  fireEvent.keyDown(fields[0], { key: 'Enter', isComposing: true })
  fireEvent.keyDown(fields[0], { key: ' ', isComposing: true })
  expect(onSubmit).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(fields[0])
  fireEvent.submit(fields[0].closest('form')!)
  expect(onSubmit).not.toHaveBeenCalled()
  fireEvent.compositionEnd(fields[0])
})

test('guided inputs have independent accessible names and receive initial focus', () => {
  const { container } = render(<TypingSurface mode="sentence" sentenceInputMode="guided" value="one " expected="one two three" label="输入英文目标句" onChange={() => undefined} onSubmit={() => undefined}/>)
  const group = screen.getByRole('group', { name: '输入英文目标句' })
  const fields = within(group).getAllByRole('textbox') as HTMLInputElement[]

  expect(new Set(fields.map(field => field.getAttribute('aria-label') || field.closest('label')?.textContent)).size).toBe(fields.length)
  expect(fields.every(field => (field.getAttribute('aria-label') || field.closest('label')?.textContent)?.trim())).toBe(true)
  expect(document.activeElement).toBe(fields[0])
  expect(container.querySelectorAll('.guidedSentenceField')).toHaveLength(3)
})

test('guided Space, Tab, and Backspace move between fields without losing the empty slot', async () => {
  const user = userEvent.setup()
  render(<TypingSurface mode="sentence" sentenceInputMode="guided" value="one " expected="one two three" label="输入英文目标句" onChange={() => undefined} onSubmit={() => undefined}/>)
  const group = screen.getByRole('group', { name: '输入英文目标句' })
  const fields = within(group).getAllByRole('textbox') as HTMLInputElement[]
  fields[0].focus()

  fireEvent.keyDown(fields[0], { key: ' ' })
  expect(document.activeElement).toBe(fields[1])
  await user.tab()
  expect(document.activeElement).toBe(fields[2])
  fields[1].focus()
  fireEvent.keyDown(fields[1], { key: 'Backspace' })
  expect(document.activeElement).toBe(fields[0])
})
