import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { createBackup, type BackupFile } from '../../features/backup'
import type { SyncState } from '../../features/sync/client'
import { StorageSafetyNotice } from './StorageSafetyNotice'

const state: SyncState = {
  version: 1,
  placementProfile: null,
  progress: {},
  settings: { dailyCount: 8 },
  dailyPlan: { date: '2026-10-20', count: 0, wordIds: [] },
  dailyCompletion: { date: '2026-10-20', completed: false },
  reviewHistory: [],
  learningHistory: [],
  readerInteractions: [],
  readerReviewPack: null,
  activeSession: null
}

afterEach(() => {
  vi.restoreAllMocks()
})

function renderNotice(onRestore: (file: BackupFile) => void = vi.fn()) {
  return { onRestore, ...render(<StorageSafetyNotice issues={['invalid']} rawEntries={[{ key: 'lexora:settings', raw: '{bad' }]} snapshot={state} onRestore={onRestore}/>) }
}

test('shows the safety pause and recovery choices', () => {
  renderNotice()
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '学习记录需要先恢复' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '下载当前恢复备份' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '导出原始记录' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '导入备份恢复' })).toBeTruthy()
})

test('current and raw exports expose visible success feedback without importing raw data', async () => {
  const user = userEvent.setup()
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:lexora-test') })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  renderNotice()
  await user.click(screen.getByRole('button', { name: '下载当前恢复备份' }))
  expect(screen.getByRole('status').textContent).toContain('已发起当前内存恢复备份下载。')
  await user.click(screen.getByRole('button', { name: '导出原始记录' }))
  expect(click).toHaveBeenCalled()
})

test('current recovery export reports a failed download visibly', async () => {
  const user = userEvent.setup()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => { throw new Error('blocked') }) })
  renderNotice()
  await user.click(screen.getByRole('button', { name: '下载当前恢复备份' }))
  expect(screen.getByRole('status').textContent).toContain('无法创建当前内存恢复备份')
})

test('invalid restore files are rejected visibly and valid backups require confirmation', async () => {
  const user = userEvent.setup()
  const onRestore = vi.fn()
  renderNotice(onRestore)
  const input = document.querySelector('input[type="file"]') as HTMLInputElement
  await user.upload(input, new File(['not a backup'], 'bad.json', { type: 'application/json' }))
  expect(screen.getByRole('status').textContent).toContain('所选文件不是当前版本可恢复的 Lexora 备份。')

  const backup = createBackup(state, undefined, new Date('2026-10-20T12:00:00.000Z'))
  await user.upload(input, new File([JSON.stringify(backup)], 'good.json', { type: 'application/json' }))
  expect(screen.getByRole('dialog', { name: '确认覆盖本地学习记录' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '覆盖并恢复' }))
  expect(onRestore).toHaveBeenCalledWith(backup)
})

test('restore callback failures remain visible', async () => {
  const user = userEvent.setup()
  renderNotice(() => { throw new Error('恢复失败') })
  const input = document.querySelector('input[type="file"]') as HTMLInputElement
  const backup = createBackup(state, undefined, new Date('2026-10-20T12:00:00.000Z'))
  await user.upload(input, new File([JSON.stringify(backup)], 'good.json', { type: 'application/json' }))
  await user.click(screen.getByRole('button', { name: '覆盖并恢复' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('恢复失败'))
})
