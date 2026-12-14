import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { createBackup, readBackupSnapshot } from './features/backup'
import { todayKey } from './lib/storage'
import type { ActiveSessionSnapshot } from './learning/activeSession'
import { STORAGE_KEYS } from './lib/storageKeys'
import { navigateApp, seedCompletedOnboarding } from './phase1TestUtils'

const existing = { version: 1, entries: [{ id: 'same', type: 'word', en: 'home', zh: '家' }] }
const imported = { version: 1 as const, entries: [{ id: 'same', type: 'word' as const, en: 'away', zh: '离开' }] }
const readLibrary = () => JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!)

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify(existing))
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  window.history.replaceState(null, '', '#/')
})

test.each(['merge', 'replace'])('App: v2 %s and rolling recovery restore the local Study library', async mode => {
  const user = userEvent.setup()
  const openSettings = async () => {
    const view = render(<App/>)
    await navigateApp(user, 'my')
    await screen.findByRole('button', { name: '导入备份' })
    return view
  }
  const view = await openSettings()
  const snapshot = readBackupSnapshot()
  const file = createBackup(snapshot.state, undefined, new Date(), { studyLibrary: imported })
  await user.upload(document.querySelector<HTMLInputElement>('.backupControls input[type="file"]')!, new File([JSON.stringify(file)], 'backup.json', { type: 'application/json' }))
  await screen.findByText(/1 条自定义学习内容/)
  if (mode === 'replace') await user.click(screen.getByRole('radio', { name: '覆盖本地数据' }))
  await user.click(screen.getByRole('button', { name: '继续' }))
  expect(readLibrary()).toEqual(existing)
  const confirm = screen.getByRole('dialog', { name: '确认应用备份' })
  await user.click(within(confirm).getByRole('button', { name: mode === 'merge' ? '合并备份' : '覆盖本地数据' }))
  const merged = readLibrary()
  expect(merged.entries.map((item: { en: string }) => item.en)).toEqual(mode === 'merge' ? ['home', 'away'] : ['away'])
  if (mode === 'merge') expect(merged.entries[1].id).not.toBe('same')
  view.unmount()
  // jsdom does not reload on location.reload(); simulate a fresh App bootstrap.
  await openSettings()
  await user.click(screen.getByRole('button', { name: '恢复导入前的数据' }))
  const dialog = screen.getByRole('dialog', { name: '确认恢复' })
  await user.click(within(dialog).getByRole('button', { name: '恢复导入前的数据' }))
  expect(readLibrary()).toEqual(existing)
}, 20_000)

test('App v2 replacement clears the explicitly null session while preserving omitted local collections byte-for-byte', async () => {
  const user = userEvent.setup()
  const reading = ' { "version": 1, "records": [{ "sentence": "Fixture.", "translation": "测试。" }] } '
  localStorage.setItem(STORAGE_KEYS.sentenceReading, reading)
  const date = todayKey()
  const dateTime = new Date().toISOString()
  const draft: ActiveSessionSnapshot = {
    version: 1, id: 'manual-nonempty-v2-test', date, mode: 'review', reviewReason: 'manual',
    queue: [{ id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing', source: 'practice', reviewReason: 'manual', skill: 'recall', attempt: 0, earliestStep: 0, core: true }],
    coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: dateTime, updatedAt: dateTime
  }
  localStorage.setItem(STORAGE_KEYS.manualSession, JSON.stringify(draft))
  render(<App/>)
  await navigateApp(user, 'my')
  await screen.findByRole('button', { name: '导入备份' })
  const beforeConfirm = localStorage.getItem(STORAGE_KEYS.manualSession)
  expect(JSON.parse(beforeConfirm!)).toMatchObject({ id: draft.id, reviewReason: 'manual', queue: draft.queue })
  const { state } = readBackupSnapshot()
  const file = createBackup(state, undefined, new Date(), { manualSession: null })
  const input = document.querySelector<HTMLInputElement>('.backupControls input[type="file"]')!
  await user.upload(input, new File([JSON.stringify(file)], 'fixture.json', { type: 'application/json' }))
  await user.click(await screen.findByRole('radio', { name: '覆盖本地数据' }))
  await user.click(screen.getByRole('button', { name: '继续' }))
  const confirm = screen.getByRole('dialog', { name: '确认应用备份' })
  expect(confirm.textContent).toMatch(/将清除[^。]*手动练习会话/)
  expect(confirm.textContent).toMatch(/保留不变[^。]*句子阅读记录/)
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBe(beforeConfirm)
  await user.click(within(confirm).getByRole('button', { name: '覆盖本地数据' }))
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.sentenceReading)).toBe(reading)
  expect(readLibrary()).toEqual(existing)
})

test.each([1, 2] as const)('App restores past a corrupt manual draft using the emergency v%s backup and can boot again', async schemaVersion => {
  const user = userEvent.setup()
  const healthy = render(<App/>)
  await navigateApp(user, 'my')
  await screen.findByRole('button', { name: '导入备份' })
  const { state } = readBackupSnapshot()
  const file = { format: 'lexora-backup', schemaVersion, exportedAt: new Date().toISOString(), state }
  healthy.unmount()

  const corrupt = '{unsafe-manual-session-fixture'
  localStorage.setItem(STORAGE_KEYS.manualSession, corrupt)
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:emergency-fixture')
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  const paused = render(<App/>)
  expect(await screen.findByRole('heading', { name: '学习记录需要先恢复' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '导出原始记录' }))
  expect(await createObjectURL.mock.calls[0]?.[0].text()).toContain(corrupt)
  await user.click(screen.getByRole('checkbox'))
  await user.upload(document.querySelector<HTMLInputElement>('.storageSafetyNotice input[type="file"]')!, new File([JSON.stringify(file)], 'fixture-backup.json', { type: 'application/json' }))
  await user.click(await screen.findByRole('button', { name: '跳过恢复点并强制覆盖' }))
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.onboardingComplete)).toBe('true')
  paused.unmount()

  // jsdom cannot follow location.reload(); remount to exercise the actual App bootstrap.
  render(<App/>)
  expect(await screen.findByRole('button', { name: '导入备份' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '学习记录需要先恢复' })).toBeNull()
})
