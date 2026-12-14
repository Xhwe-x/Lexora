import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { todayKey } from './lib/calendar'
import { STORAGE_KEYS } from './lib/storageKeys'
import { seedCompletedOnboarding } from './phase1TestUtils'
import type { SyncDownloadHandler } from './features/sync/client'

const imports = vi.hoisted(() => ({
  onboarding: vi.fn(),
  quickAdd: vi.fn(),
  brokenGuide: false,
  backup: vi.fn(),
  releaseBackup: undefined as (() => void) | undefined,
  application: undefined as Promise<void> | undefined,
  abort: new AbortController()
}))

vi.mock('./components/onboarding/OnboardingWizard', async importOriginal => {
  imports.onboarding()
  if (imports.brokenGuide) throw new Error('synthetic onboarding chunk failure')
  return importOriginal<typeof import('./components/onboarding/OnboardingWizard')>()
})
vi.mock('./components/study/QuickStudyAddPanel', async importOriginal => {
  imports.quickAdd()
  return importOriginal<typeof import('./components/study/QuickStudyAddPanel')>()
})

vi.mock('./features/backup', async importOriginal => {
  imports.backup()
  await new Promise<void>(resolve => { imports.releaseBackup = resolve })
  return importOriginal<typeof import('./features/backup')>()
})
vi.mock('./pages/My', () => ({
  My: ({ onSyncDownload }: { onSyncDownload: SyncDownloadHandler }) => <button type="button" onClick={() => {
    imports.application = Promise.resolve(onSyncDownload({ version: 1, settings: { dailyCount: 13 } }, imports.abort.signal))
    void imports.application.catch(() => undefined)
  }}>Apply synthetic sync state</button>
}))

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
  history.replaceState(null, '', '#/')
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  history.replaceState(null, '', '#/')
})

test('ordinary boot does not resolve either optional module; a broken guide leaves stored learning intact', async () => {
  const studyRaw = JSON.stringify({ version: 1, entries: [{ id: 'b3-optional', type: 'word', en: 'book', zh: '书' }] })
  localStorage.setItem(STORAGE_KEYS.studyLibrary, studyRaw)
  const user = userEvent.setup()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)

  render(<App/>)
  await screen.findByRole('textbox', { name: /^输入英文单词/ })
  expect(imports.onboarding).not.toHaveBeenCalled()
  expect(imports.quickAdd).not.toHaveBeenCalled()

  imports.brokenGuide = true
  await user.click(screen.getByRole('button', { name: '更多操作' }))
  const menu = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(menu).getByRole('button', { name: '新手引导' }))
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain('已保存的学习进度不会被清除')
  expect(imports.onboarding).toHaveBeenCalledTimes(1)
  expect(imports.quickAdd).not.toHaveBeenCalled()
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBe(studyRaw)
  expect(localStorage.getItem(STORAGE_KEYS.onboardingComplete)).toBe('true')
  await user.click(screen.getByRole('button', { name: '返回练习' }))
  expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy()
})

test('the hash listener remains stable when a real scheduled spelling answer is saved', async () => {
  const now = new Date().toISOString()
  localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify({
    version: 1, id: 'b3-hash', date: todayKey(), mode: 'review', reviewReason: 'scheduled',
    queue: [{ id: 'b3-step', wordId: 'ability', exerciseType: 'typing', source: 'scheduled-review',
      reviewReason: 'scheduled', skill: 'recall', attempt: 0, earliestStep: 0, core: true }],
    coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: now, updatedAt: now
  }))
  history.replaceState(null, '', '#/session')
  const add = vi.spyOn(window, 'addEventListener')
  const remove = vi.spyOn(window, 'removeEventListener')
  const user = userEvent.setup()
  render(<App/>)
  const input = await screen.findByRole('textbox', { name: /^输入英文单词/ })
  await user.type(input, 'ability')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.activeSession) ?? 'null')).toMatchObject({
    pendingFeedback: { itemId: 'b3-step', result: 'right', submittedAnswer: 'ability' }
  }))
  expect(add.mock.calls.filter(([event]) => event === 'hashchange')).toHaveLength(1)
  expect(remove.mock.calls.filter(([event]) => event === 'hashchange')).toHaveLength(0)
  history.replaceState(null, '', '#/words')
  fireEvent(window, new HashChangeEvent('hashchange'))
  expect(await screen.findByRole('heading', { name: '单词库' }, { timeout: 6000 })).toBeTruthy()
})

test('a blocked startup recovery UI is immediately available without resolving the backup module', () => {
  const malformed = '{"dailyCount":"bad"}'
  localStorage.setItem(STORAGE_KEYS.settings, malformed)
  render(<App/>)
  expect(screen.getByRole('heading', { name: '学习记录需要先恢复' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '导出原始记录' })).toBeTruthy()
  expect(imports.backup).not.toHaveBeenCalled()
  expect(localStorage.getItem(STORAGE_KEYS.settings)).toBe(malformed)
})

test('a request cancelled while awaiting the backup chunk does not write synced data', async () => {
  localStorage.setItem(STORAGE_KEYS.settings, '{"dailyCount":7}')
  history.replaceState(null, '', '#/my')
  render(<App/>)
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Apply synthetic sync state' }, { timeout: 6000 }))
  await waitFor(() => expect(imports.releaseBackup).toBeTypeOf('function'), { timeout: 6000 })
  imports.abort.abort()
  const cancel = expect(imports.application).rejects.toMatchObject({ name: 'AbortError' })
  imports.releaseBackup?.()
  await cancel
  expect(localStorage.getItem(STORAGE_KEYS.settings)).toBe('{"dailyCount":7}')
  expect(imports.backup).toHaveBeenCalledTimes(1)
})

test('a cross-tab ETag update is not a change to the learning draft', async () => {
  render(<App/>)
  await screen.findByRole('textbox', { name: /^输入英文单词/ })
  fireEvent(window, new StorageEvent('storage', { key: 'lexora:sync-etag', oldValue: null, newValue: '"synthetic"' }))
  expect(screen.queryByRole('dialog', { name: '其他标签页更改了学习数据' })).toBeNull()
})
