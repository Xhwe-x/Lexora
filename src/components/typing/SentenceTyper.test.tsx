import { ReviewRow } from './ReviewRow'
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { createElement, memo, type ComponentProps, type ReactElement } from 'react'
import { SentenceTyper, type ImmersiveAttemptMeta } from './SentenceTyper'
import type { ImmersivePreferences } from '../../features/typing/immersivePreferences'
import type { Item } from '../../features/typing/types'
import type { AttemptResult } from '../../features/typing/attemptResult'

type SlotProps = { target: string; typed: string; state: 'todo' | 'active' | 'done' | 'error'; hint?: string }
const slotInstrumentation = vi.hoisted(() => ({ renders: new Map<string, number>() }))

vi.mock('./WordSlot', async () => {
  const actual = await vi.importActual<typeof import('./WordSlot')>('./WordSlot')
  const realMemo = actual.WordSlot as unknown as {
    type: (props: SlotProps) => ReactElement
    compare?: (previous: SlotProps, next: SlotProps) => boolean
  }
  const compare = realMemo.compare ?? ((previous, next) => previous.target === next.target && previous.typed === next.typed && previous.state === next.state && previous.hint === next.hint)
  const InstrumentedWordSlot = memo((props: SlotProps) => {
    slotInstrumentation.renders.set(props.target, (slotInstrumentation.renders.get(props.target) ?? 0) + 1)
    return createElement(realMemo.type, props)
  }, compare)
  return { ...actual, WordSlot: InstrumentedWordSlot }
})

const helpers = { length: false, firstLetter: false, liveColor: false }
const normal: ImmersivePreferences = { mode: 'normal', autoNext: true }
function testItem(target: string, id = target): Item { return { id, cue: '', target } }
type TestOverrides = Partial<Omit<ComponentProps<typeof SentenceTyper>, 'item'>> & { item?: Item; expected?: string }

function renderTyper(overrides: TestOverrides = {}) {
  const { expected, item, ...rest } = overrides
  const props: ComponentProps<typeof SentenceTyper> = {
    value: '',
    item: item ?? testItem(expected ?? 'cat dog'),
    usedAssists: [],
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    onReveal: vi.fn(),
    onAssistShown: vi.fn(),
    helpers,
    preferences: normal,
    ...rest
  }
  return { ...render(<SentenceTyper {...props}/>), props }
}

function press(input: HTMLElement, text: string) {
  for (const key of Array.from(text)) fireEvent.keyDown(input, { key })
}

function finishReview(container: HTMLElement) {
  act(() => { vi.advanceTimersByTime(500) })
  const stage = container.querySelector('.immersiveReviewStage')
  if (stage) {
    const ownerDocument = stage.ownerDocument
    const EventCtor = ownerDocument.defaultView?.AnimationEvent ?? window.AnimationEvent
    const event = new EventCtor('animationend', { bubbles: true, animationName: 'immersiveReviewDwell' })
    act(() => { stage.dispatchEvent(event) })
  }
  return stage
}

afterEach(() => vi.useRealTimers())

test('correct letters advance one word at a time and complete once with metadata and delayed navigation', () => {
  vi.useFakeTimers()
  const onChange = vi.fn()
  const onSubmit = vi.fn()
  const onPlay = vi.fn()
  const onNavigate = vi.fn()
  const onAttemptComplete = vi.fn<(meta: ImmersiveAttemptMeta) => void>()
  const { container } = renderTyper({ onChange, onSubmit, onPlay, onNavigate, onAttemptComplete })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  press(input, 'cat')
  expect(container.querySelectorAll('.immersiveWordSlot[data-state="done"]')).toHaveLength(1)
  expect(container.querySelectorAll('.immersiveWordSlot[data-state="active"]')).toHaveLength(1)
  press(input, ' dog')

  expect(input).toHaveProperty('value', 'cat dog')
  expect(onChange).toHaveBeenLastCalledWith('cat dog')
  expect(onPlay).toHaveBeenCalledTimes(1)
  expect(onAttemptComplete).not.toHaveBeenCalled()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(container.querySelector('.immersiveSentenceTyper')?.className).toContain('is-complete')
  expect(onNavigate).not.toHaveBeenCalled()

  act(() => { vi.advanceTimersByTime(499) })
  expect(onAttemptComplete).not.toHaveBeenCalled()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(onNavigate).not.toHaveBeenCalled()
  finishReview(container)
  expect(container.querySelector('.immersiveReviewStage')).toBeTruthy()
  expect(onAttemptComplete).toHaveBeenCalledTimes(1)
  expect(onAttemptComplete.mock.calls[0]?.[0]).toMatchObject({
    answer: 'cat dog', errors: 0, typedCount: 6, assists: ['live-color'], independent: false, revealed: false, currentWordIndex: 2
  })
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(onSubmit).toHaveBeenCalledWith('cat dog')
  expect(onNavigate).toHaveBeenCalledTimes(1)
  expect(onNavigate).toHaveBeenCalledWith('next')
})

test('actual memoized WordSlot renders only the active boundary slots per key', () => {
  const view = renderTyper({ expected: 'cat dog', preferences: { mode: 'normal', autoNext: false } })
  slotInstrumentation.renders.clear()
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  fireEvent.keyDown(input, { key: 'c' })
  expect(slotInstrumentation.renders.get('cat')).toBe(1)
  expect(slotInstrumentation.renders.get('dog') ?? 0).toBe(0)

  slotInstrumentation.renders.clear()
  fireEvent.keyDown(input, { key: 'a' })
  expect(slotInstrumentation.renders.get('cat')).toBe(1)
  expect(slotInstrumentation.renders.get('dog') ?? 0).toBe(0)

  slotInstrumentation.renders.clear()
  fireEvent.keyDown(input, { key: 't' })
  const changedSlots = [...slotInstrumentation.renders.values()].reduce((total, count) => total + count, 0)
  expect(changedSlots).toBeLessThanOrEqual(2)
  expect(slotInstrumentation.renders.get('cat')).toBe(1)
  expect(slotInstrumentation.renders.get('dog')).toBe(1)
  view.unmount()
  // This is automated instrumentation around the real memoized child, not
  // browser DevTools Profiler or a DOM mutation approximation.
})

test('wrong characters are rejected and the wrong shake stays until the 200ms underline animation clears it', () => {
  vi.useFakeTimers()
  const onProgress = vi.fn()
  const { container } = renderTyper({ expected: 'cat', onProgress })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  fireEvent.keyDown(input, { key: 'x' })
  expect(input).toHaveProperty('value', '')
  expect(container.querySelector('.immersiveWordSlot[data-state="error"]')).toBeTruthy()
  expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({ errors: 1, typedCount: 0, currentWordIndex: 0 }))

  const errorSlot = container.querySelector('.immersiveWordSlot[data-state="error"]')!
  const EventCtor = errorSlot.ownerDocument.defaultView?.AnimationEvent ?? window.AnimationEvent
  const wrongEvent = new EventCtor('animationend', { bubbles: true, animationName: 'immersiveWrong' })
  act(() => { errorSlot.parentElement!.dispatchEvent(wrongEvent) })
  expect(container.querySelector('.immersiveWordSlot[data-state="error"]')).toBeTruthy()

  const errorEvent = new EventCtor('animationend', { bubbles: true, animationName: 'immersiveErrorLine' })
  act(() => { errorSlot.parentElement!.dispatchEvent(errorEvent) })
  expect(container.querySelector('.immersiveWordSlot[data-state="error"]')).toBeNull()

  fireEvent.keyDown(input, { key: 'x' })
  const repeatedErrorSlot = container.querySelector('.immersiveWordSlot[data-state="error"]')!
  expect(repeatedErrorSlot).not.toBe(errorSlot)
  act(() => { repeatedErrorSlot.parentElement!.dispatchEvent(new EventCtor('animationend', { bubbles: true, animationName: 'immersiveErrorLine' })) })
  expect(container.querySelector('.immersiveWordSlot[data-state="error"]')).toBeNull()
})

test('the error animation does not cancel the 500ms review reveal or 300ms dwell', () => {
  vi.useFakeTimers()
  const onNavigate = vi.fn()
  const { container } = renderTyper({ expected: 'cat', onNavigate })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  fireEvent.keyDown(input, { key: 'x' })
  press(input, 'cat')
  expect(container.querySelector('.immersiveSentenceTyper')?.className).toContain('is-complete')
  finishReview(container)
  expect(onNavigate).toHaveBeenCalledTimes(1)
})

test('pauses before reveal and during CSS dwell, then resumes without duplicate navigation', () => {
  vi.useFakeTimers()
  const onNavigate = vi.fn()
  const view = renderTyper({ expected: 'cat', onNavigate, preferences: { mode: 'normal', autoNext: true } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })
  press(input, 'cat')

  view.rerender(<SentenceTyper value="cat" item={testItem('cat')} itemKey="cat" usedAssists={[]} submitDisabled onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} onNavigate={onNavigate} />)
  act(() => { vi.advanceTimersByTime(500) })
  expect(view.container.querySelector('.immersiveReviewStage')).toBeNull()

  view.rerender(<SentenceTyper value="cat" item={testItem('cat')} itemKey="cat" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} onNavigate={onNavigate} />)
  act(() => { vi.advanceTimersByTime(500) })
  const stage = view.container.querySelector('.immersiveReviewStage')!
  expect(stage.getAttribute('data-paused')).toBe('false')

  view.rerender(<SentenceTyper value="cat" item={testItem('cat')} itemKey="cat" usedAssists={[]} submitDisabled onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} onNavigate={onNavigate} />)
  expect(view.container.querySelector('.immersiveReviewStage')?.getAttribute('data-paused')).toBe('true')
  const EventCtor = stage.ownerDocument.defaultView?.AnimationEvent ?? window.AnimationEvent
  act(() => { stage.dispatchEvent(new EventCtor('animationend', { bubbles: true, animationName: 'immersiveReviewDwell' })) })
  expect(onNavigate).not.toHaveBeenCalled()

  view.rerender(<SentenceTyper value="cat" item={testItem('cat')} itemKey="cat" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} onNavigate={onNavigate} />)
  const resumedStage = view.container.querySelector('.immersiveReviewStage')!
  act(() => { resumedStage.dispatchEvent(new EventCtor('animationend', { bubbles: true, animationName: 'immersiveReviewDwell' })) })
  expect(onNavigate).toHaveBeenCalledTimes(1)
})

test('backspace keeps cumulative accepted keystrokes while reopening the current slot', () => {
  vi.useFakeTimers()
  const onProgress = vi.fn()
  const { container } = renderTyper({ expected: 'cat', onProgress, preferences: { mode: 'normal', autoNext: false } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })
  press(input, 'cat')
  expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({ typedCount: 3 }))

  fireEvent.keyDown(input, { key: 'Backspace' })
  expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({ typedCount: 3 }))
  expect(container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('ca')
})

test('native direct change and paste consume only the new suffix and preserve the final native value', () => {
  vi.useFakeTimers()
  const onChange = vi.fn()
  const onSubmit = vi.fn()
  const { container, rerender } = renderTyper({ expected: 'cat dog', onChange, onSubmit })
  const input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

  fireEvent.change(input, { target: { value: 'cat' } })
  fireEvent.change(input, { target: { value: 'cat' } })
  expect(input.value).toBe('cat')
  expect(onChange.mock.calls.every(([value]) => value === 'cat')).toBe(true)

  fireEvent.paste(input, { clipboardData: { getData: () => ' dog' } })
  expect(input.value).toBe('cat dog')
  expect(onSubmit).not.toHaveBeenCalled()
  finishReview(container)
  expect(onSubmit).toHaveBeenCalledWith('cat dog')
  expect(onSubmit).toHaveBeenCalledTimes(1)

  rerender(<SentenceTyper value="" item={testItem('cat', 'new-item')} itemKey="new-item" usedAssists={[]} onChange={onChange} onSubmit={onSubmit} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={{ mode: 'normal', autoNext: false }}/> )
  const nextInput = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement
  fireEvent.change(nextInput, { target: { value: 'cat' } })
  fireEvent.keyDown(nextInput, { key: 'Enter' })
  expect(onSubmit).toHaveBeenLastCalledWith('cat')
})

test('a non-prefix native replacement that completes punctuation-tolerant text triggers one completion lifecycle', () => {
  vi.useFakeTimers()
  const onCompletionPlay = vi.fn()
  const onAttemptComplete = vi.fn()
  const onSubmit = vi.fn()
  const { container } = renderTyper({ expected: 'cat, dog', punctuationOptional: true, onCompletionPlay, onAttemptComplete, onSubmit, preferences: { mode: 'normal', autoNext: false } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

  press(input, 'cat')
  expect(input.value).toBe('cat,')
  input.setSelectionRange(0, input.value.length)
  fireEvent.paste(input, { clipboardData: { getData: () => 'cat dog' } })

  expect(input.value).toBe('cat, dog')
  expect(onCompletionPlay).toHaveBeenCalledTimes(1)
  act(() => { vi.advanceTimersByTime(500) })
  expect(container.querySelector('.immersiveReviewStage')).toBeTruthy()
  expect(onAttemptComplete).not.toHaveBeenCalled()
})

test('IME keeps Enter unblocked during composition and commits the complete native buffer once', () => {
  vi.useFakeTimers()
  const onChange = vi.fn()
  const onSubmit = vi.fn()
  const onComposingChange = vi.fn()
  renderTyper({ expected: 'cat dog', onChange, onSubmit, onComposingChange })
  const input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

  fireEvent.compositionStart(input)
  fireEvent.change(input, { target: { value: 'cat dog' } })
  const enter = fireEvent.keyDown(input, { key: 'Enter', nativeEvent: { isComposing: true } })
  expect(enter).toBe(true)
  expect(onSubmit).not.toHaveBeenCalled()
  fireEvent.compositionEnd(input, { data: 'cat dog' })

  expect(input.value).toBe('cat dog')
  expect(onSubmit).not.toHaveBeenCalled()
  finishReview(document.body)
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(onSubmit).toHaveBeenCalledWith('cat dog')
  expect(onComposingChange.mock.calls.map(([value]) => value)).toEqual([true, false])
})

test('reveal is sticky assistance and does not call the legacy onReveal callback or claim independence', () => {
  const onReveal = vi.fn()
  const onAssistShown = vi.fn()
  const onAttemptComplete = vi.fn()
  const { container } = renderTyper({ expected: 'cat', onReveal, onAssistShown, onAttemptComplete, preferences: { mode: 'hard', autoNext: false, showHints: true } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  fireEvent.click(screen.getByRole('button', { name: '显示答案' }))
  expect(onReveal).not.toHaveBeenCalled()
  expect(onAssistShown).toHaveBeenCalledWith('answer')
  expect(container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('cat')
  press(input, 'cat')

  expect(onAttemptComplete).not.toHaveBeenCalled()
  fireEvent.keyDown(input, { key: 'Enter' })

  expect(onAttemptComplete).toHaveBeenCalledWith(expect.objectContaining({ assists: ['live-color', 'answer'], independent: false, revealed: true }))
})

test('easy, normal, and hard modes expose only their intended ghost hints', () => {
  const easyAssists = vi.fn()
  const easy = renderTyper({ expected: 'cat dog', onAssistShown: easyAssists, preferences: { mode: 'easy', autoNext: false, showHints: true } })
  expect([...easy.container.querySelectorAll('.immersiveWordSlotHint')].map(node => node.textContent)).toEqual(['cat', 'dog'])
  expect(easyAssists.mock.calls.map(([assist]) => assist)).toEqual(['live-color'])
  press(screen.getByRole('textbox'), 'c')
  expect(easyAssists.mock.calls.map(([assist]) => assist)).toEqual(['live-color', 'first-letter', 'length'])
  easy.unmount()

  const normalRender = renderTyper({ expected: 'cat dog', preferences: { mode: 'normal', autoNext: false, showHints: true } })
  expect([...normalRender.container.querySelectorAll('.immersiveWordSlotHint')].map(node => node.textContent)).toEqual(['c', ''])
  normalRender.unmount()

  const hard = renderTyper({ expected: 'cat', preferences: { mode: 'hard', autoNext: false, showHints: true } })
  expect(hard.container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('')
  const input = screen.getByRole('textbox', { name: '输入英文句子' })
  press(input, 'xxx')
  expect(hard.container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('c')
})

test('keyboard shortcuts mark locally, navigate explicitly, play audio, and keep grading callbacks separate', () => {
  const onMark = vi.fn()
  const onNavigate = vi.fn()
  const onPlay = vi.fn()
  const onSubmit = vi.fn()
  renderTyper({ onMark, onNavigate, onPlay, onSubmit })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  fireEvent.keyDown(input, { key: "'", ctrlKey: true })
  fireEvent.keyDown(input, { key: 'm', ctrlKey: true })
  const webCtrlN = createEvent.keyDown(input, { key: 'n', ctrlKey: true })
  fireEvent(input, webCtrlN)
  expect(webCtrlN.defaultPrevented).toBe(false)
  fireEvent.keyDown(input, { key: 'n', altKey: true })
  fireEvent.keyDown(input, { key: 'ArrowLeft' })
  fireEvent.keyDown(input, { key: 'ArrowRight' })

  expect(onPlay).toHaveBeenCalledTimes(1)
  expect(onMark.mock.calls).toEqual([['mastered'], ['new']])
  expect(onNavigate.mock.calls).toEqual([['next'], ['previous'], ['next']])
  expect(onSubmit).not.toHaveBeenCalled()
})

test('keeps one document keydown listener while props and preferences rerender', () => {
  const add = vi.spyOn(document, 'addEventListener')
  const remove = vi.spyOn(document, 'removeEventListener')
  try {
    const view = renderTyper()
    view.rerender(<SentenceTyper value="" item={testItem('cat dog', 'changed')} itemKey="changed" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={{ length: true, firstLetter: true, liveColor: true }} preferences={{ mode: 'easy', autoNext: false, showHints: true }} />)

    const keydownAdds = add.mock.calls.filter(([type]) => type === 'keydown')
    expect(keydownAdds).toHaveLength(1)
    view.unmount()
    expect(remove.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(1)
  } finally {
    add.mockRestore()
    remove.mockRestore()
  }
})

test('auto-next off holds the completed review after the 500ms reveal until explicit Enter', () => {
  vi.useFakeTimers()
  const onNavigate = vi.fn()
  const { container } = renderTyper({ expected: 'cat', onNavigate, preferences: { mode: 'normal', autoNext: false } })
  press(screen.getByRole('textbox', { name: '输入英文句子' }), 'cat')

  act(() => { vi.advanceTimersByTime(500) })
  expect(container.querySelector('.immersiveSentenceTyper')?.className).toContain('is-complete')
  expect(container.querySelector('.immersiveReviewStage')).toBeTruthy()
  expect(onNavigate).not.toHaveBeenCalled()
  fireEvent.keyDown(screen.getByRole('textbox', { name: '输入英文句子' }), { key: 'Enter' })
  expect(onNavigate).toHaveBeenCalledWith('next')
})

test('turning auto-next off during the completion window cancels navigation until one explicit Enter submit', () => {
  vi.useFakeTimers()
  const onAttemptComplete = vi.fn()
  const onSubmit = vi.fn()
  const onNavigate = vi.fn()
  const view = renderTyper({ expected: 'cat', onAttemptComplete, onSubmit, onNavigate, preferences: { mode: 'normal', autoNext: true } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  press(input, 'cat')
  view.rerender(<SentenceTyper value="cat" item={testItem('cat')} itemKey="cat" usedAssists={[]} onChange={() => undefined} onSubmit={onSubmit} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={{ mode: 'normal', autoNext: false }} onAttemptComplete={onAttemptComplete} onNavigate={onNavigate} />)
  act(() => { vi.advanceTimersByTime(500) })

  expect(onAttemptComplete).not.toHaveBeenCalled()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(onNavigate).not.toHaveBeenCalled()

  fireEvent.keyDown(screen.getByRole('textbox', { name: '输入英文句子' }), { key: 'Enter' })
  expect(onAttemptComplete).toHaveBeenCalledTimes(1)
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(onNavigate).toHaveBeenCalledWith('next')
})

test('changing itemKey cancels old navigation and resets state for the same text', () => {
  vi.useFakeTimers()
  const oldNavigate = vi.fn()
  const newNavigate = vi.fn()
  const view = renderTyper({ expected: 'cat', itemKey: 'first', onNavigate: oldNavigate })
  press(screen.getByRole('textbox', { name: '输入英文句子' }), 'cat')

  view.rerender(<SentenceTyper value="" item={testItem('cat', 'second')} itemKey="second" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} onNavigate={newNavigate} helpers={helpers} preferences={normal}/> )
  expect(view.container.querySelector('.immersiveWordSlotTyped')).toBeNull()
  act(() => { vi.advanceTimersByTime(500) })
  expect(oldNavigate).not.toHaveBeenCalled()
  expect(newNavigate).not.toHaveBeenCalled()
})

test('unmount and disabled states do not leak timers or callbacks', () => {
  vi.useFakeTimers()
  const onNavigate = vi.fn()
  const view = renderTyper({ expected: 'cat', onNavigate })
  press(screen.getByRole('textbox', { name: '输入英文句子' }), 'cat')
  view.unmount()
  act(() => { vi.advanceTimersByTime(500) })
  expect(onNavigate).not.toHaveBeenCalled()

  const disabled = renderTyper({ expected: 'cat', disabled: true, onNavigate })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })
  fireEvent.keyDown(input, { key: 'x' })
  expect(onNavigate).not.toHaveBeenCalled()
  expect(disabled.container.querySelector('.immersiveWordSlot[data-state="error"]')).toBeNull()
})

test('a fresh navigation callback is used after a rerender before delayed navigation', () => {
  vi.useFakeTimers()
  const oldNavigate = vi.fn()
  const freshNavigate = vi.fn()
  const view = renderTyper({ expected: 'cat', onNavigate: oldNavigate })
  press(screen.getByRole('textbox', { name: '输入英文句子' }), 'cat')

  view.rerender(<SentenceTyper value="cat" item={testItem('cat')} usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} onNavigate={freshNavigate} helpers={helpers} preferences={normal}/> )
  act(() => { vi.advanceTimersByTime(500) })
  const stage = view.container.querySelector('.immersiveReviewStage')!
  const EventCtor = stage.ownerDocument.defaultView?.AnimationEvent ?? window.AnimationEvent
  const event = new EventCtor('animationend', { bubbles: true, animationName: 'immersiveReviewDwell' })
  act(() => { stage.dispatchEvent(event) })
  expect(oldNavigate).not.toHaveBeenCalled()
  expect(freshNavigate).toHaveBeenCalledWith('next')
})

test('hydrates initial and external values, and focuses on mount and item changes', () => {
  const view = renderTyper({ value: 'c', expected: 'cat dog', itemKey: 'first' })
  const input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

  expect(input.value).toBe('c')
  expect(view.container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('c')
  expect(document.activeElement).toBe(input)

  view.rerender(<SentenceTyper value="ca" item={testItem('cat dog', 'first')} itemKey="first" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} />)
  expect(input.value).toBe('ca')
  expect(view.container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('ca')

  view.rerender(<SentenceTyper value="" item={testItem('cat dog', 'second')} itemKey="second" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} />)
  expect(document.activeElement).toBe(input)
})

test('Enter reads the latest native value even when the native change event was skipped', () => {
  const onSubmit = vi.fn()
  renderTyper({ expected: 'cat dog', onSubmit, preferences: { mode: 'normal', autoNext: false } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

  input.value = 'cat dog'
  fireEvent.keyDown(input, { key: 'Enter' })

  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(onSubmit).toHaveBeenCalledWith('cat dog')
})

test('a failed save keeps the completed answer ready for exactly one retry', () => {
  const onSubmit = vi.fn(() => false)
  renderTyper({ expected: 'cat', onSubmit, preferences: { mode: 'normal', autoNext: false } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  press(input, 'cat')
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('status').textContent).toContain('尚未保存')

  onSubmit.mockImplementation(() => true)
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSubmit).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('status')).toBeNull()

  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSubmit).toHaveBeenCalledTimes(2)
})

test('an oversized pasted buffer accepts only matching characters in strict immersive input', () => {
  const onProgress = vi.fn()
  renderTyper({ expected: 'ability', onProgress, preferences: { mode: 'normal', autoNext: false } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

  fireEvent.paste(input, { clipboardData: { getData: () => 'a'.repeat(8001) } })

  expect(input.value).toBe('a')
  expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({ errors: 8000, typedCount: 1, currentWordIndex: 0 }))
})

test('disabled and submit-disabled controls reject Backspace and marks, while repeated arrows do not navigate', () => {
  for (const blocked of [{ disabled: true }, { submitDisabled: true }]) {
    const onChange = vi.fn()
    const onMark = vi.fn()
    const onNavigate = vi.fn()
    const view = renderTyper({ value: 'cat', expected: 'cat', ...blocked, onChange, onMark, onNavigate })
    const input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

    fireEvent.keyDown(input, { key: 'Backspace' })
    fireEvent.keyDown(input, { key: 'm', ctrlKey: true })
    fireEvent.keyDown(input, { key: 'ArrowLeft', repeat: true })
    fireEvent.keyDown(input, { key: 'ArrowRight', repeat: true })

    expect(input.value).toBe('cat')
    expect(onChange).not.toHaveBeenCalled()
    expect(onMark).not.toHaveBeenCalled()
    expect(onNavigate).not.toHaveBeenCalled()
    view.unmount()
  }

  const onNavigate = vi.fn()
  renderTyper({ expected: 'cat', onNavigate })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })
  fireEvent.keyDown(input, { key: 'ArrowLeft', repeat: true })
  fireEvent.keyDown(input, { key: 'ArrowRight', repeat: true })
  expect(onNavigate).not.toHaveBeenCalled()
})

test('Backspace during the completion window cancels auto-next and reopens the completed word', () => {
  vi.useFakeTimers()
  const onNavigate = vi.fn()
  const { container } = renderTyper({ expected: 'cat', onNavigate, preferences: { mode: 'normal', autoNext: true } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  press(input, 'cat')
  expect(container.querySelector('.immersiveSentenceTyper')?.className).toContain('is-complete')
  act(() => { vi.advanceTimersByTime(100) })
  fireEvent.keyDown(input, { key: 'Backspace' })
  expect(container.querySelector('.immersiveSentenceTyper')?.className).not.toContain('is-complete')
  expect(container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('ca')

  act(() => { vi.advanceTimersByTime(200) })
  expect(onNavigate).not.toHaveBeenCalled()
})

test('an empty IME composition still commits the native buffer, and an old composition end cannot write into a new item', () => {
  const onSubmit = vi.fn()
  const view = renderTyper({ expected: 'cat', itemKey: 'first', onSubmit, preferences: { mode: 'normal', autoNext: false } })
  let input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

  fireEvent.compositionStart(input)
  input.value = 'cat'
  fireEvent.compositionEnd(input, { data: '' })
  expect(onSubmit).not.toHaveBeenCalled()
  expect(input.value).toBe('cat')
  expect(view.container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('cat')

  fireEvent.compositionStart(input)
  view.rerender(<SentenceTyper value="" item={testItem('dog', 'second')} itemKey="second" usedAssists={[]} onChange={() => undefined} onSubmit={onSubmit} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={{ mode: 'normal', autoNext: false }} />)
  input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement
  input.value = 'd'
  fireEvent.compositionEnd(input, { data: '' })

  expect(view.container.querySelector('.immersiveWordSlotTyped')).toBeNull()
  expect(onSubmit).not.toHaveBeenCalled()
})

test('a late composition end after disabling cannot mutate the accepted prefix', () => {
  const onChange = vi.fn()
  const onProgress = vi.fn()
  const onComposingChange = vi.fn()
  const view = renderTyper({ value: 'c', expected: 'cat', itemKey: 'first', onChange, onProgress, onComposingChange, preferences: { mode: 'normal', autoNext: false } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

  fireEvent.compositionStart(input)
  view.rerender(<SentenceTyper value="c" item={testItem('cat', 'first')} itemKey="first" disabled usedAssists={[]} onChange={onChange} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} onComposingChange={onComposingChange} onProgress={onProgress} helpers={helpers} preferences={{ mode: 'normal', autoNext: false }} />)
  input.value = 'cat'
  fireEvent.compositionEnd(input, { data: '' })

  expect(input.value).toBe('c')
  expect(view.container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('c')
  expect(onChange).not.toHaveBeenCalled()
  expect(onProgress).not.toHaveBeenCalled()
  expect(onComposingChange.mock.calls.map(([composing]) => composing)).toEqual([true, false, false])
})

test('easy mode keeps the next-word hint while wrong input flashes without changing progress', () => {
  vi.useFakeTimers()
  const onProgress = vi.fn()
  const { container } = renderTyper({ expected: 'cat dog', onProgress, preferences: { mode: 'easy', autoNext: false, showHints: true } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })

  expect([...container.querySelectorAll('.immersiveWordSlotHint')].map(node => node.textContent)).toEqual(['cat', 'dog'])
  fireEvent.keyDown(input, { key: 'c' })
  expect(container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('c')
  expect([...container.querySelectorAll('.immersiveWordSlotHint')].map(node => node.textContent)).toEqual(['dog'])
  fireEvent.keyDown(input, { key: 'x' })

  expect(container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('c')
  expect(container.querySelector('.immersiveWordSlot[data-state="error"]')).toBeTruthy()
  expect(onProgress).toHaveBeenLastCalledWith(expect.objectContaining({ errors: 1, typedCount: 1, currentWordIndex: 0 }))
  const errorSlot = container.querySelector('.immersiveWordSlot[data-state="error"]')!
  const EventCtor = errorSlot.ownerDocument.defaultView?.AnimationEvent ?? window.AnimationEvent
  const errorEvent = new EventCtor('animationend', { bubbles: true, animationName: 'immersiveErrorLine' })
  act(() => { errorSlot.parentElement!.dispatchEvent(errorEvent) })
  expect(container.querySelector('.immersiveWordSlot[data-state="error"]')).toBeNull()
})

test('guided hints show on opt-in but record assistance only after typing starts', () => {
  const onAssistShown = vi.fn()
  const view = renderTyper({ onAssistShown, preferences: { mode: 'normal', autoNext: false, showHints: false } })
  expect(onAssistShown.mock.calls.map(([assist]) => assist)).toEqual(['live-color'])
  expect([...view.container.querySelectorAll('.immersiveWordSlotHint')].map(node => node.textContent)).toEqual(['', ''])

  view.rerender(<SentenceTyper {...view.props} preferences={{ mode: 'normal', autoNext: false, showHints: true }} />)
  expect(view.container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('c')
  expect(onAssistShown.mock.calls.map(([assist]) => assist)).toEqual(['live-color'])
  press(screen.getByRole('textbox'), 'c')
  expect(onAssistShown.mock.calls.map(([assist]) => assist)).toEqual(['live-color', 'first-letter'])
})

test('sentence casing is display-only across target, typed, hint, and review text', () => {
  vi.useFakeTimers()
  const onChange = vi.fn()
  const onSubmit = vi.fn()
  const { container } = renderTyper({
    expected: 'i study english',
    displaySentenceInitial: true,
    onChange,
    onSubmit,
    preferences: { mode: 'easy', autoNext: false, showHints: true }
  })
  const input = screen.getByRole('textbox', { name: '输入英文句子' }) as HTMLInputElement

  expect([...container.querySelectorAll('.immersiveWordSlotHint')].map(node => node.textContent)).toEqual(['I', 'study', 'english'])
  press(input, 'i study english')

  expect(input.value).toBe('i study english')
  expect(onChange).toHaveBeenLastCalledWith('i study english')
  expect([...container.querySelectorAll('.immersiveWordSlotTyped')].map(node => node.textContent)).toEqual(['I', 'study', 'english'])

  act(() => { vi.advanceTimersByTime(500) })
  expect(container.querySelector('.immersiveReviewFallback p')?.textContent).toBe('I study english')
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSubmit).toHaveBeenCalledWith('i study english')
})

test('word and phrase displays keep their authored initial when sentence casing is not requested', () => {
  const word = renderTyper({ expected: 'ability', displaySentenceInitial: false, preferences: { mode: 'easy', autoNext: false, showHints: true } })
  expect([...word.container.querySelectorAll('.immersiveWordSlotHint')].map(node => node.textContent)).toEqual(['ability'])
  word.unmount()

  const phrase = renderTyper({ expected: 'take a break', displaySentenceInitial: false, preferences: { mode: 'easy', autoNext: false, showHints: true } })
  expect([...phrase.container.querySelectorAll('.immersiveWordSlotHint')].map(node => node.textContent)).toEqual(['take', 'a', 'break'])
})

test('an explicit mismatch rejection neither reports a disk error nor locks a completed attempt', () => {
  const onSubmit = vi.fn<() => AttemptResult>().mockReturnValueOnce({ kind: 'mismatch' }).mockReturnValueOnce({ kind: 'accepted' })
  renderTyper({ expected: 'cat', onAttemptSubmit: onSubmit, preferences: { mode: 'normal', autoNext: false } })
  const input = screen.getByRole('textbox', { name: '输入英文句子' })
  press(input, 'cat')
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(screen.queryByText(/尚未保存|检查存储/)).toBeNull()
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSubmit).toHaveBeenCalledTimes(2)
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSubmit).toHaveBeenCalledTimes(2)
})

test.each([false, true])('chunk review respects sentence casing=%s and announces the part of speech once', capitalize => {
  render(<ReviewRow item={{ id: 'chunked', cue: '例句', target: 'practice daily', chunks: [{ text: 'practice', kind: 'word', pos: '动词' }] }} displaySentenceInitial={capitalize}/>)
  expect(screen.queryByText(capitalize ? 'Practice' : 'practice')).not.toBeNull()
  expect(screen.queryAllByText('动词')).toHaveLength(1)
})

test('following ignores persisted free-input helper controls', () => {
  const onAssistShown = vi.fn()
  const { container } = renderTyper({
    expected: 'cat', helpers: { length: true, firstLetter: true, liveColor: true }, preferences: { mode: 'normal', autoNext: false, showHints: false }, onAssistShown
  })
  expect(container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('')
  expect(onAssistShown).not.toHaveBeenCalledWith('length')
  expect(onAssistShown).not.toHaveBeenCalledWith('first-letter')
})

test.each(['hover', 'focus', 'background'] as const)('animationend is paused by %s and a boundary event advances exactly once on resume', pause => {
  vi.useFakeTimers()
  const record = vi.fn(), navigate = vi.fn()
  let hidden = false
  const visibility = vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  try {
    const { container } = renderTyper({ expected: 'cat', onSubmit: record, onNavigate: navigate, onPlay: vi.fn() })
    const input = screen.getByRole('textbox', { name: '输入英文句子' })
    press(input, 'cat')
    act(() => { vi.advanceTimersByTime(500) })
    const review = container.querySelector('.immersiveReviewStage')!
    const play = screen.getByRole('button', { name: '播放发音' })
    if (pause === 'hover') fireEvent.mouseEnter(review)
    if (pause === 'focus') act(() => play.focus())
    if (pause === 'background') { hidden = true; fireEvent(document, new Event('visibilitychange')) }
    expect(review.getAttribute('data-paused')).toBe('true')
    const Animation = window.AnimationEvent
    act(() => review.dispatchEvent(new Animation('animationend', { bubbles: true, animationName: 'immersiveReviewDwell' })))
    expect(record).not.toHaveBeenCalled()
    if (pause === 'hover') fireEvent.mouseLeave(review)
    if (pause === 'focus') act(() => input.focus())
    if (pause === 'background') { hidden = false; fireEvent(document, new Event('visibilitychange')) }
    expect(record).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledExactlyOnceWith('next')
  } finally { visibility.mockRestore() }
})

test('reduced-motion keeps the motionless CSS dwell animation as the only automatic commit trigger', () => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
  try {
    const submit = vi.fn()
    const { container } = renderTyper({ expected: 'cat', onSubmit: submit })
    press(screen.getByRole('textbox', { name: '输入英文句子' }), 'cat')
    act(() => { vi.advanceTimersByTime(5000) })
    expect(submit).not.toHaveBeenCalled()
    finishReview(container)
    expect(submit).toHaveBeenCalledTimes(1)
  } finally { vi.unstubAllGlobals() }
})
