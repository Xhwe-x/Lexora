import { fireEvent, render, screen, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App'
import { STORAGE_KEYS } from './lib/storageKeys'
import { seedCompletedOnboarding } from './phase1TestUtils'

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
})

async function onboardingDialog() {
  return screen.findByRole('dialog', { name: '欢迎来到 Lexora' })
}

test('fresh storage opens the four-step wizard, supports Enter and Escape, and persists completion', async () => {
  const user = userEvent.setup()
  render(<App />)

  const dialog = await onboardingDialog()
  expect(screen.getByLabelText('第 1 步，共 4 步')).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.onboardingComplete)).toBeNull()

  const next = within(dialog).getByRole('button', { name: '下一步' })
  await user.click(next)
  await user.keyboard('{Enter}')
  expect(screen.getByRole('heading', { name: '也可以练习句子' })).toBeTruthy()
  fireEvent.keyDown(screen.getByRole('dialog', { name: '也可以练习句子' }), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.onboardingComplete)!)).toBe(true)

  cleanup()
  render(<App />)
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '欢迎来到 Lexora' })).toBeNull())
})

test('now-add word and sentence open the correct tab, return to the next guide step, and finish practice', async () => {
  const user = userEvent.setup()
  render(<App />)

  await user.click(within(await onboardingDialog()).getByRole('button', { name: '下一步' }))
  await user.click(screen.getByRole('button', { name: '现在添加' }))
  expect(await screen.findByRole('dialog', { name: '添加学习内容' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '单词' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '关闭' }))
  expect(screen.getByRole('heading', { name: '也可以练习句子' })).toBeTruthy()

  await user.click(screen.getByRole('button', { name: '现在添加' }))
  const panel = await screen.findByRole('dialog', { name: '添加学习内容' })
  await user.click(within(panel).getByRole('button', { name: '句子' }))
  expect(within(panel).getByPlaceholderText('Give me a minute. | 给我一分钟。')).toBeTruthy()
  await user.click(within(panel).getByRole('button', { name: '关闭' }))

  await user.click(screen.getByRole('button', { name: '开始练习' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '可选的本地分析' })).toBeNull())
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.onboardingComplete)!)).toBe(true)
})

test('going straight from quick add to Study completes the guide', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(within(await onboardingDialog()).getByRole('button', { name: '下一步' }))
  await user.click(screen.getByRole('button', { name: '现在添加' }))
  const add = await screen.findByRole('dialog', { name: '添加学习内容' })
  await user.type(within(add).getByLabelText('输入内容'), 'ability 能力')
  await user.click(within(add).getByRole('button', { name: '确认保存' }))
  await user.click(await within(add).findByRole('button', { name: '去练习' }))
  expect(await screen.findByRole('heading', { level: 1, name: '录入学习内容' })).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.onboardingComplete)).toBe('true')
})

test('more actions can reopen onboarding without changing the persisted completion flag', async () => {
  const user = userEvent.setup()
  localStorage.setItem(STORAGE_KEYS.onboardingComplete, JSON.stringify(true))
  render(<App />)

  await user.click(await screen.findByRole('button', { name: '更多操作' }))
  const more = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(more).getByRole('button', { name: '新手引导' }))
  expect(await onboardingDialog()).toBeTruthy()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.onboardingComplete)!)).toBe(true)
})

test('content-flow add modal backdrop is not inert while it is the active surface', async () => {
  const user = userEvent.setup()
  localStorage.setItem(STORAGE_KEYS.onboardingComplete, JSON.stringify(true))
  render(<App />)

  await user.click(await screen.findByRole('button', { name: '更多操作' }))
  const more = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(more).getByRole('button', { name: '添加内容' }))
  await screen.findByRole('dialog', { name: '添加学习内容' })

  const backdrop = document.querySelector('.contentFlowBackdrop') as HTMLElement | null
  expect(backdrop).toBeTruthy()
  expect(backdrop?.hasAttribute('inert')).toBe(false)
  expect(Boolean(backdrop?.inert)).toBe(false)
})

test('wizard keyboard input does not mark or advance the hidden practice while its modal is open', async () => {
  const user = userEvent.setup()
  localStorage.setItem(STORAGE_KEYS.onboardingComplete, JSON.stringify(true))
  render(<App />)
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()

  await user.click(await screen.findByRole('button', { name: '更多操作' }))
  const more = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(more).getByRole('button', { name: '新手引导' }))
  await onboardingDialog()
  await user.keyboard('n')

  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  await user.click(screen.getByRole('button', { name: '跳过' }))
  await user.click(await screen.findByRole('button', { name: '更多操作' }))
  const reopenedMore = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(reopenedMore).getByRole('button', { name: '练习标记书' }))
  expect(screen.getByText(/还没有练习标记/)).toBeTruthy()
})

test('adding content from an active Study run preserves the frozen queue and persists the current answer', async () => {
  const user = userEvent.setup()
  seedCompletedOnboarding()
  const frozen = [{ id: 'study-current', type: 'word' as const, en: 'hello', zh: '你好' }]
  const initialSnapshot = {
    version: 1 as const,
    entries: frozen,
    run: { entries: frozen.map(entry => ({ ...entry })), index: 0, results: [], draft: '', assists: [], stage: 'test' as const }
  }
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify(initialSnapshot))
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/study`)
  render(<App />)

  await user.click(await screen.findByRole('button', { name: '继续本次测试' }))
  const answer = await screen.findByRole('textbox', { name: /^输入英文单词/ })
  const progressBefore = localStorage.getItem(STORAGE_KEYS.progress)
  const dailyPlanBefore = localStorage.getItem(STORAGE_KEYS.dailyPlan)
  const dailyCompletionBefore = localStorage.getItem(STORAGE_KEYS.dailyCompletion)

  await user.click(screen.getByRole('button', { name: '更多操作' }))
  const more = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(more).getByRole('button', { name: '添加内容' }))
  const add = await screen.findByRole('dialog', { name: '添加学习内容' })
  await user.type(within(add).getByLabelText('输入内容'), 'new 新词')
  await user.click(within(add).getByRole('button', { name: '确认保存' }))
  await user.click(within(add).getByRole('button', { name: '关闭' }))

  await user.type(answer, 'hello')
  await user.keyboard('{Enter}')
  await waitFor(() => {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as typeof initialSnapshot
    expect(stored.run?.results).toHaveLength(1)
  })
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as typeof initialSnapshot
  expect(stored.run?.entries).toEqual(initialSnapshot.run.entries)
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(progressBefore)
  expect(localStorage.getItem(STORAGE_KEYS.dailyPlan)).toBe(dailyPlanBefore)
  expect(localStorage.getItem(STORAGE_KEYS.dailyCompletion)).toBe(dailyCompletionBefore)
})
