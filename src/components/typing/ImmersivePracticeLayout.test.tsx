import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AppPracticeNavigationContext } from './AppPracticeNavigation'
import userEvent from '@testing-library/user-event'
import * as React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ImmersivePracticeLayout } from './ImmersivePracticeLayout'
import { WordTypingInput } from './WordTypingInput'
import { ExerciseFeedback } from '../feedback/ExerciseFeedback'
import { Modal } from '../common/Modal'
import type { Word } from '../../features/words/types'
import type { SessionItem } from '../../learning/types'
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
const feedbackWord: Word = { id: 'feedback-word', en: 'ability', zh: '能力', example: 'Practice improves ability.', exampleZh: '练习提高能力。', level: 'A2', category: '学习' }
const feedbackItem: SessionItem = { id: 'practice:feedback:choice:0:0', wordId: feedbackWord.id, exerciseType: 'choice', source: 'practice', reviewReason: 'manual', skill: 'meaning', attempt: 0, earliestStep: 0, core: true }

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

function ActionHarness({ onSubmit }: { onSubmit: ReturnType<typeof vi.fn> }) {
  const [value, setValue] = React.useState('')
  const [submitted, setSubmitted] = React.useState(false)
  return <ImmersivePracticeLayout id="cat" title="单词练习" chinese="猫" expected="cat" completed={0} total={2} entries={entries} submitted={submitted}>
    <WordTypingInput immersive value={value} expected="cat" itemKey="action-cat" usedAssists={[]} helpers={{ length: false, firstLetter: false, liveColor: false }} onChange={setValue} onSubmit={answer => { const saved = onSubmit(answer); setSubmitted(true); return saved }} onReveal={() => undefined} onAssistShown={() => undefined}/>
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

test('footer, physical Enter, and More check submit the same current formal target', () => {
  vi.useFakeTimers()
  const submit = vi.fn(() => true)
  const view = render(<ActionHarness onSubmit={submit}/>)
  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  for (const key of 'cat') fireEvent.keyDown(input, { key })
  fireEvent.click(screen.getByRole('button', { name: /提交/ }))
  expect(submit).toHaveBeenCalledTimes(1)
  view.unmount()

  submit.mockClear()
  const secondView = render(<ActionHarness onSubmit={submit}/>)
  const secondInput = screen.getByRole('textbox', { name: '输入英文单词' })
  for (const key of 'cat') fireEvent.keyDown(secondInput, { key })
  fireEvent.keyDown(secondInput, { key: 'Enter' })
  expect(submit).toHaveBeenCalledTimes(1)
  secondView.unmount()

  submit.mockClear()
  const thirdView = render(<ActionHarness onSubmit={submit}/>)
  const thirdInput = screen.getByRole('textbox', { name: '输入英文单词' })
  for (const key of 'cat') fireEvent.keyDown(thirdInput, { key })
  fireEvent.click(screen.getByRole('button', { name: '更多操作' }))
  const more = screen.getByRole('dialog', { name: '更多操作' })
  fireEvent.click(within(more).getByRole('button', { name: '提交' }))
  act(() => { vi.advanceTimersByTime(0) })
  expect(submit).toHaveBeenCalledTimes(1)
  thirdView.unmount()
})

test('StrictMode stage registration does not loop and stale cleanup cannot remove a replacement owner', () => {
  const firstContinue = vi.fn()
  const secondContinue = vi.fn()
  const child = (onContinue: ReturnType<typeof vi.fn>) => <ExerciseFeedback result="right" word={feedbackWord} item={feedbackItem} evidence={{ assists: [], independent: true, revealed: false }} onContinue={onContinue}/>
  const view = render(<React.StrictMode><ImmersivePracticeLayout id="feedback" title="反馈" chinese="能力" expected="ability" submitted>{child(firstContinue)}</ImmersivePracticeLayout></React.StrictMode>)
  const region = screen.getByRole('region', { name: /反馈 沉浸式拼写/ })
  fireEvent.keyDown(region, { key: 'Enter' })
  expect(firstContinue).toHaveBeenCalledTimes(1)
  expect((screen.getByRole('button', { name: /答案已显示/ }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.keyDown(region, { key: ';', ctrlKey: true })
  expect(firstContinue).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: '更多操作' }))
  const more = screen.getByRole('dialog', { name: '更多操作' })
  expect((within(more).getByRole('button', { name: /答案已显示/ }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.keyDown(more, { key: 'Escape' })

  view.rerender(<React.StrictMode><ImmersivePracticeLayout id="feedback" title="反馈" chinese="能力" expected="ability" submitted>{child(secondContinue)}</ImmersivePracticeLayout></React.StrictMode>)
  fireEvent.keyDown(screen.getByRole('region', { name: /反馈 沉浸式拼写/ }), { key: 'Enter' })
  expect(firstContinue).toHaveBeenCalledTimes(1)
  expect(secondContinue).toHaveBeenCalledTimes(1)
  view.unmount()
})

test('ArrowRight and the footer next control use the registered stage action before formal navigation', () => {
  const onContinue = vi.fn()
  const onNavigate = vi.fn()
  const view = render(<ImmersivePracticeLayout id="feedback-arrow" title="反馈" chinese="能力" expected="ability" submitted onNavigate={onNavigate}>
    <ExerciseFeedback result="right" word={feedbackWord} item={feedbackItem} evidence={{ assists: [], independent: true, revealed: false }} onContinue={onContinue}/>
  </ImmersivePracticeLayout>)
  const region = screen.getByRole('region', { name: /反馈 沉浸式拼写/ })

  fireEvent.keyDown(region, { key: 'ArrowRight' })
  expect(onContinue).toHaveBeenCalledTimes(1)
  expect(onNavigate).not.toHaveBeenCalled()
  fireEvent.click(region.querySelector('.immersiveFooter button[aria-label="确认并前进"]')!)
  expect(onContinue).toHaveBeenCalledTimes(2)
  expect(onNavigate).not.toHaveBeenCalled()
  view.unmount()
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
  const queue = screen.getByRole('dialog', { name: '单词列表' })
  fireEvent.click(within(queue).getByRole('button', { name: /猫/ }))
  const temporaryInput = screen.getByRole('textbox', { name: '输入英文单词' })
  vi.mocked(speakWithRequest).mockClear()
  for (const key of 'cat') fireEvent.keyDown(temporaryInput, { key })
  act(() => { vi.advanceTimersByTime(500) })
  const stage = screen.getByRole('region', { name: /单词练习 沉浸式拼写/ }).querySelector('.immersiveReviewStage')!
  expect(stage.getAttribute('data-paused')).toBe('true')
  dispatchReviewDwell(stage)
  expect(screen.queryByText('狗')).toBeNull()
  const end = vi.mocked(speakWithRequest).mock.calls.at(-1)?.[2]?.onEnd
  expect(end).toBeTypeOf('function')
  act(() => { end?.() })
  expect(stage.getAttribute('data-paused')).toBe('false')
  dispatchReviewDwell(stage)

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
  fireEvent.click(within(more).getByRole('button', { name: '单词列表' }))
  act(() => { vi.advanceTimersByTime(0) })
  const queue = screen.getByRole('dialog', { name: '单词列表' })
  fireEvent.click(within(queue).getByRole('button', { name: /猫/ }))
  const temporaryInput = screen.getByRole('textbox', { name: '输入英文单词' })
  for (const key of 'cat') fireEvent.keyDown(temporaryInput, { key })
  act(() => { vi.advanceTimersByTime(500) })

  expect(screen.getByText('cat')).toBeTruthy()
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
  await user.click(screen.getByRole('button', { name: '更多操作' }))
  expect(screen.queryByRole('dialog', { name: '最近手动作答' })).toBeNull()
  expect(screen.queryByRole('dialog', { name: '更多操作' })).toBeNull()
  fireEvent.compositionEnd(input)

  await user.click(screen.getByRole('button', { name: '更多操作' }))
  await user.click(await screen.findByRole('button', { name: '最近手动作答' }))
  const dialog = screen.getByRole('dialog', { name: '最近手动作答' })
  expect(document.activeElement).toBe(dialog)
  fireEvent.keyDown(dialog, { key: 'Tab' })
  expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: '返回' }))
  await user.tab()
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
  const queue = await waitFor(() => screen.getByRole('dialog', { name: '单词列表' }))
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

  expect(vi.mocked(speakWithRequest)).toHaveBeenCalledWith('take a break', 'en-US', expect.objectContaining({ onEnd: expect.any(Function), onError: expect.any(Function) }))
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

test('entering immersive practice leaves an already open sibling modal interactive and locks only the app root', async () => {
  const user = userEvent.setup()
  function ModalWhileEntering({ immersive }: { immersive: boolean }) {
    const [open, setOpen] = React.useState(true)
    return <>
      <button type="button">App background</button>
      {immersive && <Harness/>}
      <Modal open={open} onClose={() => setOpen(false)} ariaLabel="Open before practice">
        <input aria-label="Modal input"/>
        <button type="button" onClick={() => setOpen(false)}>Close modal</button>
      </Modal>
    </>
  }

  const appRoot = document.createElement('div')
  appRoot.id = 'root'
  document.body.appendChild(appRoot)
  const view = render(<ModalWhileEntering immersive={false}/>, { container: appRoot })
  try {
    const dialog = screen.getByRole('dialog', { name: 'Open before practice' })
    const input = within(dialog).getByRole('textbox')
    const backdrop = dialog.parentElement!
    const isInert = (node: HTMLElement) => node.inert === true || node.hasAttribute('inert')
    await user.click(input)
    expect(document.activeElement).toBe(input)

    view.rerender(<ModalWhileEntering immersive/>)
    expect(isInert(backdrop)).toBe(false)
    expect(isInert(appRoot)).toBe(true)
    expect(document.activeElement).toBe(input)
    await user.type(input, 'keep typing')
    expect((input as HTMLInputElement).value).toBe('keep typing')
    await user.tab()
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close modal' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Open before practice' })).toBeNull()
    expect(document.body.style.overflow).toBe('hidden')

    view.rerender(<ModalWhileEntering immersive={false}/>)
    expect(isInert(appRoot)).toBe(false)
    expect(document.body.style.overflow).toBe('')
  } finally {
    view.unmount()
    appRoot.remove()
  }
})

test('editable reading fields keep native practice shortcuts without marks, reveal, or voice', () => {
  localStorage.setItem(PREF_KEY, JSON.stringify({ mode: 'normal', autoNext: false }))
  const onPlay = vi.fn()
  render(<ImmersivePracticeLayout id="editable" title="阅读" chinese="编辑" expected="cat" onPlay={onPlay}>
    <textarea aria-label="编辑翻译" data-reading-edit-control />
  </ImmersivePracticeLayout>)
  const editor = screen.getByRole('textbox', { name: '编辑翻译' })
  editor.focus()
  for (const key of [';', 'm', "'"]) expect(fireEvent.keyDown(editor, { key, ctrlKey: true })).toBe(true)
  expect(onPlay).not.toHaveBeenCalled()
  expect(screen.queryByText('已添加本地练习掌握标记。')).toBeNull()
})

test.each(['{Enter}', ' '] as const)('ReviewRow focused voice keeps native keyboard activation for %s', async key => {
  localStorage.setItem(PREF_KEY, JSON.stringify({ mode: 'normal', autoNext: false }))
  const user = userEvent.setup(), onPlay = vi.fn(), onNavigate = vi.fn()
  render(<Harness onPlay={onPlay} onNavigate={onNavigate} />)
  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  await user.type(input, 'cat')
  const button = await screen.findByRole('button', { name: '播放发音' })
  onPlay.mockClear()
  button.focus()
  await user.keyboard(key)
  expect(onPlay).toHaveBeenCalledTimes(1)
  expect(onNavigate).not.toHaveBeenCalled()
})

test('next checks the unanswered current input instead of opening a temporary practice', () => {
  localStorage.setItem(PREF_KEY, JSON.stringify({ mode: 'normal', autoNext: false }))
  render(<Harness />)
  fireEvent.keyDown(screen.getByRole('textbox', { name: '输入英文单词' }), { key: 'ArrowRight' })
  expect(screen.queryByText(/临时练习 · 不改变正式测试结果/)).toBeNull()
  expect(screen.queryByText(/请先完成当前句/)).not.toBeNull()
})

test('practice settings hide free-input helpers while following and show the no-hints mode explicitly', async () => {
  const user = userEvent.setup()
  localStorage.setItem(PREF_KEY, JSON.stringify({ mode: 'normal', autoNext: false, answerMode: 'follow', showHints: false }))
  render(<Harness />)
  expect(screen.getByTitle('切换练习模式').textContent).toContain('无提示')
  await user.click(screen.getByRole('button', { name: '练习设置' }))
  const panel = screen.getByRole('dialog', { name: '练习设置' })
  expect(within(panel).queryByRole('group', { name: '自由输入辅助' })).toBeNull()
  await user.click(within(panel).getByRole('button', { name: '作答方式' }))
  await user.click(screen.getByRole('option', { name: '自由输入' }))
  expect(within(panel).getByRole('group', { name: '自由输入辅助' })).toBeTruthy()
})

test('course menu exposes the active destination without marking disabled actions current', () => {
  const active = { label: 'Synthetic current', current: true, onSelect: vi.fn() }
  const disabled = { label: 'Synthetic disabled', disabled: true, onSelect: vi.fn() }
  render(<AppPracticeNavigationContext.Provider value={{ items: [active, disabled], courseConfiguration: null }}><Harness/></AppPracticeNavigationContext.Provider>)
  fireEvent.click(screen.getByRole('button', { name: '课程菜单' }))
  expect(screen.getByRole('button', { name: active.label }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('button', { name: disabled.label }).getAttribute('aria-current')).toBeNull()
})

test('volume has its visible percentage and accessible slider value', () => {
  render(<Harness/>)
  fireEvent.click(screen.getByRole('button', { name: '练习设置' }))
  const slider = screen.getByRole('slider', { name: '音量' })
  fireEvent.change(slider, { target: { value: '0.65' } })
  expect(slider.getAttribute('aria-valuetext')).toBe('65%')
  expect(screen.getByText('65%')).toBeTruthy()
})

test('unmarking the active out-of-course bookmark returns to the formal exercise', () => {
  localStorage.setItem(META_KEY, JSON.stringify({ marks: [{ id: 'owl', text: 'owl', zh: '猫头鹰', type: 'word', kind: 'new', updatedAt: 123 }], metrics: [] }))
  render(<Harness/>)
  function openMarks() {
    fireEvent.click(screen.getByRole('button', { name: '更多操作' }))
    const more = screen.getByRole('dialog', { name: '更多操作' })
    fireEvent.click(within(more).getByRole('button', { name: '练习标记书' }))
  }
  openMarks()
  fireEvent.click(screen.getByRole('button', { name: /owl.*猫头鹰/ }))
  expect(screen.getByText('猫头鹰')).toBeTruthy()
  openMarks()
  fireEvent.click(screen.getByRole('button', { name: '取消标记 owl' }))
  expect(screen.queryByRole('button', { name: '取消标记 owl' })).toBeNull()
  expect(screen.getByRole('main').textContent).not.toContain('猫头鹰')
  expect(screen.getByRole('main').querySelector('.immersiveChinese')?.textContent).toBe('猫')
  expect(screen.queryByRole('button', { name: '返回正式进度' })).toBeNull()
})
