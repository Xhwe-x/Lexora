import { afterEach, expect, test, vi } from 'vitest'
import { clearRemoteSyncState, downloadSyncState, testSyncConnection, uploadSyncState } from './client'

const options = { serviceUrl: 'https://sync.example.test', token: 'test-token' }

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => payload } as Response
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test.each([
  [{ version: 1, data: { probe: 'current' } }, { version: 1, data: { probe: 'current' } }],
  [{ version: 1, state: { probe: 'legacy' } }, { version: 1, data: { probe: 'legacy' } }]
])('download accepts exactly one supported state envelope and returns the client data shape', async (payload, expected) => {
  const fetchMock = vi.fn(async () => jsonResponse(payload))
  vi.stubGlobal('fetch', fetchMock)

  await expect(downloadSyncState(options)).resolves.toEqual(expected)
  expect(fetchMock).toHaveBeenCalledWith('https://sync.example.test/api/sync/state', expect.objectContaining({ headers: { authorization: 'Bearer test-token' } }))
})

test.each([
  { version: 1, data: { probe: true }, state: { probe: true } },
  { version: 1 },
  { version: 2, data: { probe: true } },
  [],
  { version: 1, data: [] },
  { version: 1, state: [] }
])('download rejects malformed, ambiguous, or array response envelopes', async payload => {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(payload)))

  await expect(downloadSyncState(options)).rejects.toThrow('同步服务返回的数据格式无效。')
})

test('upload keeps the current data request envelope and normalizes a legacy response envelope', async () => {
  const fetchMock = vi.fn(async (_input: string, _init?: RequestInit) => jsonResponse({ version: 1, state: { saved: true } }))
  vi.stubGlobal('fetch', fetchMock)

  await expect(uploadSyncState({ draft: 'local' }, options)).resolves.toEqual({ version: 1, data: { saved: true } })
  const init = fetchMock.mock.calls[0]?.[1]
  expect(init?.method).toBe('PUT')
  const headers = new Headers(init?.headers)
  expect(headers.get('content-type')).toBe('application/json')
  expect(headers.get('authorization')).toBe('Bearer test-token')
  expect(headers.get('If-None-Match')).toBe('*')
  expect(JSON.parse(String(init?.body))).toEqual({ version: 1, data: { draft: 'local' } })
})

test('upload excludes local-only sections and a legacy manual session', async () => {
  const mock = vi.fn(async (_input: string, _init?: RequestInit) => jsonResponse({ version: 1, data: {} }))
  vi.stubGlobal('fetch', mock)
  const state = { version: 1, studyLibrary: {}, sentenceReading: {}, immersivePreferences: {}, manualSession: {}, activeSession: { reviewReason: 'manual' } }
  await uploadSyncState(state, options)
  expect(JSON.parse(String(mock.mock.calls[0][1]?.body)).data).toEqual({ version: 1, activeSession: null })
  expect(state.activeSession.reviewReason).toBe('manual')
})

test('remote errors use localized status rather than displaying raw server details', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'Unauthorized' }, false, 401)))
  await expect(downloadSyncState(options)).rejects.toThrow('同步 Token 无效')
})

test('health uses mock transport, omits credentials and never touches sync state', async () => {
  const mock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ ok: true, status: 'ok' }))
  const signal = new AbortController().signal
  await expect(testSyncConnection({ serviceUrl: options.serviceUrl, signal }, mock)).resolves.toBeUndefined()
  expect(mock).toHaveBeenCalledExactlyOnceWith('https://sync.example.test/health', { method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error', signal })
  mock.mockResolvedValueOnce(jsonResponse({ ok: false }))
  await expect(testSyncConnection(options, mock)).rejects.toThrow('有效的健康状态')
})

test('remote deletion is verified only against injected transport and requires a token and exact 204', async () => {
  const mock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }))
  await expect(clearRemoteSyncState({ ...options, token: ' ' }, mock)).rejects.toThrow(/token/i)
  expect(mock).not.toHaveBeenCalled()
  await expect(clearRemoteSyncState(options, mock)).resolves.toBeUndefined()
  expect(mock).toHaveBeenCalledExactlyOnceWith('https://sync.example.test/api/sync/state', expect.objectContaining({
    method: 'DELETE', redirect: 'error', credentials: 'omit', headers: { authorization: 'Bearer test-token' }
  }))
  mock.mockResolvedValueOnce(jsonResponse({}, true, 200))
  await expect(clearRemoteSyncState(options, mock)).rejects.toThrow('未确认清除')
})

test.each(['upload', 'download'] as const)('%s uses the loopback default and sends neither cookies nor redirected credentials', async action => {
  const mock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ version: 1, data: {} }))
  vi.stubGlobal('fetch', mock)
  const config = { serviceUrl: ' ', token: ' test-token ' }
  if (action === 'upload') await uploadSyncState({ local: 'fixture' }, config)
  else await downloadSyncState(config)
  expect(mock).toHaveBeenCalledExactlyOnceWith('http://127.0.0.1:8787/api/sync/state', expect.objectContaining({
    redirect: 'error', credentials: 'omit', headers: expect.objectContaining({ authorization: 'Bearer test-token' })
  }))
})

test.each(['upload', 'download'] as const)('%s rejects an invalid service URL before transport', async action => {
  const mock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ version: 1, data: {} }))
  vi.stubGlobal('fetch', mock)
  const config = { serviceUrl: 'https://sync.example.test/?preset=fixture', token: 'test-token' }
  const operation = action === 'upload' ? uploadSyncState({}, config) : downloadSyncState(config)
  await expect(operation).rejects.toThrow(/查询参数/)
  expect(mock).not.toHaveBeenCalled()
})

test('a 403 explains that the server may be rejecting the web origin without exposing raw errors', async () => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ error: 'sensitive fixture' }, false, 403)))
  await expect(downloadSyncState(options)).rejects.toThrow(/403.*CORS/)
})

test('PUT protects first upload, forwards known If-Match, and yields the returned strong ETag', async () => {
  const mock = vi.fn<typeof fetch>().mockImplementation(async () =>
    new Response('{"version":1,"data":{}}', { headers: { ETag: '"fixture-new"' } }))
  vi.stubGlobal('fetch', mock)
  await expect(uploadSyncState({}, options)).resolves.toMatchObject({ etag: '"fixture-new"' })
  expect(new Headers(mock.mock.calls[0][1]?.headers).get('If-None-Match')).toBe('*')
  expect(new Headers(mock.mock.calls[0][1]?.headers).has('If-Match')).toBe(false)
  const withTag = { ...options, ifMatch: '"fixture-old"' }
  await uploadSyncState({}, withTag)
  expect(new Headers(mock.mock.calls[1][1]?.headers).get('If-Match')).toBe('"fixture-old"')
  expect(new Headers(mock.mock.calls[1][1]?.headers).has('If-None-Match')).toBe(false)
})

test('GET captures the ETag and bypasses the browser cache', async () => {
  const mock = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"version":1,"data":{}}', { headers: { ETag: '"fixture-current"' } }))
  vi.stubGlobal('fetch', mock)
  await expect(downloadSyncState(options)).resolves.toMatchObject({ etag: '"fixture-current"' })
  expect(mock.mock.calls[0][1]?.cache).toBe('no-store')
})

test('precondition failure carries only the current validated strong tag, without needing a response body', async () => {
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 412, headers: { ETag: '"fixture-latest"' } }))
    .mockResolvedValueOnce(new Response(null, { status: 412, headers: { ETag: 'W/"no-weak-tag"' } }))
  vi.stubGlobal('fetch', mock)
  await expect(uploadSyncState({}, options)).rejects.toMatchObject({ name: 'SyncConflictError', status: 412, currentEtag: '"fixture-latest"' })
  await expect(uploadSyncState({}, options)).rejects.toMatchObject({ name: 'SyncConflictError', status: 412, currentEtag: null })
})

test('DELETE submits the known If-Match and propagates a typed conflict instead of success', async () => {
  const mock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 412, headers: { ETag: '"fixture-other"' } }))
  const withTag = { ...options, ifMatch: '"fixture-old"' }
  await expect(clearRemoteSyncState(withTag, mock)).rejects.toMatchObject({ name: 'SyncConflictError', status: 412, currentEtag: '"fixture-other"' })
  expect(new Headers(mock.mock.calls[0][1]?.headers).get('If-Match')).toBe('"fixture-old"')
})

test('query parameter URL validation uses the corrected localized message', async () => {
  vi.stubGlobal('fetch', vi.fn())
  await expect(downloadSyncState({ ...options, serviceUrl: 'https://sync.example.test/?fixture=yes' })).rejects.toThrow('不能包含登录信息、查询参数或片段')
})
