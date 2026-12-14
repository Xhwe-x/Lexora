import { navigateApp, openAppMenu, openCourseConfiguration, seedCompletedOnboarding } from './phase1TestUtils'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App'
import { STORAGE_KEYS } from './lib/storageKeys'
import { todayKey } from './lib/storage'

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
})

afterEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
})

test('built-in selections enter Study Stage A while leaving SRS progress untouched', async () => {
  const user = userEvent.setup()
  const progress = { ability: { status: 'learning', correct: 2, wrong: 1, correctStreak: 2, nextReviewAt: '2099-01-01T00:00:00.000Z', lastReviewedAt: '2026-10-01T00:00:00.000Z' } }
  const before = JSON.stringify(progress)
  localStorage.setItem(STORAGE_KEYS.progress, before)
  render(<App />)

  await openCourseConfiguration(user)
  const activeBeforeStudy = localStorage.getItem(STORAGE_KEYS.activeSession)
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: '录入学习内容' })).toBeTruthy())
  const study = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as { entries: Array<{ type: string }> }
  expect(study.entries.length).toBeGreaterThan(0)
  expect(study.entries.every(entry => entry.type === 'word')).toBe(true)
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(before)
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(activeBeforeStudy)
})

test('legacy active sessions keep their queue and history while the Study entry remains accessible', async () => {
  const user = userEvent.setup()
  const active = {
    version: 1, id: 'legacy-active', date: todayKey(), mode: 'review', reviewReason: 'manual',
    queue: [{ id: 'legacy-ability', wordId: 'ability', exerciseType: 'typing', source: 'practice', reviewReason: 'manual', attempt: 0, earliestStep: 0, core: true }],
    coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-10-12T10:00:00.000Z', updatedAt: '2026-10-12T10:01:00.000Z'
  }
  const raw = JSON.stringify(active)
  localStorage.setItem(STORAGE_KEYS.activeSession, raw)
  render(<App />)

  await openAppMenu(user)
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
  const resumed = localStorage.getItem(STORAGE_KEYS.manualSession)
  expect(JSON.parse(resumed!).queue).toEqual(active.queue)
  await user.click(within(screen.getByRole('dialog', { name: '课程菜单' })).getByRole('button', { name: '录入学习内容' }))
  await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: '录入学习内容' })).toBeTruthy())
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBe(resumed)
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
})

test('reset removes the local Study library together with the existing learning records', async () => {
  const user = userEvent.setup()
  localStorage.setItem(STORAGE_KEYS.theme, 'dark')
  localStorage.setItem(STORAGE_KEYS.immersiveMeta, '{}')
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify({ version: 1, entries: [{ id: 'study-1', type: 'word', en: 'ability', zh: '能力' }] }))
  render(<App />)

  await navigateApp(user, 'my')
  await waitFor(() => expect(screen.getByText('数据与隐私')).toBeTruthy())
  await user.click(screen.getByText('数据与隐私'))
  await user.click(screen.getByRole('button', { name: '重置所有记录' }))
  await user.click(screen.getByRole('button', { name: '重置学习记录' }))

  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBeNull())
  expect(localStorage.getItem(STORAGE_KEYS.immersiveMeta)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark')
})
