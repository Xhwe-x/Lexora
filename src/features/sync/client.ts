export type SyncState = Record<string, unknown>
export type SyncDownloadHandler = (state: SyncState, signal?: AbortSignal) => void | Promise<void>

export type SyncClientOptions = {
  serviceUrl: string
  token: string
  signal?: AbortSignal
  ifMatch?: string | null
}

export type SyncResponse = {
  version: 1
  data: SyncState
  etag?: string
}

export function strongSyncEtag(value: string | null | undefined): string | null {
  return value && /^"[!#-~]{1,128}"$/.test(value) ? value : null
}

export class SyncConflictError extends Error {
  readonly status = 412
  constructor(readonly currentEtag: string | null) {
    super('云端状态已变更。请确认使用哪个版本。')
    this.name = 'SyncConflictError'
  }
}

export function getSyncServiceUrl(configuredUrl?: unknown) {
  return (typeof configuredUrl === 'string' && configuredUrl.trim()) || 'http://127.0.0.1:8787'
}

function getEndpoint(serviceUrl: string) {
  return normalizeSyncServiceUrl(serviceUrl) + '/api/sync/state'
}

function requireAccess(options: SyncClientOptions) {
  const serviceUrl = getSyncServiceUrl(options.serviceUrl)
  if (!options.token.trim()) throw new Error('请输入同步 token。')
  return serviceUrl
}

async function parseResponse(response: Response): Promise<SyncResponse> {
  const etag = strongSyncEtag(response.headers?.get('ETag'))
  if (!response.ok) {
    if (response.status === 412) throw new SyncConflictError(etag)
    const errors: Record<number, string> = {
      400: '同步数据格式不正确。', 401: '同步 Token 无效，请检查后重试。', 403: '同步服务拒绝此请求（403）。请检查访问权限或服务允许的网页来源（CORS）。',
      404: '没有找到云端状态，请检查服务地址或先上传。', 413: '学习状态过大，超出同步服务限制。',
      429: '请求过于频繁，请稍后重试。', 503: '同步服务暂不可用，请检查服务端 Token 配置。'
    }
    throw new Error(errors[response.status] ?? '同步服务请求失败（HTTP ' + response.status + '）。')
  }
  let payload: unknown
  try { payload = await response.json() } catch { throw new Error('同步服务返回了无法读取的响应。') }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || (payload as { version?: unknown }).version !== 1) throw new Error('同步服务返回的数据格式无效。')
  const envelope = payload as { data?: unknown; state?: unknown }
  const hasData = Object.hasOwn(envelope, 'data')
  const hasState = Object.hasOwn(envelope, 'state')
  const data = hasData ? envelope.data : hasState ? envelope.state : undefined
  if (hasData === hasState || !data || typeof data !== 'object' || Array.isArray(data)) throw new Error('同步服务返回的数据格式无效。')
  return { version: 1, data: data as SyncState, ...(etag ? { etag } : {}) }
}

export async function uploadSyncState(state: SyncState, options: SyncClientOptions) {
  // Keep the existing remote envelope lightweight even if a caller passes a local backup.
  const data = { ...state }
  for (const field of ['studyLibrary', 'sentenceReading', 'immersivePreferences', 'manualSession', 'practicePreferences']) delete data[field]
  if ((data.activeSession as { reviewReason?: unknown } | undefined)?.reviewReason === 'manual') data.activeSession = null
  const serviceUrl = requireAccess(options)
  const ifMatch = strongSyncEtag(options.ifMatch)
  if (options.ifMatch != null && !ifMatch) throw new Error('同步版本无效，请先下载云端状态。')
  const headers: Record<string, string> = { 'content-type': 'application/json', authorization: `Bearer ${options.token.trim()}` }
  if (ifMatch) headers['If-Match'] = ifMatch
  else headers['If-None-Match'] = '*'
  const response = await fetch(getEndpoint(serviceUrl), { method: 'PUT', credentials: 'omit', redirect: 'error', headers, body: JSON.stringify({ version: 1, data }), signal: options.signal })
  return parseResponse(response)
}

export async function downloadSyncState(options: SyncClientOptions) {
  const serviceUrl = requireAccess(options)
  const response = await fetch(getEndpoint(serviceUrl), { cache: 'no-store', credentials: 'omit', redirect: 'error', headers: { authorization: `Bearer ${options.token.trim()}` }, signal: options.signal })
  return parseResponse(response)
}

export function normalizeSyncServiceUrl(serviceUrl: string) {
  let target: URL
  try { target = new URL(getSyncServiceUrl(serviceUrl)) } catch { throw new Error('请输入有效的同步服务地址。') }
  if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password || target.search || target.hash) {
    throw new Error('同步服务地址只支持 HTTP 或 HTTPS，不能包含登录信息、查询参数或片段。')
  }
  return target.href.replace(/\/$/, '')
}

// These actions run only when explicitly invoked by Settings, never during app startup or sync.
export async function testSyncConnection(options: Pick<SyncClientOptions, 'serviceUrl' | 'signal'>, transport: typeof fetch = fetch) {
  const response = await transport(normalizeSyncServiceUrl(options.serviceUrl) + '/health', {
    method: 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error', signal: options.signal
  })
  if (!response.ok) throw new Error('连接测试失败（HTTP ' + response.status + '）。')
  let payload: unknown
  try { payload = await response.json() } catch { throw new Error('服务没有返回有效的健康状态。') }
  if (!payload || typeof payload !== 'object' || (payload as { ok?: unknown }).ok !== true) {
    throw new Error('服务没有返回有效的健康状态。')
  }
}

export async function clearRemoteSyncState(options: SyncClientOptions, transport: typeof fetch = fetch) {
  const target = normalizeSyncServiceUrl(requireAccess(options)) + '/api/sync/state'
  const ifMatch = strongSyncEtag(options.ifMatch)
  if (options.ifMatch != null && !ifMatch) throw new Error('同步版本无效，请先下载云端状态。')
  const headers = { authorization: 'Bearer ' + options.token.trim(), ...(ifMatch ? { 'If-Match': ifMatch } : {}) }
  const response = await transport(target, { method: 'DELETE', credentials: 'omit', redirect: 'error', headers, signal: options.signal })
  if (!response.ok) await parseResponse(response)
  if (response.status !== 204) throw new Error('服务未确认清除云端状态，请检查同步服务。')
}

export function createSyncClient(options: SyncClientOptions) {
  return {
    upload: (state: SyncState) => uploadSyncState(state, options),
    download: () => downloadSyncState(options)
  }
}
