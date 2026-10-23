import { render, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App'
import { STORAGE_KEYS } from './lib/storageKeys'

function resetUrl() {
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
}

beforeEach(() => {
  localStorage.clear()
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

  await user.click(screen.getByRole('button', { name: '单词' }))
  await waitFor(() => expect(window.location.hash).toBe('#/words'))
  expect(await screen.findByRole('heading', { name: '单词库' })).toBeTruthy()

  await user.click(screen.getByRole('button', { name: '阅读' }))
  await waitFor(() => expect(window.location.hash).toBe('#/reader'))
  expect(screen.getByRole('button', { name: '阅读' }).getAttribute('aria-current')).toBe('page')

  window.history.back()
  await waitFor(() => expect(window.location.hash).toBe('#/words'))
  expect(await screen.findByRole('heading', { name: '单词库' })).toBeTruthy()

  window.history.forward()
  await waitFor(() => expect(window.location.hash).toBe('#/reader'))
  expect(screen.getByRole('button', { name: '阅读' }).getAttribute('aria-current')).toBe('page')
})

test('a direct workflow hash restores after remount and rejects a session route without a session', async () => {
  window.history.replaceState(null, '', `${window.location.pathname}#/study`)
  const first = render(<App />)
  expect(await screen.findByRole('heading', { name: '录入学习内容', level: 1 })).toBeTruthy()
  first.unmount()

  render(<App />)
  expect(await screen.findByRole('heading', { name: '录入学习内容', level: 1 })).toBeTruthy()

  window.location.hash = '#/session'
  await waitFor(() => expect(window.location.hash).toBe('#/'))
  expect(await screen.findByRole('heading', { name: '练习' })).toBeTruthy()
})

test('session and sentence workflow hashes switch modes in both directions', async () => {
  const activeSession = {
    version: 1 as const,
    id: 'navigation-session',
    date: '2026-01-01',
    mode: 'review' as const,
    reviewReason: 'manual' as const,
    queue: [{ id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const, reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true }],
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
