import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { useImmersivePreferences, IMMERSIVE_PREFERENCES_KEY } from './features/typing/immersivePreferences'
import { usePracticePreferences, PRACTICE_PREFERENCES_KEY } from './components/typing/usePracticePreferences'
import { words } from './data/words'
import { defaultReaderContent } from './features/reader/catalog'
import { createArticleReviewPack } from './features/reader/reviewPack'
import type { ActiveSessionSnapshot } from './learning/activeSession'
import { getTypingPool } from './features/typing/pool'
import { getPlacementQuestions, scorePlacement } from './learning/placement'
import { todayKey } from './lib/calendar'
import { SESSION_STORAGE_KEYS, STORAGE_KEYS } from './lib/storageKeys'
import { openAppMenu, seedCompletedOnboarding } from './phase1TestUtils'

beforeEach(() => { localStorage.clear(); seedCompletedOnboarding(); history.replaceState(null, '', '#/') })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); history.replaceState(null, '', '#/') })

test('opening a second practice tab does not write defaults; deliberate preference changes still write', () => {
  const setItem = vi.spyOn(Storage.prototype, 'setItem')
  const first = renderHook(() => ({ immersive: useImmersivePreferences(), practice: usePracticePreferences() }))
  const second = renderHook(() => ({ immersive: useImmersivePreferences(), practice: usePracticePreferences() }))
  expect(setItem).not.toHaveBeenCalled()
  act(() => { second.result.current.immersive.setMode('hard'); first.result.current.practice.setSoundVolume(.3) })
  expect(setItem.mock.calls.map(([key]) => key)).toEqual([IMMERSIVE_PREFERENCES_KEY, PRACTICE_PREFERENCES_KEY])
  expect(JSON.parse(localStorage.getItem(IMMERSIVE_PREFERENCES_KEY)!)).toMatchObject({ mode: 'hard' })
  expect(JSON.parse(localStorage.getItem(PRACTICE_PREFERENCES_KEY)!)).toMatchObject({ soundVolume: .3 })
})

test('a daily choice submitted after midnight switches days without a false save error or grading', async () => {
  vi.setSystemTime(new Date(2026, 11, 13, 23, 59, 55))
  const questions = getPlacementQuestions()
  const profile = scorePlacement(questions, questions.map(q => ({ questionId: q.id, answer: q.answer, correct: true, elapsedMs: 1000 })), 'daily')
  localStorage.setItem(STORAGE_KEYS.placementProfile, JSON.stringify(profile))
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify({ dailyCount: 1 }))
  localStorage.setItem(STORAGE_KEYS.dailyPlan, JSON.stringify({ date: todayKey(), count: 1, wordIds: ['ability'] }))
  const user = userEvent.setup()
  render(<App/>)
  await screen.findByRole('textbox', { name: /^输入英文单词/ })
  await openAppMenu(user)
  await user.click(screen.getByRole('button', { name: '开始今日学习' }))
  await user.click(await screen.findByRole('button', { name: /^继续.*Enter/ }))
  const options = await screen.findByRole('group', { name: '英文选项' })
  await user.click(within(options).getByRole('button', { name: /ability$/ }))
  const submit = screen.getByRole('button', { name: /确认答案.*Enter/ })
  const active = JSON.parse(localStorage.getItem(STORAGE_KEYS.activeSession)!)
  expect(active).toMatchObject({ mode: 'daily', date: '2026-12-13', completedCore: 1 })
  expect(active.queue[0]).toMatchObject({ exerciseType: 'choice', wordId: 'ability' })
  vi.setSystemTime(new Date(2026, 11, 14, 0, 0, 5))
  await user.click(submit)
  const dialog = await screen.findByRole('dialog', { name: '新的一天开始了' })
  expect(dialog.textContent).toContain('已作答的记录仍然保留')
  expect(screen.queryByText(/本次作答尚未保存|本次作答未能保存/)).toBeNull()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.activeSession) ?? 'null')).toBeNull()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.reviewHistory) ?? '[]')).toEqual([])
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.progress) ?? '{}')).toEqual({})
  await user.click(within(dialog).getByRole('button', { name: '知道了' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '新的一天开始了' })).toBeNull())
})

test('a genuine cross-tab change warns only on changed managed data', async () => {
  render(<App/>)
  await screen.findByRole('textbox', { name: /^输入英文单词/ })
  fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEYS.progress, oldValue: '{}', newValue: '{}' }))
  expect(screen.queryByRole('dialog', { name: '其他标签页更改了学习数据' })).toBeNull()
  fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEYS.progress, oldValue: '{}', newValue: '{"ability":{}}' }))
  const dialog = await screen.findByRole('dialog', { name: '其他标签页更改了学习数据' })
  expect(within(dialog).getByRole('button', { name: '暂不刷新' })).toBeTruthy()
})

test('the Home manual draft retains its actual opening date when first typed after midnight', async () => {
  vi.setSystemTime(new Date(2026, 11, 13, 23, 59, 55))
  const user = userEvent.setup()
  render(<App/>)
  const input = await screen.findByRole('textbox', { name: /^输入英文单词/ })
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  vi.setSystemTime(new Date(2026, 11, 14, 0, 0, 5))
  await user.type(input, getTypingPool(words, 'all')[0].en)
  await user.keyboard('{Enter}')
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.manualSession)!)).toMatchObject({ date: '2026-12-13', reviewReason: 'manual' })
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBeNull()
})

const scheduledFixture = (): ActiveSessionSnapshot => ({
  version: 1, mode: 'review', id: 'batch-one-scheduled', date: todayKey(), reviewReason: 'scheduled',
  queue: [{ id: 'review:ability:0', wordId: 'ability', exerciseType: 'typing', source: 'scheduled-review',
    reviewReason: 'scheduled', skill: 'recall', attempt: 0, earliestStep: 0, core: true }],
  step: 0, coreTotal: 1, completedCore: 0, results: {}, startedAt: new Date().toISOString(), updatedAt: new Date().toISOString()
})

test('Reader handoff conflict dismissal preserves the original SRS draft and the review pack', async () => {
  const pack = createArticleReviewPack({ contentId: defaultReaderContent.id, title: defaultReaderContent.title,
    savedWordIds: ['ability'], prompts: [{ id: 'cloze', type: 'cloze', prompt: '_____ matters.', answer: 'Ability',
      wordId: 'ability', contextSentence: 'Ability matters.', skill: 'context' }] })
  const storedPack = JSON.stringify(pack), storedSrs = JSON.stringify(scheduledFixture())
  localStorage.setItem(STORAGE_KEYS.readerReviewPack, storedPack)
  localStorage.setItem(STORAGE_KEYS.activeSession, storedSrs)
  history.replaceState(null, '', '#/reader')
  const user = userEvent.setup()
  render(<App/>)
  await user.type(await screen.findByLabelText('你的答案', {}, { timeout: 6000 }), 'ability')
  await user.click(screen.getByRole('button', { name: '检查答案' }))
  await user.click(screen.getByRole('button', { name: '继续' }))
  await user.click(screen.getByRole('button', { name: /完成并进入复习/ }))
  const dialog = await screen.findByRole('dialog', { name: '要切换学习任务吗？' })
  expect(within(dialog).getByRole('button', { name: '放弃并开始新任务' })).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: '要切换学习任务吗？' })).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).toBe(storedPack)
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(storedSrs)
}, 15_000)

test('review discard preserves the current draft on Cancel and clears only after confirmation', async () => {
  const storedSrs = JSON.stringify(scheduledFixture())
  localStorage.setItem(STORAGE_KEYS.activeSession, storedSrs)
  history.replaceState(null, '', '#/review')
  const user = userEvent.setup()
  render(<App/>)
  const discard = await screen.findByRole('button', { name: '放弃上次进度' })
  await user.click(discard)
  let dialog = screen.getByRole('dialog', { name: '放弃上次复习进度？' })
  await user.click(within(dialog).getByRole('button', { name: '取消' }))
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(storedSrs)
  await user.click(discard)
  dialog = screen.getByRole('dialog', { name: '放弃上次复习进度？' })
  await user.click(within(dialog).getByRole('button', { name: '确认放弃' }))
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
})

test('failed removal preserves the previous Review draft in both storage and the offered recovery backup', async () => {
  const storedSrs = JSON.stringify(scheduledFixture())
  localStorage.setItem(STORAGE_KEYS.activeSession, storedSrs)
  history.replaceState(null, '', '#/review')
  const remove = Storage.prototype.removeItem
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key: string) {
    if (key === STORAGE_KEYS.activeSession) throw new Error('synthetic storage failure')
    remove.call(this, key)
  })
  const user = userEvent.setup()
  render(<App/>)
  await user.click(await screen.findByRole('button', { name: '放弃上次进度' }, { timeout: 5000 }))
  await user.click(within(screen.getByRole('dialog', { name: '放弃上次复习进度？' })).getByRole('button', { name: '确认放弃' }))
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(storedSrs)
  expect(await screen.findByRole('heading', { name: '学习记录需要先恢复' })).toBeTruthy()
  const download = vi.fn((blob: Blob) => { void blob; return 'blob:test-recovery' })
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: download })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  await user.click(screen.getByRole('button', { name: '下载当前恢复备份' }))
  const blob = download.mock.calls.at(-1)?.[0]
  expect(blob).toBeInstanceOf(Blob)
  const snapshot = JSON.parse(await blob!.text())
  expect(snapshot.activeSession ?? snapshot.state?.activeSession).toMatchObject({ id: 'batch-one-scheduled' })
}, 15_000)

test('opening a new tab with a reconciled daily plan and completion does not rewrite either key', async () => {
  const date = todayKey()
  localStorage.setItem(STORAGE_KEYS.dailyPlan, JSON.stringify({ date, count: 1, wordIds: ['ability'] }))
  localStorage.setItem(STORAGE_KEYS.dailyCompletion, JSON.stringify({ date, completed: false }))
  const setItem = vi.spyOn(Storage.prototype, 'setItem')
  render(<App/>)
  await screen.findByRole('textbox', { name: /^输入英文单词/ })
  expect(setItem.mock.calls.map(([key]) => key)).not.toContain(STORAGE_KEYS.dailyPlan)
  expect(setItem.mock.calls.map(([key]) => key)).not.toContain(STORAGE_KEYS.dailyCompletion)
})

test.each([STORAGE_KEYS.vocabularyFilters, STORAGE_KEYS.syncServiceUrl])('cross-tab UI-only updates to %s do not interrupt practice', async key => {
  render(<App/>)
  await screen.findByRole('textbox', { name: /^输入英文单词/ })
  fireEvent(window, new StorageEvent('storage', { key, oldValue: null, newValue: '"fixture"' }))
  expect(screen.queryByRole('dialog', { name: '其他标签页更改了学习数据' })).toBeNull()
})

test('cross-tab progress warnings default Enter to keeping the current draft', async () => {
  localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, JSON.stringify({ answerMode: 'free', mode: 'normal' }))
  const user = userEvent.setup()
  render(<App/>)
  const input = await screen.findByRole<HTMLInputElement>('textbox', { name: /^输入英文单词/ })
  await user.type(input, 'abi')
  expect(input.value).toBe('abi')

  fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEYS.progress, oldValue: '{}', newValue: '{"ability":{}}' }))
  const dialog = await screen.findByRole('dialog', { name: '其他标签页更改了学习数据' })
  const keep = within(dialog).getByRole('button', { name: '暂不刷新' })
  await waitFor(() => expect(document.activeElement).toBe(keep))
  await user.keyboard('{Enter}')
  expect(screen.queryByRole('dialog', { name: '其他标签页更改了学习数据' })).toBeNull()
  expect(input.value).toBe('abi')
})

test('confirmed reset still completes if the optional session-scoped placement cleanup is denied', async () => {
  history.replaceState(null, '', '#/my')
  localStorage.setItem(STORAGE_KEYS.theme, 'dark')
  const denied = new Error('synthetic sessionStorage denial')
  const captured: Error[] = []
  const capture = (event: ErrorEvent) => { if (event.error === denied) { captured.push(denied); event.preventDefault() } }
  window.addEventListener('error', capture)
  const remove = Storage.prototype.removeItem
  const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key: string) {
    if (this === window.sessionStorage && key === SESSION_STORAGE_KEYS.placementDraft) throw denied
    remove.call(this, key)
  })
  try {
    const user = userEvent.setup()
    render(<App/>)
    await user.click(await screen.findByText('数据与隐私', { selector: 'b' }))
    await user.click(screen.getByRole('button', { name: '重置所有记录' }))
    const dialog = screen.getByRole('dialog', { name: '重置学习记录？' })
    await user.click(within(dialog).getByRole('button', { name: '重置学习记录' }))
    expect(removeItem).toHaveBeenCalledWith(SESSION_STORAGE_KEYS.placementDraft)
    expect(localStorage.getItem(STORAGE_KEYS.onboardingComplete)).toBeNull()
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark')
    expect(captured).toEqual([])
  } finally {
    window.removeEventListener('error', capture)
  }
})

test('Dialog 1 blocks launching a replacement workflow when its predecessor cannot be removed', async () => {
  const stored = JSON.stringify(scheduledFixture())
  localStorage.setItem(STORAGE_KEYS.activeSession, stored)
  history.replaceState(null, '', '#/my')
  const remove = Storage.prototype.removeItem
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key: string) {
    if (this === window.localStorage && key === STORAGE_KEYS.activeSession) throw new Error('synthetic removal denial')
    remove.call(this, key)
  })
  const user = userEvent.setup()
  render(<App/>)
  await user.click(await screen.findByRole('button', { name: '重新测评' }))
  const dialog = screen.getByRole('dialog', { name: '要切换学习任务吗？' })
  await user.click(within(dialog).getByRole('button', { name: '放弃并开始新任务' }))
  expect(await screen.findByRole('heading', { name: '学习记录需要先恢复' })).toBeTruthy()
  expect(location.hash).toBe('#/my')
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(stored)
})
