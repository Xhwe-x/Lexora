import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App'
import { sentenceLessons } from './features/sentences/data'
import { words } from './data/words'
import { getTypingPool } from './features/typing/pool'
import { getPlacementQuestions, scorePlacement } from './learning/placement'
import { todayKey } from './lib/calendar'
import { STORAGE_KEYS } from './lib/storageKeys'
import { navigateApp, openAppMenu, seedCompletedOnboarding } from './phase1TestUtils'

const read = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')
const wordInput = () => screen.findByRole('textbox', { name: /^输入英文单词/ })

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
  window.history.replaceState(null, '', '#/')
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, '', '#/')
})

test('the full daily workflow runs intro, choice and typing then clears only SRS', async () => {
  const questions = getPlacementQuestions()
  const profile = scorePlacement(questions, questions.map(q => ({ questionId: q.id, answer: q.answer, correct: true, elapsedMs: 1200 })), 'daily')
  localStorage.setItem(STORAGE_KEYS.placementProfile, JSON.stringify(profile))
  localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify({ dailyCount: 1 }))
  localStorage.setItem(STORAGE_KEYS.dailyPlan, JSON.stringify({ date: todayKey(), count: 1, wordIds: ['ability'] }))
  const user = userEvent.setup()
  render(<App/>)
  await wordInput()
  expect(read(STORAGE_KEYS.manualSession)).toBeNull()
  await openAppMenu(user)
  await user.click(screen.getByRole('button', { name: '开始今日学习' }))
  const next = await screen.findByRole('button', { name: /^继续.*Enter/ })
  expect(read(STORAGE_KEYS.activeSession)).toMatchObject({ mode: 'daily', coreTotal: 3 })
  await user.click(next)
  const options = await screen.findByRole('group', { name: '英文选项' })
  await user.click(within(options).getByRole('button', { name: /ability$/i }))
  await user.click(screen.getByRole('button', { name: /确认答案/ }))
  await user.click(screen.getByRole('button', { name: /^继续.*Enter/ }))
  await user.type(await wordInput(), 'ability')
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: /^继续.*Enter/ }))
  await screen.findByRole('heading', { name: '今天这一组完成了' })
  await waitFor(() => expect(read(STORAGE_KEYS.activeSession)).toBeNull())
  expect(read(STORAGE_KEYS.manualSession)).toBeNull()
  expect(read(STORAGE_KEYS.dailyCompletion)).toEqual({ date: todayKey(), completed: true })
  expect(read(STORAGE_KEYS.reviewHistory)).toMatchObject([
    { wordId: 'ability', exerciseType: 'choice', result: 'pass' },
    { wordId: 'ability', exerciseType: 'typing', result: 'pass' }
  ])
  expect(read(STORAGE_KEYS.progress).ability.correct).toBeGreaterThan(0)
}, 20_000)

test('SRS exit, Home free input, dual evidence and resuming via Review preserve independent drafts', async () => {
  const saved = {
    version: 1, mode: 'review', id: 'scheduled-A', date: todayKey(), reviewReason: 'scheduled',
    queue: [{ id: 'review:ability:0', wordId: 'ability', exerciseType: 'typing', source: 'scheduled-review',
      reviewReason: 'scheduled', skill: 'recall', attempt: 0, earliestStep: 0, core: true }],
    step: 1, coreTotal: 2, completedCore: 1, results: {},
    startedAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  }
  localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify(saved))
  window.history.replaceState(null, '', '#/session')
  const user = userEvent.setup()
  render(<App/>)
  await wordInput()
  await openAppMenu(user)
  await user.click(screen.getByRole('button', { name: /退出练习/ }))
  await user.click(await screen.findByRole('button', { name: '保留进度退出' }))
  await wordInput()
  expect(read(STORAGE_KEYS.manualSession)).toBeNull()
  const priorSrs = localStorage.getItem(STORAGE_KEYS.activeSession)
  const priorProgress = localStorage.getItem(STORAGE_KEYS.progress)
  await user.click(screen.getByRole('button', { name: '练习设置' }))
  const settings = within(await screen.findByRole('dialog', { name: '练习设置' }))
  expect(settings.queryByRole('checkbox', { name: '显示长度' })).toBeNull()
  await user.click(settings.getByRole('button', { name: '作答方式' }))
  await user.click(await screen.findByRole('option', { name: '自由输入' }))
  expect((settings.getByRole('checkbox', { name: '显示长度' }) as HTMLInputElement).checked).toBe(false)
  await user.click(settings.getByRole('button', { name: '关闭面板' }))
  const target = getTypingPool(words, 'all')[0]
  await user.type(await wordInput(), target.en)
  await user.keyboard('{Enter}')
  expect(read(STORAGE_KEYS.reviewHistory)).toMatchObject([{
    wordId: target.id, reviewReason: 'manual', skill: 'spelling', exerciseType: 'typing',
    independent: true, assists: [], result: 'pass'
  }])
  const priorManual = read(STORAGE_KEYS.manualSession)
  expect(priorManual).toMatchObject({ reviewReason: 'manual', pendingFeedback: { result: 'right' } })
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(priorSrs)
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(priorProgress)
  await navigateApp(user, 'my')
  const signals = within(await screen.findByLabelText('近期练习信号'))
  for (const label of ['主动回忆', '拼写']) {
    expect(signals.getByText(label).parentElement?.textContent).toContain('1 次可观察练习')
    const bar = signals.getByRole('meter', { name: label + '样本量' })
    expect(bar.getAttribute('aria-valuenow')).toBe('1')
    expect(bar.querySelector('span')?.style.width).toBe('20%')
  }
  await navigateApp(user, 'review')
  await user.click(await screen.findByRole('button', { name: '继续复习' }))
  await wordInput()
  expect(read(STORAGE_KEYS.activeSession)).toMatchObject({ id: saved.id, queue: saved.queue, completedCore: 1 })
  expect(read(STORAGE_KEYS.manualSession)).toEqual(priorManual)
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(priorProgress)
}, 20_000)

test('dirty sentence practice confirms navigation chosen from the nested course configuration', async () => {
  window.history.replaceState(null, '', '#/sentences')
  const user = userEvent.setup()
  render(<App/>)
  const input = await screen.findByRole('textbox', { name: /^输入英文目标句/ })
  await user.type(input, sentenceLessons[0].en.slice(0, 3))
  await user.click(screen.getByRole('button', { name: '课程菜单' }))
  await user.click(screen.getByRole('button', { name: '课程与练习设置' }))
  await user.click(await screen.findByRole('button', { name: '录入学习内容' }))
  const dialog = screen.queryByRole('dialog', { name: '确认退出句子练习' })
  expect(dialog).not.toBeNull()
  await user.click(within(dialog!).getByRole('button', { name: '退出练习' }))
  expect(await screen.findByRole('heading', { level: 1, name: '录入学习内容' })).toBeTruthy()
})
