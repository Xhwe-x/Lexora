import { navigateApp, openAppMenu, openCourseConfiguration, seedCompletedOnboarding } from './phase1TestUtils'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App'
import { sentenceLessons } from './features/sentences/data'
import { STORAGE_KEYS } from './lib/storageKeys'

function resetUrl() {
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
}

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
  resetUrl()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  resetUrl()
})

test('sidebar navigation is reflected in the hash and browser back/forward restores pages', async () => {
  const user = userEvent.setup()
  render(<App />)

  await navigateApp(user, 'words')
  await waitFor(() => expect(window.location.hash).toBe('#/words'))
  expect(await screen.findByRole('heading', { name: '单词库' })).toBeTruthy()

  await navigateApp(user, 'reader')
  await waitFor(() => expect(window.location.hash).toBe('#/reader'))
  await openAppMenu(user)
  expect(screen.getByRole('button', { name: '阅读练习' }).getAttribute('aria-current')).toBe('page')
  await user.keyboard('{Escape}')

  window.history.back()
  await waitFor(() => expect(window.location.hash).toBe('#/words'))
  expect(await screen.findByRole('heading', { name: '单词库' })).toBeTruthy()

  window.history.forward()
  await waitFor(() => expect(window.location.hash).toBe('#/reader'))
  await openAppMenu(user)
  expect(screen.getByRole('button', { name: '阅读练习' }).getAttribute('aria-current')).toBe('page')
})

test('a direct workflow hash restores after remount and rejects a session route without a session', async () => {
  window.history.replaceState(null, '', `${window.location.pathname}#/study`)
  const first = render(<App />)
  expect(await screen.findByRole('heading', { name: '录入学习内容', level: 1 })).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
  first.unmount()

  render(<App />)
  expect(await screen.findByRole('heading', { name: '录入学习内容', level: 1 })).toBeTruthy()

  window.location.hash = '#/session'
  await waitFor(() => expect(window.location.hash).toBe('#/'))
  expect(await screen.findByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
})

test('sentence typing is reachable through both menus and honors a selected group', async () => {
  const user = userEvent.setup()
  render(<App/>)
  await openAppMenu(user)
  await user.click(screen.getByRole('button', { name: '句子打字' }))
  expect(await screen.findByRole('textbox', { name: /^输入英文目标句/ })).toBeTruthy()
  expect(window.location.hash).toBe('#/sentences')
  await navigateApp(user, 'my')
  await screen.findByRole('heading', { name: '我的学习' })
  await openCourseConfiguration(user)
  await user.click(screen.getByRole('radio', { name: '句子' }))
  await user.click(screen.getByRole('button', { name: '减少练习数量' }))
  await user.click(screen.getByRole('button', { name: '减少练习数量' }))
  await user.click(screen.getByRole('button', { name: '下一组' }))
  await user.click(screen.getByRole('button', { name: '直接练习这一组句子' }))
  expect((await screen.findAllByText(sentenceLessons[2].cn)).length).toBeGreaterThan(0)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
})

test('session and sentence workflow hashes switch modes in both directions', async () => {
  const activeSession = {
    version: 1 as const,
    id: 'navigation-session',
    date: '2026-01-01',
    mode: 'review' as const,
    reviewReason: 'scheduled' as const,
    queue: [{ id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing' as const, source: 'scheduled-review' as const, reviewReason: 'scheduled' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true }],
    coreTotal: 1,
    completedCore: 0,
    step: 0,
    results: {},
    startedAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:01:00.000Z'
  }
  localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify(activeSession))
  window.location.hash = '#/session'
  render(<App />)

  expect(await screen.findByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy()
  window.location.hash = '#/sentences'
  expect(await screen.findByRole('textbox', { name: /^输入英文目标句/ })).toBeTruthy()

  window.location.hash = '#/session'
  await waitFor(() => expect(window.location.hash).toBe('#/session'))
  expect(await screen.findByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy()
})
