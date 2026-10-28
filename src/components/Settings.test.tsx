import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Settings } from './Settings'
import type { SyncState } from '../features/sync/client'
import { STORAGE_KEYS } from '../lib/storageKeys'

const { isDesktopMock } = vi.hoisted(() => ({ isDesktopMock: vi.fn(() => false) }))
vi.mock('../lib/platform', () => ({ isDesktop: isDesktopMock }))

const syncSnapshot: SyncState = { version: 1, settings: { dailyCount: 8 } }

beforeEach(() => isDesktopMock.mockReturnValue(false))

function renderSettings(overrides: Partial<Parameters<typeof Settings>[0]> = {}) {
  return render(<Settings dailyCount={8} max={12} onCount={vi.fn()} onReset={vi.fn()} syncSnapshot={syncSnapshot} {...overrides}/>)
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

test('daily count keeps an editable draft, falls back on empty commit, clamps, and forwards step buttons', async () => {
  const user = userEvent.setup()
  const onCount = vi.fn()
  renderSettings({ onCount })
  const input = screen.getByRole('textbox', { name: '每日新词数量' }) as HTMLInputElement

  await user.clear(input)
  expect(input.value).toBe('')
  fireEvent.blur(input)
  expect(input.value).toBe('8')
  expect(onCount).not.toHaveBeenCalled()

  await user.clear(input)
  await user.type(input, '99')
  await user.keyboard('{Enter}')
  expect(input.value).toBe('12')
  expect(onCount).toHaveBeenCalledWith(12)

  await user.click(screen.getByRole('button', { name: '减少每日新词' }))
  expect(onCount).toHaveBeenLastCalledWith(7)
  await user.click(screen.getByRole('button', { name: '增加每日新词' }))
  expect(onCount).toHaveBeenLastCalledWith(9)
})

test('download confirmation cancel makes no request or callback, while confirm downloads once', async () => {
  const user = userEvent.setup()
  const onSyncDownload = vi.fn()
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ version: 1, data: { version: 1, settings: { dailyCount: 4 } } })
  })
  vi.stubGlobal('fetch', fetchMock)
  renderSettings({ onSyncDownload })

  await user.type(screen.getByLabelText('Token'), 'test-token')
  await user.click(screen.getByRole('button', { name: '下载状态' }))
  const dialog = screen.getByRole('dialog', { name: '下载并应用同步状态？' })
  await user.click(within(dialog).getByRole('button', { name: '取消' }))
  expect(fetchMock).not.toHaveBeenCalled()
  expect(onSyncDownload).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog', { name: '下载并应用同步状态？' })).toBeNull()

  await user.click(screen.getByRole('button', { name: '下载状态' }))
  await user.click(within(screen.getByRole('dialog', { name: '下载并应用同步状态？' })).getByRole('button', { name: '下载并应用' }))
  await waitFor(() => expect(onSyncDownload).toHaveBeenCalledTimes(1))
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(onSyncDownload).toHaveBeenCalledWith({ version: 1, settings: { dailyCount: 4 } })
})

test('privacy details preserve the native disclosure and static reading preference row', async () => {
  const user = userEvent.setup()
  renderSettings()
  const details = screen.getByText('数据与隐私').closest('details')!
  expect(details.hasAttribute('open')).toBe(false)
  await user.click(screen.getByText('数据与隐私'))
  expect(details.hasAttribute('open')).toBe(true)

  const readingRow = screen.getByText('阅读偏好').closest('.settingsRow') as HTMLElement
  expect(within(readingRow).getByText('阅读页 Aa')).toBeTruthy()
  expect(within(readingRow).queryByRole('button')).toBeNull()
})

test('reset action forwards the clicked button through Settings', async () => {
  const user = userEvent.setup()
  const onReset = vi.fn()
  renderSettings({ onReset })
  await user.click(screen.getByText('数据与隐私'))
  const resetButton = screen.getByRole('button', { name: '重置所有记录' })
  await user.click(resetButton)
  expect(onReset).toHaveBeenCalledTimes(1)
  expect(onReset).toHaveBeenCalledWith(resetButton)
})

test('sync service URL is saved only as local configuration when edited', async () => {
  const user = userEvent.setup()
  renderSettings()
  const input = screen.getByLabelText('服务地址')
  await user.clear(input)
  await user.type(input, 'http://sync.example.test')
  fireEvent.blur(input)
  expect(localStorage.getItem(STORAGE_KEYS.syncServiceUrl)).toBe(JSON.stringify('http://sync.example.test'))
})

test('sync refuses to request when the service URL cannot be saved', async () => {
  const user = userEvent.setup()
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const originalSetItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
    if (key === STORAGE_KEYS.syncServiceUrl) throw new Error('quota')
    return originalSetItem.call(this, key, value)
  })
  renderSettings()

  const serviceUrl = screen.getByLabelText('服务地址')
  await user.clear(serviceUrl)
  await user.type(serviceUrl, 'http://sync.example.test')
  fireEvent.blur(serviceUrl)
  expect(screen.getByRole('status').textContent).toContain('未能保存同步服务地址')

  await user.type(screen.getByLabelText('Token'), 'test-token')
  await user.click(screen.getByRole('button', { name: '上传状态' }))
  expect(fetchMock).not.toHaveBeenCalled()
  expect(screen.getByRole('status').textContent).toContain('未能保存同步服务地址')
})

test('desktop hides optional sync controls while web keeps the original controls', () => {
  isDesktopMock.mockReturnValue(true)
  const desktop = renderSettings()
  expect(screen.queryByText('可选同步')).toBeNull()
  expect(screen.queryByLabelText('服务地址')).toBeNull()
  desktop.unmount()

  isDesktopMock.mockReturnValue(false)
  renderSettings()
  expect(screen.getByText('可选同步')).toBeTruthy()
  expect(screen.getByLabelText('服务地址')).toBeTruthy()
})
