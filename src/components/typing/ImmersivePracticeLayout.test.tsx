import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ImmersivePracticeLayout } from './ImmersivePracticeLayout'
import { WordTypingInput } from './WordTypingInput'
import { speakWithRequest } from '../../lib/speech'

vi.mock('../../lib/speech', () => ({
  setSpeechRate: vi.fn(),
  speakWithRequest: vi.fn(() => ({ token: 1, started: true })),
}))

const META_KEY = 'lexora.practice.immersive.meta.v1'
const PREF_KEY = 'lexora.practice.immersive.v1'
const entries = [
  { id: 'cat', text: 'cat', zh: '猫', type: 'word' as const },
  { id: 'dog', text: 'dog', zh: '狗', type: 'word' as const }
]

function dispatchReviewDwell(node: Element) {
  const EventCtor = node.ownerDocument.defaultView?.AnimationEvent ?? window.AnimationEvent
  const event = new EventCtor('animationend', { bubbles: true, animationName: 'immersiveReviewDwell' })
  act(() => { node.dispatchEvent(event) })
}

function Harness({ onNavigate = vi.fn(), onPlay = vi.fn(), previousAnswer }: { onNavigate?: ReturnType<typeof vi.fn>; onPlay?: ReturnType<typeof vi.fn>; previousAnswer?: string }) {
  const [value, setValue] = React.useState('')
  const [submitted, setSubmitted] = React.useState(false)
  return <ImmersivePracticeLayout id="cat" title="单词练习" chinese="猫" expected="cat" completed={0} total={2} entries={entries} onNavigate={onNavigate} onPlay={onPlay} submitted={submitted} previousAnswer={previousAnswer}>
    <WordTypingInput immersive value={value} expected="cat" itemKey="formal-cat" usedAssists={[]} helpers={{ length: false, firstLetter: false, liveColor: false }} onChange={setValue} onSubmit={() => { setSubmitted(true); return true }} onReveal={() => undefined} onAssistShown={() => undefined}/>
  </ImmersivePracticeLayout>
}

function clickQueueFromCourseMenu() {
  fireEvent.click(screen.getByRole('button', { name: '课程菜单' }))
  const menu = screen.getByRole('dialog', { name: '课程菜单' })
  fireEvent.click(within(menu).getByRole('button', { name: '学习内容列表' }))
}

function NestedLocalHarness({
  target = { text: 'take a break', zh: '休息一下', itemKey: 'local-sentence' },
  showInput = true,
  onFormalPlay = vi.fn(),
  onFormalNavigate = vi.fn(),
}: {
  target?: { text: string; zh: string; itemKey: string }
  showInput?: boolean
  onFormalPlay?: ReturnType<typeof vi.fn>
  onFormalNavigate?: ReturnType<typeof vi.fn>
}) {
  const [value, setValue] = React.useState('')
  return <ImmersivePracticeLayout id="formal-word" title="单词练习" chinese="正式释义" expected="formal" completed={0} total={2} entries={entries} onPlay={onFormalPlay} onNavigate={onFormalNavigate}>
    {showInput && <WordTypingInput immersive localPractice value={value} expected={target.text} itemKey={target.itemKey} label={target.text.includes(' ') ? '输入英文句子' : '输入英文单词'} reviewChinese={target.zh} usedAssists={[]} helpers={{ length: false, firstLetter: false, liveColor: false }} onChange={setValue} onSubmit={() => true} onReveal={() => undefined} onAssistShown={() => undefined}/>} 
  </ImmersivePracticeLayout>
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(PREF_KEY, JSON.stringify({ mode: 'normal', autoNext: false }))
})
afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
})

test('opening More actions does not reveal or persist an unsubmitted answer', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const input = screen.getByRole('textbox', { name: '输入英文单词' })

  await user.type(input, 'cat')
  expect(localStorage.getItem(META_KEY)).toBeNull()
  await user.click(screen.getByRole('button', { name: '更多操作' }))

  expect(screen.getByRole('dialog', { name: '更多操作' })).toBeTruthy()
  expect(document.querySelector('.is-revealed')).toBeNull()
  expect(localStorage.getItem(META_KEY)).toBeNull()
})

test('manual ArrowRight advances formal work, while autoNext true advances a temporary item locally', async () => {
  const manualNavigate = vi.fn()
  const user = userEvent.setup()
  const formalView = render(<Harness onNavigate={manualNavigate} />)
  const input = screen.getByRole('textbox', { name: '输入英文单词' })

  await user.type(input, 'cat')
  await user.keyboard('{Enter}')
  expect(manualNavigate).not.toHaveBeenCalled()
  await user.keyboard('{ArrowRight}')
  expect(manualNavigate).toHaveBeenCalledWith('next')
  formalView.unmount()

  vi.useFakeTimers()
  localStorage.removeItem(META_KEY)
  localStorage.setItem(PREF_KEY, JSON.stringify({ mode: 'normal', autoNext: true }))
  manualNavigate.mockClear()
  const view = render(<Harness onNavigate={manualNavigate} />)
  clickQueueFromCourseMenu()
  act(() => { vi.advanceTimersByTime(0) })
  const queue = screen.getByRole('dialog', { name: '句子列表' })
  fireEvent.click(within(queue).getByRole('button', { name: /猫/ }))
  const temporaryInput = screen.getByRole('textbox', { name: '输入英文单词' })
  for (const key of 'cat') fireEvent.keyDown(temporaryInput, { key })
  act(() => { vi.advanceTimersByTime(500) })
  dispatchReviewDwell(screen.getByRole('region', { name: /单词练习 沉浸式拼写/ }).querySelector('.immersiveReviewStage')!)

  expect(manualNavigate).not.toHaveBeenCalled()
  expect(localStorage.getItem(META_KEY)).toBeNull()
  expect(screen.getByText('狗')).toBeTruthy()
  view.unmount()
})

test('autoNext false keeps a completed temporary item local until the footer advances it', async () => {
  vi.useFakeTimers()
  localStorage.setItem(PREF_KEY, JSON.stringify({ mode: 'normal', autoNext: false }))
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: '更多操作' }))
  const more = screen.getByRole('dialog', { name: '更多操作' })
  fireEvent.click(within(more).getByRole('button', { name: '句子列表' }))
  act(() => { vi.advanceTimersByTime(0) })
  const queue = screen.getByRole('dialog', { name: '句子列表' })
  fireEvent.click(within(queue).getByRole('button', { name: /猫/ }))
  const temporaryInput = screen.getByRole('textbox', { name: '输入英文单词' })
  for (const key of 'cat') fireEvent.keyDown(temporaryInput, { key })
  act(() => { vi.advanceTimersByTime(500) })

  expect(screen.getByText('Cat')).toBeTruthy()
  expect(screen.getByText('下一题')).toBeTruthy()
  expect(localStorage.getItem(META_KEY)).toBeNull()
  expect(screen.getAllByText('猫').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: '确认并前进' }))
  expect(screen.getByText('狗')).toBeTruthy()
  expect(localStorage.getItem(META_KEY)).toBeNull()
})

test('completion pronunciation fires once, and touch actions persist a mark and mode preference', async () => {
  const user = userEvent.setup()
  const onPlay = vi.fn()
  render(<Harness onPlay={onPlay} />)
  const input = screen.getByRole('textbox', { name: '输入英文单词' })

  await user.type(input, 'cat')
  expect(onPlay).toHaveBeenCalledTimes(1)
  await user.keyboard('{Enter}')
  expect(onPlay).toHaveBeenCalledTimes(1)

  await user.click(screen.getByRole('button', { name: '更多操作' }))
  await user.click(within(screen.getByRole('dialog', { name: '更多操作' })).getByRole('button', { name: '标记生词' }))
  await waitFor(() => expect(JSON.parse(localStorage.getItem(META_KEY)!).marks[0]).toMatchObject({ id: 'cat', kind: 'new' }))

  await user.click(screen.getByRole('button', { name: '更多操作' }))
  await user.click(within(screen.getByRole('dialog', { name: '更多操作' })).getByRole('button', { name: '标记掌握并前进' }))
  await waitFor(() => expect(JSON.parse(localStorage.getItem(META_KEY)!).marks[0]).toMatchObject({ id: 'cat', kind: 'mastered' }))

  const modeButton = screen.getByTitle('切换练习模式')
  await user.click(modeButton)
  await waitFor(() => expect(JSON.parse(localStorage.getItem(PREF_KEY)!).mode).toBe('hard'))
})

test('completed Ctrl+; retries in place while cumulative keyed stats remain and formal results wait for Enter', async () => {
  vi.useFakeTimers()
  render(<Harness />)
  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  const typedMetric = () => document.querySelector('.immersiveMetricsLeft strong')?.textContent

  for (const key of 'cat') fireEvent.keyDown(input, { key })
  act(() => { vi.advanceTimersByTime(500) })
  expect(typedMetric()).toBe('3')
  expect(localStorage.getItem(META_KEY)).toBeNull()

  fireEvent.keyDown(input, { key: ';', ctrlKey: true })
  expect(typedMetric()).toBe('3')
  expect(screen.queryByText('cat')).toBeNull()
  expect(localStorage.getItem(META_KEY)).toBeNull()

  for (const key of 'cat') fireEvent.keyDown(input, { key })
  act(() => { vi.advanceTimersByTime(500) })
  expect(typedMetric()).toBe('6')
  expect(localStorage.getItem(META_KEY)).toBeNull()

  fireEvent.keyDown(input, { key: 'Enter' })
  expect(JSON.parse(localStorage.getItem(META_KEY) ?? '{}').metrics).toHaveLength(1)
})

test('recent drawer owns focus, traps Tab, closes on Escape, and composition blocks opening', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const input = screen.getByRole('textbox', { name: '输入英文单词' })

  fireEvent.compositionStart(input)
  await user.click(screen.getByRole('button', { name: '最近手动作答' }))
  expect(screen.queryByRole('dialog', { name: '最近手动作答' })).toBeNull()
  fireEvent.compositionEnd(input)

  await user.click(screen.getByRole('button', { name: '最近手动作答' }))
  const dialog = screen.getByRole('dialog', { name: '最近手动作答' })
  expect(document.activeElement).toBe(dialog)
  fireEvent.keyDown(dialog, { key: 'Tab' })
  expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: '关闭面板' }))
  fireEvent.keyDown(dialog, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: '最近手动作答' })).toBeNull()
})

test('formal previous answer stays after the practice row and temporary practice hides its reserved line', async () => {
  render(<Harness previousAnswer="typed answer" />)
  const main = screen.getByRole('main')
  const promptGroup = main.querySelector('.immersivePromptGroup')!
  const previous = promptGroup.querySelector('.immersivePreviousAnswer')!
  expect(previous.textContent).toContain('typed answer')
  expect(promptGroup.lastElementChild).toBe(previous)
  expect(previous.classList.contains('is-empty')).toBe(false)

  clickQueueFromCourseMenu()
  const queue = await waitFor(() => screen.getByRole('dialog', { name: '句子列表' }))
  fireEvent.click(within(queue).getByRole('button', { name: /猫/ }))
  expect(screen.getByRole('main').querySelector('.immersivePreviousAnswer')?.classList.contains('is-temporary')).toBe(true)
})

test('nested local practice owns the active Chinese and completion voice, then restores the formal target', async () => {
  vi.mocked(speakWithRequest).mockClear()
  const onFormalPlay = vi.fn()
  const onFormalNavigate = vi.fn()
  const view = render(<NestedLocalHarness onFormalPlay={onFormalPlay} onFormalNavigate={onFormalNavigate}/>)

  expect(screen.getByText('休息一下')).toBeTruthy()
  expect(screen.queryByText('正式释义')).toBeNull()
  const input = screen.getByRole('textbox', { name: '输入英文句子' })
  for (const key of 'take a break') fireEvent.keyDown(input, { key })

  expect(vi.mocked(speakWithRequest)).toHaveBeenCalledWith('take a break')
  expect(onFormalPlay).not.toHaveBeenCalled()
  expect(onFormalNavigate).not.toHaveBeenCalled()
  view.unmount()
  expect(screen.queryByText('休息一下')).toBeNull()
})

test('active target replacement cleanup restores formal Chinese and stale old cleanup cannot clear the replacement', () => {
  const first = { text: 'take a break', zh: '休息一下', itemKey: 'local-first' }
  const second = { text: 'have a rest', zh: '歇一会儿', itemKey: 'local-second' }
  const view = render(<NestedLocalHarness target={first}/>)
  expect(screen.getByText('休息一下')).toBeTruthy()

  view.rerender(<NestedLocalHarness target={second}/>)
  expect(screen.getByText('歇一会儿')).toBeTruthy()
  expect(screen.queryByText('休息一下')).toBeNull()

  view.rerender(<NestedLocalHarness showInput={false} target={second}/>)
  expect(screen.getByText('正式释义')).toBeTruthy()
  expect(screen.queryByText('歇一会儿')).toBeNull()
})

test('same-target local input preserves the formal play callback, while automatic pronunciation can be disabled independently', () => {
  vi.mocked(speakWithRequest).mockClear()
  const onFormalPlay = vi.fn()
  const view = render(<NestedLocalHarness target={{ text: 'formal', zh: '本题释义', itemKey: 'same-formal' }} onFormalPlay={onFormalPlay}/>)
  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  for (const key of 'formal') fireEvent.keyDown(input, { key })
  expect(onFormalPlay).toHaveBeenCalledTimes(1)
  expect(speakWithRequest).not.toHaveBeenCalled()
  view.unmount()

  vi.mocked(speakWithRequest).mockClear()
  const second = render(<NestedLocalHarness target={{ text: 'take a break', zh: '休息一下', itemKey: 'audio-off' }}/>)
  fireEvent.click(screen.getByRole('button', { name: '完成后自动朗读开关' }))
  const secondInput = screen.getByRole('textbox', { name: '输入英文句子' })
  for (const key of 'take a break') fireEvent.keyDown(secondInput, { key })
  expect(speakWithRequest).not.toHaveBeenCalled()

  const footerPlay = screen.getByText('发音').closest('button')
  expect(footerPlay).toBeTruthy()
  fireEvent.click(footerPlay!)
  expect(speakWithRequest).toHaveBeenCalledWith('take a break')
  second.unmount()
})
