import { act, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { createRef, type ComponentProps } from 'react'
import type { ImmersiveTyperActions } from './SentenceTyper'
import { WordTypingInput } from './WordTypingInput'

const helpers = { length: false, firstLetter: false, liveColor: false, autoPronounce: false }

function renderInput(overrides: Partial<ComponentProps<typeof WordTypingInput>> = {}) {
  const props: ComponentProps<typeof WordTypingInput> = {
    value: '', expected: 'ability', usedAssists: [], onChange: vi.fn(), onSubmit: vi.fn(), onReveal: vi.fn(), onAssistShown: vi.fn(), helpers,
    ...overrides
  }
  return { ...render(<WordTypingInput {...props}/>), props }
}

test('uses one native input and forwards pasted extra characters without an answer-length cap', () => {
  const onChange = vi.fn()
  const { container } = renderInput({ onChange })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement

  fireEvent.change(input, { target: { value: 'ability-extra' } })

  expect(onChange).toHaveBeenCalledWith('ability-extra')
  expect(input.maxLength).toBe(-1)
  expect(container.querySelectorAll('input')).toHaveLength(1)
  expect(input.className).toContain('wordTypingNative')
  expect(container.querySelector('.wordCellCard')).not.toBeNull()
  expect(container.querySelector('.wordCellCard')?.textContent).toBe('ability-extra')
  expect(container.querySelectorAll('.wordCell')).toHaveLength('ability-extra'.length + 1)
  expect(container.textContent).not.toContain('7 个字母')
})

test('extra ASCII paste beyond the expected answer keeps the raw value and native node in the fixed grid', () => {
  const onChange = vi.fn()
  const { container, rerender } = renderInput({ value: 'cat', expected: 'cat', onChange, helpers: { ...helpers, liveColor: true } })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement
  const pasted = 'cat-extra-long'

  fireEvent.change(input, { target: { value: pasted } })
  expect(onChange).toHaveBeenCalledWith(pasted)
  rerender(<WordTypingInput value={pasted} expected="cat" usedAssists={[]} onChange={onChange} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={{ ...helpers, liveColor: true }}/>)

  expect(screen.getByRole('textbox', { name: '输入英文单词' })).toBe(input)
  expect(input.value).toBe(pasted)
  expect(container.querySelector('.wordCellCard')).not.toBeNull()
  expect(container.querySelectorAll('.wordCell')).toHaveLength(pasted.length + 1)
})

test('length assistance off allows ASCII input beyond the expected answer without fallback', () => {
  const value = 'abilityextra'
  const { container } = renderInput({ value, expected: 'ability', helpers })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement

  expect(input.value).toBe(value)
  expect(container.querySelector('.wordCellCard')).not.toBeNull()
  expect(container.querySelectorAll('.wordCell')).toHaveLength(value.length + 1)
})

test('native composing key events block Ctrl+; even without compositionStart', () => {
  const onReveal = vi.fn()
  const { container } = renderInput({ onReveal })
  const input = screen.getByRole('textbox', { name: '输入英文单词' })

  fireEvent.keyDown(input, { key: ';', ctrlKey: true, isComposing: true })

  expect(onReveal).not.toHaveBeenCalled()
  expect(container.querySelector('#word-typing-input')).toBe(input)
})

test('large ASCII paste preserves the raw value while retaining the fixed grid beyond 32 characters', () => {
  const value = 'a'.repeat(40)
  const { container } = renderInput({ value, expected: 'ability', helpers })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement

  expect(input.value).toBe(value)
  expect(container.querySelector('.wordCellCard')).not.toBeNull()
  expect(container.querySelectorAll('.wordCell')).toHaveLength(value.length + 1)
})

test('word input remains usable when ResizeObserver is unavailable', () => {
  vi.stubGlobal('ResizeObserver', undefined)
  try {
    const { container } = renderInput({ value: 'ability', expected: 'ability', helpers: { ...helpers, length: true } })
    const input = screen.getByRole('textbox', { name: '输入英文单词，共 7 个字母' })

    expect(input).toBeTruthy()
    expect((input as HTMLInputElement).value).toBe('ability')
    expect(container.querySelector('.wordCellCard')).not.toBeNull()
  } finally {
    vi.unstubAllGlobals()
  }
})

test('IME composition blocks Enter submit, reveal, and keyboard sounds until composition ends', () => {
  const onSubmit = vi.fn()
  const onReveal = vi.fn()
  const onSound = vi.fn()
  const { container } = renderInput({ onSubmit, onReveal, onSound })
  const input = screen.getByRole('textbox', { name: '输入英文单词' })

  fireEvent.compositionStart(input)
  fireEvent.keyDown(input, { key: 'Enter', nativeEvent: { isComposing: true } })
  fireEvent.keyDown(input, { key: ';', ctrlKey: true, nativeEvent: { isComposing: true } })
  fireEvent.submit(input.closest('form')!)

  expect(onSubmit).not.toHaveBeenCalled()
  expect(onReveal).not.toHaveBeenCalled()
  expect(onSound).not.toHaveBeenCalled()

  fireEvent.compositionEnd(input)
  fireEvent.keyDown(input, { key: ';', ctrlKey: true })
  expect(onReveal).toHaveBeenCalledTimes(1)
  expect(container.querySelector('[role="alert"]')).toBeNull()
})

test('an explicit submit immediately after composition commit keeps the native final value', () => {
  const onSubmit = vi.fn()
  renderInput({ onSubmit })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement

  fireEvent.compositionStart(input)
  fireEvent.change(input, { target: { value: 'ability' } })
  fireEvent.compositionEnd(input)
  fireEvent.submit(input.closest('form')!)

  expect(onSubmit).toHaveBeenCalledWith('ability')
})

test('fixed grid stays on the native input for mid-caret, non-ASCII, and long input', () => {
  const { container, rerender } = renderInput({ value: 'abi', expected: 'ability', helpers: { ...helpers, liveColor: true } })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement

  Object.defineProperty(input, 'selectionStart', { configurable: true, value: 1 })
  Object.defineProperty(input, 'selectionEnd', { configurable: true, value: 1 })
  fireEvent.select(input)
  expect(container.querySelector('.wordCellCard')).not.toBeNull()

  rerender(<WordTypingInput value="你" expected="ability" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={{ ...helpers, liveColor: true }}/>)
  expect(screen.getByRole('textbox', { name: '输入英文单词' })).toBe(input)
  expect(container.querySelector('.wordCellCard')).not.toBeNull()
  expect(container.querySelectorAll('.wordCell')).toHaveLength(2)

  rerender(<WordTypingInput value={'a'.repeat(33)} expected={'a'.repeat(34)} usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={{ ...helpers, liveColor: true }}/>)
  expect(screen.getByRole('textbox', { name: '输入英文单词' })).toBe(input)
  expect(container.querySelector('.wordCellCard')).not.toBeNull()
  Object.defineProperty(input, 'selectionStart', { configurable: true, value: 33 })
  Object.defineProperty(input, 'selectionEnd', { configurable: true, value: 33 })
  fireEvent.select(input)
  expect(container.querySelectorAll('.wordCell')).toHaveLength(34)

  rerender(<WordTypingInput value="abi" expected="ability" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={{ ...helpers, liveColor: true }}/>)
  const endInput = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement
  Object.defineProperty(endInput, 'selectionStart', { configurable: true, value: 3 })
  Object.defineProperty(endInput, 'selectionEnd', { configurable: true, value: 3 })
  fireEvent.select(endInput)
  expect(container.querySelector('.wordCellCard')).not.toBeNull()
  expect(container.querySelectorAll('.wordCell')).toHaveLength(4)
  expect(container.querySelectorAll('.wordCell.is-current')).toHaveLength(1)
})

test('visual cells are non-interactive spans while delegated clicks place the UTF-16 caret', () => {
  const { container } = renderInput({ value: 'ab😀 c', expected: 'ab😀 c' })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement
  const cells = Array.from(container.querySelectorAll<HTMLElement>('.wordCell'))

  expect(cells.every(cell => cell.tagName === 'SPAN')).toBe(true)
  expect(container.querySelectorAll('.wordCell button')).toHaveLength(0)
  expect(cells.map(cell => cell.dataset.offset)).toEqual(['0', '1', '2', '5', '6'])

  fireEvent.click(cells[3])
  expect(input.selectionStart).toBe(5)
  expect(input.selectionEnd).toBe(5)

  Object.defineProperty(input, 'selectionStart', { configurable: true, value: 2 })
  Object.defineProperty(input, 'selectionEnd', { configurable: true, value: 4 })
  fireEvent.select(input)
  expect(container.querySelectorAll('.wordCell.is-selected')).toHaveLength(1)
})

test('caret movement keeps the current cell visible in the horizontal viewport', () => {
  const { container } = renderInput({ value: 'abcdefghij', expected: 'abcdefghij' })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement
  const viewport = container.querySelector('.wordCellCard') as HTMLElement
  const cells = Array.from(container.querySelectorAll<HTMLElement>('.wordCell'))

  Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 40 })
  Object.defineProperty(viewport, 'scrollLeft', { configurable: true, writable: true, value: 0 })
  for (const cell of cells) {
    const offset = Number(cell.dataset.offset)
    Object.defineProperty(cell, 'offsetLeft', { configurable: true, value: offset * 20 })
    Object.defineProperty(cell, 'offsetWidth', { configurable: true, value: 20 })
  }

  Object.defineProperty(input, 'selectionStart', { configurable: true, value: 8 })
  Object.defineProperty(input, 'selectionEnd', { configurable: true, value: 8 })
  fireEvent.select(input)
  expect(viewport.scrollLeft).toBe(140)

  Object.defineProperty(viewport, 'scrollLeft', { configurable: true, writable: true, value: 140 })
  Object.defineProperty(input, 'selectionStart', { configurable: true, value: 1 })
  Object.defineProperty(input, 'selectionEnd', { configurable: true, value: 1 })
  fireEvent.select(input)
  expect(viewport.scrollLeft).toBe(20)
})

test('composition keeps the native selection stable and leaves controls outside the scrolling viewport', () => {
  const { container } = renderInput({ value: 'abcdef', expected: 'abcdef' })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement
  const viewport = container.querySelector('.wordCellCard') as HTMLElement
  const cell = container.querySelector<HTMLElement>('.wordCell[data-offset="1"]')!

  input.setSelectionRange(4, 4)
  const originalValue = input.value
  fireEvent.compositionStart(input)
  fireEvent.click(cell)
  fireEvent.keyDown(input, { key: ';', ctrlKey: true, nativeEvent: { isComposing: true } })

  expect(input.value).toBe(originalValue)
  expect(input.selectionStart).toBe(4)
  expect(input.selectionEnd).toBe(4)
  expect(viewport.querySelector('input')).toBeNull()
  expect(viewport.querySelectorAll('button')).toHaveLength(0)
  expect(container.querySelector('.wordTypingActions')).not.toBeNull()
  expect(container.querySelector('.wordTypingActions')?.parentElement).not.toBe(viewport)

  fireEvent.compositionEnd(input)
  expect(input.value).toBe(originalValue)
})

test('scrollbar-origin mousedown keeps native scrolling while blank viewport space focuses without changing selection', () => {
  const { container } = renderInput({ value: 'abcdef', expected: 'abcdef' })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement
  const submit = screen.getByRole('button', { name: /检查答案/ })
  const viewport = container.querySelector('.wordCellCard') as HTMLElement
  Object.defineProperty(viewport, 'offsetHeight', { configurable: true, value: 100 })
  Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 80 })
  Object.defineProperty(viewport, 'getBoundingClientRect', { configurable: true, value: () => ({ bottom: 100 }) })

  input.setSelectionRange(4, 4)
  submit.focus()
  const scrollbarPress = createEvent.mouseDown(viewport, { clientY: 95 })
  fireEvent(viewport, scrollbarPress)
  expect(scrollbarPress.defaultPrevented).toBe(false)
  expect(document.activeElement).toBe(submit)

  const blankPress = createEvent.mouseDown(viewport, { clientY: 10 })
  fireEvent(viewport, blankPress)
  expect(blankPress.defaultPrevented).toBe(true)
  expect(document.activeElement).toBe(input)
  expect(input.selectionStart).toBe(4)
  expect(input.selectionEnd).toBe(4)
})

test('disabled cell clicks do not move the native selection', () => {
  const { container } = renderInput({ value: 'ab😀', expected: 'ab😀', disabled: true })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement
  input.setSelectionRange(1, 1)
  fireEvent.click(container.querySelector<HTMLElement>('.wordCell[data-offset="0"]')!)
  expect(input.selectionStart).toBe(1)
  expect(input.selectionEnd).toBe(1)
})

test('length accessibility is conditional and slot backgrounds never mirror native glyph text', () => {
  const { container, rerender } = renderInput({ value: '', expected: 'ability' })
  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  expect(input.getAttribute('aria-label')).toBeNull()
  expect(container.textContent).not.toContain('7 个字母')
  expect(container.querySelectorAll('.wordCell')).toHaveLength(1)

  rerender(<WordTypingInput value="" expected="ability" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={{ ...helpers, length: true }}/>)
  expect(screen.getByRole('textbox', { name: '输入英文单词，共 7 个字母' })).toBe(input)
  expect(container.querySelectorAll('.wordCell')).toHaveLength(7)
  expect(container.querySelector('.wordCellCard')?.textContent).toBe('')
})

test('length-off grids use typed characters plus one cursor without leaking the expected length', () => {
  const { container, rerender } = renderInput({ expected: 'ability' })
  expect(container.querySelectorAll('.wordCell')).toHaveLength(1)

  rerender(<WordTypingInput value="" expected="cat" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers}/>)
  expect(container.querySelectorAll('.wordCell')).toHaveLength(1)

  rerender(<WordTypingInput value="ab" expected="ability" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers}/>)
  const typedInput = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement
  typedInput.setSelectionRange(2, 2)
  fireEvent.change(typedInput, { target: { value: 'ab' } })
  fireEvent.select(typedInput)
  expect(container.querySelectorAll('.wordCell')).toHaveLength(3)

  rerender(<WordTypingInput value="ab" expected="cat" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers}/>)
  expect(container.querySelectorAll('.wordCell')).toHaveLength(3)
})

test('first-letter and live-color helpers do not add hidden length slots and record their own assists', () => {
  const onAssistShown = vi.fn()
  const { container, rerender } = renderInput({ expected: 'ability', onAssistShown, helpers: { ...helpers, firstLetter: true } })
  expect(container.querySelectorAll('.wordCell')).toHaveLength(1)
  expect(onAssistShown).toHaveBeenCalledWith('first-letter')
  expect(onAssistShown).not.toHaveBeenCalledWith('length')

  rerender(<WordTypingInput value="" expected="ability" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={onAssistShown} helpers={{ ...helpers, liveColor: true }}/>)
  expect(container.querySelectorAll('.wordCell')).toHaveLength(1)
  expect(onAssistShown).toHaveBeenCalledWith('live-color')
  expect(onAssistShown).not.toHaveBeenCalledWith('length')
})

test('length helper keeps the target grid and grows for overflow without truncating the native value', () => {
  const value = 'ability-extra'
  const { container } = renderInput({ value, expected: 'ability', helpers: { ...helpers, length: true } })
  const input = screen.getByRole('textbox', { name: '输入英文单词，共 7 个字母' }) as HTMLInputElement

  expect(input.value).toBe(value)
  expect(container.querySelectorAll('.wordCell')).toHaveLength(value.length + 1)
})

test('shared key sounds cover typing, deletion, Space, and Enter while filtering modifiers and repeats', () => {
  const onSound = vi.fn()
  const { container } = renderInput({ onSound })
  const input = screen.getByRole('textbox', { name: '输入英文单词' })

  fireEvent.keyDown(input, { key: 'a' })
  fireEvent.keyDown(input, { key: 'Backspace' })
  fireEvent.keyDown(input, { key: ' ' })
  fireEvent.keyDown(input, { key: 'Enter' })
  fireEvent.keyDown(input, { key: 'a', repeat: true })
  fireEvent.keyDown(input, { key: 'a', ctrlKey: true })
  fireEvent.compositionStart(input)
  fireEvent.keyDown(input, { key: 'a', nativeEvent: { isComposing: true } })
  fireEvent.compositionEnd(input)

  expect(onSound.mock.calls.map(([sound]) => sound)).toEqual(['key', 'backspace', 'space', 'return'])
  expect(container.querySelector('#word-typing-input')).toBe(input)
})

test('length and first-letter helpers report their use once for the active word', () => {
  const onAssistShown = vi.fn()
  renderInput({ onAssistShown, helpers: { ...helpers, length: true, firstLetter: true } })

  expect(onAssistShown).toHaveBeenCalledWith('length')
  expect(onAssistShown).toHaveBeenCalledWith('first-letter')
})

test('assist notice shows one current notice or one prior sticky notice without doubling', () => {
  const current = renderInput({ helpers: { ...helpers, length: true } })
  expect(current.container.querySelectorAll('.wordTypingAssistStatus')).toHaveLength(1)
  expect(current.container.textContent).toContain('辅助已开启')
  current.unmount()

  const empty = renderInput()
  const emptyStatus = empty.container.querySelector('.wordTypingAssistStatus') as HTMLElement
  expect(emptyStatus.textContent).toBe('\u00a0')
  expect(emptyStatus.getAttribute('aria-hidden')).toBe('true')
  empty.unmount()

  const prior = renderInput({ usedAssists: ['length'] as const, helpers })
  expect(prior.container.querySelectorAll('.wordTypingAssistStatus')).toHaveLength(1)
  expect(prior.container.textContent).toContain('此前使用的辅助')
  expect(prior.container.querySelector('.wordTypingAssistStatus')?.getAttribute('aria-hidden')).toBe('false')
  prior.unmount()

  const combined = renderInput({ usedAssists: ['length'] as const, helpers: { ...helpers, liveColor: true } })
  expect(combined.container.querySelectorAll('.wordTypingAssistStatus')).toHaveLength(1)
  expect(combined.container.textContent).toContain('辅助已开启')
})

test('input errors expose an invalid native control and an explicit description', () => {
  const { container } = renderInput({ inputError: '请检查拼写。' })
  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  const error = container.querySelector('[role="alert"]') as HTMLElement

  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(input.getAttribute('aria-describedby')).toBe(error.id)
  expect(error.textContent).toBe('请检查拼写。')
})

test('forced-colors mode keeps the grid free of decorative live markers', () => {
  const original = window.matchMedia
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })) })
  try {
    const { container } = renderInput({ value: 'abi', helpers: { ...helpers, liveColor: true } })
    expect(container.querySelector('.wordTypingLiveMarkers')).toBeNull()
    expect(container.querySelector('.wordCellCard')).not.toBeNull()
    expect(container.querySelectorAll('.wordCell')).toHaveLength(4)
  } finally {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: original })
  }
})

test('phrase punctuation tolerance keeps apostrophe omission from showing a live mismatch', () => {
  const overrides = {
    value: 'dont stop',
    expected: "don't stop",
    helpers: { ...helpers, liveColor: true },
    punctuationOptional: true
  } as unknown as Partial<ComponentProps<typeof WordTypingInput>>
  const { container } = renderInput(overrides)

  expect(container.querySelectorAll('.wordCell.is-mismatch')).toHaveLength(0)
})

test('immersive opt-in adapter renders SentenceTyper while the default remains the legacy input', () => {
  const onSubmit = vi.fn()
  const { container } = renderInput({
    expected: 'cat dog',
    onSubmit,
    immersive: true,
    immersivePreferences: { mode: 'normal', autoNext: false }
  })
  const input = screen.getByRole('textbox', { name: '输入英文单词' })

  expect(container.querySelector('.immersiveSentenceNative')).toBe(input)
  expect(container.querySelector('.wordCellCard')).toBeNull()
  fireEvent.change(input, { target: { value: 'cat dog' } })
  fireEvent.keyDown(input, { key: 'Enter' })

  expect((input as HTMLInputElement).value).toBe('cat dog')
  expect(onSubmit).toHaveBeenCalledWith('cat dog')
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('immersive adapter forwards punctuation tolerance and reveal assistance without invoking legacy reveal', () => {
  const onReveal = vi.fn()
  const onAssistShown = vi.fn()
  const { container } = renderInput({
    expected: "I'm well-known",
    onReveal,
    onAssistShown,
    immersive: true,
    punctuationOptional: true,
    immersivePreferences: { mode: 'hard', autoNext: false }
  })
  fireEvent.click(screen.getByRole('button', { name: '显示答案' }))

  expect(onReveal).not.toHaveBeenCalled()
  expect(onAssistShown).toHaveBeenCalledWith('answer')
  expect(container.querySelector('.immersiveWordSlotHint')?.textContent).toBe("I'm")
})

test('free answer metrics count Unicode inserts cumulatively without subtracting replacement or deletion', () => {
  const onProgress = vi.fn()
  const { container } = renderInput({
    expected: 'ability',
    immersive: true,
    immersivePreferences: { mode: 'normal', autoNext: false, answerMode: 'free' },
    onProgress
  })
  const input = screen.getByRole('textbox', { name: '输入英文单词' }) as HTMLInputElement
  const progress = () => onProgress.mock.calls.at(-1)?.[0] as { typedCount: number; errors: number }

  fireEvent.change(input, { target: { value: 'a😀' } })
  expect(progress().typedCount).toBe(2)
  fireEvent.change(input, { target: { value: 'a😀x' } })
  expect(progress().typedCount).toBe(3)
  fireEvent.change(input, { target: { value: 'a' } })
  expect(progress().typedCount).toBe(3)
  expect(container.querySelector('.wordCellCard')).toBeTruthy()
})

test('free grading records one error per nonempty incorrect draft revision and not per unchanged retry', () => {
  const onProgress = vi.fn()
  const onSubmit = vi.fn()
  renderInput({
    expected: 'ability',
    immersive: true,
    immersivePreferences: { mode: 'normal', autoNext: false, answerMode: 'free' },
    onProgress,
    onSubmit
  })
  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  const form = input.closest('form')!
  const progress = () => onProgress.mock.calls.at(-1)?.[0] as { errors: number }

  fireEvent.change(input, { target: { value: 'wrong' } })
  fireEvent.submit(form)
  expect(progress().errors).toBe(1)
  fireEvent.submit(form)
  expect(progress().errors).toBe(1)
  fireEvent.change(input, { target: { value: 'wrong again' } })
  fireEvent.submit(form)
  expect(progress().errors).toBe(2)
  expect(onSubmit).toHaveBeenCalledTimes(3)
})

test('immersive adapter can toggle false to true to false without a hooks-order failure', () => {
  const view = renderInput({ expected: 'cat', onSubmit: vi.fn() })

  expect(() => {
    view.rerender(<WordTypingInput {...view.props} immersive immersivePreferences={{ mode: 'normal', autoNext: false }} />)
    view.rerender(<WordTypingInput {...view.props} immersive={false} />)
  }).not.toThrow()
  expect(view.container.querySelector('.wordCellCard')).not.toBeNull()
})

test('free reveal is immediately ready via the same imperative handle and records answer exposure', () => {
  const actionsRef = createRef<ImmersiveTyperActions>()
  const assist = vi.fn()
  const onAttemptSubmit = vi.fn(() => ({ kind: 'revealed' as const }))
  renderInput({ immersive: true, immersivePreferences: { mode: 'normal', autoNext: false, answerMode: 'free' }, actionsRef, onAssistShown: assist, onAttemptSubmit })
  const handle = actionsRef.current!
  act(() => {
    handle.reveal()
    expect(handle.status()).toBe('ready')
  })
  expect(assist).toHaveBeenCalledExactlyOnceWith('answer')
  expect(onAttemptSubmit).not.toHaveBeenCalled()
})

test('free input with previously stored answer assist is revealed after remount and grades an empty confirmation as exposed', () => {
  const actionsRef = createRef<ImmersiveTyperActions>()
  const onAttemptSubmit = vi.fn(() => ({ kind: 'revealed' as const }))
  renderInput({ immersive: true, immersivePreferences: { mode: 'normal', autoNext: false, answerMode: 'free' }, usedAssists: ['answer'], actionsRef, onAttemptSubmit })
  expect(actionsRef.current?.status()).toBe('ready')
  act(() => { actionsRef.current?.check() })
  expect(onAttemptSubmit).toHaveBeenCalledWith(expect.objectContaining({ answer: '', revealed: true, independent: false }))
})

test('remembered free input hints do not emit draft assists before work begins', () => {
  const onAssistShown = vi.fn()
  renderInput({ immersive: true, immersivePreferences: { mode: 'normal', autoNext: false, answerMode: 'free' }, onAssistShown, helpers: { ...helpers, firstLetter: true, length: true, liveColor: true } })
  expect(onAssistShown).not.toHaveBeenCalled()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } })
  expect(onAssistShown.mock.calls.map(([assist]) => assist)).toEqual(['length', 'first-letter', 'live-color'])
})

test('free punctuation-optional evidence agrees with sentence grading', () => {
  const onAttemptComplete = vi.fn()
  renderInput({ immersive: true, expected: "It's ready.", punctuationOptional: true, immersivePreferences: { mode: 'normal', autoNext: false, answerMode: 'free' }, onAttemptComplete })
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: 'Its ready' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onAttemptComplete).toHaveBeenCalledWith(expect.objectContaining({ errors: 0, independent: true, revealed: false }))
})
