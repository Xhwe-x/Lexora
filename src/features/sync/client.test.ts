import { afterEach, expect, test, vi } from 'vitest'
import { downloadSyncState, uploadSyncState } from './client'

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
  expect(init).toEqual(expect.objectContaining({ method: 'PUT', headers: { 'content-type': 'application/json', authorization: 'Bearer test-token' } }))
  expect(JSON.parse(String(init?.body))).toEqual({ version: 1, data: { draft: 'local' } })
})
