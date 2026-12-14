import { act, render, screen, waitFor } from '@testing-library/react'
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
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('已发起当前内存恢复备份下载。'))
  await user.click(screen.getByRole('button', { name: '导出原始记录' }))
  expect(click).toHaveBeenCalled()
})

test('current recovery export reports a failed download visibly', async () => {
  const user = userEvent.setup()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => { throw new Error('blocked') }) })
  renderNotice()
  await user.click(screen.getByRole('button', { name: '下载当前恢复备份' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('无法创建当前内存恢复备份'))
})

test('invalid restore files are rejected visibly and valid backups require confirmation', async () => {
  const user = userEvent.setup()
  const onRestore = vi.fn()
  renderNotice(onRestore)
  const input = document.querySelector('input[type="file"]') as HTMLInputElement
  await user.upload(input, new File(['not a backup'], 'bad.json', { type: 'application/json' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('所选文件不是当前版本可恢复的 Lexora 备份。'))

  const backup = createBackup(state, undefined, new Date('2026-10-20T12:00:00.000Z'))
  await user.upload(input, new File([JSON.stringify(backup)], 'good.json', { type: 'application/json' }))
  expect(await screen.findByRole('dialog', { name: '确认覆盖本地学习记录' })).toBeTruthy()
  await user.click(await screen.findByRole('button', { name: '覆盖并恢复' }))
  expect(onRestore).toHaveBeenCalledWith(backup, undefined, expect.any(AbortSignal))
})

test('restore callback failures remain visible', async () => {
  const user = userEvent.setup()
  renderNotice(() => { throw new Error('恢复失败') })
  const input = document.querySelector('input[type="file"]') as HTMLInputElement
  const backup = createBackup(state, undefined, new Date('2026-10-20T12:00:00.000Z'))
  await user.upload(input, new File([JSON.stringify(backup)], 'good.json', { type: 'application/json' }))
  await user.click(await screen.findByRole('button', { name: '覆盖并恢复' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('恢复失败'))
})

test('emergency overwrite and reset require a raw download and explicit confirmation', async () => {
  const user = userEvent.setup()
  const onRestore = vi.fn(), onReset = vi.fn()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:raw') })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  render(<StorageSafetyNotice issues={['write-failed']} rawEntries={[]} snapshot={state} onRestore={onRestore} onReset={onReset}/>)
  expect(screen.queryByRole('button', { name: '强制重置' })).toBeNull()
  await user.click(screen.getByRole('button', { name: '导出原始记录' }))
  expect((screen.getByRole('button', { name: '强制重置' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('checkbox'))
  const backup = createBackup(state)
  await user.upload(document.querySelector('input[type="file"]')!, new File([JSON.stringify(backup)], 'v2.json', { type: 'application/json' }))
  const restore = await screen.findByRole('dialog', { name: '确认覆盖本地学习记录' })
  expect(restore.textContent).toContain('损坏的手动练习')
  expect(restore.querySelector('.confirmationActions')).not.toBeNull()
  await user.click(screen.getByRole('button', { name: '跳过恢复点并强制覆盖' }))
  expect(onRestore).toHaveBeenCalledWith(backup, true, expect.any(AbortSignal))
  await user.click(screen.getByRole('button', { name: '强制重置' }))
  expect(onReset).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog', { name: '确认强制重置' }).querySelector('.confirmationActions')).not.toBeNull()
  await user.click(screen.getByRole('button', { name: '确认强制重置' }))
  expect(onReset).toHaveBeenCalledTimes(1)
})

test('invalid storage permits raw-export-gated emergency reset with modal focus and Escape', async () => {
  const user = userEvent.setup()
  const onReset = vi.fn()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:invalid') })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  render(<StorageSafetyNotice issues={['invalid']} rawEntries={[]} snapshot={state} onRestore={vi.fn()} onReset={onReset}/>)
  await user.click(screen.getByRole('button', { name: '导出原始记录' }))
  await user.click(screen.getByRole('checkbox'))
  const reset = screen.getByRole('button', { name: '强制重置' })
  await user.click(reset)
  expect(screen.getByRole('dialog', { name: '确认强制重置' }).getAttribute('aria-modal')).toBe('true')
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(reset))
  expect(onReset).not.toHaveBeenCalled()
})

test('newer recovery upload invalidates a slower older selection', async () => {
  const user = userEvent.setup()
  renderNotice()
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  const backup = createBackup(state)
  const first = new File([''], 'slow.json', { type: 'application/json' })
  let finish!: (text: string) => void
  first.text = () => new Promise(resolve => { finish = resolve })
  await user.upload(input, first)
  await user.upload(input, new File(['invalid'], 'newest.json', { type: 'application/json' }))
  await act(async () => { finish(JSON.stringify(backup)) })
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('所选文件不是'))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('oversized compact raw export never enables an unsafe emergency reset', async () => {
  const user = userEvent.setup()
  const download = vi.fn(() => 'blob:large')
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: download })
  const original = Storage.prototype.getItem
  const large = '测'.repeat(4 * 1024 * 1024)
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key) {
    return key === 'lexora:settings' ? large : original.call(this, key)
  })
  render(<StorageSafetyNotice issues={['write-failed']} rawEntries={[]} snapshot={state} onRestore={vi.fn()} onReset={vi.fn()}/>)
  await user.click(screen.getByRole('button', { name: '导出原始记录' }))
  expect(download).not.toHaveBeenCalled()
  expect(screen.getByRole('status').textContent).toContain('10 MiB')
  expect(screen.queryByRole('button', { name: '强制重置' })).toBeNull()
})

test('current recovery backup is compact and remains importable on the recovery screen', async () => {
  const user = userEvent.setup()
  const download = vi.fn((_blob: Blob) => 'blob:compact-current')
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: download })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  const onRestore = vi.fn()
  renderNotice(onRestore)
  await user.click(screen.getByRole('button', { name: '下载当前恢复备份' }))
  await waitFor(() => expect(download).toHaveBeenCalled())
  const blob = download.mock.calls[0]?.[0]
  expect(blob).toBeInstanceOf(Blob)
  const raw = await blob!.text()
  expect(raw).toBe(JSON.stringify(JSON.parse(raw)))
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  await user.upload(input, new File([raw], 'recovery.json', { type: 'application/json' }))
  expect(await screen.findByRole('dialog', { name: '确认覆盖本地学习记录' })).toBeTruthy()
  expect(onRestore).not.toHaveBeenCalled()
})

test('oversized current recovery backup warns before starting a download', async () => {
  const user = userEvent.setup()
  const download = vi.fn(() => 'blob:oversize-current')
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: download })
  const text = '测'.repeat(4 * 1024 * 1024)
  const large = { ...state, readerDocument: { id: 'fixture', title: 'Fixture', text, updatedAt: '2026-10-20T12:00:00.000Z', scrollProgress: 0, settings: { fontSize: 20, lineHeight: 'comfortable', width: 'standard', font: 'serif' } } }
  render(<StorageSafetyNotice issues={['write-failed']} rawEntries={[]} snapshot={large} onRestore={vi.fn()}/>)
  await user.click(screen.getByRole('button', { name: '下载当前恢复备份' }))
  expect(download).not.toHaveBeenCalled()
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/10 MiB/))
})

test('recovery dialog lists replacement effects and uses a destructive action without exposing the hidden picker', async () => {
  const user = userEvent.setup()
  renderNotice()
  const picker = document.querySelector<HTMLInputElement>('input[type="file"]')!
  const backup = createBackup(state, undefined, new Date(), { manualSession: null })
  await user.upload(picker, new File([JSON.stringify(backup)], 'fixture.json', { type: 'application/json' }))
  const dialog = await screen.findByRole('dialog', { name: '确认覆盖本地学习记录' })
  expect(dialog.textContent).toMatch(/将清除[^。]*手动练习会话/)
  expect(dialog.textContent).toMatch(/保留不变[^。]*句子阅读记录/)
  expect(screen.getByRole('button', { name: '覆盖并恢复' }).getAttribute('data-variant')).toBe('destructive')
})

test('safety recovery picker is hidden from both Tab navigation and assistive technology', () => {
  renderNotice()
  const picker = document.querySelector<HTMLInputElement>('input[type="file"]')!
  expect(picker.tabIndex).toBe(-1)
  expect(picker.getAttribute('aria-hidden')).toBe('true')
})

test('cancelling while an asynchronous recovery is preparing aborts the write', async () => {
  const user = userEvent.setup()
  let finish!: () => void
  let signal: AbortSignal | undefined
  let committed = false
  const pause = new Promise<void>(resolve => { finish = resolve })
  const onRestore = vi.fn(async (_file: BackupFile, _skip?: boolean, nextSignal?: AbortSignal) => {
    signal = nextSignal
    await pause
    if (!signal?.aborted) committed = true
  })
  render(<StorageSafetyNotice issues={['invalid']} rawEntries={[]} snapshot={state} onRestore={onRestore}/>)
  const file = new File([JSON.stringify(createBackup(state))], 'fixture.json', { type: 'application/json' })
  await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, file)
  await user.click(await screen.findByRole('button', { name: '覆盖并恢复' }))
  await user.keyboard('{Escape}')
  await act(async () => { finish() })
  expect(committed).toBe(false)
  expect(signal?.aborted).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('optional backup chunk failure leaves the synchronous raw export available', async () => {
  const user = userEvent.setup()
  const download = vi.fn((_blob: Blob) => 'blob:raw-fallback')
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: download })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  vi.doMock('../../features/backup', () => { throw new Error('fixture chunk unavailable') })
  try {
    const onRestore = vi.fn()
    renderNotice(onRestore)
    const picker = document.querySelector<HTMLInputElement>('input[type="file"]')!
    const file = new File([JSON.stringify(createBackup(state))], 'fixture.json', { type: 'application/json' })
    await user.upload(picker, file)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('无法加载备份验证功能'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: '导出原始记录' }))
    expect(download).toHaveBeenCalledTimes(1)
    const raw = await download.mock.calls[0][0].text()
    expect(raw).toContain('lexora-raw-storage-export')
    expect(onRestore).not.toHaveBeenCalled()
  } finally {
    vi.doUnmock('../../features/backup')
  }
})
