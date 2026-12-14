import { navigateApp, openRecentAttempts, seedCompletedOnboarding } from './phase1TestUtils'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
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
  if (snapshot.reviewReason === 'manual') localStorage.setItem(STORAGE_KEYS.manualSession, JSON.stringify(snapshot))
  else {
    localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify(snapshot))
    window.history.replaceState(null, '', '#/session')
  }
}

async function openSeededSession() {
  const user = userEvent.setup()
  render(<App />)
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

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
})

afterEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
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
  expect(screen.queryByText('下一步正在准备。')).toBeNull()
  expect(await screen.findByText('错词重试')).toBeTruthy()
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

test('Home resumes a manual draft without creating an active SRS session', async () => {
  const snapshot = activeSession(baseItem)
  seedSession(snapshot)
  const beforeProgress = localStorage.getItem(STORAGE_KEYS.progress)
  render(<App />)

  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())

  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.manualSession) ?? '{}')).toMatchObject({
    id: snapshot.id,
    mode: snapshot.mode,
    reviewReason: snapshot.reviewReason,
    queue: snapshot.queue,
    coreTotal: snapshot.coreTotal,
    completedCore: snapshot.completedCore,
    step: snapshot.step,
    results: snapshot.results
  })
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(beforeProgress)
  expect(localStorage.getItem(STORAGE_KEYS.reviewHistory)).toBeNull()
})

test('fresh Home word-library practice enters the manual flow and leaves existing progress unchanged', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  localStorage.setItem(STORAGE_KEYS.progress, before)
  const user = userEvent.setup()
  render(<App />)

  const input = await waitFor(() => screen.getByRole('textbox', { name: /^输入英文单词/ }))
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  await user.type(input, 'ability')
  await user.keyboard('{Enter}')

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([expect.objectContaining({ source: 'practice', reviewReason: 'manual', result: 'pass', attempt: 0 })])
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.manualSession)!)).toMatchObject({ reviewReason: 'manual' })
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
    assists: ['live-color']
  })])
  await skipManualFollowup(user)
  expect(screen.getByText('本组练习完成了')).toBeTruthy()
})

test('a manual session with pending feedback remains continuable from Home', async () => {
  const item = { ...baseItem, id: 'practice:ability:typing:0:4' }
  seedSession(activeSession(item, { pendingFeedback: { itemId: item.id, result: 'wrong', submittedAnswer: 'abilty' } }))
  render(<App />)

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

  expect(screen.getByText('回忆正确')).toBeTruthy()
  await skipManualFollowup(user)

  await waitFor(() => expect(screen.getByText('本组练习完成了')).toBeTruthy())
})

test('manual redo of a weak word stays manual and leaves SRS progress untouched', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(baseItem, {
    queue: [{ ...baseItem, id: 'retry:ability:typing:2:2', source: 'retry', attempt: 2, core: false }], completedCore: 1, step: 2,
    results: { ability: { wordId: 'ability', coreAttempts: 1, corePasses: 0, retryAttempts: 0, retryPasses: 0, errorAttempts: 1, hadError: true, finalState: 'needs-review', gradedAttempts: 1, firstGradedCorrect: false } }
  }))
  const user = userEvent.setup()
  render(<App />)
  await screen.findByRole('textbox', { name: /^输入英文单词/ })
  await revealManualAndSubmit(user)
  await skipManualFollowup(user)
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  await screen.findByRole('button', { name: /再练错词/ })
  await user.click(screen.getByRole('button', { name: /再练错词/ }))
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([
    expect.objectContaining({ source: 'retry', reviewReason: 'manual', result: 'fail', attempt: 2 }),
    expect.objectContaining({ source: 'practice', reviewReason: 'manual', result: 'fail', attempt: 0 })
  ])
  await skipManualFollowup(user)
  await user.type(await screen.findByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  await skipManualFollowup(user)
  expect(await screen.findByText('错词加练完成了')).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before)
}, 15_000)

test('manual reveal records canonical answer assistance as a failed attempt without promoting progress', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(baseItem))
  const user = await openSeededSession()

  await revealManualAndSubmit(user)

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([expect.objectContaining({ source: 'practice', reviewReason: 'manual', result: 'fail', independent: false, revealed: true, assists: ['live-color', 'answer'] })])
  await openRecentAttempts(user)
  const recentDrawer = await screen.findByRole('dialog', { name: '最近手动作答' })
  expect(within(recentDrawer).getByText(/已显示答案/)).toBeTruthy()
  await user.click(within(recentDrawer).getByRole('button', { name: '关闭面板' }))
  await skipManualFollowup(user)
  expect(await screen.findByText('错词重试')).toBeTruthy()
})

test('manual answer reveal uses the existing answer reveal failure flow and keeps progress unchanged', async () => {
  const before = JSON.stringify({ ability: baseProgress })
  seedSession(activeSession(baseItem))
  const user = await openSeededSession()

  await revealManualAndSubmit(user)

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before))
  expect(storedHistory()).toEqual([expect.objectContaining({
    source: 'practice', reviewReason: 'manual', result: 'fail', independent: false, revealed: true,
    assists: ['live-color', 'answer']
  })])
  await openRecentAttempts(user)
  const recentDrawer = await screen.findByRole('dialog', { name: '最近手动作答' })
  expect(within(recentDrawer).getByText(/已显示答案/)).toBeTruthy()
  await user.click(within(recentDrawer).getByRole('button', { name: '关闭面板' }))
  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  const followupInput = await waitFor(() => screen.getByRole('textbox', { name: /^输入搭配拼写/ }))
  expect(document.activeElement).toBe(followupInput)
  await skipManualFollowup(user)
  expect(await screen.findByText('错词重试')).toBeTruthy()
})

async function runManualSecondChoiceRetry(user: ReturnType<typeof userEvent.setup>, correct: boolean) {
  const before = JSON.stringify({ ability: baseProgress })
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false }))
  seedSession(activeSession(baseItem))
  render(<App />)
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
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.manualSession) ?? '{}').queue?.[0]?.exerciseType).toBe('choice')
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

test('Home legacy manual retry without an item reason remains manual and does not schedule progress', async () => {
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

test('Home ordinary scheduled retry without an item reason still updates SRS progress', async () => {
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

test('choosing a different group clears the persisted manual draft before the new attempt', async () => {
  seedSession(activeSession(baseItem))
  const user = userEvent.setup()
  render(<App />)
  await navigateApp(user, 'words')
  const choose = await screen.findByRole('button', { name: /练习当前筛选的 .* 个词/ })
  const remove = vi.spyOn(Storage.prototype, 'removeItem')
  try {
    await user.click(choose)
    expect(remove).toHaveBeenCalledWith(STORAGE_KEYS.manualSession)
    expect(localStorage.getItem(STORAGE_KEYS.manualSession) ?? '').not.toContain('manual-practice-regression')
  } finally { remove.mockRestore() }
})
