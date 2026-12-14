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
  expect(onSyncDownload).toHaveBeenCalledWith({ version: 1, settings: { dailyCount: 4 } }, expect.any(AbortSignal))
})

test('privacy details preserve the native disclosure and global theme replaces fake preference rows', async () => {
  const user = userEvent.setup()
  renderSettings()
  const details = screen.getByText('数据与隐私').closest('details')!
  expect(details.hasAttribute('open')).toBe(false)
  await user.click(screen.getByText('数据与隐私'))
  expect(details.hasAttribute('open')).toBe(true)

  expect(screen.queryByText('阅读偏好')).toBeNull()
  const theme = screen.getByRole('radiogroup', { name: '外观模式' })
  expect(within(theme).getAllByRole('radio')).toHaveLength(3)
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

test('token is required before download confirmation opens', async () => {
  const user = userEvent.setup()
  renderSettings()
  await user.click(screen.getByRole('button', { name: '下载状态' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByRole('status').textContent).toMatch(/请输入同步 Token/)
})

test('cancel and unmount abort the request and a late download cannot overwrite local state', async () => {
  const user = userEvent.setup()
  const onSyncDownload = vi.fn()
  const requests: AbortSignal[] = []
  const fetchMock = vi.fn((_url: string, request: RequestInit) => new Promise((_resolve, reject) => {
    const signal = request.signal!
    requests.push(signal)
    signal.addEventListener('abort', () => reject(new Error('aborted')))
  }))
  vi.stubGlobal('fetch', fetchMock)
  const { unmount } = renderSettings({ onSyncDownload })
  await user.type(screen.getByLabelText('Token'), 'test-token')
  await user.click(screen.getByRole('button', { name: '下载状态' }))
  await user.click(screen.getByRole('button', { name: '下载并应用' }))
  await user.click(screen.getByRole('button', { name: '取消' }))
  expect(requests[0].aborted).toBe(true)
  expect(screen.getByRole('status').textContent).toContain('已取消')
  await user.click(screen.getByRole('button', { name: '上传状态' }))
  unmount()
  expect(requests[1].aborted).toBe(true)
  expect(onSyncDownload).not.toHaveBeenCalled()
})

test('health checks only the mock endpoint after manual activation, even without a token', async () => {
  const user = userEvent.setup(), fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}'))
  vi.stubGlobal('fetch', fetchMock)
  renderSettings()
  expect(fetchMock).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: '连接测试' }))
  expect(await screen.findByText('连接正常。未发送 Token 或学习数据。')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toMatch(/\/health$/); expect(init.method).toBe('GET'); expect(init.headers).toBeUndefined()
})

test('clearing simulated remote state requires confirmation and leaves local state untouched', async () => {
  const user = userEvent.setup(), fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetchMock)
  const onSyncDownload = vi.fn(), onReset = vi.fn()
  renderSettings({ onSyncDownload, onReset })
  localStorage.setItem(STORAGE_KEYS.progress, '{"fake":"local remains"}')
  const open = screen.getByRole('button', { name: '清除云端状态' })
  await user.click(open); expect(screen.queryByRole('dialog')).toBeNull()
  await user.type(screen.getByLabelText('Token'), 'fake-test-only')
  await user.click(open)
  const dialog = screen.getByRole('dialog', { name: '清除云端状态？' })
  expect(fetchMock).not.toHaveBeenCalled()
  await user.click(within(dialog).getByRole('button', { name: '保留云端状态' }))
  expect(fetchMock).not.toHaveBeenCalled()
  await user.click(open)
  await user.click(screen.getByRole('button', { name: '确认清除云端状态' }))
  expect(await screen.findByText('已清除云端状态，本地学习记录不变。')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock.mock.calls[0][1].method).toBe('DELETE')
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe('{"fake":"local remains"}')
  expect(onSyncDownload).not.toHaveBeenCalled(); expect(onReset).not.toHaveBeenCalled()
})

test('privacy disclosure shows a decorative arrow and uses the loopback service hint', async () => {
  const user = userEvent.setup()
  render(<Settings dailyCount={10} max={100} onCount={vi.fn()} onReset={vi.fn()}/>)
  const summary = screen.getByText('数据与隐私').closest('summary')!
  expect(summary.querySelector('.lucide-chevron-right')?.getAttribute('aria-hidden')).toBe('true')
  expect((screen.getByLabelText('服务地址') as HTMLInputElement).placeholder).toBe('http://127.0.0.1:8787')
  await user.click(summary)
  expect(summary.closest('details')?.hasAttribute('open')).toBe(true)
})

const etagKey = 'lexora:sync-etag'
function syncResponse(etag: string, dailyCount = 4) {
  return new Response(JSON.stringify({ version: 1, data: { version: 1, settings: { dailyCount } } }), { headers: { ETag: etag } })
}

test('web upload persists only its ETag, and confirmed deletion uses then removes it', async () => {
  const user = userEvent.setup()
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(syncResponse('"fixture-written"')).mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', mock)
  renderSettings()
  await user.type(screen.getByLabelText('Token'), 'synthetic-test-only')
  await user.click(screen.getByRole('button', { name: '上传状态' }))
  await screen.findByText('已上传当前本地状态。')
  expect(localStorage.getItem(etagKey)).toBe('"fixture-written"')
  expect(new Headers(mock.mock.calls[0][1]?.headers).get('If-None-Match')).toBe('*')
  expect(Object.values(localStorage).join(' ')).not.toContain('synthetic-test-only')
  await user.click(screen.getByRole('button', { name: '清除云端状态' }))
  await user.click(screen.getByRole('button', { name: '确认清除云端状态' }))
  await screen.findByText('已清除云端状态，本地学习记录不变。')
  expect(new Headers(mock.mock.calls[1][1]?.headers).get('If-Match')).toBe('"fixture-written"')
  expect(localStorage.getItem(etagKey)).toBeNull()
})

test('a 412 focuses the safe choice, and forcing overwrite retries only against the conflict version', async () => {
  const user = userEvent.setup()
  localStorage.setItem(etagKey, '"fixture-old"')
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 412, headers: { ETag: '"fixture-remote"' } }))
    .mockResolvedValueOnce(new Response(null, { status: 412, headers: { ETag: '"fixture-third-write"' } }))
    .mockResolvedValueOnce(syncResponse('"fixture-final"'))
  vi.stubGlobal('fetch', mock)
  renderSettings()
  await user.type(screen.getByLabelText('Token'), 'synthetic-test-only')
  await user.click(screen.getByRole('button', { name: '上传状态' }))
  const dialog = await screen.findByRole('dialog', { name: '云端状态已变更' })
  await waitFor(() => expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: '取消' })))
  expect(localStorage.getItem(etagKey)).toBe('"fixture-old"')
  await user.click(within(dialog).getByRole('button', { name: '强制覆盖云端' }))
  await screen.findByRole('dialog', { name: '云端状态已变更' })
  expect(new Headers(mock.mock.calls[1][1]?.headers).get('If-Match')).toBe('"fixture-remote"')
  expect(localStorage.getItem(etagKey)).toBe('"fixture-old"')
  await user.click(screen.getByRole('button', { name: '强制覆盖云端' }))
  await screen.findByText('已上传当前本地状态。')
  expect(new Headers(mock.mock.calls[2][1]?.headers).get('If-Match')).toBe('"fixture-third-write"')
  expect(localStorage.getItem(etagKey)).toBe('"fixture-final"')
})

test('conflict download refreshes known ETag only after authorized local application', async () => {
  const user = userEvent.setup()
  localStorage.setItem(etagKey, '"fixture-old"')
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 412, headers: { ETag: '"fixture-remote"' } }))
    .mockResolvedValueOnce(syncResponse('"fixture-current"'))
  const onSyncDownload = vi.fn()
  vi.stubGlobal('fetch', mock)
  renderSettings({ onSyncDownload })
  await user.type(screen.getByLabelText('Token'), 'test-token')
  await user.click(screen.getByRole('button', { name: '上传状态' }))
  await user.click(await screen.findByRole('button', { name: '先下载云端状态' }))
  await screen.findByText('已下载并应用同步状态。')
  expect(onSyncDownload).toHaveBeenCalledExactlyOnceWith(
    { version: 1, settings: { dailyCount: 4 } }, expect.any(AbortSignal)
  )
  expect(localStorage.getItem(etagKey)).toBe('"fixture-current"')
})

test('an address change invalidates the old ETag before any new upload', async () => {
  const user = userEvent.setup()
  localStorage.setItem(STORAGE_KEYS.syncServiceUrl, JSON.stringify('https://one.example.test'))
  localStorage.setItem(etagKey, '"fixture-old"')
  const mock = vi.fn<typeof fetch>().mockResolvedValue(syncResponse('"fixture-new-service"'))
  vi.stubGlobal('fetch', mock)
  renderSettings()
  fireEvent.change(screen.getByLabelText('服务地址'), { target: { value: 'https://two.example.test' } })
  fireEvent.blur(screen.getByLabelText('服务地址'))
  expect(localStorage.getItem(etagKey)).toBeNull()
  await user.type(screen.getByLabelText('Token'), 'test-token')
  await user.click(screen.getByRole('button', { name: '上传状态' }))
  await screen.findByText('已上传当前本地状态。')
  expect(new Headers(mock.mock.calls[0][1]?.headers).get('If-None-Match')).toBe('*')
})

test('a late response following cancellation does not apply state or change the ETag', async () => {
  const user = userEvent.setup()
  localStorage.setItem(etagKey, '"fixture-old"')
  let resolveDownload!: (response: Response) => void
  const mock = vi.fn<typeof fetch>().mockImplementation(() => new Promise(resolve => { resolveDownload = resolve }))
  const onSyncDownload = vi.fn()
  vi.stubGlobal('fetch', mock)
  renderSettings({ onSyncDownload })
  await user.type(screen.getByLabelText('Token'), 'test-token')
  await user.click(screen.getByRole('button', { name: '下载状态' }))
  await user.click(screen.getByRole('button', { name: '下载并应用' }))
  await user.click(screen.getByRole('button', { name: '取消' }))
  resolveDownload(syncResponse('"fixture-late"'))
  await screen.findByText('已取消同步请求。')
  expect(onSyncDownload).not.toHaveBeenCalled()
  expect(localStorage.getItem(etagKey)).toBe('"fixture-old"')
})

test('a download apply failure cannot advance the locally recorded ETag', async () => {
  const user = userEvent.setup()
  localStorage.setItem(etagKey, '"fixture-old"')
  const mock = vi.fn<typeof fetch>().mockResolvedValue(syncResponse('"fixture-not-applied"'))
  const onSyncDownload = vi.fn().mockRejectedValue(new Error('没有写入本地记录。'))
  vi.stubGlobal('fetch', mock)
  renderSettings({ onSyncDownload })
  await user.type(screen.getByLabelText('Token'), 'test-token')
  await user.click(screen.getByRole('button', { name: '下载状态' }))
  await user.click(screen.getByRole('button', { name: '下载并应用' }))
  await screen.findByText('没有写入本地记录。')
  expect(localStorage.getItem(etagKey)).toBe('"fixture-old"')
})

test('failed health or delete operations report failure without erasing the ETag', async () => {
  const user = userEvent.setup()
  localStorage.setItem(etagKey, '"fixture-old"')
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
  vi.stubGlobal('fetch', mock)
  renderSettings()
  await user.click(screen.getByRole('button', { name: '连接测试' }))
  await screen.findByText(/连接测试失败.*503/)
  await user.type(screen.getByLabelText('Token'), 'test-token')
  await user.click(screen.getByRole('button', { name: '清除云端状态' }))
  await user.click(screen.getByRole('button', { name: '确认清除云端状态' }))
  await screen.findByText(/403.*CORS/)
  expect(localStorage.getItem(etagKey)).toBe('"fixture-old"')
})

test('Settings theme can return from an explicit preference to following the system', async () => {
  const user = userEvent.setup()
  const original = document.documentElement.dataset.theme
  delete document.documentElement.dataset.theme
  try {
    renderSettings()
    const group = screen.getByRole('radiogroup', { name: '外观模式' })
    const auto = within(group).getByRole('radio', { name: '自动' })
    const dark = within(group).getByRole('radio', { name: '深色' })
    expect(auto.getAttribute('aria-checked')).toBe('true')
    await user.click(dark)
    expect(dark.getAttribute('aria-checked')).toBe('true')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark')
    await user.click(auto)
    expect(auto.getAttribute('aria-checked')).toBe('true')
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBeNull()
  } finally {
    if (original) document.documentElement.dataset.theme = original
    else delete document.documentElement.dataset.theme
  }
})

test('a service-address edit in another tab does not carry the entered token to the new host', async () => {
  const user = userEvent.setup()
  const mock = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', mock)
  renderSettings()
  await user.type(screen.getByLabelText('Token'), 'previous-host-fixture')
  const nextAddress = JSON.stringify('https://other.example.test')
  localStorage.setItem(STORAGE_KEYS.syncServiceUrl, nextAddress)
  fireEvent(window, new StorageEvent('storage', { key: STORAGE_KEYS.syncServiceUrl, newValue: nextAddress }))
  expect((screen.getByLabelText('服务地址') as HTMLInputElement).value).toBe('https://other.example.test')
  expect((screen.getByLabelText('Token') as HTMLInputElement).value).toBe('')
  await user.click(screen.getByRole('button', { name: '上传状态' }))
  expect(mock).not.toHaveBeenCalled()
})

test('DELETE 412 without a current ETag clears the stale version without offering a missing download', async () => {
  const user = userEvent.setup()
  localStorage.setItem(etagKey, '"fixture-deleted"')
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 412 }))
  vi.stubGlobal('fetch', mock)
  renderSettings()
  await user.type(screen.getByLabelText('Token'), 'test-token')
  await user.click(screen.getByRole('button', { name: '清除云端状态' }))
  await user.click(screen.getByRole('button', { name: '确认清除云端状态' }))
  expect(mock).toHaveBeenCalledTimes(1)
  expect(mock.mock.calls[0][1]?.method).toBe('DELETE')
  expect(new Headers(mock.mock.calls[0][1]?.headers).get('If-Match')).toBe('"fixture-deleted"')
  expect(localStorage.getItem(etagKey)).toBeNull()
  expect(screen.getByRole('status').textContent).toContain('云端状态已被其他设备清除')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('button', { name: '先下载云端状态' })).toBeNull()
})
