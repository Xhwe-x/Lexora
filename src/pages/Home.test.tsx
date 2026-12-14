import App from '../App'
import { Sidebar, type Page } from '../components/Sidebar'
import { Review } from '../components/Review'
import { My } from './My'
import { STORAGE_KEYS } from '../lib/storageKeys'
import { todayKey } from '../lib/calendar'
import { navigateApp, openAppMenu, openCourseConfiguration, seedCompletedOnboarding } from '../phase1TestUtils'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Home } from './Home'
import type { LearningDayRecord } from '../learning/learningHistory'
import type { Word } from '../features/words/types'

function typingWord(index: number, level: Word['level'] = 'A1'): Word {
  return { id: `typing-${index}`, en: `word${index}`, zh: `词${index}`, example: `Use word${index}.`, exampleZh: `使用词${index}。`, level, category: '学习' }
}

const sixTypingWords = Array.from({ length: 6 }, (_, index) => typingWord(index + 1))
const groupedTypingWords = [...Array.from({ length: 10 }, (_, index) => typingWord(index + 1)), typingWord(11, 'B1')]

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
})

test('Home leaves an active daily session untouched and writes no manual draft on mount', async () => {
  const snapshot = seedHomeSession('daily')
  render(<App />)
  expect(await screen.findByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  await openAppMenu(userEvent.setup())
  expect(screen.getByRole('button', { name: '继续今日学习（0/1）' })).toBeTruthy()
  await waitFor(() => {
    const restored = JSON.parse(localStorage.getItem(STORAGE_KEYS.activeSession)!)
    expect(restored.id).toBe(snapshot.id)
    expect(restored.mode).toBe('daily')
    expect(restored.queue).toEqual(snapshot.queue)
  })
})

test('due counts remain visible in Review after supporting content moves off Home', () => {
  render(<Review allWords={sixTypingWords} progress={{}} history={[]} dueWords={sixTypingWords.slice(0, 3)} readerInteractions={[]} onStart={() => undefined} onGoReader={() => undefined} onGoWords={() => undefined}/>)
  expect(screen.getByRole('heading', { name: '3 个词现在值得复习' })).toBeTruthy()
  expect(screen.getByText(/3 个到期/)).toBeTruthy()
})

test('Home starts direct word typing without placement and forwards level and count', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  const onStart = vi.fn()
  render(<Home dueCount={2} newWords={[]} allWords={[typingWord(1, 'A2')]} progress={{}} completedToday={false} onStart={onStart} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('button', { name: '练习难度' }))
  await user.click(screen.getByRole('option', { name: 'A2' }))
  await user.click(screen.getByRole('button', { name: '减少练习数量' }))
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(onStartTyping).toHaveBeenCalledWith('words', 'A2', 5, 0)
  expect(onStart).not.toHaveBeenCalled()
})

test('Home forwards the second group and exposes the final partial group', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  render(<Home dueCount={0} newWords={[]} allWords={sixTypingWords} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('button', { name: '减少练习数量' }))
  await user.click(screen.getByRole('button', { name: '下一组' }))

  expect(screen.getByText('第 2 / 2 组')).toBeTruthy()
  expect(screen.getByText('本组 1 个')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(onStartTyping).toHaveBeenCalledWith('words', 'all', 5, 1)
})

test('Home resets the group when count or level changes and reports a small B1 group accurately', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  render(<Home dueCount={0} newWords={[]} allWords={groupedTypingWords} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('button', { name: '减少练习数量' }))
  await user.click(screen.getByRole('button', { name: '下一组' }))
  await user.click(screen.getByRole('button', { name: '增加练习数量' }))
  expect(screen.getByText('第 1 / 2 组')).toBeTruthy()
  expect(screen.getByText('本组 10 个')).toBeTruthy()

  await user.click(screen.getByRole('button', { name: '下一组' }))
  await user.click(screen.getByRole('button', { name: '练习难度' }))
  await user.click(screen.getByRole('option', { name: 'B1' }))

  expect(screen.getByText('第 1 / 1 组')).toBeTruthy()
  expect(screen.getByText('本组 1 个')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(onStartTyping).toHaveBeenCalledWith('words', 'B1', 10, 0)
})

test('Home hides word-only controls for sentence typing and forwards the sentence mode', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  render(<Home dueCount={0} newWords={[]} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('radio', { name: '句子' }))
  expect(screen.queryByRole('button', { name: '练习难度' })).toBeNull()
  expect(screen.queryByRole('group', { name: '练习数量' })).toBeNull()
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(onStartTyping).toHaveBeenCalledWith('sentences', 'all', 6, 0)
})

test('selecting a group immediately launches manual practice and closes the panel without replacing SRS', async () => {
  const user = userEvent.setup()
  const snapshot = seedHomeSession('review')
  render(<App />)
  await openCourseConfiguration(user)
  await user.click(screen.getByRole('button', { name: '下一组' }))
  await user.click(screen.getByRole('button', { name: '练习这一组单词' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  const manual = JSON.parse(localStorage.getItem(STORAGE_KEYS.manualSession)!)
  expect(manual.reviewReason).toBe('manual')
  expect(manual.queue[0].wordId).not.toBe('ability')
  const restored = JSON.parse(localStorage.getItem(STORAGE_KEYS.activeSession)!)
  expect(restored.id).toBe(snapshot.id)
  expect(restored.queue).toEqual(snapshot.queue)
})

test('course configuration has an accessible name without the old dashboard or date copy', () => {
  render(<Home now={new Date(2026, 8, 7, 9, 30)} dueCount={0} newWords={[]} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined}/>)
  expect(screen.getByRole('region', { name: '课程与练习设置' })).toBeTruthy()
  expect(screen.queryByText(/2026/)).toBeNull()
  expect(screen.queryByRole('textbox')).toBeNull()
})

test('the navigation drawer retains all supporting learning destinations', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Sidebar page="home" onChange={onChange}/>)
  for (const [label, page] of [['单词学习', 'words'], ['阅读练习', 'reader'], ['复习巩固', 'review'], ['学习统计 / 全局设置', 'my']] as const) {
    await openAppMenu(user)
    await user.click(screen.getByRole('button', { name: label }))
    expect(onChange).toHaveBeenLastCalledWith(page satisfies Page)
  }
  expect(onChange).toHaveBeenCalledTimes(4)
})

test('the drawer can start the first guided session without replacing the default typing UI', async () => {
  const user = userEvent.setup()
  render(<App />)
  expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy()
  await openAppMenu(user)
  await user.click(screen.getByRole('button', { name: '开始今日学习' }))
  await waitFor(() => expect(window.location.hash).toBe('#/placement'))
})

test('free review stays reachable without changing an already completed daily plan', async () => {
  const user = userEvent.setup()
  const completion = JSON.stringify({ date: todayKey(), completed: true })
  localStorage.setItem(STORAGE_KEYS.dailyCompletion, completion)
  localStorage.setItem(STORAGE_KEYS.dailyPlan, JSON.stringify({ date: todayKey(), count: 10, wordIds: ['ability'] }))
  render(<App />)
  await navigateApp(user, 'review')
  expect(await screen.findByRole('heading', { name: '让所学的知识，留在记忆里' })).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.dailyCompletion)).toBe(completion)
})

test('Home disables an empty word pool and recovers to all levels', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  render(<Home dueCount={0} newWords={[]} allWords={[typingWord(1, 'A1')]} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('button', { name: '练习难度' }))
  await user.click(screen.getByRole('option', { name: 'B1' }))
  const start = screen.getByRole('button', { name: '加入学习列表' }) as HTMLButtonElement
  expect(start.disabled).toBe(true)
  expect(document.querySelector('.typingHomeRecovery')?.textContent).toContain('这个难度暂时没有可练单词。')
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(onStartTyping).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: '查看全部难度' }))
  expect((screen.getByRole('button', { name: '加入学习列表' }) as HTMLButtonElement).disabled).toBe(false)
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(onStartTyping).toHaveBeenCalledWith('words', 'all', 10, 0)
})

test('Home sends the selected word-only group to the manual practice entry', async () => {
  const user = userEvent.setup()
  const onStartManualPractice = vi.fn()
  const group = [typingWord(1), typingWord(2)]
  const existingProgress = { status: 'learning' as const, correct: 4, wrong: 1, correctStreak: 2, nextReviewAt: '2099-01-01T00:00:00.000Z', lastReviewedAt: '2026-10-01T00:00:00.000Z' }
  render(<Home dueCount={0} newWords={[]} allWords={group} progress={{ [group[0].id]: existingProgress }} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartManualPractice={onStartManualPractice}/>)

  await user.click(screen.getByRole('button', { name: '练习这一组单词' }))

  expect(onStartManualPractice).toHaveBeenCalledTimes(1)
  expect(onStartManualPractice).toHaveBeenCalledWith(group.map(word => word.id))
})

test('Home keeps the manual entry available while an active session is present for App to resume', async () => {
  const user = userEvent.setup()
  const onStartManualPractice = vi.fn()
  const activeSession = { version: 1 as const, id: 'active-review', date: '2026-10-20', mode: 'review' as const, queue: [], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-10-20T10:00:00.000Z', updatedAt: '2026-10-20T10:01:00.000Z' }
  const group = [typingWord(1)]
  render(<Home dueCount={0} newWords={[]} allWords={group} progress={{}} completedToday={false} activeSession={activeSession} onResume={() => undefined} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartManualPractice={onStartManualPractice}/> )

  await user.click(screen.getByRole('button', { name: '练习这一组单词' }))

  expect(onStartManualPractice).toHaveBeenCalledWith([group[0].id])
  expect(activeSession.id).toBe('active-review')
  expect(screen.queryByRole('textbox')).toBeNull()
})

test('the statistics page retains evidence-based weekly activity after Home is folded', () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 8, 9, 9, 30))
  const learningHistory: LearningDayRecord[] = [
    { date: '2026-09-07', coreExercises: 1, reviewEvents: 0, learnedWordIds: [], readerWordIds: [] },
    { date: '2026-09-08', coreExercises: 0, reviewEvents: 0, learnedWordIds: [], readerWordIds: [] },
    { date: '2026-09-09', coreExercises: 0, reviewEvents: 0, learnedWordIds: ['word-1'], readerWordIds: [] }
  ]
  render(<My allWords={[]} progress={{}} reviewHistory={[]} learningHistory={learningHistory} dailyCount={8} maxDaily={20} onCount={() => undefined} onReset={() => undefined} onStartToday={() => undefined} onGoReader={() => undefined}/>)
  const days = document.querySelector('.weekStrip')!.children
  expect(days[0].classList.contains('active')).toBe(true)
  expect(days[1].classList.contains('active')).toBe(false)
  expect(days[2].classList.contains('active')).toBe(true)
  expect(days[2].classList.contains('selected')).toBe(true)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  window.history.replaceState(null, '', location.pathname + '#/')
})

function seedHomeSession(mode: 'daily' | 'review') {
  const snapshot = {
    version: 1, id: `existing-home-${mode}`, date: todayKey(), mode,
    reviewReason: 'scheduled',
    queue: [{ id: 'existing-ability', wordId: 'ability', exerciseType: 'typing', source: 'scheduled-review', reviewReason: 'scheduled', skill: 'recall', attempt: 0, earliestStep: 0, core: true }],
    coreTotal: 1, completedCore: 0, step: 0, results: {},
    startedAt: '2026-10-01T10:00:00.000Z', updatedAt: '2026-10-01T10:01:00.000Z'
  }
  localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify(snapshot))
  return snapshot
}
