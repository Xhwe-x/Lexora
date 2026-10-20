# SLOT REVIEW 完整最终代码（2026-10-19）

本文件按已验证 manifest 的顺序收录本任务全部 27 个 live 文件。每个块前的标记可用于与磁盘文件逐一比对；源码 SHA-256 在 ZIP 的 `SHA256SUMS.txt`。删除路径只记录在 `DELETED_PATHS.txt`，不含旧代码。

<!-- file: src/App.manualPractice.test.tsx -->
````tsx
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, test } from 'vitest'
import App from './App'
import type { WordProgress } from './features/words/types'
import type { ActiveSessionSnapshot } from './learning/activeSession'
import type { SessionItem } from './learning/types'
import { STORAGE_KEYS } from './lib/storageKeys'
import { todayKey } from './lib/storage'

const baseProgress: WordProgress = {
  status: 'learning',
  correct: 2,
  wrong: 1,
  correctStreak: 2,
  nextReviewAt: '2099-01-01T00:00:00.000Z',
  lastReviewedAt: '2026-10-01T00:00:00.000Z'
}

const baseItem: SessionItem = {
  id: 'practice:ability:typing:0:0',
  wordId: 'ability',
  exerciseType: 'typing',
  source: 'practice',
  reviewReason: 'manual',
  skill: 'recall',
  attempt: 0,
  earliestStep: 0,
  core: true
}

function activeSession(item: SessionItem, options: Partial<ActiveSessionSnapshot> = {}): ActiveSessionSnapshot {
  return {
    version: 1,
    id: 'manual-practice-regression',
    date: todayKey(),
    mode: 'review',
    reviewReason: 'manual',
    queue: [item],
    coreTotal: 1,
    completedCore: 0,
    step: 0,
    results: {},
    startedAt: '2026-10-08T10:00:00.000Z',
    updatedAt: '2026-10-08T10:01:00.000Z',
    ...options
  }
}

function seedSession(snapshot: ActiveSessionSnapshot, progress: WordProgress = baseProgress) {
  localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({ ability: progress }))
  localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify(snapshot))
}

async function openSeededSession() {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: '继续练习' }))
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())
  return user
}

async function skipManualFollowup(user: ReturnType<typeof userEvent.setup>) {
  const comparisonContinue = screen.queryByRole('button', { name: /继续.*Enter/ })
  if (comparisonContinue) await user.click(comparisonContinue)
  const skip = screen.queryByRole('button', { name: '跳过到品读' })
  if (skip) await user.click(skip)
  const nextOrSummary = await waitFor(() => screen.queryByRole('button', { name: /下一题.*Enter/ }) ?? screen.queryByText('本组练习完成了'))
  if (nextOrSummary instanceof HTMLButtonElement) await user.click(nextOrSummary)
}

async function revealManualAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '更多操作' }))
  const dialog = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(dialog).getByRole('button', { name: '显示答案' }))
  const input = await screen.findByRole('textbox', { name: /^输入英文单词/ })
  await waitFor(() => expect(document.activeElement).toBe(input))
  await user.keyboard('{Enter}')
}

function storedProgress() {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.progress) ?? '{}') as Record<string, WordProgress>
}

function storedHistory() {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.reviewHistory) ?? '[]') as Array<Record<string, unknown>>
}

afterEach(() => {
  localStorage.clear()
})

test('manual core wrong then retry success preserves progress while recording both attempts', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(baseItem))
  const user = await openSeededSession()

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)
  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  await skipManualFollowup(user)
  await waitFor(() => expect(screen.getByRole('heading', { name: '下一步正在准备。' })).toBeTruthy())
  for (let index = 0; index < 3 && !screen.queryByRole('textbox', { name: /^输入英文单词/ }); index += 1) {
    await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  }
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))

  const history = storedHistory()
  expect(history).toHaveLength(2)
  expect(history.map(event => ({ source: event.source, reviewReason: event.reviewReason, skill: event.skill, result: event.result, attempt: event.attempt }))).toEqual([
    { source: 'practice', reviewReason: 'manual', skill: 'recall', result: 'fail', attempt: 0 },
    { source: 'retry', reviewReason: 'manual', skill: 'recall', result: 'pass', attempt: 1 }
  ])
})

test('manual core correct leaves an existing word progress record byte-for-byte unchanged', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(baseItem))
  const user = await openSeededSession()

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([expect.objectContaining({ source: 'practice', reviewReason: 'manual', result: 'pass', attempt: 0 })])
})

test('manual correct submission after new hints records evidence without changing SRS progress', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(baseItem))
  const user = await openSeededSession()

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([expect.objectContaining({
    source: 'practice', reviewReason: 'manual', result: 'pass', independent: false, revealed: false,
    assists: ['length', 'live-color']
  })])
  await skipManualFollowup(user)
  expect(screen.getByText('本组练习完成了')).toBeTruthy()
})

test('a manual session with pending feedback remains continuable from Home', async () => {
  const item = { ...baseItem, id: 'practice:ability:typing:0:4' }
  seedSession(activeSession(item, { pendingFeedback: { itemId: item.id, result: 'wrong', submittedAnswer: 'abilty' } }))
  const user = await userEvent.setup()
  render(<App />)

  await user.click(screen.getByRole('button', { name: '继续练习' }))
  expect(screen.getByRole('status')).toBeTruthy()
  expect(screen.getByText('与参考表达不同')).toBeTruthy()
})

test('manual retry wrong also leaves progress unchanged and records the retry attempt', async () => {
  const retry: SessionItem = {
    id: 'retry:ability:typing:1:5',
    wordId: 'ability',
    exerciseType: 'typing',
    source: 'retry',
    reviewReason: 'manual',
    skill: 'recall',
    attempt: 1,
    earliestStep: 0,
    core: false
  }
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(retry, { queue: [retry], completedCore: 1, step: 2 }))
  const user = await openSeededSession()

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([expect.objectContaining({ source: 'retry', reviewReason: 'manual', result: 'fail', attempt: 1 })])
})

test('a restored manual correct pending feedback can continue from a zero-progress session', async () => {
  const item = { ...baseItem, id: 'practice:ability:typing:0:6' }
  seedSession(activeSession(item, { pendingFeedback: { itemId: item.id, result: 'right' } }))
  const user = userEvent.setup()
  render(<App />)

  await user.click(screen.getByRole('button', { name: '继续练习' }))
  expect(screen.getByText('回忆正确')).toBeTruthy()
  await skipManualFollowup(user)

  await waitFor(() => expect(screen.getByText('本组练习完成了')).toBeTruthy())
})

test('manual redo of a weak word stays manual and leaves SRS progress untouched', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(baseItem, {
    queue: [], completedCore: 1, step: 2,
    results: { ability: { wordId: 'ability', coreAttempts: 1, corePasses: 0, retryAttempts: 0, retryPasses: 0, errorAttempts: 1, hadError: true, finalState: 'needs-review', gradedAttempts: 1, firstGradedCorrect: false } }
  }))
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: '继续练习' }))
  await waitFor(() => expect(screen.getByRole('button', { name: /再练错词/ })).toBeTruthy())
  await user.click(screen.getByRole('button', { name: /再练错词/ }))
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([expect.objectContaining({ source: 'practice', reviewReason: 'manual', result: 'fail', attempt: 0 })])
})

test('manual reveal records canonical answer assistance as a failed attempt without promoting progress', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(baseItem))
  const user = await openSeededSession()

  await revealManualAndSubmit(user)

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([expect.objectContaining({ source: 'practice', reviewReason: 'manual', result: 'fail', independent: false, revealed: true, assists: ['length', 'live-color', 'answer'] })])
  await user.click(screen.getByRole('button', { name: '最近手动作答' }))
  const recentDrawer = await screen.findByRole('dialog', { name: '最近手动作答' })
  expect(within(recentDrawer).getByText(/已显示答案/)).toBeTruthy()
  await user.click(within(recentDrawer).getByRole('button', { name: '关闭面板' }))
  await skipManualFollowup(user)
  expect(screen.getByRole('heading', { name: '下一步正在准备。' })).toBeTruthy()
})

test('manual L6 hint uses the existing answer reveal failure flow and keeps progress unchanged', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(baseItem))
  const user = await openSeededSession()

  await revealManualAndSubmit(user)

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([expect.objectContaining({
    source: 'practice', reviewReason: 'manual', result: 'fail', independent: false, revealed: true,
    assists: ['length', 'live-color', 'answer']
  })])
  await user.click(screen.getByRole('button', { name: '最近手动作答' }))
  const recentDrawer = await screen.findByRole('dialog', { name: '最近手动作答' })
  expect(within(recentDrawer).getByText(/已显示答案/)).toBeTruthy()
  await user.click(within(recentDrawer).getByRole('button', { name: '关闭面板' }))
  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  const followupInput = await waitFor(() => screen.getByRole('textbox', { name: /^输入搭配拼写/ }))
  expect(document.activeElement).toBe(followupInput)
  await skipManualFollowup(user)
  expect(screen.getByRole('heading', { name: '下一步正在准备。' })).toBeTruthy()
})

async function runManualSecondChoiceRetry(user: ReturnType<typeof userEvent.setup>, correct: boolean) {
  const before = JSON.stringify({ ability: baseProgress })
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false }))
  seedSession(activeSession(baseItem))
  render(<App />)
  await user.click(screen.getByRole('button', { name: '继续练习' }))
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)
  await skipManualFollowup(user)
  for (let index = 0; index < 3 && !screen.queryByRole('textbox', { name: /^输入英文单词/ }); index += 1) await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)
  await skipManualFollowup(user)
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.activeSession) ?? '{}').queue?.[0]?.exerciseType).toBe('choice')
  for (let index = 0; index < 3 && !screen.queryByRole('group', { name: '英文选项' }); index += 1) {
    const next = screen.queryByRole('button', { name: /下一题.*Enter/ }) ?? screen.getByRole('button', { name: /继续.*Enter/ })
    await user.click(next)
  }

  const options = await waitFor(() => screen.getByRole('group', { name: '英文选项' }))
  const selectedOption = correct
    ? within(options).getByRole('button', { name: /ability/ })
    : Array.from(options.querySelectorAll('button')).find(option => !option.textContent?.includes('ability')) as HTMLButtonElement
  await user.click(selectedOption)
  await user.click(screen.getByRole('button', { name: /确认答案/ }))

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toHaveLength(3)
  expect(storedHistory().map(event => ({ source: event.source, reviewReason: event.reviewReason, skill: event.skill, result: event.result, attempt: event.attempt }))).toEqual([
    { source: 'practice', reviewReason: 'manual', skill: 'recall', result: 'fail', attempt: 0 },
    { source: 'retry', reviewReason: 'manual', skill: 'recall', result: 'fail', attempt: 1 },
    { source: 'retry', reviewReason: 'manual', skill: 'meaning', result: correct ? 'pass' : 'fail', attempt: 2 }
  ])
  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  await waitFor(() => expect(screen.getByText('本组练习完成了')).toBeTruthy())
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before)
}

test.each([{ label: 'passes', correct: true }, { label: 'fails', correct: false }])('manual second retry choice $label remains outside SRS scheduling', async ({ correct }) => {
  await runManualSecondChoiceRetry(userEvent.setup(), correct)
}, 10000)

test('legacy manual retry without an item reason remains manual and does not schedule progress', async () => {
  const retry: SessionItem = {
    id: 'retry:ability:typing:1:2',
    wordId: 'ability',
    exerciseType: 'typing',
    source: 'retry',
    skill: 'recall',
    attempt: 1,
    earliestStep: 0,
    core: false
  }
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(retry, { queue: [retry], completedCore: 1, step: 2 }))
  const legacyHistory = { id: 'legacy-review', wordId: 'ability', at: '2026-09-01T00:00:00.000Z', source: 'retry', exerciseType: 'typing', skill: 'recall', result: 'fail', attempt: 1 }
  localStorage.setItem(STORAGE_KEYS.reviewHistory, JSON.stringify([legacyHistory]))
  const user = await openSeededSession()

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()[0]).toEqual(legacyHistory)
  expect(storedHistory()[1]).toEqual(expect.objectContaining({ source: 'retry', reviewReason: 'manual', result: 'pass', attempt: 1 }))
})

test('an undefined-reason retry in a non-manual session still updates SRS progress', async () => {
  const retry: SessionItem = {
    id: 'retry:ability:typing:1:3',
    wordId: 'ability',
    exerciseType: 'typing',
    source: 'retry',
    skill: 'recall',
    attempt: 1,
    earliestStep: 0,
    core: false
  }
  const snapshot = activeSession(retry, { reviewReason: 'scheduled', queue: [retry], completedCore: 1, step: 2 })
  seedSession(snapshot)
  const user = await openSeededSession()

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')

  await waitFor(() => expect(storedProgress().ability).toEqual(expect.objectContaining({ status: 'learning', correct: 3, wrong: 1, correctStreak: 1, nextReviewAt: expect.any(String) })))
  expect(storedHistory()).toEqual([expect.objectContaining({ source: 'retry', result: 'pass', attempt: 1 })])
  expect(storedHistory()[0]).not.toHaveProperty('reviewReason')
})

describe('non-manual result sources retain their existing progress semantics', () => {
  test.each([
    { label: 'scheduled review', mode: 'review' as const, source: 'scheduled-review' as const, reviewReason: 'scheduled' as const, correct: true },
    { label: 'reader review', mode: 'review' as const, source: 'practice' as const, reviewReason: 'reader' as const, correct: true },
    { label: 'mistake practice', mode: 'review' as const, source: 'practice' as const, reviewReason: 'mistake' as const, correct: false },
    { label: 'new-word learning', mode: 'daily' as const, source: 'new' as const, reviewReason: undefined, correct: true }
  ])('$label continues to rate the word', async ({ mode, source, reviewReason, correct }) => {
    const item: SessionItem = {
      id: `${source}:ability:typing:0:0`,
      wordId: 'ability',
      exerciseType: 'typing',
      source,
      ...(reviewReason ? { reviewReason } : {}),
      skill: 'recall',
      attempt: 0,
      earliestStep: 0,
      core: true
    }
    const snapshot = activeSession(item, { mode, reviewReason: mode === 'daily' ? 'scheduled' : reviewReason, queue: [item] })
    seedSession(snapshot)
    const user = await openSeededSession()

    await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), correct ? 'ability' : 'abilty')
    await user.keyboard('{Enter}')
    if (!correct) await revealManualAndSubmit(user)

    await waitFor(() => expect(storedProgress().ability).not.toEqual(baseProgress))
    expect(storedHistory()).toEqual([expect.objectContaining({ source, result: correct ? 'pass' : 'fail', attempt: 0 })])
    if (reviewReason === undefined) expect(storedHistory()[0]).not.toHaveProperty('reviewReason')
    else expect(storedHistory()[0]).toHaveProperty('reviewReason', reviewReason)
  })
})
````

<!-- file: src/components/typing/ImmersivePracticeContext.tsx -->
````tsx
import { createContext, useContext, type MutableRefObject } from 'react'
import type { ImmersivePreferences } from '../../features/typing/immersivePreferences'
import type { ImmersiveAttemptMeta, ImmersiveTyperActions } from './SentenceTyper'

export type ImmersiveProgress = Pick<ImmersiveAttemptMeta, 'elapsedMs' | 'errors' | 'typedCount' | 'currentWordIndex'>
export type ImmersiveActiveInput = { text: string; zh?: string; sourceWordId?: string }
export type ImmersivePracticeController = {
  preferences: ImmersivePreferences
  reviewEntry?: { text: string; zh: string; sourceWordId?: string }
  actionsRef: MutableRefObject<ImmersiveTyperActions | null>
  paused: boolean
  onProgress: (progress: ImmersiveProgress) => void
  onDraft: (answer: string) => void
  onAttemptComplete: (meta: ImmersiveAttemptMeta, localPractice?: boolean) => void
  onCommitted: (localPractice?: boolean) => void
  onInputReady: (localPractice?: boolean) => void
  onNavigate: (direction: 'previous' | 'next') => void
  onAutoAdvance: () => void
  onMark: (kind: 'mastered' | 'new') => void | boolean
  onPlay: () => void
  onCompletionPlay: () => void
  onCompleteStateChange: (complete: boolean) => void
  onComposingChange: (composing: boolean) => void
  /** Ephemeral nested-input prompt/audio target; callers receive a lease-safe cleanup. */
  registerActiveInput?: (target: ImmersiveActiveInput) => () => void
}
export const ImmersivePracticeContext = createContext<ImmersivePracticeController | null>(null)
export const useImmersivePracticeController = () => useContext(ImmersivePracticeContext)
````

<!-- file: src/components/typing/ImmersivePracticeLayout.test.tsx -->
````tsx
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
````

<!-- file: src/components/typing/ImmersivePracticeLayout.tsx -->
````tsx
import { AlarmClock, ArrowLeft, ArrowRight, BookOpen, CircleHelp, Columns2, List, LockKeyhole, Maximize2, Menu, MoreHorizontal, Repeat2, RotateCcw, Settings2, Shuffle, Volume2 } from 'lucide-react'
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { setSpeechRate, speakWithRequest } from '../../lib/speech'
import { useImmersivePreferences } from '../../features/typing/immersivePreferences'
import { ImmersivePracticePanels, type AudioPreferences, type ImmersivePanel } from './ImmersivePracticePanels'
import { useImmersivePractice, type PracticeEntry } from './useImmersivePractice'
import { usePracticePreferences } from './usePracticePreferences'
import { ImmersivePracticeContext, useImmersivePracticeController, type ImmersivePracticeController, type ImmersiveProgress } from './ImmersivePracticeContext'
import { WordTypingInput } from './WordTypingInput'
import type { ImmersiveAttemptMeta, ImmersiveTyperActions } from './SentenceTyper'
import { SentenceReadingPanel } from './SentenceReadingPanel'
import { getExampleAnalysis } from '../../features/sentences/exampleAnalysis'

type Props = { id: string; title: string; chinese: string; expected: string; type?: PracticeEntry['type']; sourceWordId?: string; completed?: number; total?: number; children: ReactNode; onPlay?: () => void; onNavigate?: (direction: 'previous' | 'next') => void; onExit?: () => void; reading?: ReactNode; entries?: readonly PracticeEntry[]; audioPreferences?: AudioPreferences; status?: ReactNode; paused?: boolean; submitted?: boolean; previousAnswer?: string; recentAttempts?: ReactNode }
type PracticeAction = 'play' | 'mastered' | 'new' | 'reveal' | 'check' | 'repeat' | 'shuffle' | 'fullscreen' | 'return'
export function ImmersivePracticeLayout(props: Props) {
  const owner = useImmersivePracticeController()
  if (owner) return <>{props.children}</>
  return props.audioPreferences ? <PracticeLayout {...props} audio={props.audioPreferences}/> : <DefaultAudioLayout {...props}/>
}
function DefaultAudioLayout(props: Props) { const audio = usePracticePreferences(); return <PracticeLayout {...props} audio={audio}/> }
function TemporaryPractice({ entry, nonce, onAutoAdvance }: { entry: PracticeEntry; nonce: number; onAutoAdvance: () => void }) {
  const [answer, setAnswer] = useState('')
  return <WordTypingInput key={`${entry.id}:${nonce}`} immersive localPractice value={answer} expected={entry.text} reviewChinese={entry.zh} sourceWordId={entry.sourceWordId} itemKey={`${entry.id}:${nonce}`} punctuationOptional={entry.type !== 'word'} label={`输入英文${entry.type === 'word' ? '单词' : '句子'}`} usedAssists={[]} helpers={{ length: false, firstLetter: false, liveColor: false }} onChange={setAnswer} onSubmit={() => true} onAutoAdvance={onAutoAdvance} onReveal={() => undefined} onAssistShown={() => undefined}/>
}
function PracticeLayout({ id, title, chinese, expected, type = 'word', sourceWordId, completed = 0, total = 1, children, onPlay, onNavigate, onExit, reading, entries: suppliedEntries, audio, status, paused = false, submitted = false, previousAnswer, recentAttempts }: Props & { audio: AudioPreferences }) {
  const stored = useImmersivePreferences()
  const practice = useImmersivePractice()
  const actionsRef = useRef<ImmersiveTyperActions | null>(null)
  const composingRef = useRef(false)
  const pendingMeta = useRef<ImmersiveAttemptMeta | undefined>(undefined)
  const inputSerial = useRef(0)
  const committed = useRef(submitted)
  const [panel, setPanel] = useState<ImmersivePanel>(null)
  const [temporary, setTemporary] = useState<number | null>(null)
  const [repeat, setRepeat] = useState(0)
  const [order, setOrder] = useState<number[] | null>(null)
  const [draft, setDraft] = useState('')
  const [progress, setProgress] = useState<Record<string, ImmersiveProgress>>({})
  const [elapsed, setElapsed] = useState(0)
  const elapsedStartedAt = useRef(Date.now())
  const elapsedCarry = useRef(0)
  const [full, setFull] = useState(false)
  const [notice, setNotice] = useState('')
  const [completedReview, setCompletedReview] = useState(false)
  const [activeInput, setActiveInput] = useState<{ text: string; zh?: string; sourceWordId?: string } | undefined>(undefined)
  const activeInputLease = useRef(0)
  const activeInputRef = useRef<{ text: string; zh?: string; sourceWordId?: string } | undefined>(undefined)
  const root = useRef<HTMLElement>(null)
  const [portal] = useState(() => document.createElement('div'))
  const formalEntry: PracticeEntry = { id, text: expected, zh: chinese, type, ...(sourceWordId ? { sourceWordId } : {}) }
  const entries = suppliedEntries?.length ? suppliedEntries : [formalEntry]
  const selected = temporary !== null ? entries[temporary] ?? formalEntry : formalEntry
  const promptEntry = activeInput ?? selected
  const practiceKey = `${selected.id}:${temporary === null ? 'formal' : `temporary-${repeat}`}`
  const typedCount = Object.values(progress).reduce((sum, value) => sum + value.typedCount, 0)
  const errors = Object.values(progress).reduce((sum, value) => sum + value.errors, 0)
  const cpm = elapsed > 0 ? Math.round(typedCount * 60 / elapsed) : 0
  const formalIndex = Math.max(0, entries.findIndex(entry => entry.id === id))
  const selectedIndex = temporary ?? formalIndex
  const actualTotal = Math.max(0, temporary !== null ? entries.length : total)
  const actualOrdinal = Math.min(actualTotal, Math.max(0, temporary !== null ? selectedIndex + 1 : completed + 1))

  useLayoutEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const priorOverflow = document.body.style.overflow
    document.body.appendChild(portal)
    const backgrounds = Array.from(document.body.children).filter((element): element is HTMLElement => element instanceof HTMLElement && element !== portal).map(element => ({ element, inert: element.inert }))
    for (const { element } of backgrounds) element.inert = true
    document.body.style.overflow = 'hidden'
    return () => {
      for (const { element, inert } of backgrounds) element.inert = inert
      document.body.style.overflow = priorOverflow
      portal.remove()
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
    }
  }, [portal])
  useEffect(() => {
    if (panel) { elapsedCarry.current += Math.max(0, Math.floor((Date.now() - elapsedStartedAt.current) / 1000)); setElapsed(elapsedCarry.current); return }
    elapsedStartedAt.current = Date.now()
    const update = () => setElapsed(elapsedCarry.current + Math.max(0, Math.floor((Date.now() - elapsedStartedAt.current) / 1000)))
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [panel])
  useEffect(() => {
    committed.current = temporary === null && submitted
    pendingMeta.current = undefined
    setDraft('')
    composingRef.current = false
    setCompletedReview(false)
  }, [id, temporary, repeat])
  useEffect(() => { if (submitted && temporary === null) committed.current = true }, [submitted])
  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', changed)
    return () => document.removeEventListener('fullscreenchange', changed)
  }, [])
  useEffect(() => { setSpeechRate(audio.speechRate) }, [audio.speechRate])
  function refocus() { window.setTimeout(() => actionsRef.current?.focus(), 0) }
  function close() { setPanel(null); refocus() }
  function play() { if (temporary === null && promptEntry.text === formalEntry.text && onPlay) onPlay(); else speakWithRequest(promptEntry.text) }
  const registerActiveInput = useCallback((target: { text: string; zh?: string; sourceWordId?: string }) => {
    const prior = activeInputRef.current
    const lease = ++activeInputLease.current
    activeInputRef.current = target
    setActiveInput(target)
    return () => { if (activeInputLease.current === lease) { activeInputRef.current = prior; setActiveInput(prior) } }
  }, [])
  function select(index: number) { setTemporary(index); setRepeat(value => value + 1); setNotice(''); close() }
  function temporaryNext(direction: 'previous' | 'next') {
    const sequence = order ?? entries.map((_, index) => index)
    const currentIndex = sequence.indexOf(selectedIndex)
    const target = sequence[Math.max(0, Math.min(sequence.length - 1, currentIndex + (direction === 'next' ? 1 : -1)))]
    select(target)
  }
  function navigate(direction: 'previous' | 'next') {
    if (temporary !== null || direction === 'previous') { temporaryNext(direction); return }
    if (committed.current) onNavigate?.('next')
    else if (actionsRef.current?.status() !== 'save-failed') temporaryNext('next')
  }
  function mark(kind: 'mastered' | 'new') {
    practice.mark({ ...selected, kind })
    setNotice(kind === 'new' ? '已添加本地练习生词标记。' : '已添加本地练习掌握标记。')
    if (kind === 'mastered') navigate('next')
    else refocus()
    return true
  }
  function nextAction() {
    if (!committed.current && actionsRef.current?.status() === 'incomplete') { temporaryNext('next'); return }
    if (temporary !== null) {
      const status = actionsRef.current?.status()
      if (status === 'submitted' || (status !== 'save-failed' && actionsRef.current?.check())) temporaryNext('next')
      return
    }
    if (committed.current || actionsRef.current?.check()) onNavigate?.('next')
  }
  function open(next: ImmersivePanel) {
    if (composingRef.current) { setNotice('请先完成输入法组合，再打开面板。'); return }
    setPanel(next)
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (root.current?.requestFullscreen) await root.current.requestFullscreen()
      else setNotice('当前浏览器不支持全屏；沉浸式布局已铺满页面。')
    } catch { setNotice('浏览器未允许全屏，请通过浏览器菜单切换。') }
    refocus()
  }
  function action(action: PracticeAction) {
    if (panel) { close(); window.setTimeout(() => runAction(action), 0) }
    else runAction(action)
  }
  function runAction(action: PracticeAction) {
    if (action === 'play') play()
    else if (action === 'mastered' || action === 'new') mark(action)
    else if (action === 'reveal') actionsRef.current?.reveal()
    else if (action === 'check') actionsRef.current?.check()
    else if (action === 'repeat') select(selectedIndex)
    else if (action === 'return') { setTemporary(null); setOrder(null); setNotice('已返回当前正式题。'); refocus() }
    else if (action === 'fullscreen') void fullscreen()
    else {
      const shuffled = entries.map((_, index) => index)
      for (let index = shuffled.length - 1; index > 0; index -= 1) { const other = Math.floor(Math.random() * (index + 1)); [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]] }
      setOrder(shuffled)
      select(shuffled[0])
    }
    if (action === 'play' || action === 'reveal' || action === 'check') refocus()
  }
  const controller: ImmersivePracticeController = {
    preferences: stored.preferences, reviewEntry: selected, actionsRef, paused: Boolean(panel) || paused,
    onProgress: value => { const progressKey = `${practiceKey}:${inputSerial.current}`; setProgress(previous => ({ ...previous, [progressKey]: value })) }, onDraft: setDraft,
    onAttemptComplete: (meta, localPractice) => { if (!localPractice) pendingMeta.current = meta },
    onInputReady: localPractice => { inputSerial.current += 1; if (!localPractice) { committed.current = false; pendingMeta.current = undefined } },
    onCommitted: localPractice => {
      if (localPractice) return
      committed.current = true
      const meta = pendingMeta.current
      if (!meta) return
      practice.record({ ...selected, mode: stored.preferences.mode, elapsedMs: meta.elapsedMs, errors: meta.errors, typedCount: meta.typedCount, revealed: meta.revealed })
      pendingMeta.current = undefined
    },
    onNavigate: direction => { if (direction === 'next') nextAction(); else navigate('previous') },
    onAutoAdvance: () => { if (temporary !== null) temporaryNext('next'); else if (committed.current) onNavigate?.('next') },
    onMark: mark, onPlay: play, onCompletionPlay: () => { if (audio.autoPronounce) play() }, onComposingChange: value => { composingRef.current = value }, onCompleteStateChange: setCompletedReview, registerActiveInput
  }
  function keyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.defaultPrevented || panel || paused || composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) return
    if ((event.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [data-reading-edit-control]')) return
    const shortcuts: Record<string, () => void> = { "ctrl+'": play, 'ctrl+m': () => mark('mastered'), 'ctrl+n': () => mark('new'), 'ctrl+;': () => actionsRef.current?.reveal(), arrowleft: () => navigate('previous'), arrowright: nextAction, enter: () => actionsRef.current?.check() }
    const name = (event.ctrlKey || event.metaKey) ? `ctrl+${event.key.toLowerCase()}` : event.key.toLowerCase()
    if (shortcuts[name] && !(name === 'enter' && (event.target as HTMLElement).closest('button, summary'))) { event.preventDefault(); shortcuts[name]() }
  }
  const tools = [[Settings2, '练习设置', () => open('settings')], [BookOpen, '练习标记书', () => open('marks')], [List, '最近手动作答', () => open('recent')], [BookOpen, '结构品读', () => open('reading')], [Shuffle, '乱序临时练习', () => action('shuffle')], [Columns2, '分栏对照', () => open('compare')], [RotateCcw, '重练当前句', () => action('repeat')], [CircleHelp, '快捷键帮助', () => open('help')], [Maximize2, full ? '退出全屏' : '进入全屏', () => action('fullscreen')]] as const
  const fallbackReading = selected.type === 'word' ? <div className="immersiveWordReading"><h3 lang="en">{selected.text}</h3><p>{selected.zh}</p></div> : <SentenceReadingPanel key={selected.id} sentence={selected.text} chinese={selected.zh} analysis={getExampleAnalysis(selected.text)}/>
  return createPortal(<ImmersivePracticeContext.Provider value={controller}><section ref={root} className="immersivePractice" aria-label={`${title} 沉浸式拼写`} onKeyDown={keyDown}>
    <div className="immersiveChrome" inert={Boolean(panel)}>
      <header className="immersiveTopbar"><div className="immersiveCourse"><button type="button" title="课程菜单" aria-label="课程菜单" onClick={() => open('menu')}><Menu size={20}/></button><span>{title}</span><small>（{actualOrdinal} / {actualTotal}）</small></div><div className="immersiveTools">{tools.map(([Icon, label, callback]) => <button key={label} type="button" title={label} aria-label={label} onClick={callback}><Icon size={20}/></button>)}<button className="immersiveMore" type="button" title="更多操作" aria-label="更多操作" onClick={() => open('more')}><MoreHorizontal size={20}/></button></div><div className="immersiveProgress" role="progressbar" aria-label={`当前题序 ${actualOrdinal} / ${actualTotal}`} aria-valuemin={0} aria-valuemax={actualTotal} aria-valuenow={actualOrdinal}><i style={{ transform: `scaleX(${actualOrdinal / Math.max(1, actualTotal)})` }}/></div></header>
      <div className="immersiveMetrics"><div className="immersiveMetricsLeft"><AlarmClock size={18}/><time>{String(Math.floor(elapsed / 3600)).padStart(2, '0')}:{String(Math.floor(elapsed / 60) % 60).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}</time><strong>{typedCount}</strong><span>键入</span><span>{errors} 错误</span></div><div className="immersiveModeTools"><button type="button" title="切换练习模式" onClick={() => { stored.setMode(stored.preferences.mode === 'easy' ? 'normal' : stored.preferences.mode === 'normal' ? 'hard' : 'easy'); refocus() }}><LockKeyhole size={18}/>{stored.preferences.mode === 'easy' ? '简单' : stored.preferences.mode === 'normal' ? '普通' : '困难'}</button><span title="每分钟正确键入字符">{cpm} CPM</span><button type="button" title="重练当前句" aria-label="重练当前句" onClick={() => action('repeat')}><Repeat2 size={18}/></button><button type="button" title="完成后自动朗读开关" aria-label="完成后自动朗读开关" aria-pressed={audio.autoPronounce} onClick={() => { audio.setAutoPronounce(!audio.autoPronounce); refocus() }}><Volume2 size={18}/></button></div></div>
      <main className="immersiveMain"><div className="immersivePracticeNotice">{temporary !== null && <><span>临时练习 · 不改变正式测试结果</span><button type="button" onClick={() => action('return')}>返回正式进度</button></>}{notice && <p role="status">{notice}</p>}{status}</div><div className="immersivePromptGroup"><p className="immersiveChinese">{promptEntry.zh || selected.zh}</p>{temporary !== null ? <TemporaryPractice key={practiceKey} entry={selected} nonce={repeat} onAutoAdvance={() => temporaryNext('next')}/> : <Fragment>{children}</Fragment>}<p className={`immersivePreviousAnswer${previousAnswer === undefined ? ' is-empty' : ''}${temporary !== null ? ' is-temporary' : ''}`}><span>刚才的答案</span><span lang="en">{previousAnswer || '（未输入）'}</span></p></div></main>
      <footer className="immersiveFooter"><button type="button" title="上一句临时练习" aria-label="上一句临时练习" onClick={() => navigate('previous')}><ArrowLeft size={24}/></button><div className="immersiveFooterKeys"><button type="button" onClick={() => action('play')}><kbd>Ctrl + '</kbd><span>发音</span></button><button type="button" onClick={() => action('mastered')}><kbd>Ctrl + M</kbd><span>练习掌握</span></button><button type="button" onClick={() => action('new')}><kbd>Ctrl + N</kbd><span>练习生词</span></button><button type="button" onClick={() => completedReview ? nextAction() : action('check')}><kbd>Enter</kbd><span>{completedReview ? '下一题' : '提交'}</span></button><button type="button" onClick={() => completedReview ? actionsRef.current?.reset() : action('reveal')}><kbd>Ctrl + ;</kbd><span>{completedReview ? '再来一次' : '显示答案'}</span></button></div><button type="button" title="确认并前进" aria-label="确认并前进" onClick={nextAction}><ArrowRight size={24}/></button></footer>
    </div>
    <ImmersivePracticePanels panel={panel} onClose={close} marks={practice.marks} entries={entries} onSelect={select} recentAttempts={recentAttempts} reading={temporary === null ? reading ?? fallbackReading : fallbackReading} expected={selected.text} draft={draft} preferences={stored.preferences} setAutoNext={stored.setAutoNext} setShowHints={stored.setShowHints} audio={audio} onAction={action} onExit={onExit} onPanel={target => { close(); window.setTimeout(() => open(target), 0) }}/>
  </section></ImmersivePracticeContext.Provider>, portal)
}




````

<!-- file: src/components/typing/ImmersivePracticePanels.tsx -->
````tsx
import { X } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import type { ImmersivePreferences } from '../../features/typing/immersivePreferences'
import type { ImmersiveMark, PracticeEntry } from './useImmersivePractice'
import type { usePracticePreferences } from './usePracticePreferences'
import { ImmersivePracticeContext } from './ImmersivePracticeContext'

export type ImmersivePanel = 'menu' | 'settings' | 'marks' | 'queue' | 'recent' | 'reading' | 'compare' | 'help' | 'more' | null
export type AudioPreferences = ReturnType<typeof usePracticePreferences>
type Props = {
  panel: ImmersivePanel; onClose: () => void; marks: readonly ImmersiveMark[]; entries: readonly PracticeEntry[]; onSelect: (index: number) => void; recentAttempts?: ReactNode; reading?: ReactNode; expected: string; draft: string
  preferences: ImmersivePreferences; setAutoNext: (value: boolean) => void; setShowHints: (value: boolean) => void; audio: AudioPreferences; onAction: (action: 'play' | 'mastered' | 'new' | 'reveal' | 'check' | 'repeat' | 'shuffle' | 'fullscreen' | 'return') => void; onExit?: () => void
  onPanel: (panel: NonNullable<ImmersivePanel>) => void
}
const headings = { menu: '课程菜单', settings: '练习设置', marks: '练习标记书', queue: '句子列表', recent: '最近手动作答', reading: '结构品读', compare: '分栏对照', help: '快捷键帮助', more: '更多操作' }
export function ImmersivePracticePanels({ panel, onClose, marks, entries, onSelect, recentAttempts, reading, expected, draft, preferences, setAutoNext, setShowHints, audio, onAction, onExit, onPanel }: Props) {
  const dialog = useRef<HTMLElement>(null)
  useEffect(() => { if (panel) dialog.current?.focus() }, [panel])
  if (!panel) return null
  function trap(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
    if (event.key !== 'Tab') return
    const nodes = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]')
    if (!nodes?.length) { event.preventDefault(); return }
    const first = nodes[0], last = nodes[nodes.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus() }
  }
  return <div className="immersivePanelBackdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <aside ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" className={`immersivePanel immersivePanel-${panel}`} aria-label={headings[panel]} onKeyDown={trap}>
      <header><h2>{headings[panel]}</h2><button type="button" onClick={onClose} aria-label="关闭面板" title="关闭面板"><X size={24}/></button></header>
      {panel === 'menu' && <div className="immersivePanelActions"><button type="button" onClick={() => onPanel('queue')}>学习内容列表</button><button type="button" onClick={() => onAction('return')}>返回当前正式题</button><button type="button" onClick={() => onAction('repeat')}>临时重练当前句</button>{onExit && <button type="button" onClick={onExit}>返回录入 / 退出练习</button>}</div>}
      {panel === 'marks' && <><p>本地练习标记，不改变复习安排。</p>{marks.length ? <ul>{marks.map(mark => <li key={mark.id}><b lang="en">{mark.text}</b><span>{mark.zh}</span><small>{mark.kind === 'mastered' ? '练习掌握标记' : '练习生词标记'}</small></li>)}</ul> : <p>还没有练习标记。使用 Ctrl + M 或 Ctrl + N 添加。</p>}</>}
      {panel === 'queue' && <><p>选择内容进入临时练习；正式测试顺序和结果保持原位。</p><ol>{entries.map((entry, index) => <li key={entry.id}><button type="button" onClick={() => onSelect(index)}><span>{index + 1}. {entry.zh}</span><small lang="en">{entry.text}</small></button></li>)}</ol></>}
      {panel === 'recent' && (recentAttempts ?? <p>暂无手动作答记录</p>)}
      {panel === 'reading' && <ImmersivePracticeContext.Provider value={null}>{reading}</ImmersivePracticeContext.Provider>}
      {panel === 'compare' && <div className="immersiveComparison"><div><h3>当前输入</h3><p lang="en">{draft || '（未输入）'}</p></div><div><h3>参考表达</h3><p lang="en">{expected}</p></div></div>}
      {panel === 'settings' && <div className="immersiveSettings">
        <label><span>自动下一题</span><input type="checkbox" checked={preferences.autoNext} onChange={event => setAutoNext(event.target.checked)}/></label>
        <label><span>显示提示字母</span><input type="checkbox" checked={Boolean(preferences.showHints)} onChange={event => setShowHints(event.target.checked)}/></label>
        <label><span>按键音效</span><input type="checkbox" checked={audio.soundEnabled} onChange={event => audio.setSoundEnabled(event.target.checked)}/></label>
        <label><span>答对 / 答错提示音</span><input type="checkbox" checked={audio.feedbackSoundEnabled} onChange={event => audio.setFeedbackSoundEnabled(event.target.checked)}/></label>
        <label><span>音量</span><input type="range" min="0" max="1" step="0.05" value={audio.soundVolume} onChange={event => audio.setSoundVolume(Number(event.target.value))}/></label>
        <label><span>音效风格</span><select value={audio.soundStyle} onChange={event => audio.setSoundStyle(event.target.value as 'soft' | 'mechanical' | 'typewriter')}><option value="soft">轻敲</option><option value="mechanical">机械键盘</option><option value="typewriter">打字机</option></select></label>
        <label><span>完成后自动朗读</span><input type="checkbox" checked={audio.autoPronounce} onChange={event => audio.setAutoPronounce(event.target.checked)}/></label>
        <label><span>朗读语速</span><select value={audio.speechRate} onChange={event => audio.setSpeechRate(event.target.value as 'slow' | 'normal')}><option value="normal">正常</option><option value="slow">慢速</option></select></label>
        <p>提示关闭时所有模式均从空槽开始；打开后，简单显示完整提示，普通显示首字母，困难累计三次错误后提示当前字符。</p>
      </div>}
      {panel === 'more' && <div className="immersivePanelActions">{([['settings', '练习设置'], ['marks', '练习标记书'], ['recent', '最近手动作答'], ['queue', '句子列表'], ['reading', '结构品读'], ['compare', '分栏对照'], ['help', '快捷键帮助']] as const).map(([target, label]) => <button type="button" key={target} onClick={() => onPanel(target)}>{label}</button>)}{([['play', '播放发音'], ['reveal', '显示答案'], ['check', '检查当前句'], ['mastered', '标记掌握并前进'], ['new', '标记生词'], ['repeat', '重练当前句'], ['shuffle', '乱序临时练习'], ['fullscreen', '切换全屏'], ['return', '返回当前正式题']] as const).map(([action, label]) => <button type="button" key={action} onClick={() => onAction(action)}>{label}</button>)}</div>}
      {panel === 'help' && <dl className="immersiveShortcutHelp">{[["Ctrl + '", '播放发音'], ['Ctrl + M', '标记掌握并前进；未提交时进入临时练习'], ['Ctrl + N', '本地标记生词'], ['Enter', '完成后检查；显示答案后可确认不会'], ['Ctrl + ;', '临时显示答案并记录辅助'], ['← / →', '上一句临时练习 / 确认并前进'], ['Backspace', '删除当前字；当前词为空时返回上一词']] .map(([key, detail]) => <div key={key}><dt><kbd>{key}</kbd></dt><dd>{detail}</dd></div>)}</dl>}
    </aside>
  </div>
}
````

<!-- file: src/components/typing/ReviewRow.test.tsx -->
````tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { ReviewRow } from './ReviewRow'

beforeEach(() => localStorage.clear())

test('renders authored sentence groups as review cards and exposes the Chinese translation', () => {
  render(<ReviewRow expected="I study English every day." chinese="我每天学习英语。" />)

  expect(document.querySelectorAll('.immersiveReviewCard')).toHaveLength(4)
  expect(screen.getByText('主语')).toBeTruthy()
  expect(screen.getByText('谓语')).toBeTruthy()
  expect(screen.getByText('我每天学习英语。')).toBeTruthy()
  expect(screen.getByText('I')).toBeTruthy()
  expect(screen.getByText('every')).toBeTruthy()
  expect(screen.getByText('day.')).toBeTruthy()
})

test('omits missing token metadata and falls back when the multiword sentence has no card data', () => {
  render(<ReviewRow expected="an unlisted sentence." chinese="未收录句子" />)

  expect(document.querySelector('.immersiveReviewFallback')).toBeTruthy()
  expect(document.querySelector('.immersiveReviewCard')).toBeNull()
  expect(screen.getByText('an unlisted sentence.')).toBeTruthy()
  expect(screen.getByText('未收录句子')).toBeTruthy()
})

test('renders a custom single-word card from English and Chinese without inventing metadata', () => {
  render(<ReviewRow expected="unlisted-token" chinese="未收录词" />)

  expect(document.querySelector('.immersiveReviewFallback')).toBeNull()
  expect(document.querySelectorAll('.immersiveReviewCard')).toHaveLength(1)
  expect(screen.getByText('Unlisted-token')).toBeTruthy()
  expect(screen.getAllByText('未收录词')).toHaveLength(2)
  expect(document.querySelector('.immersiveReviewWord small')).toBeNull()
  expect(document.querySelector('.immersiveReviewRole')).toBeNull()
})

test('maps POS to the card tone and keeps the sentence translation in one scoped row', () => {
  render(<ReviewRow expected="quickly" chinese="快速地" sourceWordId="quickly" />)

  const card = document.querySelector('.immersiveReviewCard') as HTMLElement
  expect(card.dataset.tone).toBe('word')
  expect(card.style.getPropertyValue('--review-color')).toBe('var(--review-word)')
  expect(document.querySelector('.immersiveReviewWord')?.getAttribute('data-tone')).toBe('adverbial')
  expect(screen.getAllByText('副词')).toHaveLength(2)
  expect(document.querySelectorAll('.immersiveReviewTranslation')).toHaveLength(1)
})

test('replays the sentence through the existing callback', () => {
  const onPlay = vi.fn()
  render(<ReviewRow expected="an unlisted sentence." chinese="未收录句子" onPlay={onPlay} />)
  fireEvent.click(screen.getByRole('button', { name: '播放发音' }))
  expect(onPlay).toHaveBeenCalledTimes(1)
})
````

<!-- file: src/components/typing/ReviewRow.tsx -->
````tsx
import { Volume2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import { getReviewModel } from '../../features/typing/reviewCards'

type Props = { expected: string; chinese: string; sourceWordId?: string; onPlay?: () => void }

export function ReviewRow({ expected, chinese, sourceWordId, onPlay }: Props) {
  const model = getReviewModel(expected, chinese, sourceWordId)
  if (model.fallback) return <div className="immersiveReviewFallback"><p lang="en">{expected}</p><p>{model.translation}</p>{onPlay && <button type="button" title="播放发音" aria-label="播放发音" onClick={onPlay}><Volume2 size={17}/></button>}</div>
  let first = true
  return <div className="immersiveReview"><div className="immersiveReviewCards">{model.cards.map(card => <article key={card.key} className="immersiveReviewCard" data-tone={card.tone} style={{ '--review-color': `var(--review-${card.tone})` } as CSSProperties}>
    {(card.role ?? (card.words.length === 1 ? card.words[0]?.pos : undefined)) && <span className="immersiveReviewRole">{card.role ?? card.words[0]?.pos}</span>}
    {card.words.map((word, index) => <div className="immersiveReviewWord" data-tone={word.tone ?? card.tone} key={`${word.text}-${index}`}>
      {word.ipa && <small>{word.ipa}</small>}
      <strong lang="en">{(() => { const text = first ? `${word.text.slice(0, 1).toUpperCase()}${word.text.slice(1)}` : word.text; first = false; return text })()}</strong>
      <i aria-hidden="true" />
      {word.zh && <span>{word.zh}</span>}
      {word.pos && <em>{word.pos}</em>}
    </div>)}
  </article>)}</div><p className="immersiveReviewTranslation">{model.translation}{onPlay && <button type="button" title="播放发音" aria-label="播放发音" onClick={onPlay}><Volume2 size={17}/></button>}</p></div>
}
````

<!-- file: src/components/typing/SentenceTyper.test.tsx -->
````tsx
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { createElement, memo, type ComponentProps, type ReactElement } from 'react'
import { SentenceTyper, type ImmersiveAttemptMeta } from './SentenceTyper'
import type { ImmersivePreferences } from '../../features/typing/immersivePreferences'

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

function renderTyper(overrides: Partial<ComponentProps<typeof SentenceTyper>> = {}) {
  const props: ComponentProps<typeof SentenceTyper> = {
    value: '',
    expected: 'cat dog',
    usedAssists: [],
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    onReveal: vi.fn(),
    onAssistShown: vi.fn(),
    helpers,
    preferences: normal,
    ...overrides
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

  view.rerender(<SentenceTyper value="cat" expected="cat" itemKey="cat" usedAssists={[]} submitDisabled onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} onNavigate={onNavigate} />)
  act(() => { vi.advanceTimersByTime(500) })
  expect(view.container.querySelector('.immersiveReviewStage')).toBeNull()

  view.rerender(<SentenceTyper value="cat" expected="cat" itemKey="cat" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} onNavigate={onNavigate} />)
  act(() => { vi.advanceTimersByTime(500) })
  const stage = view.container.querySelector('.immersiveReviewStage')!
  expect(stage.getAttribute('data-paused')).toBe('false')

  view.rerender(<SentenceTyper value="cat" expected="cat" itemKey="cat" usedAssists={[]} submitDisabled onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} onNavigate={onNavigate} />)
  expect(view.container.querySelector('.immersiveReviewStage')?.getAttribute('data-paused')).toBe('true')
  const EventCtor = stage.ownerDocument.defaultView?.AnimationEvent ?? window.AnimationEvent
  act(() => { stage.dispatchEvent(new EventCtor('animationend', { bubbles: true, animationName: 'immersiveReviewDwell' })) })
  expect(onNavigate).not.toHaveBeenCalled()

  view.rerender(<SentenceTyper value="cat" expected="cat" itemKey="cat" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} onNavigate={onNavigate} />)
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

  rerender(<SentenceTyper value="" expected="cat" itemKey="new-item" usedAssists={[]} onChange={onChange} onSubmit={onSubmit} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={{ mode: 'normal', autoNext: false }}/> )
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
  fireEvent.keyDown(input, { key: 'n', ctrlKey: true })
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
    view.rerender(<SentenceTyper value="" expected="cat dog" itemKey="changed" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={{ length: true, firstLetter: true, liveColor: true }} preferences={{ mode: 'easy', autoNext: false, showHints: true }} />)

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
  view.rerender(<SentenceTyper value="cat" expected="cat" itemKey="cat" usedAssists={[]} onChange={() => undefined} onSubmit={onSubmit} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={{ mode: 'normal', autoNext: false }} onAttemptComplete={onAttemptComplete} onNavigate={onNavigate} />)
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

  view.rerender(<SentenceTyper value="" expected="cat" itemKey="second" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} onNavigate={newNavigate} helpers={helpers} preferences={normal}/> )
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

  view.rerender(<SentenceTyper value="cat" expected="cat" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} onNavigate={freshNavigate} helpers={helpers} preferences={normal}/> )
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

  view.rerender(<SentenceTyper value="ca" expected="cat dog" itemKey="first" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} />)
  expect(input.value).toBe('ca')
  expect(view.container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('ca')

  view.rerender(<SentenceTyper value="" expected="cat dog" itemKey="second" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={normal} />)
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
  view.rerender(<SentenceTyper value="" expected="dog" itemKey="second" usedAssists={[]} onChange={() => undefined} onSubmit={onSubmit} onReveal={() => undefined} onAssistShown={() => undefined} helpers={helpers} preferences={{ mode: 'normal', autoNext: false }} />)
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
  view.rerender(<SentenceTyper value="c" expected="cat" itemKey="first" disabled usedAssists={[]} onChange={onChange} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={() => undefined} onComposingChange={onComposingChange} onProgress={onProgress} helpers={helpers} preferences={{ mode: 'normal', autoNext: false }} />)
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

test('helper toggles record explicit assistance without changing the default blank hint', () => {
  const onAssistShown = vi.fn()
  const view = renderTyper({ onAssistShown, preferences: { mode: 'normal', autoNext: false, showHints: false }, helpers: { length: false, firstLetter: false, liveColor: false } })
  expect(onAssistShown.mock.calls.map(([assist]) => assist)).toEqual(['live-color'])
  expect([...view.container.querySelectorAll('.immersiveWordSlotHint')].map(node => node.textContent)).toEqual(['', ''])

  view.rerender(<SentenceTyper value="" expected="cat dog" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={onAssistShown} helpers={{ length: true, firstLetter: false, liveColor: false }} preferences={{ mode: 'normal', autoNext: false, showHints: false }} />)
  view.rerender(<SentenceTyper value="" expected="cat dog" usedAssists={[]} onChange={() => undefined} onSubmit={() => undefined} onReveal={() => undefined} onAssistShown={onAssistShown} helpers={{ length: true, firstLetter: true, liveColor: false }} preferences={{ mode: 'normal', autoNext: false, showHints: false }} />)

  expect(onAssistShown.mock.calls.map(([assist]) => assist)).toEqual(['live-color', 'length', 'first-letter'])
  expect(view.container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('c')
})
````

<!-- file: src/components/typing/SentenceTyper.tsx -->
````tsx
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type CompositionEvent, type CSSProperties, type Ref } from 'react'
import { mergeUsedAssists, type AssistKind } from '../../learning/practiceEvidence'
import { applyImmersiveText, createImmersiveTypingState, immersiveSubmittedAnswer, splitImmersiveWords, type ImmersiveTypingState } from '../../features/typing/immersiveTyping'
import { DEFAULT_IMMERSIVE_PREFERENCES, type ImmersivePreferences } from '../../features/typing/immersivePreferences'
import { getTypingKeySound } from './typingKeySound'
import type { TypingSound } from './typingSounds'
import { ReviewRow } from './ReviewRow'
import { WordSlot, type WordSlotState } from './WordSlot'
import { useTyper } from './useTyper'

export type ImmersiveAttemptMeta = { answer: string; elapsedMs: number; errors: number; typedCount: number; assists: readonly AssistKind[]; independent: boolean; revealed: boolean; currentWordIndex: number }
export type ImmersiveTyperActions = { focus: () => void; reveal: () => void; check: () => boolean; reset: () => void; status: () => 'incomplete' | 'ready' | 'submitted' | 'save-failed' }

type Props = {
  value: string; expected: string; disabled?: boolean; inputError?: string; usedAssists: readonly AssistKind[]
  onChange: (value: string) => void; onSubmit: (finalValue: string) => void | boolean; onReveal: (finalValue?: string) => void
  onAssistShown: (assist: AssistKind) => void; onSound?: (sound: TypingSound) => void
  helpers: { length: boolean; firstLetter: boolean; liveColor: boolean }; label?: string; inputId?: string; itemKey?: string
  punctuationOptional?: boolean; submitDisabled?: boolean; preferences?: ImmersivePreferences
  onAttemptComplete?: (meta: ImmersiveAttemptMeta) => void; onProgress?: (meta: Pick<ImmersiveAttemptMeta, 'elapsedMs' | 'errors' | 'typedCount' | 'currentWordIndex'>) => void
  onNavigate?: (direction: 'previous' | 'next') => void; onAutoAdvance?: () => void; onMark?: (kind: 'mastered' | 'new') => void | boolean
  onPlay?: () => void; onCompletionPlay?: () => void; actionsRef?: Ref<ImmersiveTyperActions>
  onComposingChange?: (composing: boolean) => void; reviewChinese?: string; sourceWordId?: string
  onCompleteStateChange?: (complete: boolean) => void; onAttemptReset?: () => void
}

function hydrate(expected: string, value: string, punctuationOptional: boolean) { return applyImmersiveText(createImmersiveTypingState(expected, punctuationOptional), value, punctuationOptional).state }
function nativeAnswer(state: ImmersiveTypingState, punctuationOptional: boolean) { return immersiveSubmittedAnswer(state, punctuationOptional) }
function hasEditableTarget(target: EventTarget | null) { return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"], [data-reading-edit-control]')) }

export function SentenceTyper(props: Props) {
  const { expected, value, disabled = false, inputError, usedAssists, label = '输入英文句子', inputId = 'immersive-sentence-input', itemKey = expected, punctuationOptional = false, submitDisabled = false, preferences = DEFAULT_IMMERSIVE_PREFERENCES } = props
  const latest = useRef(props); latest.current = props
  const inputRef = useRef<HTMLInputElement>(null)
  const typer = useTyper(expected, value, punctuationOptional, itemKey)
  const stateRef = useRef(typer.state); stateRef.current = typer.state
  const [errorWord, setErrorWord] = useState<number | undefined>(undefined)
  const [reviewVisible, setReviewVisible] = useState(false)
  const [showAnswer, setShowAnswer] = useState(false)
  const [status, setStatus] = useState('')
  const startedAt = useRef(performance.now())
  const completedElapsed = useRef<number | undefined>(undefined)
  const completionSent = useRef(false)
  const saveFailed = useRef(false)
  const composing = useRef(false)
  const discardComposition = useRef(false)
  const compositionTarget = useRef({ itemKey, expected })
  const commitEnterUntil = useRef(0)
  const revealTimer = useRef<number | undefined>(undefined)
  const assists = useRef<readonly AssistKind[]>(mergeUsedAssists(usedAssists))
  const nativeBuffer = useRef(nativeAnswer(stateRef.current, punctuationOptional))
  const generation = useRef(0)

  const words = useMemo(() => splitImmersiveWords(expected), [expected])
  const rowStyle = useMemo(() => ({ '--slot-units': words.reduce((sum, word) => sum + Array.from(word).filter(char => !/\p{P}/u.test(char)).length * .55 + .5, 0), '--slot-gap-total': `${Math.max(0, words.length - 1) * 12}px` } as CSSProperties), [words])
  const elapsed = () => Math.round(performance.now() - startedAt.current)
  const sync = (next: ImmersiveTypingState, notify = true) => {
    nativeBuffer.current = nativeAnswer(next, punctuationOptional)
    if (inputRef.current) inputRef.current.value = nativeBuffer.current
    if (notify) latest.current.onChange(nativeBuffer.current)
    latest.current.onProgress?.({ elapsedMs: elapsed(), errors: next.errors, typedCount: next.typedCount, currentWordIndex: next.currentWordIndex })
  }
  const cancelReveal = () => { if (revealTimer.current !== undefined) window.clearTimeout(revealTimer.current); revealTimer.current = undefined }
  const startCompletionReveal = () => {
    if (completedElapsed.current !== undefined) return
    completedElapsed.current = elapsed()
    ;(latest.current.onCompletionPlay ?? latest.current.onPlay)?.()
    // The only lifecycle delay: cards appear after 500ms and keep this input mounted.
    cancelReveal(); const scheduled = generation.current
    revealTimer.current = window.setTimeout(() => {
      revealTimer.current = undefined
      if (scheduled === generation.current && stateRef.current.completed && !latest.current.disabled && !latest.current.submitDisabled) {
        setReviewVisible(true); latest.current.onCompleteStateChange?.(true)
      }
    }, 500)
  }
  const recordAssist = (assist: AssistKind) => {
    if (assists.current.includes(assist)) return
    assists.current = mergeUsedAssists(assists.current, [assist]); latest.current.onAssistShown(assist)
  }
  const abandonComposition = (restore = true) => {
    if (!composing.current && !discardComposition.current) return
    composing.current = false
    discardComposition.current = true
    commitEnterUntil.current = performance.now() + 80
    latest.current.onComposingChange?.(false)
    if (restore && inputRef.current) inputRef.current.value = nativeBuffer.current
  }
  const reset = () => {
    cancelReveal(); generation.current += 1; completionSent.current = false; saveFailed.current = false; completedElapsed.current = undefined; startedAt.current = performance.now()
    abandonComposition()
    // A retry is a new local-practice cycle, allocated before publishing zero progress.
    latest.current.onAttemptReset?.()
    const next = typer.reset(); stateRef.current = next; sync(next); setReviewVisible(false); setShowAnswer(false); setStatus(''); setErrorWord(undefined); latest.current.onCompleteStateChange?.(false)
  }
  const submit = () => {
    const current = latest.current
    if (completionSent.current || current.disabled || current.submitDisabled || composing.current || (!stateRef.current.completed && !showAnswer)) return false
    completionSent.current = true
    const answer = immersiveSubmittedAnswer(stateRef.current, current.punctuationOptional).trim()
    current.onAttemptComplete?.({ answer, elapsedMs: completedElapsed.current ?? elapsed(), errors: stateRef.current.errors, typedCount: stateRef.current.typedCount, assists: assists.current, independent: false, revealed: showAnswer, currentWordIndex: stateRef.current.currentWordIndex })
    if (current.onSubmit(answer) === false) { completionSent.current = false; saveFailed.current = true; setStatus('本次作答尚未保存，请检查存储后再按 Enter 重试。'); return false }
    saveFailed.current = false; setStatus(''); return true
  }
  const check = () => {
    if (disabled || submitDisabled || composing.current) return false
    consumeNative(inputRef.current?.value ?? nativeBuffer.current)
    if (stateRef.current.completed || showAnswer) return submit()
    setStatus('请先完成当前句；不会时可显示答案，再按 Enter 确认。'); return false
  }
  const reveal = () => { if (!disabled && !submitDisabled && !composing.current) { recordAssist('answer'); setShowAnswer(true) } }

  const accept = (text: string) => {
    if (disabled || submitDisabled || composing.current || reviewVisible) return
    const result = typer.input(text)
    stateRef.current = result.state
    if (result.mismatch) setErrorWord(result.rejected?.wordIndex)
    else setErrorWord(undefined)
    sync(result.state)
    if (result.state.errors >= 3 && preferences.showHints && preferences.mode === 'hard') recordAssist('first-letter')
    if (result.completedNow) startCompletionReveal()
  }
  const backspace = () => { if (disabled || submitDisabled || composing.current) return; cancelReveal(); setReviewVisible(false); latest.current.onCompleteStateChange?.(false); const next = typer.backspace(); stateRef.current = next; if (!next.completed) completedElapsed.current = undefined; setErrorWord(undefined); sync(next) }
  const consumeNative = (proposed: string) => {
    if (latest.current.disabled || latest.current.submitDisabled || composing.current) return
    if (proposed === nativeBuffer.current) return
    const old = stateRef.current
    if (proposed.startsWith(nativeBuffer.current)) { accept(proposed.slice(nativeBuffer.current.length)); return }
    const rebuilt = applyImmersiveText(createImmersiveTypingState(expected, punctuationOptional), proposed, punctuationOptional)
    const oldAccepted = old.accepted.reduce((count, word) => count + Array.from(word).length, 0)
    const rebuiltAccepted = rebuilt.state.accepted.reduce((count, word) => count + Array.from(word).length, 0)
    const next = { ...rebuilt.state, errors: old.errors + rebuilt.state.errors }
    stateRef.current = typer.replace(next, Math.max(0, rebuiltAccepted - oldAccepted)); sync(stateRef.current)
    if (rebuilt.mismatch) setErrorWord(rebuilt.rejected?.wordIndex)
    else setErrorWord(undefined)
    if (!stateRef.current.completed) { cancelReveal(); setReviewVisible(false); latest.current.onCompleteStateChange?.(false); completedElapsed.current = undefined }
    else if (!old.completed) startCompletionReveal()
  }
  const completeAnimation = (event: React.AnimationEvent<HTMLDivElement>) => {
    if (event.animationName !== 'immersiveReviewDwell' || event.target !== event.currentTarget || !preferences.autoNext || disabled || submitDisabled || !stateRef.current.completed || completionSent.current) return
    if (submit()) { if (latest.current.onAutoAdvance) latest.current.onAutoAdvance(); else latest.current.onNavigate?.('next') }
  }

  useImperativeHandle(props.actionsRef, () => ({ focus: () => inputRef.current?.focus({ preventScroll: true }), reveal, check, reset, status: () => saveFailed.current ? 'save-failed' : completionSent.current ? 'submitted' : stateRef.current.completed || showAnswer ? 'ready' : 'incomplete' }))
  useEffect(() => () => { abandonComposition(false); cancelReveal() }, [])
  useEffect(() => {
    const prior = compositionTarget.current
    compositionTarget.current = { itemKey, expected }
    if (prior.itemKey !== itemKey || prior.expected !== expected) abandonComposition()
    cancelReveal(); generation.current += 1; const next = typer.reset(value); stateRef.current = next; nativeBuffer.current = nativeAnswer(next, punctuationOptional); startedAt.current = performance.now(); completionSent.current = false; saveFailed.current = false; completedElapsed.current = undefined; assists.current = mergeUsedAssists(latest.current.usedAssists); setShowAnswer(assists.current.includes('answer')); setReviewVisible(false); setStatus(''); setErrorWord(undefined); latest.current.onCompleteStateChange?.(false); if (!disabled && !submitDisabled) inputRef.current?.focus({ preventScroll: true })
    // Reset only on target/replay, never while typing.
  }, [expected, itemKey, punctuationOptional])
  useEffect(() => { assists.current = mergeUsedAssists(assists.current, usedAssists); if (assists.current.includes('answer')) setShowAnswer(true) }, [usedAssists])
  useEffect(() => {
    if (composing.current || value === nativeBuffer.current || disabled || submitDisabled) return
    const rebuilt = hydrate(expected, value, punctuationOptional)
    stateRef.current = typer.replace({ ...rebuilt, errors: stateRef.current.errors, typedCount: stateRef.current.typedCount })
    sync(stateRef.current, false)
  }, [value])
  useEffect(() => {
    if (disabled || submitDisabled) return
    // Actual live correctness colouring is always visible in immersive input.
    recordAssist('live-color')
    if (latest.current.helpers.length) recordAssist('length')
    if (latest.current.helpers.firstLetter || (preferences.showHints && (preferences.mode === 'easy' || preferences.mode === 'normal'))) recordAssist('first-letter')
    if (preferences.showHints && preferences.mode === 'easy') recordAssist('length')
  }, [itemKey, expected, disabled, submitDisabled, preferences.mode, preferences.showHints, props.helpers.length, props.helpers.firstLetter, props.helpers.liveColor])
  useEffect(() => {
    if (!disabled && !submitDisabled) {
      inputRef.current?.focus({ preventScroll: true })
      if (stateRef.current.completed && !reviewVisible && revealTimer.current === undefined) { const scheduled = generation.current; revealTimer.current = window.setTimeout(() => { revealTimer.current = undefined; if (scheduled === generation.current && stateRef.current.completed && !latest.current.disabled && !latest.current.submitDisabled) { setReviewVisible(true); latest.current.onCompleteStateChange?.(true) } }, 500) }
    } else { abandonComposition(); cancelReveal(); generation.current += 1 }
  }, [disabled, submitDisabled, reviewVisible])

  const keyboardHandler = useRef<(event: globalThis.KeyboardEvent) => void>(() => undefined)
  keyboardHandler.current = (event: globalThis.KeyboardEvent) => {
      const current = latest.current
      if (event.defaultPrevented || current.disabled || current.submitDisabled || composing.current || event.isComposing || event.keyCode === 229 || hasEditableTarget(event.target) && event.target !== inputRef.current) return
      if (event.key === 'Enter' && performance.now() < commitEnterUntil.current) { event.preventDefault(); return }
      const key = event.key.toLowerCase(); const shortcut = event.ctrlKey || event.metaKey
      const handlers: Record<string, () => void> = {
        "ctrl+'": () => current.onPlay?.(), 'ctrl+m': () => { if (current.onMark?.('mastered') !== true) current.onNavigate?.('next') }, 'ctrl+n': () => current.onMark?.('new'), 'ctrl+;': reviewVisible ? reset : reveal, enter: () => { if (reviewVisible) { if (submit()) { if (current.onAutoAdvance) current.onAutoAdvance(); else current.onNavigate?.('next') } } else check() }, arrowleft: () => current.onNavigate?.('previous'), arrowright: () => current.onNavigate?.('next')
      }
      const name = shortcut ? `ctrl+${key}` : key
      if (handlers[name]) { event.preventDefault(); if (!event.repeat) handlers[name](); return }
      if (event.key === 'Backspace') { event.preventDefault(); backspace(); return }
      if (shortcut || event.altKey || reviewVisible || Array.from(event.key).length !== 1) return
      event.preventDefault(); const sound = getTypingKeySound({ key: event.key, repeat: event.repeat, ctrlKey: false, metaKey: false, altKey: false, isComposing: false, compositionActive: false }); if (sound) current.onSound?.(sound); accept(event.key)
    }
  // One mount only. The stable document callback reads this up-to-date ref.
  useEffect(() => { const onKeyDown = (event: globalThis.KeyboardEvent) => keyboardHandler.current(event); document.addEventListener('keydown', onKeyDown, true); return () => document.removeEventListener('keydown', onKeyDown, true) }, [])

  const hintFor = (index: number) => {
    const word = words[index] ?? ''
    if (showAnswer) return word
    if (preferences.showHints && preferences.mode === 'easy') return word
    if ((preferences.showHints && preferences.mode === 'normal') || latest.current.helpers.firstLetter) return index === stateRef.current.currentWordIndex && !stateRef.current.accepted[index] ? word.slice(0, 1) : ''
    if (preferences.showHints && preferences.mode === 'hard' && stateRef.current.errors >= 3 && index === stateRef.current.currentWordIndex) return word.slice(0, 1)
    return ''
  }
  const completed = typer.state.completed
  return <div className={`immersiveSentenceTyper${completed ? ' is-complete' : ''}${reviewVisible ? ' is-review-visible' : ''}`} onMouseDown={event => { if (!(event.target as HTMLElement).closest('button')) inputRef.current?.focus({ preventScroll: true }) }}>
    {reviewVisible ? <div className="immersiveReviewStage" data-paused={submitDisabled || disabled} onAnimationEnd={completeAnimation}><ReviewRow expected={expected} chinese={props.reviewChinese ?? ''} sourceWordId={props.sourceWordId} onPlay={props.onPlay}/></div> : <div className="immersiveSentenceWords" style={rowStyle} aria-hidden="true">{words.map((word, index) => {
      const slotState: WordSlotState = index < typer.state.currentWordIndex || completed ? 'done' : index === typer.state.currentWordIndex ? (errorWord === index ? 'error' : 'active') : 'todo'
      // Remount only the error slot on a repeated wrong key so CSS can replay its animations.
      const slotKey = errorWord === index ? `${index}-${word}-${typer.state.errors}` : `${index}-${word}`
      return <span key={slotKey} onAnimationEnd={event => { if (event.animationName === 'immersiveErrorLine') setErrorWord(previous => previous === index ? undefined : previous) }}><WordSlot target={word} typed={typer.state.accepted[index] ?? ''} state={slotState} hint={hintFor(index)} /></span>
    })}</div>}
    <label className="srOnly" htmlFor={inputId}>{label}</label><input ref={inputRef} id={inputId} className="immersiveSentenceNative" defaultValue={nativeBuffer.current} disabled={disabled} aria-invalid={Boolean(inputError)} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"
      onChange={event => { if (!composing.current && !discardComposition.current) consumeNative(event.currentTarget.value) }}
      onPaste={event => { event.preventDefault(); if (disabled || submitDisabled || composing.current) return; const pasted = event.clipboardData.getData('text'); const input = event.currentTarget; const start = input.selectionStart ?? input.value.length; const end = input.selectionEnd ?? start; const proposed = `${input.value.slice(0, start)}${pasted}${input.value.slice(end)}`; input.value = proposed; consumeNative(proposed) }}
      onCompositionStart={() => { discardComposition.current = false; compositionTarget.current = { itemKey: latest.current.itemKey ?? latest.current.expected, expected: latest.current.expected }; composing.current = true; latest.current.onComposingChange?.(true) }}
      onCompositionEnd={(event: CompositionEvent<HTMLInputElement>) => {
        const target = compositionTarget.current
        const current = latest.current
        const stale = discardComposition.current || target.itemKey !== (current.itemKey ?? current.expected) || target.expected !== current.expected || current.disabled || current.submitDisabled
        composing.current = false; current.onComposingChange?.(false); commitEnterUntil.current = performance.now() + 80
        if (stale) { event.currentTarget.value = nativeBuffer.current; return }
        consumeNative(event.currentTarget.value)
      }} />
    {inputError && <p className="immersiveSentenceError" role="alert">{inputError}</p>}{status && <p className="immersiveSentenceStatus" role="status">{status}</p>}
    <div className="immersiveSentenceTools srOnly"><button type="button" onClick={reveal}>显示答案</button><button type="button" onClick={check}>检查</button></div>
  </div>
}
````

<!-- file: src/components/typing/TypingSurface.tsx -->
````tsx
import { useRef } from 'react'
import { WordTypingInput } from './WordTypingInput'
import { prepareTypingSounds, type TypingSound } from './typingSounds'
import { ImmersivePracticeLayout } from './ImmersivePracticeLayout'
import type { ImmersiveAttemptMeta } from './SentenceTyper'
import type { AudioPreferences } from './ImmersivePracticePanels'
import type { PracticeEntry } from './useImmersivePractice'
import type { ReactNode } from 'react'

type TypingSurfaceProps = {
  value: string; expected: string; disabled?: boolean; label: string; placeholder?: string; mode?: 'word' | 'sentence'; sentenceInputMode?: 'full' | 'guided'
  onChange: (value: string) => void; onSubmit: (finalValue: string) => void | boolean; onSound?: (sound: TypingSound) => void
  helpers?: { length: boolean; firstLetter: boolean; liveColor: boolean }; onReveal?: (value: string) => void | boolean; targetLabel?: string; inputError?: string
  immersive?: boolean; immersiveTitle?: string; immersiveChinese?: string; immersiveProgress?: { completed: number; total: number }; onAttemptComplete?: (meta: ImmersiveAttemptMeta) => void
  onNavigate?: (direction: 'previous' | 'next') => void; onPlay?: () => void; itemKey?: string; reading?: ReactNode; entries?: readonly PracticeEntry[]; audioPreferences?: AudioPreferences; onExit?: () => void
  onAutoAdvance?: () => void; localPractice?: boolean; sourceWordId?: string
}
export function TypingSurface({ value, expected, disabled = false, label, placeholder, mode = 'word', onChange, onSubmit, onSound, helpers = { length: false, firstLetter: false, liveColor: false }, onReveal, targetLabel, inputError, immersive = false, immersiveTitle = '拼写练习', immersiveChinese = label, immersiveProgress, onAttemptComplete, onNavigate, onAutoAdvance, localPractice = false, onPlay, itemKey = `${mode}:${expected}`, reading, entries, audioPreferences, onExit, sourceWordId }: TypingSurfaceProps) {
  const metaRef = useRef<ImmersiveAttemptMeta | undefined>(undefined)
  const submit = (finalValue: string) => {
    if (disabled || (!finalValue.trim() && !metaRef.current?.revealed)) return false
    prepareTypingSounds()
    if (immersive && metaRef.current?.revealed && onReveal) return onReveal(finalValue)
    if (!immersive) onChange(finalValue)
    return onSubmit(finalValue)
  }
  const input = <WordTypingInput value={value} expected={expected} disabled={disabled} label={label} placeholder={placeholder}
    inputError={inputError} targetLabel={targetLabel ?? (mode === 'sentence' ? '请拼写整句' : '请拼写单词')} inputId="typing-surface-input" itemKey={itemKey} usedAssists={[]}
    helpers={helpers} onChange={onChange} onSubmit={submit} punctuationOptional={immersive && mode === 'sentence'}
    onReveal={value => onReveal?.(value ?? '')} onAssistShown={() => undefined} onSound={onSound} showReveal={Boolean(onReveal)} showHelperStatus={false}
    immersive={immersive} localPractice={localPractice} reviewChinese={immersiveChinese} sourceWordId={sourceWordId} onAttemptComplete={meta => { metaRef.current = meta; onAttemptComplete?.(meta) }} onNavigate={onNavigate} onAutoAdvance={onAutoAdvance} onPlay={onPlay}/>
  if (!immersive) return input
  return <ImmersivePracticeLayout id={itemKey} title={immersiveTitle} chinese={immersiveChinese} expected={expected} type={mode === 'sentence' ? 'sentence' : 'word'} completed={immersiveProgress?.completed} total={immersiveProgress?.total} onNavigate={onNavigate} onPlay={onPlay} reading={reading} entries={entries} audioPreferences={audioPreferences} onExit={onExit}>{input}</ImmersivePracticeLayout>
}
````

<!-- file: src/components/typing/useTyper.test.tsx -->
````tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { useTyper } from './useTyper'

function Harness() {
  const typer = useTyper('cat dog')
  return <>
    <output aria-label="word-index">{typer.state.currentWordIndex}</output>
    <output aria-label="typed">{typer.state.accepted.join('|')}</output>
    <output aria-label="errors">{typer.state.errors}</output>
    <button type="button" onClick={() => typer.input('cat')}>type-first</button>
    <button type="button" onClick={() => typer.input('cat dog')}>type-batched</button>
    <button type="button" onClick={() => typer.input('x')}>wrong</button>
    <button type="button" onClick={() => typer.input(' dog')}>type-second</button>
    <button type="button" onClick={() => typer.backspace()}>backspace</button>
  </>
}

test('keeps the reducer source minimal while deriving legacy progress for callers', () => {
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: 'type-first' }))
  expect(screen.getByLabelText('word-index').textContent).toBe('1')
  expect(screen.getByLabelText('typed').textContent).toBe('cat|')
  expect(screen.getByLabelText('errors').textContent).toBe('0')
})

test('rejects wrong input and applies same-press previous-word backspace', () => {
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: 'wrong' }))
  expect(screen.getByLabelText('errors').textContent).toBe('1')
  expect(screen.getByLabelText('typed').textContent).toBe('|')

  fireEvent.click(screen.getByRole('button', { name: 'type-first' }))
  fireEvent.click(screen.getByRole('button', { name: 'type-second' }))
  fireEvent.click(screen.getByRole('button', { name: 'backspace' }))
  expect(screen.getByLabelText('word-index').textContent).toBe('1')
  expect(screen.getByLabelText('typed').textContent).toBe('cat|do')
})

test('accepts a batched multi-key input atomically across word boundaries', () => {
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: 'type-batched' }))

  expect(screen.getByLabelText('word-index').textContent).toBe('2')
  expect(screen.getByLabelText('typed').textContent).toBe('cat|dog')
  expect(screen.getByLabelText('errors').textContent).toBe('0')
})
````

<!-- file: src/components/typing/useTyper.ts -->
````ts
import { useEffect, useReducer, useRef } from 'react'
import { applyImmersiveText, backspaceImmersiveText, createImmersiveTypingState, splitImmersiveWords, type ImmersiveInputResult, type ImmersiveTypingState } from '../../features/typing/immersiveTyping'

/** The only authoritative input state. The expanded shape below is a read-only adapter for old graders. */
type MinimalState = { wi: number; typed: readonly string[]; errors: number }
const compact = (state: ImmersiveTypingState): MinimalState => ({ wi: state.currentWordIndex, typed: state.accepted, errors: state.errors })
function view(state: MinimalState, expected: string, punctuationOptional: boolean, acceptedCount: number): ImmersiveTypingState {
  const seed = createImmersiveTypingState(expected, punctuationOptional)
  const words = splitImmersiveWords(expected)
  const current = Math.min(state.wi, words.length)
  return { ...seed, accepted: state.typed, currentWordIndex: current, currentCharIndex: Array.from(state.typed[current] ?? '').length, errors: state.errors, typedCount: acceptedCount, completed: current >= words.length }
}

export function useTyper(expected: string, initialValue = '', punctuationOptional = false, itemKey = expected) {
  const makeInitial = () => compact(applyImmersiveText(createImmersiveTypingState(expected, punctuationOptional), initialValue, punctuationOptional).state)
  const [renderState, dispatch] = useReducer((_state: MinimalState, next: MinimalState) => next, undefined, makeInitial)
  const current = useRef(renderState)
  const acceptedCount = useRef(renderState.typed.reduce((sum, text) => sum + Array.from(text).length, 0))
  const commit = (next: MinimalState) => { current.current = next; dispatch(next) }
  const currentView = () => view(current.current, expected, punctuationOptional, acceptedCount.current)
  const reset = (nextValue = '') => {
    const next = compact(applyImmersiveText(createImmersiveTypingState(expected, punctuationOptional), nextValue, punctuationOptional).state)
    acceptedCount.current = next.typed.reduce((sum, text) => sum + Array.from(text).length, 0); commit(next); return view(next, expected, punctuationOptional, acceptedCount.current)
  }
  useEffect(() => { reset(initialValue) /* replay/target only */
  }, [expected, itemKey, punctuationOptional])
  const input = (text: string): ImmersiveInputResult => {
    const before = currentView(); const result = applyImmersiveText(before, text, punctuationOptional)
    acceptedCount.current += Math.max(0, result.state.typedCount - before.typedCount)
    commit(compact(result.state)); return { ...result, state: view(compact(result.state), expected, punctuationOptional, acceptedCount.current) }
  }
  const backspace = () => { const next = backspaceImmersiveText(currentView(), punctuationOptional); commit(compact(next)); return view(compact(next), expected, punctuationOptional, acceptedCount.current) }
  /** Native replacement never subtracts accepted keystrokes; it only adds newly accepted characters. */
  const replace = (next: ImmersiveTypingState, acceptedDelta = 0) => { acceptedCount.current += Math.max(0, acceptedDelta); commit(compact(next)); return view(compact(next), expected, punctuationOptional, acceptedCount.current) }
  return { state: view(renderState, expected, punctuationOptional, acceptedCount.current), input, backspace, replace, reset, acceptedCount }
}
````

<!-- file: src/components/typing/WordSlot.test.tsx -->
````tsx
import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import { WordSlot } from './WordSlot'

test('renders blank todo slots with target-length CSS metadata and no hint glyph', () => {
  const { container } = render(<WordSlot target="minute" typed="" state="todo" hint="" />)
  const slot = container.querySelector('.immersiveWordSlot') as HTMLElement

  expect(slot.dataset.state).toBe('todo')
  expect(slot.style.getPropertyValue('--n')).toBe('6')
  expect(container.querySelector('.immersiveWordSlotTyped')).toBeNull()
  expect(container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('')
})

test('shows the typed prefix and keeps the active state separate from done state', () => {
  const { container, rerender } = render(<WordSlot target="give" typed="gi" state="active" hint="" />)
  const slot = container.querySelector('.immersiveWordSlot') as HTMLElement
  expect(slot.dataset.state).toBe('active')
  expect(container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('gi')

  rerender(<WordSlot target="give" typed="give" state="done" hint="" />)
  expect(container.querySelector<HTMLElement>('.immersiveWordSlot')?.dataset.state).toBe('done')
  expect(container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('give')
})

test('renders an explicit hint only when supplied by the active preference mode', () => {
  const { container } = render(<WordSlot target="give" typed="" state="active" hint="g" />)
  expect(container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('g')
})

````

<!-- file: src/components/typing/WordSlot.tsx -->
````tsx
import { memo, type CSSProperties } from 'react'

export type WordSlotState = 'todo' | 'active' | 'done' | 'error'
type Props = { target: string; typed: string; state: WordSlotState; hint?: string }

/** A visual slot only. Keyboard input is owned by SentenceTyper's document listener. */
export const WordSlot = memo(function WordSlot({ target, typed, state, hint = '' }: Props) {
  const visible = typed || hint
  return <span className="immersiveWordSlot" data-state={state} style={{ '--n': Math.max(1, Array.from(target).filter(char => !/\p{P}/u.test(char)).length) } as CSSProperties}>
    <span className={typed ? 'immersiveWordSlotTyped' : 'immersiveWordSlotHint'}>{visible}</span>
    <span className="immersiveWordSlotUnderline" aria-hidden="true" />
  </span>
})
````

<!-- file: src/components/typing/WordSpellingFollowup.test.tsx -->
````tsx
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { WordSpellingFollowup } from './WordSpellingFollowup'
import { ImmersivePracticeLayout } from './ImmersivePracticeLayout'
import { speakWithRequest } from '../../lib/speech'
import type { Word } from '../../features/words/types'

vi.mock('../../lib/speech', () => ({
  setSpeechRate: vi.fn(),
  speakWithRequest: vi.fn(() => ({ token: 1, started: true })),
}))

const word: Word = {
  id: 'ability', en: 'ability', zh: '能力', example: 'Practice improves your ability to speak.', exampleZh: '练习提高你的口语能力。', level: 'A2', category: '学习',
  collocations: ['improve your ability']
}

test('wrong then right spelling advances through preview, example, and reading exactly once', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  render(<WordSpellingFollowup word={word} onContinue={onContinue}/>)

  const start = await waitFor(() => screen.getByRole('button', { name: '开始拼写' }))
  expect(document.activeElement).toBe(start)
  await user.click(start)

  const collocationInput = await waitFor(() => screen.getByRole('textbox', { name: '输入搭配拼写' }))
  expect(document.activeElement).toBe(collocationInput)
  await user.type(collocationInput, 'wrong')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status').textContent).toContain('请先完成当前句')
  expect(onContinue).not.toHaveBeenCalled()

  await user.clear(collocationInput)
  await user.type(collocationInput, 'improve your ability')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('region', { name: '例句拼写' })).toBeTruthy()
  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))

  const exampleInput = await waitFor(() => screen.getByRole('textbox', { name: '输入例句拼写' }))
  expect(document.activeElement).toBe(exampleInput)
  await user.type(exampleInput, word.example)
  await user.keyboard('{Enter}')
  expect(screen.getByRole('region', { name: '品读' })).toBeTruthy()
  const continueButton = await waitFor(() => screen.getByRole('button', { name: /下一题.*Enter/ }))
  expect(document.activeElement).toBe(continueButton)
  await user.keyboard('{Enter}')
  expect(onContinue).toHaveBeenCalledTimes(1)
})

test('skip goes directly to reading and missing material starts at reading', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  const view = render(<WordSpellingFollowup word={word} onContinue={onContinue}/>)
  await user.click(await waitFor(() => screen.getByRole('button', { name: '跳过到品读' })))
  expect(screen.getByRole('region', { name: '品读' })).toBeTruthy()
  await user.click(await waitFor(() => screen.getByRole('button', { name: /下一题.*Enter/ })))
  expect(onContinue).toHaveBeenCalledTimes(1)

  view.unmount()
  const emptyWord = { ...word, collocations: undefined, example: '', exampleZh: '' }
  render(<WordSpellingFollowup word={emptyWord} onContinue={onContinue}/>)
  const continueButton = await waitFor(() => screen.getByRole('button', { name: /下一题.*Enter/ }))
  expect(document.activeElement).toBe(continueButton)
  await user.keyboard('{Enter}')
  expect(onContinue).toHaveBeenCalledTimes(2)
})

test('IME Enter does not submit a spelling step until composition ends', async () => {
  const user = userEvent.setup()
  render(<WordSpellingFollowup word={word} onContinue={() => undefined}/>)
  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const input = await waitFor(() => screen.getByRole('textbox', { name: '输入搭配拼写' }))
  await user.type(input, 'improve your ability')
  fireEvent.compositionStart(input)
  fireEvent.keyDown(input, { key: 'Enter', nativeEvent: { isComposing: true } })
  expect(screen.getByRole('region', { name: '搭配拼写' })).toBeTruthy()
  fireEvent.compositionEnd(input)
  await new Promise(resolve => setTimeout(resolve, 100))
  await user.keyboard('{Enter}')
  expect(screen.getByRole('region', { name: '例句拼写' })).toBeTruthy()
})

test('Reveal on a collocation exposes that step target before moving to reading', async () => {
  const user = userEvent.setup()
  render(<WordSpellingFollowup word={word} onContinue={() => undefined}/>)
  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const input = await waitFor(() => screen.getByRole('textbox', { name: '输入搭配拼写' }))

  fireEvent.keyDown(input, { key: ';', ctrlKey: true })
  await user.keyboard('{Enter}')

  await waitFor(() => expect(screen.getByRole('region', { name: '品读' })).toBeTruthy())
  expect(screen.getByText('improve your ability')).toBeTruthy()
})

test('nested follow-up owns the sentence prompt and completion voice without changing formal progress', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  const onFormalPlay = vi.fn()
  vi.mocked(speakWithRequest).mockClear()
  render(<ImmersivePracticeLayout id="ability" title="正式练习" chinese="能力" expected="ability" completed={2} total={4} onPlay={onFormalPlay}>
    <WordSpellingFollowup word={word} onContinue={onContinue}/>
  </ImmersivePracticeLayout>)

  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const collocationInput = await waitFor(() => screen.getByRole('textbox', { name: '输入搭配拼写' }))
  for (const key of 'improve your ability') fireEvent.keyDown(collocationInput, { key })
  await user.keyboard('{Enter}')

  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const main = screen.getByRole('main')
  expect(main.querySelector('.immersiveChinese')?.textContent).toBe(word.exampleZh)
  const exampleInput = await waitFor(() => screen.getByRole('textbox', { name: '输入例句拼写' }))
  vi.mocked(speakWithRequest).mockClear()
  for (const key of word.example) fireEvent.keyDown(exampleInput, { key })

  expect(vi.mocked(speakWithRequest)).toHaveBeenCalledWith(word.example)
  expect(onFormalPlay).not.toHaveBeenCalled()
  expect(onContinue).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')

  await waitFor(() => expect(screen.getByRole('region', { name: '品读' })).toBeTruthy())
  expect(main.querySelector('.immersiveChinese')?.textContent).toBe('能力')
})
````

<!-- file: src/components/typing/WordTypingInput.test.tsx -->
````tsx
import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { ComponentProps } from 'react'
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

test('immersive adapter can toggle false to true to false without a hooks-order failure', () => {
  const view = renderInput({ expected: 'cat', onSubmit: vi.fn() })

  expect(() => {
    view.rerender(<WordTypingInput {...view.props} immersive immersivePreferences={{ mode: 'normal', autoNext: false }} />)
    view.rerender(<WordTypingInput {...view.props} immersive={false} />)
  }).not.toThrow()
  expect(view.container.querySelector('.wordCellCard')).not.toBeNull()
})
````

<!-- file: src/components/typing/WordTypingInput.tsx -->
````tsx
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { AssistKind } from '../../learning/practiceEvidence'
import { Button } from '../ui/button'
import { getLiveCharacterStates, MAX_LIVE_CHARACTER_INPUT, type LiveCharacterState } from '../../features/typing/characterDiff'
import { getTypingKeySound } from './typingKeySound'
import type { TypingSound } from './typingSounds'
import { SentenceTyper, type ImmersiveAttemptMeta, type ImmersiveTyperActions } from './SentenceTyper'
import { useImmersivePracticeController } from './ImmersivePracticeContext'
import type { Ref } from 'react'
import type { ImmersivePreferences } from '../../features/typing/immersivePreferences'

export type WordTypingInputProps = {
  value: string
  expected: string
  disabled?: boolean
  inputError?: string
  usedAssists: readonly AssistKind[]
  onChange: (value: string) => void
  onSubmit: (finalValue: string) => void | boolean
  onReveal: (finalValue?: string) => void
  onAssistShown: (assist: AssistKind) => void
  onSound?: (sound: TypingSound) => void
  helpers: { length: boolean; firstLetter: boolean; liveColor: boolean }
  label?: string
  placeholder?: string
  inputId?: string
  itemKey?: string
  showReveal?: boolean
  showHelperStatus?: boolean
  punctuationOptional?: boolean
  submitDisabled?: boolean
  targetLabel?: string
  onComposingChange?: (composing: boolean) => void
  /** Opt-in adapter for the Phase 2 immersive sentence host. */
  immersive?: boolean
  immersivePreferences?: ImmersivePreferences
  onAttemptComplete?: (meta: ImmersiveAttemptMeta) => void
  onProgress?: (meta: Pick<ImmersiveAttemptMeta, 'elapsedMs' | 'errors' | 'typedCount' | 'currentWordIndex'>) => void
  onNavigate?: (direction: 'previous' | 'next') => void
  onAutoAdvance?: () => void
  /** Local retries may submit their own flow without changing a formal host's saved outcome. */
  localPractice?: boolean
  onMark?: (kind: 'mastered' | 'new') => void | boolean
  onPlay?: () => void
  onCompletionPlay?: () => void
  actionsRef?: Ref<ImmersiveTyperActions>
  reviewChinese?: string
  sourceWordId?: string
}
type Glyph = { char: string; offset: number; end: number; index: number }
type Group = { glyphs: Glyph[]; start: number; end: number }
function groupsOf(value: string): Group[] {
  const groups: Group[] = []
  let glyphIndex = 0
  let offset = 0
  let group: Group | undefined
  for (const char of value) {
    if (/\s/u.test(char)) group = undefined
    else {
      if (!group) { group = { glyphs: [], start: offset, end: offset }; groups.push(group) }
      group.glyphs.push({ char, offset, end: offset + char.length, index: glyphIndex })
      group.end = offset + char.length
    }
    offset += char.length
    glyphIndex += 1
  }
  return groups
}

function liveGlyphs(value: string) {
  const glyphs: string[] = []
  let length = 0
  for (const char of value) {
    if (length + char.length > MAX_LIVE_CHARACTER_INPUT) break
    glyphs.push(char)
    length += char.length
  }
  return glyphs
}

function punctuationTolerantStates(expected: string, input: string, enabled: boolean): LiveCharacterState[] {
  const punctuation = /\p{P}/u
  const rawGlyphs = liveGlyphs(input)
  const cleanExpected = liveGlyphs(expected).filter(char => !punctuation.test(char)).join('')
  const cleanInput = rawGlyphs.filter(char => !punctuation.test(char)).join('')
  const cleanStates = getLiveCharacterStates(cleanExpected, cleanInput, enabled)
  let cleanIndex = 0
  return rawGlyphs.map(raw => {
    if (punctuation.test(raw)) return { raw, state: enabled ? 'ignored' : 'normal' }
    const state = cleanStates[cleanIndex++]
    return state ? { ...state, raw } : { raw, state: enabled ? 'ignored' : 'normal' }
  })
}

export function WordTypingInput(props: WordTypingInputProps) {
  const owner = useImmersivePracticeController()
  const ownerReview = owner?.reviewEntry?.text === props.expected ? owner.reviewEntry : undefined
  const reviewChinese = props.reviewChinese ?? ownerReview?.zh
  const reviewSourceWordId = props.sourceWordId ?? ownerReview?.sourceWordId
  useEffect(() => { if (props.immersive) owner?.onInputReady(props.localPractice) }, [props.immersive, props.itemKey, props.expected, props.localPractice])
  useEffect(() => {
    if (!props.immersive || !owner?.registerActiveInput) return
    return owner.registerActiveInput({ text: props.expected, zh: reviewChinese, sourceWordId: reviewSourceWordId })
  }, [owner?.registerActiveInput, props.immersive, props.expected, reviewChinese, reviewSourceWordId])
  if (props.immersive) return <SentenceTyper {...props} label={props.label ?? '输入英文单词'} inputId={props.inputId ?? 'word-typing-input'} preferences={props.immersivePreferences ?? owner?.preferences}
    submitDisabled={props.submitDisabled || owner?.paused} actionsRef={props.actionsRef ?? owner?.actionsRef}
    onChange={value => { props.onChange(value); owner?.onDraft(value) }}
    onProgress={progress => { props.onProgress?.(progress); owner?.onProgress(progress) }}
    onAttemptComplete={meta => { props.onAttemptComplete?.(meta); owner?.onAttemptComplete(meta, props.localPractice) }}
    onSubmit={value => { const saved = props.onSubmit(value); if (saved !== false) owner?.onCommitted(props.localPractice); return saved }}
    onNavigate={owner?.onNavigate ?? props.onNavigate} onAutoAdvance={props.onAutoAdvance ?? (props.localPractice ? () => undefined : owner?.onAutoAdvance)} onMark={props.onMark ?? owner?.onMark} onPlay={props.onPlay ?? owner?.onPlay} onCompletionPlay={props.onCompletionPlay ?? owner?.onCompletionPlay}
    reviewChinese={reviewChinese} sourceWordId={reviewSourceWordId} onComposingChange={composing => { props.onComposingChange?.(composing); owner?.onComposingChange(composing) }} onCompleteStateChange={owner?.onCompleteStateChange}
    onAttemptReset={() => owner?.onInputReady(props.localPractice)}/>
  return <LegacyWordTypingInput {...props}/>
}

function LegacyWordTypingInput({
  value, expected, disabled = false, inputError, usedAssists, onChange, onSubmit, onReveal,
  onAssistShown, onSound, helpers, label = '输入英文单词', placeholder, inputId = 'word-typing-input',
  itemKey = expected, showReveal = true, showHelperStatus = true, punctuationOptional = false, submitDisabled = false, targetLabel = '请拼写单词', onComposingChange,
}: WordTypingInputProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const currentCellRef = useRef<HTMLSpanElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const discardComposition = useRef(false)
  const compositionTarget = useRef({ itemKey, expected })
  const compositionChangeRef = useRef(onComposingChange)
  compositionChangeRef.current = onComposingChange
  useEffect(() => () => {
    if (composing.current) { composing.current = false; compositionChangeRef.current?.(false) }
  }, [])
  const commitEnterUntil = useRef(0)
  const announced = useRef<{ key: string; kinds: Set<AssistKind> }>({ key: itemKey, kinds: new Set() })
  const [visualValue, setVisualValue] = useState(value)
  const [selection, setSelection] = useState({ start: value.length, end: value.length })
  const liveStates = useMemo(() => punctuationOptional
    ? punctuationTolerantStates(expected, visualValue, helpers.liveColor)
    : getLiveCharacterStates(expected, visualValue, helpers.liveColor), [expected, helpers.liveColor, punctuationOptional, visualValue])
  const typedGroups = useMemo(() => groupsOf(visualValue), [visualValue])
  const expectedGroups = useMemo(() => groupsOf(expected.replace(/\p{P}/gu, '')), [expected])
  let caretGroup = typedGroups.findIndex(group => selection.start >= group.start && selection.start <= group.end)
  if (caretGroup < 0) {
    caretGroup = typedGroups.findIndex(group => group.start > selection.start)
    if (caretGroup < 0) caretGroup = typedGroups.length
  }
  const currentGroup = typedGroups[caretGroup]
  const caretCell = currentGroup ? currentGroup.glyphs.filter(glyph => glyph.end <= selection.start).length : 0
  const groupCount = Math.max(typedGroups.length, helpers.length ? expectedGroups.length : 0, caretGroup + 1, 1)

  useEffect(() => {
    const prior = compositionTarget.current
    compositionTarget.current = { itemKey, expected }
    if ((prior.itemKey === itemKey && prior.expected === expected) || !composing.current) return
    // A different target cancels only the previous target's composition buffer.
    composing.current = false
    discardComposition.current = true
    commitEnterUntil.current = performance.now() + 80
    compositionChangeRef.current?.(false)
    if (inputRef.current) inputRef.current.value = value
    setVisualValue(value)
    setSelection({ start: value.length, end: value.length })
  }, [expected, itemKey, value])
  useEffect(() => {
    if (composing.current) return
    const input = inputRef.current
    if (input && input.value !== value) {
      input.value = value
      const start = Math.min(input.selectionStart ?? value.length, value.length)
      setSelection({ start, end: Math.min(input.selectionEnd ?? start, value.length) })
    }
    setVisualValue(value)
  }, [value])
  useEffect(() => { if (!disabled) inputRef.current?.focus() }, [disabled, itemKey])
  useEffect(() => {
    if (disabled || composing.current) return
    if (announced.current.key !== itemKey) announced.current = { key: itemKey, kinds: new Set() }
    const enabled: [AssistKind, boolean][] = [['length', helpers.length], ['first-letter', helpers.firstLetter], ['live-color', helpers.liveColor]]
    for (const [kind, active] of enabled) {
      if (!active || usedAssists.includes(kind) || announced.current.kinds.has(kind)) continue
      announced.current.kinds.add(kind)
      onAssistShown(kind)
    }
  }, [disabled, helpers.firstLetter, helpers.length, helpers.liveColor, itemKey, onAssistShown, usedAssists, visualValue])

  useEffect(() => {
    const card = cardRef.current
    const cell = currentCellRef.current
    if (!card || !cell) return
    const left = cell.offsetLeft
    const right = left + cell.offsetWidth
    if (left < card.scrollLeft) card.scrollLeft = left
    else if (right > card.scrollLeft + card.clientWidth) card.scrollLeft = right - card.clientWidth
  }, [visualValue, selection.start, helpers.length])

  const syncSelection = () => {
    if (composing.current) return
    const input = inputRef.current
    if (input) setSelection({ start: input.selectionStart ?? input.value.length, end: input.selectionEnd ?? input.value.length })
  }
  const blocked = () => disabled || composing.current
  const submit = () => {
    if (blocked() || submitDisabled) return
    const finalValue = inputRef.current?.value.trim() ?? value.trim()
    onSubmit(finalValue)
  }
  const reveal = () => {
    if (blocked() || submitDisabled || !showReveal) return
    onReveal(inputRef.current?.value.trim() ?? value.trim())
  }
  const focusCell = (offset: number) => {
    if (disabled || composing.current) return
    const input = inputRef.current
    if (!input) return
    input.focus()
    const position = Math.min(offset, input.value.length)
    input.setSelectionRange(position, position)
    setSelection({ start: position, end: position })
  }
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const ime = composing.current || event.nativeEvent.isComposing || event.keyCode === 229
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!ime && !event.repeat && !blocked() && performance.now() >= commitEnterUntil.current) {
        if (!event.ctrlKey && !event.metaKey && !event.altKey) onSound?.('return')
        submit()
      }
      return
    }
    if (event.ctrlKey && event.key === ';') {
      event.preventDefault()
      if (!ime && !event.repeat) reveal()
      return
    }
    if (disabled || ime) return
    commitEnterUntil.current = 0
    const sound = getTypingKeySound({
      key: event.key, repeat: event.repeat, ctrlKey: event.ctrlKey, metaKey: event.metaKey,
      altKey: event.altKey, isComposing: event.nativeEvent.isComposing, compositionActive: composing.current
    })
    if (sound) onSound?.(sound)
  }
  const enabledHelpers = []
  if (helpers.length) enabledHelpers.push('长度')
  if (helpers.firstLetter) enabledHelpers.push('首字母')
  if (helpers.liveColor) enabledHelpers.push('即时判色')
  const status = enabledHelpers.length
    ? `辅助已开启（${enabledHelpers.join('、')}），本题不计入独立回忆；可在偏好中关闭。`
    : usedAssists.length ? '此前使用的辅助会被记录。' : ''
  const errorId = `${inputId}-error`
  return <form className="typingSurface typingSurface-word typingSurface-manual"
    onMouseDown={event => {
      const target = event.target as HTMLElement
      if (disabled || composing.current || target.closest('button, .wordCellCard')) return
      event.preventDefault()
      inputRef.current?.focus({ preventScroll: true })
    }} onSubmit={event => { event.preventDefault(); submit() }}>
    <p className="wordTypingTarget">{targetLabel}</p>
    {showHelperStatus && <p className="wordTypingAssistStatus" aria-hidden={!status}>{status || '\u00a0'}</p>}
    <label className="srOnly" htmlFor={inputId}>{label}</label>
    <div ref={cardRef} className="wordCellCard" onMouseDown={event => {
      if (blocked()) return
      const target = event.target as HTMLElement
      if (target.closest('.wordCell[data-offset]')) {
        event.preventDefault()
        return
      }
      const card = event.currentTarget
      const scrollbarHeight = card.offsetHeight - card.clientHeight
      const isScrollbarPress = target === card && scrollbarHeight > 0 && event.clientY >= card.getBoundingClientRect().bottom - scrollbarHeight
      if (isScrollbarPress) return
      event.preventDefault()
      inputRef.current?.focus({ preventScroll: true })
    }} onClick={event => {
      const cell = (event.target as HTMLElement).closest<HTMLElement>('.wordCell[data-offset]')
      if (!cell || !event.currentTarget.contains(cell)) return
      const offset = Number(cell.dataset.offset)
      if (Number.isFinite(offset)) focusCell(offset)
    }}>
      <div className="wordCellTrack">
      {Array.from({ length: groupCount }, (_, groupIndex) => {
        const group = typedGroups[groupIndex]
        const expectedGroup = expectedGroups[groupIndex]
        const cellCount = Math.max(group?.glyphs.length ?? 0, helpers.length ? expectedGroup?.glyphs.length ?? 0 : 0,
          groupIndex === caretGroup ? caretCell + 1 : 0)
        return <div className="wordCellGroup" key={groupIndex} aria-hidden="true">
          {Array.from({ length: cellCount }, (_, cellIndex) => {
            const glyph = group?.glyphs[cellIndex]
            const offset = glyph?.offset ?? group?.end ?? visualValue.length
            const char = glyph?.char ?? (helpers.firstLetter && groupIndex === 0 && cellIndex === 0 && !visualValue.trim() ? expectedGroups[0]?.glyphs[0]?.char : '')
            const current = groupIndex === caretGroup && cellIndex === caretCell
            const selected = glyph && glyph.offset < selection.end && glyph.end > selection.start
            const live = glyph ? liveStates[glyph.index]?.state : undefined
            return <span ref={current ? currentCellRef : undefined} key={cellIndex} data-offset={offset}
              className={`wordCell${current ? ' is-current' : ''}${selected ? ' is-selected' : ''}${live === 'match' ? ' is-match' : ''}${live === 'mismatch' ? ' is-mismatch' : ''}`}>{char}</span>
          })}
        </div>
      })}
      </div>
    </div>
    <input id={inputId} ref={inputRef} className="wordTypingNative" defaultValue={value} disabled={disabled} placeholder={placeholder}
        aria-label={helpers.length ? `${label}，共 ${expectedGroups.reduce((count, group) => count + group.glyphs.length, 0)} 个${expectedGroups.length > 1 ? '字符' : '字母'}` : undefined}
        aria-invalid={Boolean(inputError)} aria-describedby={inputError ? errorId : undefined}
        onChange={event => {
          if (composing.current) return
          setVisualValue(event.currentTarget.value)
          syncSelection()
          onChange(event.currentTarget.value)
        }} onSelect={syncSelection}
        onCompositionStart={() => { discardComposition.current = false; composing.current = true; compositionChangeRef.current?.(true) }}
        onCompositionEnd={event => {
          if (discardComposition.current) {
            discardComposition.current = false
            event.currentTarget.value = value
            setVisualValue(value)
            syncSelection()
            return
          }
          composing.current = false
          compositionChangeRef.current?.(false)
          commitEnterUntil.current = performance.now() + 80
          const finalValue = event.currentTarget.value
          setVisualValue(finalValue)
          syncSelection()
          onChange(finalValue)
        }} onKeyDown={keyDown} onKeyUp={event => { if (event.key === 'Enter') commitEnterUntil.current = 0 }}
        autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en"/>
    {inputError && <p id={errorId} className="wordTypingError" role="alert">{inputError}</p>}
    {!disabled && <div className="wordTypingActions">
      {showReveal && <Button type="button" variant="secondary" disabled={submitDisabled} onClick={reveal}>不会，看答案 <kbd>Ctrl + ;</kbd></Button>}
      <Button type="submit" className="typingSubmit" disabled={submitDisabled || !visualValue.trim()}>检查答案 <kbd>Enter</kbd></Button>
    </div>}
  </form>
}
````

<!-- file: src/features/typing/immersivePreferences.test.ts -->
````ts
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement, Fragment } from 'react'
import { beforeEach, expect, test } from 'vitest'
import {
  DEFAULT_IMMERSIVE_PREFERENCES,
  IMMERSIVE_PREFERENCES_KEY,
  readImmersivePreferences,
  useImmersivePreferences
} from './immersivePreferences'

function Harness() {
  const { preferences, setMode, setAutoNext, setShowHints } = useImmersivePreferences()
  return createElement(Fragment, null,
    createElement('output', { 'aria-label': '沉浸模式' }, preferences.mode),
    createElement('output', { 'aria-label': '自动下一题' }, String(preferences.autoNext)),
    createElement('output', { 'aria-label': '显示提示' }, String(preferences.showHints)),
    createElement('button', { type: 'button', onClick: () => setMode(preferences.mode === 'normal' ? 'easy' : 'hard') }, '切换模式'),
    createElement('button', { type: 'button', onClick: () => setAutoNext(!preferences.autoNext) }, '切换自动下一题'),
    createElement('button', { type: 'button', onClick: () => setShowHints(!preferences.showHints) }, '切换提示')
  )
}

beforeEach(() => localStorage.clear())

test('reads defaults and fails closed for malformed or invalid preferences', () => {
  expect(readImmersivePreferences()).toEqual(DEFAULT_IMMERSIVE_PREFERENCES)

  localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, '{broken')
  expect(readImmersivePreferences()).toEqual(DEFAULT_IMMERSIVE_PREFERENCES)

  localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, JSON.stringify({ mode: 'other', autoNext: 'yes' }))
  expect(readImmersivePreferences()).toEqual(DEFAULT_IMMERSIVE_PREFERENCES)
})

test('falls back to defaults when the window localStorage getter is unavailable', () => {
  const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
  Object.defineProperty(window, 'localStorage', { configurable: true, get: () => { throw new Error('blocked') } })
  try {
    expect(readImmersivePreferences()).toEqual(DEFAULT_IMMERSIVE_PREFERENCES)
  } finally {
    if (descriptor) Object.defineProperty(window, 'localStorage', descriptor)
  }
})

test('persists mode and auto-next independently under a dedicated key', async () => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: false }))
  render(createElement(Harness))

  expect(screen.getByLabelText('沉浸模式').textContent).toBe('normal')
  expect(screen.getByLabelText('自动下一题').textContent).toBe('true')
  expect(screen.getByLabelText('显示提示').textContent).toBe('false')
  fireEvent.click(screen.getByRole('button', { name: '切换模式' }))
  fireEvent.click(screen.getByRole('button', { name: '切换自动下一题' }))
  fireEvent.click(screen.getByRole('button', { name: '切换提示' }))

  await waitFor(() => expect(JSON.parse(localStorage.getItem(IMMERSIVE_PREFERENCES_KEY) ?? '{}')).toEqual({ mode: 'easy', autoNext: false, showHints: true }))
  expect(localStorage.getItem('lexora.practice.ui.v1')).toBe(JSON.stringify({ soundEnabled: false }))
  expect(localStorage.getItem('lexora:active-session')).toBeNull()
  expect(localStorage.getItem('lexora:word-progress')).toBeNull()
})

test('restores persisted preferences without importing unrelated fields', () => {
  localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, JSON.stringify({ mode: 'hard', autoNext: false, extra: true }))
  render(createElement(Harness))

  expect(screen.getByLabelText('沉浸模式').textContent).toBe('hard')
  expect(screen.getByLabelText('自动下一题').textContent).toBe('false')
})
````

<!-- file: src/features/typing/immersivePreferences.ts -->
````ts
import { useEffect, useState } from 'react'

export type ImmersiveMode = 'easy' | 'normal' | 'hard'
export type ImmersivePreferences = { mode: ImmersiveMode; autoNext: boolean; showHints?: boolean }

export const IMMERSIVE_PREFERENCES_KEY = 'lexora.practice.immersive.v1'
/** Hints are opt-in: a remembered “normal” mode no longer leaks its first letter by default. */
export const DEFAULT_IMMERSIVE_PREFERENCES: ImmersivePreferences = { mode: 'normal', autoNext: true, showHints: false }

export function readImmersivePreferences(storage?: Storage): ImmersivePreferences {
  try {
    const source = storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
    const parsed: unknown = JSON.parse(source?.getItem(IMMERSIVE_PREFERENCES_KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return DEFAULT_IMMERSIVE_PREFERENCES
    const value = parsed as Record<string, unknown>
    return {
      mode: value.mode === 'easy' || value.mode === 'hard' || value.mode === 'normal' ? value.mode : DEFAULT_IMMERSIVE_PREFERENCES.mode,
      autoNext: typeof value.autoNext === 'boolean' ? value.autoNext : DEFAULT_IMMERSIVE_PREFERENCES.autoNext,
      showHints: typeof value.showHints === 'boolean' ? value.showHints : DEFAULT_IMMERSIVE_PREFERENCES.showHints
    }
  } catch { return DEFAULT_IMMERSIVE_PREFERENCES }
}

export function useImmersivePreferences() {
  const [preferences, setPreferences] = useState<ImmersivePreferences>(readImmersivePreferences)
  useEffect(() => {
    try { window.localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, JSON.stringify(preferences)) } catch { /* UI settings are optional. */ }
  }, [preferences])
  return {
    preferences,
    setMode: (mode: ImmersiveMode) => setPreferences(value => ({ ...value, mode })),
    setAutoNext: (autoNext: boolean) => setPreferences(value => ({ ...value, autoNext })),
    setShowHints: (showHints: boolean) => setPreferences(value => ({ ...value, showHints }))
  }
}
````

<!-- file: src/features/typing/immersiveTyping.test.ts -->
````ts
import { describe, expect, test } from 'vitest'
import {
  acceptsImmersiveCharacter,
  applyImmersiveText,
  backspaceImmersiveText,
  createImmersiveTypingState,
  immersiveAnswer,
  immersiveSubmittedAnswer,
  splitImmersiveWords
} from './immersiveTyping'

function typeAll(expected: string, input = expected, punctuationOptional = false) {
  const state = createImmersiveTypingState(expected, punctuationOptional)
  const result = applyImmersiveText(state, input, punctuationOptional)
  return result
}

describe('immersive typing engine', () => {
  test('splits words without creating empty slots and skips whitespace while advancing words', () => {
    expect(splitImmersiveWords('  cat   dog  ')).toEqual(['cat', 'dog'])
    const result = typeAll('cat dog', 'cat   dog')

    expect(result.mismatch).toBe(false)
    expect(result.completedNow).toBe(true)
    expect(result.state.accepted).toEqual(['cat', 'dog'])
    expect(result.state.currentWordIndex).toBe(2)
    expect(result.state.typedCount).toBe(6)
    expect(immersiveAnswer(result.state)).toBe('cat dog')
  })

  test('rejects wrong characters without changing accepted text or advancing', () => {
    const first = applyImmersiveText(createImmersiveTypingState('cat'), 'c')
    const wrong = applyImmersiveText(first.state, 'x')

    expect(wrong.mismatch).toBe(true)
    expect(wrong.completedNow).toBe(false)
    expect(wrong.state.accepted).toEqual(['c'])
    expect(wrong.state.currentWordIndex).toBe(0)
    expect(wrong.state.currentCharIndex).toBe(1)
    expect(wrong.state.errors).toBe(1)
    expect(wrong.state.typedCount).toBe(1)
  })

  test('backspace on an empty current word returns to the previous word and makes it editable', () => {
    const completed = typeAll('cat dog').state
    const afterComplete = backspaceImmersiveText(completed)
    const afterDelete = backspaceImmersiveText(afterComplete)

    expect(afterComplete.completed).toBe(false)
    expect(afterComplete.currentWordIndex).toBe(1)
    expect(afterComplete.accepted).toEqual(['cat', 'do'])
    expect(afterDelete.currentWordIndex).toBe(1)
    expect(afterDelete.accepted).toEqual(['cat', 'd'])

    const emptyCurrent = backspaceImmersiveText(afterDelete)
    const previous = backspaceImmersiveText(emptyCurrent)
    expect(emptyCurrent.accepted).toEqual(['cat', ''])
    expect(previous.accepted).toEqual(['ca', ''])
    expect(previous.currentWordIndex).toBe(0)

    const previousWord = backspaceImmersiveText(previous)
    expect(previousWord.accepted).toEqual(['c', ''])
    expect(previousWord.currentWordIndex).toBe(0)

    const firstWordOnly = applyImmersiveText(createImmersiveTypingState('cat dog'), 'cat').state
    const returnedToPrevious = backspaceImmersiveText(firstWordOnly)
    expect(returnedToPrevious.currentWordIndex).toBe(0)
    expect(returnedToPrevious.accepted).toEqual(['ca', ''])
    expect(backspaceImmersiveText(returnedToPrevious).accepted).toEqual(['c', ''])
  })

  test('punctuation optional answers preserve target punctuation for the legacy grader', () => {
    const result = typeAll("I'm well-known", 'Im wellknown', true)

    expect(result.mismatch).toBe(false)
    expect(result.completedNow).toBe(true)
    expect(result.state.accepted).toEqual(['Im', 'wellknown'])
    expect(immersiveAnswer(result.state)).toBe('Im wellknown')
    expect(immersiveSubmittedAnswer(result.state, true)).toBe("I'm well-known")
    expect(acceptsImmersiveCharacter("I'm", 'I', "'", true)).toEqual({ accepted: 'I', matched: true })
  })

  test('punctuation-optional partial submissions contain only the typed prefix', () => {
    const partial = applyImmersiveText(createImmersiveTypingState("I'm ready.", true), 'I', true)

    expect(partial.state.accepted).toEqual(['I', ''])
    expect(partial.completedNow).toBe(false)
    expect(immersiveSubmittedAnswer(partial.state, true)).toBe('I')
  })

  test('punctuation-only optional tokens complete and restore the legal target sentence', () => {
    const result = typeAll('Hi - there', 'Hi there', true)

    expect(result.mismatch).toBe(false)
    expect(result.completedNow).toBe(true)
    expect(result.state.accepted).toEqual(['Hi', '', 'there'])
    expect(immersiveSubmittedAnswer(result.state, true)).toBe('Hi - there')
  })

  test('backspace from an empty next word returns to the previous word and removes its last character', () => {
    const firstWord = applyImmersiveText(createImmersiveTypingState('cat dog'), 'cat').state
    const previous = backspaceImmersiveText(firstWord)

    expect(previous).toMatchObject({ accepted: ['ca', ''], currentWordIndex: 0, completed: false })
    const retyped = applyImmersiveText(previous, 't dog')
    expect(retyped.completedNow).toBe(true)
    expect(retyped.state.accepted).toEqual(['cat', 'dog'])

    const normalAutoJump = applyImmersiveText(firstWord, ' ')
    expect(normalAutoJump.state.currentWordIndex).toBe(1)
    expect(normalAutoJump.state.accepted).toEqual(['cat', ''])
  })

  test('supports Unicode code points and reports completion only after the final character', () => {
    let state = createImmersiveTypingState('café')
    for (const character of ['c', 'a', 'f']) {
      const result = applyImmersiveText(state, character)
      expect(result.completedNow).toBe(false)
      state = result.state
    }
    const final = applyImmersiveText(state, 'é')

    expect(final.completedNow).toBe(true)
    expect(final.state.accepted).toEqual(['café'])
    expect(final.state.typedCount).toBe(4)
  })

  test('keeps the existing ASCII comma tolerance while apostrophe and hyphen remain required when optional mode is off', () => {
    const comma = typeAll('cat,', 'cat', false)
    expect(comma.completedNow).toBe(true)
    expect(comma.mismatch).toBe(false)

    const apostrophe = typeAll("I'm", 'Im', false)
    expect(apostrophe.completedNow).toBe(false)
    expect(apostrophe.mismatch).toBe(true)
    expect(apostrophe.state.accepted).toEqual(['I'])
    expect(typeAll("I'm", "I'm", false).completedNow).toBe(true)

    const hyphen = typeAll('well-known', 'wellknown', false)
    expect(hyphen.completedNow).toBe(false)
    expect(hyphen.mismatch).toBe(true)
    expect(typeAll('well-known', 'well-known', false).completedNow).toBe(true)
  })

  test('duplicate and empty text do not mutate the current accepted buffer', () => {
    const initial = createImmersiveTypingState('cat')
    const empty = applyImmersiveText(initial, '')
    const typed = applyImmersiveText(empty.state, 'c')
    const duplicate = applyImmersiveText(typed.state, '')

    expect(empty).toEqual({ state: initial, mismatch: false, completedNow: false })
    expect(duplicate.state).toEqual(typed.state)
    expect(duplicate.mismatch).toBe(false)
    expect(duplicate.completedNow).toBe(false)
  })
})
````

<!-- file: src/features/typing/immersiveTyping.ts -->
````ts
import { normalizeAnswer } from '../../learning/exercises'

export type ImmersiveTypingState = {
  words: readonly string[]
  accepted: readonly string[]
  currentWordIndex: number
  currentCharIndex: number
  errors: number
  typedCount: number
  completed: boolean
}

export type ImmersiveInputResult = {
  state: ImmersiveTypingState
  mismatch: boolean
  completedNow: boolean
  rejected?: { character: string; wordIndex: number }
}

function comparable(value: string, punctuationOptional: boolean) {
  return normalizeAnswer(punctuationOptional ? value.replace(/\p{P}/gu, '') : value)
}

export function splitImmersiveWords(expected: string) {
  return expected.trim().split(/\s+/u).filter(Boolean)
}

export function createImmersiveTypingState(expected: string, punctuationOptional = false): ImmersiveTypingState {
  const words = splitImmersiveWords(expected)
  const accepted = words.map(() => '')
  const currentWordIndex = nextTypableWord(words, 0, punctuationOptional)
  return { words, accepted, currentWordIndex, currentCharIndex: 0, errors: 0, typedCount: 0, completed: currentWordIndex === words.length }
}

function nextTypableWord(words: readonly string[], index: number, punctuationOptional: boolean) {
  while (index < words.length && expectedCharacters(words[index], punctuationOptional).length === 0) index += 1
  return index
}

function expectedCharacters(word: string, punctuationOptional: boolean) {
  return Array.from(comparable(word, punctuationOptional))
}

function acceptedCharacters(value: string, punctuationOptional: boolean) {
  return Array.from(comparable(value, punctuationOptional))
}

export function immersiveAnswer(state: ImmersiveTypingState) {
  return state.accepted.filter(Boolean).join(' ')
}

function restorePunctuation(expected: string, accepted: string) {
  const typed = Array.from(accepted)
  let typedIndex = 0
  let restored = ''
  if (!typed.length) return ''
  const complete = typed.length === expectedCharacters(expected, true).length
  for (const character of Array.from(expected)) {
    if (/\p{P}/u.test(character)) {
      if (typedIndex < typed.length || complete) restored += character
    } else {
      if (typedIndex >= typed.length) break
      restored += typed[typedIndex++]
    }
  }
  return restored
}

/** Returns the buffer that legacy graders expect, including optional target punctuation. */
export function immersiveSubmittedAnswer(state: ImmersiveTypingState, punctuationOptional = false) {
  const lastTyped = state.accepted.reduce((last, value, index) => value ? index : last, -1)
  if (lastTyped < 0) return ''
  const end = state.completed ? state.words.length : lastTyped + 1
  return state.words.slice(0, end).map((word, index) => {
    if (!punctuationOptional) return state.accepted[index]
    return expectedCharacters(word, true).length === 0 ? word : restorePunctuation(word, state.accepted[index])
  }).join(' ')
}

export function acceptsImmersiveCharacter(expected: string, accepted: string, raw: string, punctuationOptional = false) {
  const target = expectedCharacters(expected, punctuationOptional)
  const typed = acceptedCharacters(accepted, punctuationOptional)
  const input = acceptedCharacters(raw, punctuationOptional)
  if (input.length === 0) return { accepted, matched: true }
  if (input.length !== 1 || typed.length >= target.length || target[typed.length] !== input[0]) return { accepted, matched: false }
  return { accepted: `${accepted}${raw}`, matched: true }
}

export function applyImmersiveText(state: ImmersiveTypingState, text: string, punctuationOptional = false): ImmersiveInputResult {
  if (state.completed || !text) return { state, mismatch: false, completedNow: false }
  const accepted = [...state.accepted]
  let currentWordIndex = state.currentWordIndex
  let errors = state.errors
  let typedCount = state.typedCount
  let mismatch = false
  let rejected: ImmersiveInputResult['rejected']
  for (const raw of Array.from(text)) {
    if (currentWordIndex >= state.words.length) break
    // Returning to an already accepted word permits Space (or the next letter) to leave it again.
    if (acceptedCharacters(accepted[currentWordIndex], punctuationOptional).length === expectedCharacters(state.words[currentWordIndex], punctuationOptional).length) {
      currentWordIndex = nextTypableWord(state.words, currentWordIndex + 1, punctuationOptional)
      if (currentWordIndex >= state.words.length) break
    }
    if (/\s/u.test(raw)) continue
    const result = acceptsImmersiveCharacter(state.words[currentWordIndex], accepted[currentWordIndex], raw, punctuationOptional)
    if (!result.matched) { errors += 1; mismatch = true; rejected = { character: raw, wordIndex: currentWordIndex }; continue }
    if (result.accepted === accepted[currentWordIndex]) continue
    accepted[currentWordIndex] = result.accepted
    typedCount += 1
    if (acceptedCharacters(result.accepted, punctuationOptional).length === expectedCharacters(state.words[currentWordIndex], punctuationOptional).length) currentWordIndex = nextTypableWord(state.words, currentWordIndex + 1, punctuationOptional)
  }
  const completed = currentWordIndex >= state.words.length
  const currentCharIndex = completed ? 0 : acceptedCharacters(accepted[currentWordIndex], punctuationOptional).length
  return {
    state: { ...state, accepted, currentWordIndex, currentCharIndex, errors, typedCount, completed },
    mismatch,
    completedNow: completed && !state.completed,
    ...(rejected ? { rejected } : {})
  }
}

export function backspaceImmersiveText(state: ImmersiveTypingState, punctuationOptional = false): ImmersiveTypingState {
  if (state.words.length === 0) return state
  const accepted = [...state.accepted]
  let currentWordIndex = state.completed ? state.words.length - 1 : state.currentWordIndex
  if (!accepted[currentWordIndex] && currentWordIndex > 0) {
    do { currentWordIndex -= 1 } while (currentWordIndex > 0 && expectedCharacters(state.words[currentWordIndex], punctuationOptional).length === 0)
    const raw = Array.from(accepted[currentWordIndex])
    raw.pop()
    accepted[currentWordIndex] = raw.join('')
    return { ...state, accepted, currentWordIndex, currentCharIndex: acceptedCharacters(accepted[currentWordIndex], punctuationOptional).length, completed: false }
  }
  const raw = Array.from(accepted[currentWordIndex])
  raw.pop()
  accepted[currentWordIndex] = raw.join('')
  return {
    ...state,
    accepted,
    currentWordIndex,
    currentCharIndex: acceptedCharacters(accepted[currentWordIndex], punctuationOptional).length,
    completed: false
  }
}
````

<!-- file: src/features/typing/reviewCards.test.ts -->
````ts
import { beforeEach, expect, test } from 'vitest'
import { getReviewModel } from './reviewCards'
import { saveSentenceReading } from '../sentences/reading'

beforeEach(() => localStorage.clear())

test('builds grouped sentence cards from the existing sentence-part metadata', () => {
  const model = getReviewModel('I study English every day.', '我每天学习英语。')

  expect(model.fallback).toBe(false)
  expect(model.translation).toBe('我每天学习英语。')
  expect(model.cards.map(card => card.role)).toEqual(['主语', '谓语', '宾语', '状语'])
  expect(model.cards[2]?.words.map(word => word.text)).toEqual(['English'])
  expect(model.cards[3]?.words.map(word => word.text)).toEqual(['every', 'day.'])
  expect(model.cards[3]?.words.every(word => word.ipa && word.zh && word.pos)).toBe(true)
})

test('uses the source Word metadata for a single word without inventing IPA', () => {
  const model = getReviewModel('ability', '能力')

  expect(model.fallback).toBe(false)
  expect(model.cards).toHaveLength(1)
  expect(model.cards[0]?.words).toEqual([{ text: 'ability', ipa: '', zh: '能力', pos: expect.any(String), tone: 'object' }])
})

test('maps adverb metadata to the adverbial tone and keeps a mismatched source id from leaking POS', () => {
  const adverb = getReviewModel('quickly', '快速地', 'quickly')
  expect(adverb.cards[0]?.words[0]).toMatchObject({ zh: '快速地', pos: '副词', tone: 'adverbial' })

  const mismatched = getReviewModel('ability', '正式释义', 'accept')
  expect(mismatched.cards[0]?.words[0]).toMatchObject({ zh: '正式释义', pos: '名词', tone: 'object' })
  expect(mismatched.cards[0]?.words[0]?.pos).not.toBe('动词')
})

test('maps the English adverb POS before the verb substring', () => {
  expect(saveSentenceReading('quickly', {
    translation: '快速移动',
    source: 'local-generator',
    sentenceParts: [{ role: '状语', words: [{ text: 'quickly', ipa: '/ˈkwɪkli/', zh: '快速地', pos: 'adverb' }] }]
  })).toBe(true)

  const model = getReviewModel('quickly', '快速移动')
  expect(model.cards[0]?.words[0]).toMatchObject({ pos: 'adverb', tone: 'adverbial' })
})

test('falls back to plain English and Chinese when no word-level metadata exists', () => {
  const model = getReviewModel('an unlisted sentence.', '未收录句子')

  expect(model).toEqual({ cards: [], translation: '未收录句子', fallback: true })
})

test('builds a custom single-word card from English and Chinese even without IPA or POS', () => {
  const model = getReviewModel('unlisted-token', '未收录词')

  expect(model.fallback).toBe(false)
  expect(model.cards).toEqual([{
    key: 'unlisted-token',
    tone: 'word',
    words: [{ text: 'unlisted-token', ipa: '', zh: '未收录词', pos: '' }]
  }])
})

test('keeps local sentence-reading overrides and their grouping order', () => {
  const custom = {
    sentence: 'I study English every day.',
    source: 'local-generator',
    sentenceParts: [
      { role: '主语', words: [{ text: 'I', ipa: '/aɪ/', zh: '我', pos: '代词' }] },
      { role: '谓语', words: [{ text: 'study', ipa: '/ˈstʌdi/', zh: '学习', pos: '动词' }] },
      { role: '宾语', words: [
        { text: 'English', ipa: '/ˈɪŋɡlɪʃ/', zh: '英语', pos: '名词' },
        { text: 'every', ipa: '/ˈevri/', zh: '每一', pos: '限定词' },
        { text: 'day.', ipa: '/deɪ/', zh: '天', pos: '名词' }
      ] }
    ]
  } as const
  expect(saveSentenceReading(custom.sentence, { sentenceParts: custom.sentenceParts, source: custom.source, translation: '旧翻译' })).toBe(true)

  const model = getReviewModel(custom.sentence, '旧翻译')
  expect(model.translation).toBe('旧翻译')
  expect(model.cards.map(card => card.role)).toEqual(['主语', '谓语', '宾语'])
  expect(model.cards[2]?.words.map(word => word.text)).toEqual(['English', 'every', 'day.'])
})
````

<!-- file: src/features/typing/reviewCards.ts -->
````ts
import { loadSentenceReading } from '../sentences/reading'
import type { SentencePartWord } from '../sentences/parts'
import { words } from '../../data/words'

export type ReviewCardWord = SentencePartWord & { tone?: string }
export type ReviewCard = { key: string; role?: string; words: readonly ReviewCardWord[]; tone: string }
export type ReviewModel = { cards: readonly ReviewCard[]; translation: string; fallback: boolean }

const tones: Record<string, string> = { 主语: 'subject', 谓语: 'predicate', 宾语: 'object', 间接宾语: 'indirect', 表语: 'complement', 定语: 'modifier', 状语: 'adverbial', 补语: 'complement' }
const posTones: ReadonlyArray<[RegExp, string]> = [[/adv|副词/i, 'adverbial'], [/verb|动词/i, 'predicate'], [/adj|形容/i, 'modifier'], [/pronoun|代词/i, 'subject'], [/noun|名词/i, 'object']]
function toneForPos(pos?: string) { return posTones.find(([pattern]) => pattern.test(pos ?? ''))?.[1] ?? 'word' }

/** Builds ephemeral cards from existing local or preset metadata only; it never writes or guesses token data. */
export function getReviewModel(expected: string, chinese: string, sourceWordId?: string): ReviewModel {
  const reading = loadSentenceReading(expected)
  if (reading.sentenceParts?.length) {
    return {
      translation: reading.translation ?? chinese,
      fallback: false,
      cards: reading.sentenceParts.map((part, index) => ({ key: `${part.role}-${index}`, role: part.role, words: part.words.map(word => ({ ...word, tone: word.pos ? toneForPos(word.pos) : undefined })), tone: tones[part.role] ?? 'word' }))
    }
  }
  const normalized = expected.trim().toLowerCase()
  const linked = sourceWordId ? words.find(word => word.id === sourceWordId) : undefined
  const source = linked?.en.toLowerCase() === normalized ? linked : words.find(word => word.en.toLowerCase() === normalized)
  if (!/\s/u.test(expected.trim()) && (chinese || source)) {
    const pos = source?.meanings?.[0]?.partOfSpeech ?? ''
    return { translation: chinese || source?.zh || '', fallback: false, cards: [{ key: source?.id ?? expected, tone: 'word', words: [{ text: expected, ipa: '', zh: chinese || source?.zh || '', pos, tone: pos ? toneForPos(pos) : undefined }] }] }
  }
  return { translation: chinese, fallback: true, cards: [] }
}

````

<!-- file: src/pages/LearnSession.test.tsx -->
````tsx
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { LearnSession } from './LearnSession'
import type { Word } from '../features/words/types'
import type { ActiveSessionSnapshot } from '../learning/activeSession'
import type { ReviewEvent } from '../learning/reviewHistory'
import { playTypingSound } from '../components/typing/typingSounds'

vi.mock('../lib/speech', () => ({
  cancelSpeechRequest: vi.fn(),
  speakWithRequest: vi.fn(() => ({ token: 77, started: true })),
  setSpeechRate: vi.fn()
}))
import { speakWithRequest } from '../lib/speech'

const soundMocks = vi.hoisted(() => {
  const state = { master: true, feedback: true }
  const playTypingSound = vi.fn((sound: 'key' | 'backspace' | 'space' | 'return' | 'success' | 'error') => {
    if (!state.master || ((sound === 'success' || sound === 'error') && !state.feedback)) return
  })
  return {
    state,
    playTypingSound,
    prepareTypingSounds: vi.fn(),
    setTypingSoundEnabled: vi.fn((next: boolean) => { state.master = next }),
    setTypingSoundVolume: vi.fn(),
    setTypingFeedbackSoundEnabled: vi.fn((next: boolean) => { state.feedback = next }),
    getTypingAudioState: vi.fn(() => ({ supported: false, initialized: false, state: 'unsupported' as const, activeVoices: 0 }))
  }
})
vi.mock('../components/typing/typingSounds', () => soundMocks)

const playTypingSoundMock = vi.mocked(playTypingSound)
const speakWithRequestMock = vi.mocked(speakWithRequest)

const word: Word = {
  id: 'ability', en: 'ability', zh: '能力', example: 'Practice improves your ability.', exampleZh: '练习提高你的能力。', level: 'A2', category: '学习'
}

const item = {
  id: 'practice:ability:choice:0:0', wordId: 'ability', exerciseType: 'choice' as const, source: 'practice' as const,
  reviewReason: 'manual' as const, skill: 'meaning' as const, attempt: 0, earliestStep: 0, core: true
}

const typingItem = {
  id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const,
  reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true
}

function snapshot(): ActiveSessionSnapshot {
  return {
    version: 1, id: 'review-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [item], coreTotal: 1, completedCore: 0, step: 0, results: {},
    pendingFeedback: { itemId: item.id, result: 'wrong', submittedAnswer: 'advice' },
    startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }
}

async function skipManualFollowup(user: ReturnType<typeof userEvent.setup>) {
  const comparisonContinue = screen.queryByRole('button', { name: /继续.*Enter/ })
  if (comparisonContinue) await user.click(comparisonContinue)
  const skip = screen.queryByRole('button', { name: '跳过到品读' })
  if (skip) await user.click(skip)
  const nextOrSummary = await waitFor(() => screen.queryByRole('button', { name: /下一题.*Enter/ }) ?? screen.queryByText('本轮复习完成了'))
  if (nextOrSummary instanceof HTMLButtonElement) await user.click(nextOrSummary)
}

async function revealManualAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '更多操作' }))
  const dialog = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(dialog).getByRole('button', { name: '显示答案' }))
  const input = await screen.findByRole('textbox', { name: /^输入英文单词/ })
  await waitFor(() => expect(document.activeElement).toBe(input))
  await user.keyboard('{Enter}')
}

test('restored pending feedback disables a second grading attempt until continue', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  vi.mocked(playTypingSound).mockClear()
  const onSnapshotChange = vi.fn()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={snapshot()}
    onExit={vi.fn()}
    onRate={onRate}
    onSnapshotChange={onSnapshotChange}
  />)

  expect(screen.getByRole('status')).not.toBeNull()
  expect(screen.getByText('与参考表达不同')).not.toBeNull()
  expect(onSnapshotChange.mock.calls.some(([value]) => value?.pendingFeedback?.submittedAnswer === 'advice')).toBe(true)
  expect(screen.getByRole('status').textContent).toContain('advice')

  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  expect(onRate.mock.calls.length).toBe(0)
  expect(playTypingSound).not.toHaveBeenCalled()
  expect(onSnapshotChange.mock.calls.length).toBeGreaterThan(0)
})

test('real word typing forwards key sounds through LearnSession', async () => {
  localStorage.clear()
  vi.mocked(playTypingSound).mockClear()
  const user = userEvent.setup()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={{
      version: 1, id: 'typing-sound-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
      queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {},
      startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
    }}
    onExit={vi.fn()}
    onRate={vi.fn()}
  />)

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'a')

  expect(playTypingSound).toHaveBeenCalledWith('key', expect.any(Number), 'soft')
})

test('feedback mute and volume changes do not replay an already displayed result', async () => {
  localStorage.clear()
  vi.mocked(playTypingSound).mockClear()
  const user = userEvent.setup()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={{
      version: 1, id: 'feedback-sound-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
      queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {},
      startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
    }}
    onExit={vi.fn()}
    onRate={vi.fn()}
  />)

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status')).toBeTruthy()
  const feedbackSounds = () => playTypingSoundMock.mock.calls.filter(([sound]) => sound === 'success' || sound === 'error')
  expect(playTypingSoundMock.mock.calls.filter(([sound]) => sound === 'key')).not.toHaveLength(0)
  expect(feedbackSounds()).toHaveLength(1)

  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('checkbox', { name: '音效总开关' }))
  fireEvent.change(screen.getByRole('complementary', { name: '练习偏好' }).querySelector('input[type="range"]')!, { target: { value: '0.7' } })

  expect(feedbackSounds()).toHaveLength(1)
})

test('feedback graded while muted does not play later when sound is enabled', async () => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: false, soundVolume: .32, sentenceInputMode: 'full' }))
  vi.mocked(playTypingSound).mockClear()
  const user = userEvent.setup()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={{
      version: 1, id: 'muted-feedback-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
      queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {},
      startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
    }}
    onExit={vi.fn()}
    onRate={vi.fn()}
  />)

  expect(soundMocks.setTypingSoundEnabled).toHaveBeenCalledWith(false)
  expect(soundMocks.state.master).toBe(false)
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status')).toBeTruthy()
  expect(soundMocks.state.master).toBe(false)
  const callsWhileMuted = playTypingSoundMock.mock.calls.length

  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('checkbox', { name: '音效总开关' }))
  expect(playTypingSoundMock.mock.calls.length).toBe(callsWhileMuted)
})

test('manual blank submission shows an inline error without grading or feedback sound', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  vi.mocked(playTypingSound).mockClear()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'blank-manual-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={onRate}/>)

  await user.keyboard('{Enter}')

  expect(screen.getByRole('status').textContent).toContain('请先完成当前句')
  expect(onRate).not.toHaveBeenCalled()
  expect(playTypingSound).not.toHaveBeenCalledWith('success', expect.any(Number), expect.any(String))
  expect(playTypingSound).not.toHaveBeenCalledWith('error', expect.any(Number), expect.any(String))
})

test('manual exercise shows the latest eight manual history records in the recent drawer', async () => {
  const historyWords = Array.from({ length: 9 }, (_, index) => ({ ...word, id: `history-word-${index}`, en: `history-${index}`, zh: `历史${index}` }))
  const reviewHistory: ReviewEvent[] = Array.from({ length: 9 }, (_, index) => ({
    id: `manual-history-${index}`, wordId: historyWords[index].id, at: `2026-09-0${index + 1}T10:00:00.000Z`, source: 'practice', reviewReason: 'manual',
    exerciseType: 'typing', skill: 'recall', result: index === 6 ? 'pass' : index === 7 ? 'fail' : index % 2 ? 'pass' : 'fail', attempt: index,
    ...(index === 7 ? { assists: [], independent: false, revealed: false } : index === 6 ? { assists: [], independent: true, revealed: false } : {})
  }))
  render(<LearnSession mode="review" allWords={[word, ...historyWords]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'manual-log-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual', queue: [typingItem], coreTotal: 1,
    completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} reviewReason="manual" reviewHistory={reviewHistory} onExit={vi.fn()} onRate={vi.fn()}/>)

  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '最近手动作答' }))
  const drawer = screen.getByRole('dialog', { name: '最近手动作答' })
  const log = drawer.querySelector('dl')!
  expect([...log.querySelectorAll('dt')].map(node => node.textContent)).toEqual(['history-8', 'history-7', 'history-6', 'history-5', 'history-4', 'history-3', 'history-2', 'history-1'])
  expect(log.textContent).toContain('未使用辅助')
  expect(log.textContent).toContain('独立')
  expect(document.querySelector('.immersivePractice .manualAttemptLog')).toBeNull()
})

test('malformed persisted manual assistance is rendered safely in the recent drawer without claiming independence', async () => {
  const malformedHistory = [
    { id: 'malformed-array', wordId: 'ability', at: '2026-09-08T10:00:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'pass', attempt: 0, assists: 'broken', independent: false, revealed: false },
    { id: 'malformed-kind', wordId: 'ability', at: '2026-09-08T10:01:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'fail', attempt: 0, assists: ['not-a-real-kind'], independent: false, revealed: false },
    { id: 'malformed-independent', wordId: 'ability', at: '2026-09-08T10:02:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'pass', attempt: 0, assists: [], independent: 'yes', revealed: false },
    { id: 'malformed-revealed', wordId: 'ability', at: '2026-09-08T10:03:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'fail', attempt: 0, assists: [], independent: false, revealed: 'yes' },
    { id: 'malformed-result', wordId: 'ability', at: '2026-09-08T10:04:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'fail', attempt: 0, assists: [], independent: true, revealed: false }
  ] as unknown as ReviewEvent[]
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'malformed-history-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual', queue: [typingItem], coreTotal: 1,
    completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} reviewReason="manual" reviewHistory={malformedHistory} onExit={vi.fn()} onRate={vi.fn()}/> )

  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '最近手动作答' }))
  const drawer = screen.getByRole('dialog', { name: '最近手动作答' })
  const log = drawer.querySelector('dl')!
  expect(log.querySelectorAll('div')).toHaveLength(5)
  for (const row of log.querySelectorAll('dd')) expect(row.textContent).toContain('辅助详情不可用')
  expect(log.textContent).toContain('辅助详情不可用')
  expect(log.textContent).not.toContain('undefined')
  expect(log.textContent).not.toContain('独立')
  expect(log.textContent).not.toContain('未使用辅助')
  expect(document.querySelector('.immersivePractice .manualAttemptLog')).toBeNull()
})

test('completed manual summary keeps the history details disclosure', () => {
  const reviewHistory: ReviewEvent[] = [{
    id: 'summary-history', wordId: 'ability', at: '2026-09-08T10:00:00.000Z', source: 'practice', reviewReason: 'manual',
    exerciseType: 'typing', skill: 'recall', result: 'pass', attempt: 0, assists: [], independent: true, revealed: false
  }]
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} reviewReason="manual" reviewHistory={reviewHistory} initialSnapshot={{
    version: 1, id: 'manual-summary-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual', queue: [], coreTotal: 1,
    completedCore: 1, step: 1, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={vi.fn()}/> )

  const log = document.querySelector('.manualAttemptLog')!
  expect(log).toBeTruthy()
  expect(log.querySelectorAll('dl > div')).toHaveLength(1)
  expect(log.textContent).toContain('独立')
})

test('manual auto pronunciation never speaks before answer feedback and only speaks after a correct result', async () => {
  speakWithRequestMock.mockClear()
  const user = userEvent.setup()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'auto-pronounce-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={vi.fn()}/>)

  await new Promise(resolve => setTimeout(resolve, 200))
  expect(speakWithRequestMock).not.toHaveBeenCalled()
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(speakWithRequestMock).toHaveBeenCalledWith('ability'))
  await user.click(await waitFor(() => screen.getByRole('button', { name: /继续.*Enter/ })))
  await user.click(await waitFor(() => screen.getByRole('button', { name: '跳过到品读' })))
  await new Promise(resolve => setTimeout(resolve, 200))
  expect(speakWithRequestMock).toHaveBeenCalledWith('ability')
})

test('restored current assistance is included in manual evidence and remains non-independent', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'restored-assistance-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, currentAssistance: { itemId: typingItem.id, assists: ['first-letter', 'part-of-speech'] },
    startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={onRate}/>)

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')

  expect(onRate).toHaveBeenCalledWith(word, true, typingItem, { assists: ['length', 'first-letter', 'live-color', 'part-of-speech'], independent: false, revealed: false })
  expect(screen.getByText('辅助答对')).toBeTruthy()
})

test('manual hint display state resets for the next item and same-word retry', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  const hintWord = { ...word, meanings: [{ text: '能力', partOfSpeech: '名词' }], collocations: ['improve your ability'] }
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false }))
  render(<LearnSession mode="review" allWords={[hintWord]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'hint-reset-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={onRate}/> )

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)
  expect(onRate).toHaveBeenCalledWith(hintWord, false, typingItem, { assists: ['length', 'live-color', 'answer'], independent: false, revealed: true })
  await skipManualFollowup(user)

  for (let index = 0; index < 3 && !screen.queryByRole('textbox', { name: /^输入英文单词/ }); index += 1) {
    await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  }
  const retryInput = await waitFor(() => screen.getByRole('textbox', { name: /^输入英文单词/ }))
  await user.type(retryInput, 'ability')
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(2)
  expect(onRate.mock.calls[1]?.[3]).toEqual({ assists: ['length', 'live-color'], independent: false, revealed: false })
})

test('reader review grades a context task with reader reason and skill evidence', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[word]}
    newWords={[]}
    reviewReason="reader"
    reviewContextByWordId={{ ability: { sentence: 'Practice improves your ability.', answer: 'ability', type: 'context-choice' } }}
    onExit={vi.fn()}
    onRate={onRate}
  />)

  await user.click(screen.getByRole('button', { name: /ability/ }))
  await user.click(screen.getByRole('button', { name: /确认答案/ }))

  expect(onRate).toHaveBeenCalledWith(word, true, expect.objectContaining({
    source: 'practice',
    reviewReason: 'reader',
    exerciseType: 'context-choice',
    skill: 'context'
  }))
})

test('typing failure is graded once, retries once, and keeps retry work out of core progress', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  const onSnapshotChange = vi.fn()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={{
      version: 1, id: 'typing-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
      queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {},
      startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
    }}
    onExit={vi.fn()}
    onRate={onRate}
    onSnapshotChange={onSnapshotChange}
  />)

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)
  expect(onRate).toHaveBeenCalledTimes(1)
  expect(onRate).toHaveBeenCalledWith(word, false, typingItem, { assists: ['length', 'live-color', 'answer'], independent: false, revealed: true })
  expect(screen.getByRole('status')).toBeTruthy()
  expect(screen.getByText('你的答案')).toBeTruthy()

  const gradedSnapshot = onSnapshotChange.mock.calls.map(([value]) => value).find(value => value?.pendingFeedback?.itemId === typingItem.id)
  expect(gradedSnapshot?.pendingFeedback?.submittedAnswer).toBe('abil')
  expect(gradedSnapshot?.coreTotal).toBe(1)
  expect(screen.queryByRole('textbox', { name: /^输入英文单词/ })).toBeNull()
  expect(screen.getByRole('heading', { name: '能力' })).toBeTruthy()
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(1)
  await skipManualFollowup(user)
  expect(onSnapshotChange.mock.calls.some(([value]) => value?.pendingFeedback?.submittedAnswer === 'abil')).toBe(true)
  expect(onSnapshotChange.mock.calls.some(([value]) => value?.step === 1 && !value?.pendingFeedback && !value?.currentAssistance)).toBe(true)
  expect(screen.getByRole('heading', { name: '下一步正在准备。' })).toBeTruthy()
  expect(screen.getByLabelText('本轮复习已完成 1 / 1')).toBeTruthy()
  for (let index = 0; index < 3 && !screen.queryByRole('textbox', { name: /^输入英文单词/ }); index += 1) {
    await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  }
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(2)
  expect(onRate.mock.calls[1]?.[1]).toBe(true)
  expect(onRate.mock.calls[1]?.[2]).toEqual(expect.objectContaining({ source: 'retry', attempt: 1, core: false }))
  await skipManualFollowup(user)

  expect(screen.getByText('本轮复习完成了')).toBeTruthy()
  const summary = screen.getByLabelText('本轮学习总结')
  expect(within(summary).getByText('首次答对').parentElement?.querySelector('strong')?.textContent).toBe('0')
  expect(within(summary).getByText('曾答错').parentElement?.querySelector('strong')?.textContent).toBe('1')
  expect(within(summary).getByText('已重试').parentElement?.querySelector('strong')?.textContent).toBe('1')
})

test('LearnSession exit confirmation cancels without exiting and confirms once with focus restoration', async () => {
  const user = userEvent.setup()
  const onExit = vi.fn()
  const exitSnapshot = { ...snapshot(), step: 1, pendingFeedback: undefined }
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={exitSnapshot} onExit={onExit} onRate={vi.fn()}/>)

  const exitButton = screen.getByRole('button', { name: '退出学习' })
  await user.click(exitButton)
  expect(screen.getByRole('dialog', { name: '确认退出学习' })).not.toBeNull()
  await user.click(screen.getByRole('button', { name: '继续学习' }))
  expect(screen.queryByRole('dialog', { name: '确认退出学习' })).toBeNull()
  expect(onExit).not.toHaveBeenCalled()
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(document.activeElement).toBe(exitButton)

  await user.click(exitButton)
  await user.click(within(screen.getByRole('dialog', { name: '确认退出学习' })).getByRole('button', { name: '退出学习' }))
  expect(onExit).toHaveBeenCalledTimes(1)
})

test('graded word followup restores focus to the current action when preferences close', async () => {
  const user = userEvent.setup()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'graded-focus-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={vi.fn()}/>)

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(screen.getByRole('status')).toBeTruthy())
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await new Promise(resolve => setTimeout(resolve, 0))

  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  const input = await waitFor(() => screen.getByRole('textbox', { name: /^输入(搭配|例句)拼写/ }))
  expect(document.activeElement).toBe(input)
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(document.activeElement).toBe(input)
})
````

<!-- file: src/pages/Study.test.tsx -->
````tsx
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ComponentProps } from 'react'
import { Study } from './Study'
import { STORAGE_KEYS } from '../lib/storageKeys'
import type { StudyEntry, StudySnapshot } from '../features/study/library'

const word: StudyEntry = { id: 'word-1', type: 'word', en: 'ability', zh: '能力' }
const phrase: StudyEntry = { id: 'phrase-1', type: 'phrase', en: 'take a break', zh: '休息一下', sourceWordId: word.id }
const sentence: StudyEntry = { id: 'sentence-1', type: 'sentence', en: 'Practice improves your ability.', zh: '练习提高你的能力。', sourceWordId: word.id, context: '课堂语境' }

function seed(snapshot: StudySnapshot) {
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify(snapshot))
}

function renderStudy(snapshot: StudySnapshot = { version: 1, entries: [] }, props: Partial<ComponentProps<typeof Study>> = {}) {
  seed(snapshot)
  return render(<Study initial={snapshot} onExit={() => undefined} {...props}/>)
}

async function revealAndSubmit(user: ReturnType<typeof userEvent.setup>, label: RegExp) {
  await user.click(screen.getByRole('button', { name: '更多操作' }))
  const dialog = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(dialog).getByRole('button', { name: '显示答案' }))
  const input = await screen.findByRole('textbox', { name: label })
  await waitFor(() => expect(document.activeElement).toBe(input))
  await user.keyboard('{Enter}')
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('crypto', { randomUUID: vi.fn(() => `study-${Math.random()}`) })
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  vi.unstubAllGlobals()
})

test('empty study library keeps Start disabled until a valid entry is saved', async () => {
  const user = userEvent.setup()
  renderStudy()

  expect((screen.getByRole('button', { name: '开始测试' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(screen.getByRole('status').textContent).toContain('请填写英文和中文')

  await user.type(screen.getByLabelText('英文'), 'ability')
  await user.type(screen.getByLabelText('中文'), '能力')
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(screen.getByText('ability')).toBeTruthy()
  expect((screen.getByRole('button', { name: '开始测试' }) as HTMLButtonElement).disabled).toBe(false)
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!)).toMatchObject({ entries: [expect.objectContaining({ en: 'ability', zh: '能力' })] })
})

test('entry editing, source selection, dedupe and deletion preserve stable IDs', async () => {
  const user = userEvent.setup()
  renderStudy({ version: 1, entries: [word] })

  await user.selectOptions(screen.getByLabelText('类型'), 'phrase')
  await user.type(screen.getByLabelText('英文'), 'take a break')
  await user.type(screen.getByLabelText('中文'), '休息一下')
  await user.selectOptions(screen.getByLabelText('关联单词（可选）'), word.id)
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  const savedPhrase = saved.entries.find(entry => entry.type === 'phrase')!
  expect(savedPhrase).toMatchObject({ sourceWordId: word.id })

  const phraseRow = screen.getByText('take a break').closest('li')!
  await within(phraseRow).getByRole('button', { name: '编辑' }).click()
  const english = screen.getByLabelText('英文') as HTMLInputElement
  await user.clear(english)
  await user.type(english, 'take a short break')
  await user.click(screen.getByRole('button', { name: '保存修改' }))
  const edited = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(edited.entries.find(entry => entry.id === savedPhrase.id)).toMatchObject({ en: 'take a short break', sourceWordId: word.id })

  await user.selectOptions(screen.getByLabelText('类型'), 'phrase')
  await user.selectOptions(screen.getByLabelText('关联单词（可选）'), word.id)
  await user.type(screen.getByLabelText('英文'), ' TAKE A SHORT BREAK ')
  await user.type(screen.getByLabelText('中文'), '另一个翻译')
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(screen.getByRole('status').textContent).toContain('相同类型、英文和关联词的内容已存在')
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!).entries).toHaveLength(2)

  await within(screen.getByText('take a short break').closest('li')!).getByRole('button', { name: '删除' }).click()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!).entries).toHaveLength(1)
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!).entries[0].id).toBe(word.id)
})

test('bulk import uses quoted CSV and preserves mixed type rows and line errors', async () => {
  const user = userEvent.setup()
  renderStudy()
  await user.click(screen.getByText('批量导入'))
  await user.type(screen.getByLabelText('批量文本'), 'word:ability,能力\nphrase:"take, a break","休息一下","课堂,语境"\nsentence:Practice improves your ability.\t练习提高你的能力。\ninvalid-only')
  await user.click(screen.getByRole('button', { name: '导入文本' }))

  expect(screen.getByRole('status').textContent).toContain('已保存 3 条')
  expect(screen.getByRole('status').textContent).toContain('第 4 行')
  const snapshot = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(snapshot.entries.map(entry => [entry.type, entry.en, entry.context])).toEqual([
    ['word', 'ability', undefined],
    ['phrase', 'take, a break', '课堂,语境'],
    ['sentence', 'Practice improves your ability.', undefined]
  ])
})

test('a three-type frozen run keeps its content through live edits and records wrong, reveal and correct results', async () => {
  const user = userEvent.setup()
  renderStudy({ version: 1, entries: [word, phrase, sentence] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))

  const wordInput = screen.getByRole('textbox', { name: /^输入英文单词/ })
  await user.type(wordInput, 'abilty')
  await user.keyboard('{Enter}')
  await revealAndSubmit(user, /^输入英文单词/)
  await user.click(screen.getByRole('button', { name: /下一题/ }))

  const phraseInput = screen.getByRole('textbox', { name: /^输入英文短语/ })
  await revealAndSubmit(user, /^输入英文短语/)
  expect(screen.getByRole('status').textContent).toContain('已查看答案')
  await user.click(screen.getByRole('button', { name: /下一题/ }))

  await user.type(screen.getByRole('textbox', { name: /^输入英文句子/ }), sentence.en)
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status').textContent).toContain('回答正确')
  await user.click(screen.getByRole('button', { name: /查看测试结果/ }))
  expect(screen.getByRole('heading', { name: '测试结果' })).toBeTruthy()
  expect(screen.getByText('该词所在短语的拼写')).toBeTruthy()
  expect(screen.getByText('该词所在例句的拼写')).toBeTruthy()
  expect([...document.querySelectorAll('.studyResult')].some(node => node.textContent?.includes('take a break'))).toBe(true)
  await user.click(screen.getByRole('button', { name: '进入品读' }))
  expect(screen.getByRole('heading', { name: '品读' })).toBeTruthy()
  expect(screen.getByText('ability')).toBeTruthy()
  expect(document.body.textContent).toContain('take a break')
  expect(screen.getByText('Practice improves your ability.')).toBeTruthy()

  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(stored.run?.stage).toBe('reading')
  expect(stored.run?.entries.map(entry => entry.id)).toEqual([word.id, phrase.id, sentence.id])
  expect(stored.run?.results).toEqual([
    expect.objectContaining({ id: word.id, answer: 'abil', correct: false, revealed: true, assists: ['length', 'live-color', 'answer'] }),
    expect.objectContaining({ id: phrase.id, answer: '', correct: false, revealed: true, assists: ['length', 'live-color', 'answer'] }),
    expect.objectContaining({ id: sentence.id, correct: true, revealed: false })
  ])
  expect(phraseInput).toBeTruthy()
})

test('write blocked and stale storage failures retain editor input and do not advance a run', async () => {
  const user = userEvent.setup()
  renderStudy({ version: 1, entries: [word] }, { initialIssue: '学习列表格式无效；原始记录已保留。', writeBlocked: true })
  const english = screen.getByLabelText('英文') as HTMLInputElement
  await user.type(english, 'new entry')
  expect(english.value).toBe('new entry')
  expect((screen.getByRole('button', { name: '加入学习列表' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByRole('status').textContent).toContain('学习列表格式无效')

  const current = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(current.entries).toEqual([word])
})

test('a frozen run continues after every live entry is edited away and reads frozen content in order', async () => {
  const user = userEvent.setup()
  const second: StudyEntry = { id: 'word-2', type: 'word', en: 'adapt', zh: '适应' }
  renderStudy({ version: 1, entries: [word, second] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  await user.click(screen.getByRole('button', { name: '返回录入' }))

  for (const _ of [word, second]) await user.click(screen.getAllByRole('button', { name: '删除' })[0])
  expect(screen.getByText('学习列表（0 / 300）')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '继续本次测试' }))

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), word.en)
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: /下一题/ }))
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), second.en)
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: /查看测试结果/ }))
  await user.click(screen.getByRole('button', { name: '进入品读' }))

  expect(document.body.textContent).toContain('ability')
  expect(document.body.textContent).toContain('adapt')
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(stored.entries).toEqual([])
  expect(stored.run?.entries.map(entry => entry.id)).toEqual([word.id, second.id])
})

test('quota failure keeps editor input and does not create a run', async () => {
  const user = userEvent.setup()
  const snapshot: StudySnapshot = { version: 1, entries: [word] }
  seed(snapshot)
  const originalSetItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
    if (key === STORAGE_KEYS.studyLibrary) throw new Error('quota')
    return originalSetItem.call(this, key, value)
  })
  render(<Study initial={snapshot} onExit={() => undefined}/>)
  const english = screen.getByLabelText('英文') as HTMLInputElement
  await user.type(english, 'new entry')
  await user.type(screen.getByLabelText('中文'), '新条目')
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(english.value).toBe('new entry')
  expect(screen.getAllByRole('status').some(node => node.textContent?.includes('保存失败'))).toBe(true)
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!)).toEqual(snapshot)
})

test('an external valid storage change keeps submitted text but prevents a stale run result', async () => {
  const user = userEvent.setup()
  const snapshot: StudySnapshot = { version: 1, entries: [word] }
  renderStudy(snapshot)
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify(snapshot))
  const input = screen.getByRole('textbox', { name: /^输入英文单词/ }) as HTMLInputElement
  await user.type(input, word.en)

  expect(input.value).toBe(word.en)
  expect(screen.getAllByRole('status').some(node => node.textContent?.includes('学习列表已在其他页面改变'))).toBe(true)
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!)).toEqual(snapshot)
  expect(screen.queryByRole('button', { name: /下一题/ })).toBeNull()
})

test('a persisted completed run requires explicit results continuation after reload', async () => {
  const completed: StudySnapshot = {
    version: 1,
    entries: [word],
    run: { entries: [word], index: 0, results: [{ id: word.id, answer: word.en, correct: true, revealed: false, assists: [] }], draft: word.en, assists: [], stage: 'results' }
  }
  renderStudy(completed)
  expect(screen.queryByRole('heading', { name: '测试结果' })).toBeNull()
  await userEvent.setup().click(screen.getByRole('button', { name: '查看测试结果' }))
  expect(screen.getByRole('heading', { name: '测试结果' })).toBeTruthy()
})

test('Study immersive input rejects nonmatching characters while the legacy buffer contract remains separate', async () => {
  const user = userEvent.setup()
  renderStudy({ version: 1, entries: [word] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  const input = screen.getByRole('textbox', { name: /^输入英文单词/ }) as HTMLInputElement
  const oversized = 'a'.repeat(8001)

  fireEvent.change(input, { target: { value: oversized } })
  expect(input.value).toBe('a')
  expect(screen.queryByRole('alert')).toBeNull()

  fireEvent.change(input, { target: { value: 'ability' } })
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status').textContent).toContain('回答正确')
}, 30000)
````

<!-- file: src/styles/immersive.css -->
````css
.immersivePractice {
  --accent: #3b82f6;
  --text: #111827;
  --text-muted: #6b7280;
  --border: #e5e7eb;
  --bg: #fff;
  --error: #ef4444;
  --done: #6b7280;
  --line: #d1d5db;
  --success: #15803d;
  --progress: #22c55e;
  --practice-canvas: var(--bg);
  --practice-surface: var(--bg);
  --practice-text: var(--text);
  --practice-muted: var(--text-muted);
  --practice-line: var(--border);
  --practice-hover: #f3f4f6;
  --practice-success: var(--success);
  --typing-error: var(--error);
  --practice-font: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  /* Adjustable tokens: Chinese 20–30px, slot 32–56px, 12px gap, .55em width coefficient. */
  --practice-chinese-size: clamp(20px, 2vw, 30px);
  --practice-word-size: clamp(32px, 3.6vw, 56px);
  --practice-prompt-gap: clamp(28px, 4vh, 48px);
  --review-subject: #60a5fa; --review-predicate: #34d399; --review-object: #f87171; --review-indirect: #a78bfa; --review-complement: #fbbf24; --review-modifier: #fb7185; --review-adverbial: #38bdf8; --review-word: #60a5fa;
  --slot-caret-visible: none; /* Optional caret switch; the default reference keeps it hidden. */
  --practice-mode-tint: #eff6ff;
  --practice-mode-shadow: 0 2px 8px #1118270d;
  position: fixed;
  inset: 0;
  z-index: 80;
  overflow: hidden;
  background: var(--bg);
  color: var(--text);
  font-family: var(--practice-font);
  font-variant-numeric: tabular-nums;
  color-scheme: light;
}
.immersivePractice *, .immersivePractice *::before, .immersivePractice *::after { box-sizing: border-box; }
.immersivePractice button, .immersivePractice input, .immersivePractice select { font: inherit; }
.immersivePractice button { cursor: pointer; color: inherit; }
.immersivePractice button:disabled { cursor: default; opacity: .45; }
.immersivePractice button:focus-visible, .immersivePractice select:focus-visible, .immersivePractice input:focus-visible, .immersivePractice summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.immersivePractice button:hover { background: var(--practice-hover); }
.immersivePractice button:active { transform: translateY(1px); }
.immersiveChrome { height: 100dvh; display: grid; grid-template-rows: 56px 48px minmax(0, 1fr) 56px; overflow: hidden; }
.immersiveTopbar { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 20px; border-bottom: 1px solid var(--border); background: var(--bg); }
.immersiveCourse { display: flex; gap: 6px; align-items: center; min-width: 0; white-space: nowrap; }
.immersiveCourse > span { overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
.immersiveCourse small { color: var(--text-muted); font-size: 13px; }
.immersiveTopbar button, .immersiveFooter button, .immersiveModeTools button, .immersivePanel header button { min-width: 40px; min-height: 40px; display: inline-flex; align-items: center; justify-content: center; padding: 8px; border: 0; border-radius: 10px; background: transparent; }
.immersiveTools { display: flex; align-items: center; gap: 4px; }
.immersiveTools .immersiveMore { display: none; }
.immersiveProgress { position: absolute; inset: auto 0 -1px; height: 3px; background: var(--border); }
.immersiveProgress i { display: block; height: 100%; width: 100%; background: var(--progress); transform-origin: left center; transition: transform 300ms ease; }
.immersiveMetrics { min-width: 0; height: 48px; display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 0 24px; overflow: hidden; font-size: 13px; color: var(--text-muted); white-space: nowrap; }
.immersiveMetricsLeft { display: flex; min-width: 0; align-items: center; gap: 10px; }
.immersiveMetricsLeft strong { margin-left: 10px; font-size: 18px; color: var(--text); }
.immersiveModeTools { display: flex; align-items: center; gap: 8px; padding: 2px 8px; background: var(--bg); border-radius: 16px; box-shadow: var(--practice-mode-shadow); }
.immersiveModeTools button { min-height: 36px; gap: 7px; }
.immersiveModeTools > button:first-child { background: var(--practice-mode-tint); color: var(--accent); }
.immersiveModeTools [aria-pressed='false'] { color: var(--text-muted); }
.immersiveMain { position: relative; min-width: 0; min-height: 0; width: 100%; max-width: 1480px; margin: 0 auto; padding: 0 clamp(16px, 4vw, 56px); display: flex; flex-direction: column; justify-content: center; overflow: hidden; text-align: center; }
.immersivePracticeNotice { position: absolute; inset: 12px 0 auto; min-height: 0; color: var(--text-muted); font-size: 13px; line-height: 1.4; }
.immersivePracticeNotice:empty { display: none; }
.immersivePracticeNotice p { margin: 3px 0; }
.immersivePracticeNotice button { margin-left: 10px; min-height: 32px; padding: 0 6px; border: 0; background: transparent; text-decoration: underline; text-underline-offset: 4px; }
.immersivePromptGroup { width: 100%; max-height: 100%; transform: translateY(min(4vh, 32px)); }
.immersiveChinese { margin: 0 0 var(--practice-prompt-gap); font-size: var(--practice-chinese-size); font-weight: 400; line-height: 1.45; overflow-wrap: anywhere; }
.immersivePromptGroup:has(.immersiveSentenceTyper.is-review-visible) > .immersiveChinese { display: none; }
.immersiveSentenceTyper { position: relative; border: 0; background: transparent; padding: 0; }
.immersiveSentencePrompt { display: none; }
.immersiveSentenceWords { --slot-gap: 12px; width: min(92vw, 1400px); margin: 0 auto; display: flex; justify-content: center; align-items: flex-end; gap: 24px var(--slot-gap); flex-wrap: wrap; font-size: clamp(28px, min(var(--practice-word-size), calc((min(92vw, 1400px) - var(--slot-gap-total, 0px)) / var(--slot-units, 1))), 56px); font-weight: 350; line-height: 1.32; letter-spacing: -.025em; }
.immersiveSentenceWords > span { display: contents; }
.immersiveWordSlot { position: relative; display: inline-block; min-width: min(100%, calc(var(--n) * .55em + .5em)); padding: 0 0 10px; overflow-wrap: anywhere; word-break: break-word; white-space: normal; }
.immersiveWordSlotTyped { color: var(--accent); }.immersiveWordSlotHint { color: var(--line, #d1d5db); }
.immersiveWordSlot[data-state='active'] .immersiveWordSlotTyped::after, .immersiveWordSlot[data-state='error'] .immersiveWordSlotTyped::after, .immersiveWordSlot[data-state='active'] .immersiveWordSlotHint::after, .immersiveWordSlot[data-state='error'] .immersiveWordSlotHint::after { content: ''; display: var(--slot-caret-visible, none); height: .82em; margin-left: .05em; border-left: 2px solid var(--accent); vertical-align: -.08em; }
.immersiveWordSlotUnderline { position: absolute; bottom: 0; left: 0; right: 0; height: 3px; background: var(--line); transform: scaleY(0.667); transform-origin: bottom; transition: background-color 150ms ease, transform 150ms ease; }
.immersiveWordSlot[data-state='active'] .immersiveWordSlotUnderline { transform: scaleY(1); background: var(--accent); }.immersiveWordSlot[data-state='done'] .immersiveWordSlotTyped { color: var(--done); }.immersiveWordSlot[data-state='error'] { animation: immersiveWrong 150ms ease-in-out; }.immersiveWordSlot[data-state='error'] .immersiveWordSlotUnderline { background: var(--error); animation: immersiveErrorLine 200ms ease-out forwards; }
@keyframes immersiveWrong { 30% { transform: translateX(-5px); } 65% { transform: translateX(5px); } } @keyframes immersiveErrorLine { from { background: var(--error); } to { background: var(--accent); } }
.immersiveSentenceNative { position: absolute; inset: auto auto 0 0; opacity: 0; width: 1px; height: 1px; padding: 0; border: 0; pointer-events: none; }
.immersiveSentenceStatus, .immersiveSentenceError, .immersiveLocalNotice { font-size: 14px; color: var(--text-muted); line-height: 1.6; margin-top: 18px; }
.immersiveReviewStage { animation: immersiveReviewDwell 300ms both; } /* 500ms reveal then semantic 300ms dwell gates auto-next. */
.immersiveReviewStage[data-paused='true'] { animation-play-state: paused; }
@keyframes immersiveReviewDwell { from { opacity: 1; } to { opacity: 1; } }
.immersiveReviewCards { display: flex; justify-content: center; align-items: stretch; flex-wrap: wrap; gap: 12px; }.immersiveReviewCard { position: relative; display: flex; gap: 10px; padding: 18px 14px 12px; border: 1px solid var(--review-color); border-radius: 12px; text-align: center; animation: immersiveReviewCardIn 180ms ease-out both; }.immersiveReviewRole { position: absolute; top: -10px; left: 50%; transform: translateX(-50%); padding: 1px 8px; border-radius: 99px; color: #fff; background: var(--review-color); font-size: 12px; white-space: nowrap; }.immersiveReviewWord { display: grid; min-width: 72px; gap: 3px; }.immersiveReviewWord small, .immersiveReviewWord em { color: var(--text-muted); font-size: 12px; font-style: normal; }.immersiveReviewWord strong { font-size: clamp(24px, 3vw, 40px); font-weight: 400; color: var(--text); }.immersiveReviewWord i { height: 3px; background: var(--review-word-color, var(--review-color)); }.immersiveReviewWord[data-tone='subject'] { --review-word-color: var(--review-subject); }.immersiveReviewWord[data-tone='predicate'] { --review-word-color: var(--review-predicate); }.immersiveReviewWord[data-tone='object'] { --review-word-color: var(--review-object); }.immersiveReviewWord[data-tone='indirect'] { --review-word-color: var(--review-indirect); }.immersiveReviewWord[data-tone='complement'] { --review-word-color: var(--review-complement); }.immersiveReviewWord[data-tone='modifier'] { --review-word-color: var(--review-modifier); }.immersiveReviewWord[data-tone='adverbial'] { --review-word-color: var(--review-adverbial); }.immersiveReviewWord[data-tone='word'] { --review-word-color: var(--review-word); }.immersiveReviewTranslation, .immersiveReviewFallback { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 22px 0 0; color: var(--text-muted); }.immersiveReviewTranslation button, .immersiveReviewFallback button { border: 0; background: transparent; color: var(--text-muted); }.immersiveReviewFallback { flex-wrap: wrap; animation: immersiveReviewCardIn 180ms ease-out both; }.immersiveReviewFallback p { margin: 0; }.immersiveReviewFallback p:first-child { color: var(--text-muted); }
@keyframes immersiveReviewCardIn { from { opacity: 0; transform: translateY(4px); } }
.immersiveSentenceError { color: var(--error); }
.immersivePreviousAnswer { height: 20px; max-width: min(92vw, 1400px); margin: 30px auto 0; display: flex; justify-content: center; gap: 6px; color: #9ca3af; font-size: 14px; font-weight: 400; line-height: 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.immersivePreviousAnswer span { overflow: hidden; text-overflow: ellipsis; }
.immersivePreviousAnswer.is-empty, .immersivePreviousAnswer.is-temporary { visibility: hidden; }
.immersiveFooter { display: flex; align-items: center; justify-content: space-between; min-width: 0; padding: 6px 20px max(6px, env(safe-area-inset-bottom)); color: var(--text-muted); font-size: 13px; }
.immersiveFooterKeys { display: flex; justify-content: center; gap: 12px; }
.immersiveFooterKeys button { min-height: 38px; gap: 6px; }
.immersivePractice kbd { padding: 2px 8px; color: var(--text); background: #f3f4f6; border: 1px solid var(--border); border-radius: 6px; font: 12px ui-monospace, SFMono-Regular, Consolas, monospace; white-space: nowrap; }
.immersivePanelBackdrop { position: fixed; z-index: 5; inset: 0; background: #11182733; display: flex; justify-content: flex-end; align-items: stretch; }
.immersivePanel { width: min(450px, 100%); height: 100%; padding: 20px; background: var(--bg); overflow: auto; color: var(--text); box-shadow: -12px 0 36px #0000001f; text-align: left; outline: 0; animation: immersivePanelIn 150ms ease-out; }
.immersivePanel:focus-visible { outline: 2px solid var(--accent); outline-offset: -4px; }
@keyframes immersivePanelIn { from { transform: translateX(16px); opacity: .5; } }
.immersivePanel-reading, .immersivePanel-compare { width: min(920px, 100%); }
.immersivePanel > header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 24px; }
.immersivePanel h2 { margin: 0; font-size: 20px; font-weight: 600; }
.immersivePanel p { line-height: 1.6; }
.immersivePanel ol, .immersivePanel ul, .immersivePanel dl { padding: 0; margin: 0; list-style: none; }
.immersivePanel li, .immersivePanel dl > div { padding: 12px 0; border-bottom: 1px solid var(--border); display: grid; gap: 6px; }
.immersivePanel li button { display: grid; gap: 5px; width: 100%; text-align: left; padding: 10px; min-height: 44px; border: 0; background: transparent; border-radius: 8px; }
.immersivePanel small, .immersivePanel > p { color: var(--text-muted); }
.immersivePanelActions { display: grid; gap: 4px; }
.immersivePanelActions button { text-align: left; min-height: 44px; border: 0; padding: 10px; background: transparent; border-radius: 8px; }
.immersiveSettings { display: grid; gap: 20px; }
.immersiveSettings label { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 44px; }
.immersiveSettings input, .immersiveSettings select { accent-color: var(--accent); }
.immersiveSettings select { max-width: 55%; padding: 8px; border: 1px solid var(--border); border-radius: 8px; color: inherit; background: var(--bg); }
.immersiveComparison { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
.immersiveComparison p { font-size: 24px; overflow-wrap: anywhere; }
.immersiveShortcutHelp > div { display: grid; grid-template-columns: 100px 1fr; gap: 12px; margin-bottom: 18px; }
.immersiveShortcutHelp dd { margin: 0; line-height: 1.5; }
/* Scoped legacy reset plus equal-or-higher manual-flow specificity. */
.immersivePractice .sessionShell, .immersivePractice .exerciseStage, .immersivePractice .studyTest, .immersivePractice .typingSentences, .immersivePractice .typingSentenceStage, .immersivePractice .typingSentenceContent, .immersivePractice .exerciseWithFeedback, .immersivePractice .manualFlowStage, .immersivePractice .wordFollowup, .immersivePractice .followupStageContent, .immersivePractice .followupSpellingContent, .immersivePractice .typingSentenceReveal, .immersivePractice .feedbackDock { width: auto; min-width: 0; min-height: 0; max-height: none; height: auto; margin: 0; padding: 0; background: transparent; border: 0; border-radius: 0; box-shadow: none; overflow: visible; }
.immersivePractice .sessionShell .exerciseWithFeedback.manualFlow { width: auto; min-height: 0; margin: 0; gap: 0; }
.immersivePractice .sessionShell .exerciseWithFeedback.manualFlow .manualFlowStage { width: auto; height: auto; min-height: 0; max-height: none; display: block; margin: 0; padding: 0; border-radius: 0; background: transparent; overflow: visible; }
.immersivePractice .sessionShell .exerciseWithFeedback.manualFlow .manualFlowStage .manualStageScroll, .immersivePractice .sessionShell .exerciseWithFeedback.manualFlow .manualFlowStage .followupStageContent { flex: none; min-height: 0; max-height: min(36vh, 340px); overflow: auto; padding: 0; }
.immersivePractice .sessionShell .exerciseWithFeedback.manualFlow .manualFlowStage .wordFollowup, .immersivePractice .sessionShell .exerciseWithFeedback.manualFlow .manualFlowStage .followupSpellingContent { height: auto; min-height: 0; max-height: none; overflow: visible; }
.immersivePractice .sessionShell .exerciseWithFeedback.manualFlow > .manualAttemptLog { margin: 0; }
.immersivePractice .sessionHeader, .immersivePractice .studyTest > header, .immersivePractice .studyTest > h1, .immersivePractice .studyTest > .studyType, .immersivePractice .studyTest > .studyInstruction, .immersivePractice .studyTest > .studyLocalNotice, .immersivePractice .typingSentences > header, .immersivePractice .typingSentenceProgress, .immersivePractice .typingSentenceStage > h1, .immersivePractice .typingSentenceInstruction, .immersivePractice .typingSentenceKicker, .immersivePractice .sentencePreviousSpacer, .immersivePractice .manualFeedbackPrompt, .immersivePractice .wordFollowupInstruction, .immersivePractice .wordFollowupStageHeading, .immersivePractice .followupPreviousAnswer, .immersivePractice .manualAttemptLog { display: none; }
.immersivePractice .feedbackDockMain, .immersivePractice .readingFooter, .immersivePractice .wordFollowupActions { justify-content: center; }
.immersivePractice .feedbackContinue, .immersivePractice .readingFooter, .immersivePractice .wordFollowupActions { margin-top: 18px; }
@media (max-width: 1023px) { .immersivePractice { --practice-word-size: clamp(32px, 4vw, 40px); }.immersiveMetrics { padding-inline: 14px; }.immersiveMetricsLeft { gap: 7px; }.immersiveMetricsLeft strong { font-size: 16px; margin-left: 4px; }.immersiveModeTools { gap: 4px; }.immersiveModeTools > button:not(:first-child), .immersiveModeTools > span { display: none; } }
@media (max-width: 767px) { .immersivePractice { --practice-chinese-size: clamp(22px, 6vw, 28px); --practice-prompt-gap: clamp(28px, 5vh, 40px); }.immersiveTopbar { padding-inline: 8px; gap: 4px; }.immersiveCourse { gap: 0; font-size: 14px; }.immersiveCourse small { font-size: 11px; }.immersiveTools { gap: 0; }.immersiveTools > button:not(.immersiveMore) { display: none; }.immersiveTools > .immersiveMore { display: inline-flex; }.immersiveMetrics { font-size: 11px; }.immersiveMetricsLeft span:nth-last-child(-n + 2) { display: none; }.immersiveFooter { padding-inline: 10px; }.immersiveFooterKeys { display: none; }.immersivePanel { width: 100%; }.immersiveComparison { grid-template-columns: 1fr; gap: 16px; } }
@media (max-height: 599px) { .immersivePromptGroup { transform: translateY(0); }.immersiveChinese { margin-bottom: clamp(20px, 4vh, 32px); }.immersivePreviousAnswer { margin-top: 20px; }.immersiveSentenceStatus, .immersiveSentenceError { margin-top: 10px; } }
@media (prefers-color-scheme: dark) { .immersivePractice { --bg: #111418; --text: #f3f4f6; --text-muted: #a3acb9; --border: #49515d; --practice-hover: #263244; --success: #4ade80; --progress: #4ade80; --error: #f87171; --practice-mode-tint: #21344e; --practice-mode-shadow: 0 3px 12px #00000030; color-scheme: dark; }.immersivePractice kbd { background: #1b2027; } }
@media (prefers-reduced-motion: reduce) {
  .immersivePractice *, .immersivePractice *::before, .immersivePractice *::after { animation: none !important; transition: none !important; }
  /* Keep lifecycle animation events: the dwell is motionless but remains 300ms. */
  .immersivePractice .immersiveReviewStage { animation: immersiveReviewDwell 300ms linear both !important; }
  .immersivePractice .immersiveReviewStage[data-paused='true'] { animation-play-state: paused !important; }
  .immersivePractice .immersiveWordSlot[data-state='error'] .immersiveWordSlotUnderline { animation: immersiveErrorLine 200ms linear forwards !important; }
}
````

<!-- file: src/testSetup.ts -->
````ts
import { vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom omits AnimationEvent. Install the smallest DOM-compatible constructor
// before ReactDOM is imported so onAnimationEnd remains testable through real
// animationend propagation; production browsers provide their own constructor.
vi.hoisted(() => {
  const BaseEvent = typeof window !== 'undefined' ? window.Event : undefined
  if (BaseEvent && typeof (window as Window & { AnimationEvent?: unknown }).AnimationEvent === 'undefined') {
    class TestAnimationEvent extends BaseEvent {
      readonly animationName: string
      constructor(type: string, init: EventInit & { animationName?: string } = {}) {
        super(type, init)
        this.animationName = init.animationName ?? ''
      }
    }
    Object.defineProperty(window, 'AnimationEvent', { configurable: true, value: TestAnimationEvent })
    Object.defineProperty(globalThis, 'AnimationEvent', { configurable: true, value: TestAnimationEvent })
  }
})

afterEach(() => cleanup())
````

