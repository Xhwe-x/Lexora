import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { StrictMode } from 'react'
import { applyBackup, createBackup, restoreBackupRecovery, type BackupFile } from '../../features/backup'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import type { SyncState } from '../../features/sync/client'
import { BackupControls } from './BackupControls'

const baseState = (): SyncState => ({
  version: 1,
  placementProfile: null,
  progress: { ability: { status: 'learning', correct: 1, wrong: 0 } },
  settings: { dailyCount: 8 },
  dailyPlan: { date: '2026-08-30', count: 1, wordIds: ['ability'] },
  dailyCompletion: { date: '2026-08-30', completed: false },
  reviewHistory: [],
  learningHistory: [],
  readerInteractions: [],
  readerReviewPack: null,
  activeSession: null
})

function backupFor(date: string, state = baseState()): BackupFile {
  return createBackup(state, undefined, new Date(date))
}

function renderControls(overrides: Partial<Parameters<typeof BackupControls>[0]> = {}) {
  return render(<BackupControls getSnapshot={() => ({ state: baseState() })} onApply={vi.fn()} onRestore={vi.fn()} {...overrides}/>)
}

function fileInput() {
  return document.querySelector('input[type="file"]') as HTMLInputElement
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

test('download marks a pending request without changing learning data', async () => {
  const user = userEvent.setup()
  const before = JSON.stringify({ status: 'learning', correct: 1, wrong: 0 })
  localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({ ability: JSON.parse(before) }))
  const createUrl = vi.fn(() => 'blob:backup')
  const revokeUrl = vi.fn()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createUrl })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeUrl })
  renderControls()

  await user.click(screen.getByRole('button', { name: '导出备份' }))
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(JSON.stringify({ ability: JSON.parse(before) }))
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.backupMetadata)!).lastExportRequestedAt).toBeTruthy()
  expect(createUrl).toHaveBeenCalledTimes(1)
})

test('confirmed backup hides the confirmation action while a requested download shows it', async () => {
  const user = userEvent.setup()
  const requested = new Date('2026-08-30T10:00:00.000Z')
  localStorage.setItem(STORAGE_KEYS.backupMetadata, JSON.stringify({ lastExportRequestedAt: requested.toISOString() }))
  renderControls()
  expect(screen.getByRole('button', { name: '我已保存备份' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '我已保存备份' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: '我已保存备份' })).toBeNull())
})

test('valid imports preview the complete file, then invalid or oversized selections clear the old preview', async () => {
  const user = userEvent.setup()
  renderControls()
  const input = fileInput()
  await user.upload(input, new File([JSON.stringify(backupFor('2026-08-30T10:00:00.000Z'))], 'valid.json', { type: 'application/json' }))
  await waitFor(() => expect(screen.getByText(/备份已验证/)).toBeTruthy())
  expect(document.querySelector('.backupPreview')).toBeTruthy()

  await user.upload(input, new File(['{broken'], 'invalid.json', { type: 'application/json' }))
  await waitFor(() => expect(document.querySelector('.backupPreview')).toBeNull())
  expect(screen.getByRole('status').textContent).toMatch(/有效的 JSON/)

  const tooLarge = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'large.json', { type: 'application/json' })
  await user.upload(input, tooLarge)
  expect(document.querySelector('.backupPreview')).toBeNull()
  expect(screen.getByRole('status').textContent).toMatch(/不能超过 10 MiB/)
})

test('StrictMode preserves an asynchronously read file preview and validation status', async () => {
  const user = userEvent.setup()
  render(<StrictMode><BackupControls getSnapshot={() => ({ state: baseState() })} onApply={vi.fn()} onRestore={vi.fn()}/></StrictMode>)
  await user.upload(fileInput(), new File([JSON.stringify(backupFor('2026-08-30T10:00:00.000Z'))], 'strict-mode.json', { type: 'application/json' }))
  await waitFor(() => expect(document.querySelector('.backupPreview')).toBeTruthy())
  expect(screen.getByRole('status').textContent).toMatch(/备份已验证/)
})

test('latest asynchronous file selection wins the preview race', async () => {
  renderControls()
  const input = fileInput()
  let resolveFirst!: (text: string) => void
  const firstText = new Promise<string>(resolve => { resolveFirst = resolve })
  const first = new File(['pending'], 'first.json', { type: 'application/json' })
  Object.defineProperty(first, 'text', { value: () => firstText })
  const second = new File([JSON.stringify(backupFor('2027-01-01T00:00:00.000Z'))], 'second.json', { type: 'application/json' })
  fireEvent.change(input, { target: { files: [first] } })
  fireEvent.change(input, { target: { files: [second] } })
  await waitFor(() => expect(document.querySelector('.backupPreview')?.textContent).toMatch(/2027/))
  resolveFirst(JSON.stringify(backupFor('2026-01-01T00:00:00.000Z')))
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(document.querySelector('.backupPreview')?.textContent).toMatch(/2027/)
})

test('merge confirmation does not claim to replace the current queue or reader document', async () => {
  const user = userEvent.setup()
  renderControls()
  await user.upload(fileInput(), new File([JSON.stringify(backupFor('2026-08-30T10:00:00.000Z'))], 'valid.json', { type: 'application/json' }))
  await waitFor(() => expect(screen.getByText(/备份已验证/)).toBeTruthy())
  await user.click(screen.getByRole('button', { name: '继续' }))
  expect(screen.getByRole('dialog', { name: '确认应用备份' })).toBeTruthy()
  expect(screen.queryByText('这会替换当前会话与阅读内容；应用前会保留一个本地恢复点。')).toBeNull()
})

test('cancel and Escape close the confirmation and return focus to Continue', async () => {
  const user = userEvent.setup()
  renderControls()
  await user.upload(fileInput(), new File([JSON.stringify(backupFor('2026-08-30T10:00:00.000Z'))], 'valid.json', { type: 'application/json' }))
  await waitFor(() => expect(screen.getByText(/备份已验证/)).toBeTruthy())
  const continueButton = screen.getByRole('button', { name: '继续' })
  await user.click(continueButton)
  await user.click(screen.getByRole('button', { name: '取消' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '确认应用备份' })).toBeNull())
  expect(document.activeElement).toBe(continueButton)

  await user.click(continueButton)
  fireEvent.keyDown(screen.getByRole('dialog', { name: '确认应用备份' }), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '确认应用备份' })).toBeNull())
  expect(document.activeElement).toBe(continueButton)
})

test('double-clicking confirmation applies exactly once', async () => {
  const user = userEvent.setup()
  const onApply = vi.fn()
  renderControls({ onApply })
  await user.upload(fileInput(), new File([JSON.stringify(backupFor('2026-08-30T10:00:00.000Z'))], 'valid.json', { type: 'application/json' }))
  await waitFor(() => expect(screen.getByText(/备份已验证/)).toBeTruthy())
  await user.click(screen.getByRole('button', { name: '继续' }))
  const applyButton = screen.getByRole('button', { name: '合并备份' })
  fireEvent.click(applyButton)
  fireEvent.click(applyButton)
  expect(onApply).toHaveBeenCalledTimes(1)
})

test('restore invokes the owning callback exactly once after one restore operation', async () => {
  const user = userEvent.setup()
  const source = backupFor('2026-08-30T10:00:00.000Z')
  localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({ ability: { status: 'learning', correct: 1, wrong: 0 } }))
  applyBackup(source, 'replace')
  localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({ ability: { status: 'known', correct: 9, wrong: 0 } }))
  const restoreWrites = vi.spyOn(Storage.prototype, 'setItem')
  renderControls({ onRestore: () => restoreBackupRecovery() })
  await user.click(screen.getByRole('button', { name: '恢复导入前的数据' }))
  const dialog = screen.getByRole('dialog', { name: '确认恢复' })
  await user.click(within(dialog).getByRole('button', { name: '恢复导入前的数据' }))
  expect(restoreWrites.mock.calls.filter(([key]) => key === STORAGE_KEYS.progress)).toHaveLength(1)
})

test('storage and snapshot failures are reported inline instead of escaping render or click', async () => {
  const user = userEvent.setup()
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('storage unavailable') })
  const firstRender = renderControls()
  expect(firstRender).toBeTruthy()
  expect(screen.getByRole('status').textContent).toMatch(/存储|恢复|备份/i)

  firstRender.unmount()
  vi.restoreAllMocks()
  localStorage.clear()
  const getSnapshot = vi.fn(() => { throw new Error('snapshot unavailable') })
  renderControls({ getSnapshot })
  await user.click(screen.getByRole('button', { name: '导出备份' }))
  expect(screen.getByRole('status').textContent).toContain('snapshot unavailable')
})

test('persist requests report unsupported, denied, and granted outcomes truthfully', async () => {
  const user = userEvent.setup()
  Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined })
  const { unmount } = renderControls()
  await user.click(screen.getByRole('button', { name: '请求持久存储' }))
  expect(screen.getByRole('status').textContent).toMatch(/不支持/)
  unmount()

  const persist = vi.fn().mockResolvedValue(false)
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist } })
  renderControls()
  await user.click(screen.getByRole('button', { name: '请求持久存储' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/未授予/))
  persist.mockResolvedValue(true)
  await user.click(screen.getByRole('button', { name: '请求持久存储' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/同意/))
})

test('v2 preview counts local study entries and can be dismissed without applying', async () => {
  const user = userEvent.setup()
  const onApply = vi.fn()
  renderControls({ onApply })
  const file = { ...backupFor('2026-08-30T10:00:00.000Z'), studyLibrary: { version: 1, entries: [{ id: 'one', type: 'word', en: 'one', zh: '一' }] } }
  await user.upload(fileInput(), new File([JSON.stringify(file)], 'v2.json', { type: 'application/json' }))
  expect(await screen.findByText(/1 条自定义学习内容/)).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '取消预览' }))
  expect(document.querySelector('.backupPreview')).toBeNull()
  expect(onApply).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '导入备份' }))
})

test('v2 replacement confirmation distinguishes sections written, explicitly cleared, and left unchanged', async () => {
  const user = userEvent.setup()
  renderControls()
  const file = { ...backupFor('2026-08-30T10:00:00.000Z'), studyLibrary: { version: 1, entries: [{ id: 'one', type: 'word', en: 'one', zh: '一' }] }, manualSession: null }
  await user.upload(fileInput(), new File([JSON.stringify(file)], 'v2.json', { type: 'application/json' }))
  await user.click(await screen.findByRole('radio', { name: '覆盖本地数据' }))
  await user.click(screen.getByRole('button', { name: '继续' }))
  const dialog = screen.getByRole('dialog', { name: '确认应用备份' })
  expect(dialog.textContent).toMatch(/覆盖[^。]*自定义学习库/)
  expect(dialog.textContent).toMatch(/清除[^。]*手动练习会话/)
  expect(dialog.textContent).toMatch(/保留[^。]*句子阅读记录/)
})

test('v1 import hides omitted collection counts, reports impact and treats replacement as destructive', async () => {
  const user = userEvent.setup()
  renderControls()
  const file = { ...backupFor('2026-08-30T10:00:00.000Z'), schemaVersion: 1 }
  await user.upload(fileInput(), new File([JSON.stringify(file)], 'legacy-fixture.json', { type: 'application/json' }))
  await screen.findByRole('radio', { name: '覆盖本地数据' })
  expect(screen.queryByText(/0 条自定义学习内容/)).toBeNull()
  await user.click(screen.getByRole('radio', { name: '覆盖本地数据' }))
  await user.click(screen.getByRole('button', { name: '继续' }))
  const dialog = screen.getByRole('dialog', { name: '确认应用备份' })
  expect(dialog.textContent).toMatch(/保留不变[^。]*句子阅读记录/)
  expect(within(dialog).getByRole('button', { name: '覆盖本地数据' }).getAttribute('data-variant')).toBe('destructive')
})

test('backup picker is hidden from both Tab navigation and assistive technology', () => {
  renderControls()
  expect(fileInput().tabIndex).toBe(-1)
  expect(fileInput().getAttribute('aria-hidden')).toBe('true')
})
