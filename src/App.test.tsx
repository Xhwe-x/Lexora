import { navigateApp, seedCompletedOnboarding } from './phase1TestUtils'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { STORAGE_KEYS } from './lib/storageKeys'
import { todayKey } from './lib/storage'
import type { SyncState } from './features/sync/client'

const activeSession = {
  version: 1 as const,
  id: 'root-reset-session',
  date: todayKey(),
  mode: 'review' as const,
  reviewReason: 'manual' as const,
  queue: [{
    id: 'practice:ability:typing:0:0',
    wordId: 'ability',
    exerciseType: 'typing' as const,
    source: 'practice' as const,
    reviewReason: 'manual' as const,
    skill: 'recall' as const,
    attempt: 0,
    earliestStep: 0,
    core: true
  }],
  coreTotal: 1,
  completedCore: 0,
  step: 0,
  results: {},
  startedAt: '2026-09-08T10:00:00.000Z',
  updatedAt: '2026-09-08T10:01:00.000Z'
}

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
})

test('root reset confirmation opens before data effects and cancel/Escape preserve storage and restore focus', async () => {
  const user = userEvent.setup()
  const storedSession = JSON.stringify(activeSession)
  localStorage.setItem(STORAGE_KEYS.activeSession, storedSession)
  render(<App />)

  await navigateApp(user, 'my')
  await waitFor(() => expect(screen.getByText('数据与隐私')).toBeTruthy())
  await user.click(screen.getByText('数据与隐私'))
  const resetTrigger = screen.getByRole('button', { name: '重置所有记录' })
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
  const resumedSession = localStorage.getItem(STORAGE_KEYS.manualSession)
  expect(JSON.parse(resumedSession!).queue).toEqual(activeSession.queue)
  await user.click(resetTrigger)

  screen.getByRole('dialog', { name: '重置学习记录？' })
  expect(screen.getByRole('button', { name: '重置学习记录' })).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBe(resumedSession)
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '取消' }))

  await user.click(screen.getByRole('button', { name: '取消' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '重置学习记录？' })).toBeNull())
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBe(resumedSession)
  expect(document.activeElement).toBe(resetTrigger)

  await user.click(resetTrigger)
  fireEvent.keyDown(screen.getByRole('dialog', { name: '重置学习记录？' }), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '重置学习记录？' })).toBeNull())
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBe(resumedSession)
  expect(document.activeElement).toBe(resetTrigger)
})

test('backup export reads fresh raw progress and omits a reader record deleted before export', async () => {
  const user = userEvent.setup()
  const readerDocument = {
    id: 'reader-export', title: 'Export reader', text: 'Read this.', updatedAt: '2026-08-30T10:00:00.000Z', scrollProgress: 0,
    settings: { fontSize: 20, lineHeight: 'comfortable', width: 'standard', font: 'serif' }, source: 'custom', format: 'plain-text'
  }
  localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({ ability: { status: 'learning', correct: 1, wrong: 0 } }))
  const library = { version: 1, entries: [{ id: 'backup-1', type: 'word', en: 'ability', zh: '能力' }] }
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify(library))
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(readerDocument))
  render(<App />)

  await navigateApp(user, 'my')
  await waitFor(() => expect(screen.getByText('数据与隐私')).toBeTruthy())
  await user.click(screen.getByText('数据与隐私'))
  localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({ ability: { status: 'known', correct: 9, wrong: 0 } }))
  localStorage.removeItem(STORAGE_KEYS.readerDocument)

  let exported: Blob | undefined
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn((value: Blob) => { exported = value; return 'blob:backup' }) })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  await user.click(screen.getByRole('button', { name: '导出备份' }))
  await waitFor(() => expect(exported).toBeTruthy())
  const backup = JSON.parse(await exported!.text()) as { state: SyncState }
  expect(backup).toMatchObject({ schemaVersion: 2, studyLibrary: library })
  expect(backup.state.progress).toEqual({ ability: { status: 'known', correct: 9, wrong: 0 } })
  expect(backup.state).not.toHaveProperty('readerDocument')
})

test('malformed reader storage blocks backup download and leaves the raw record unchanged', async () => {
  const user = userEvent.setup()
  const readerDocument = {
    id: 'reader-export', title: 'Export reader', text: 'Read this.', updatedAt: '2026-08-30T10:00:00.000Z', scrollProgress: 0,
    settings: { fontSize: 20, lineHeight: 'comfortable', width: 'standard', font: 'serif' }, source: 'custom', format: 'plain-text'
  }
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(readerDocument))
  render(<App />)
  await navigateApp(user, 'my')
  await waitFor(() => expect(screen.getByText('数据与隐私')).toBeTruthy())
  await user.click(screen.getByText('数据与隐私'))
  localStorage.setItem(STORAGE_KEYS.readerDocument, '{broken')

  const createUrl = vi.fn(() => 'blob:backup')
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createUrl })
  await user.click(screen.getByRole('button', { name: '导出备份' }))
  expect(createUrl).not.toHaveBeenCalled()
  const backupRegion = document.querySelector('.backupControls')
  expect(backupRegion).toBeTruthy()
  expect(within(backupRegion as HTMLElement).getByRole('status').textContent).toMatch(/备份|JSON|阅读/)
  expect(localStorage.getItem(STORAGE_KEYS.readerDocument)).toBe('{broken')
})
