import type { ReaderCue, ReaderImportFormat } from './state'

export type ReaderImportResult = {
  title: string
  text: string
  format: ReaderImportFormat
  cues?: ReaderCue[]
  audioUrl?: string
}

export class ReaderImportError extends Error {
  code: 'empty' | 'unsupported' | 'invalid-url' | 'service-unavailable' | 'remote-failed'

  constructor(code: ReaderImportError['code'], message: string) {
    super(message)
    this.name = 'ReaderImportError'
    this.code = code
  }
}

export type RemoteImportOptions = {
  signal?: AbortSignal
  timeoutMs?: number
  maxResponseBytes?: number
}

const DEFAULT_REMOTE_TIMEOUT_MS = 8_000
const DEFAULT_MAX_RESPONSE_BYTES = 2_000_000
const DEFAULT_MAX_SUBTITLE_BYTES = 1_000_000
const MAX_SUBTITLE_CUES = 10_000
const MAX_CUE_TEXT_LENGTH = 20_000

function byteLength(value: string) {
  return typeof TextEncoder === 'undefined' ? value.length : new TextEncoder().encode(value).byteLength
}

function decodeHtmlEntities(value: string) {
  return value.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
}

function isValidCue(value: unknown): value is ReaderCue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const cue = value as Partial<ReaderCue>
  return typeof cue.id === 'string' && cue.id.trim().length > 0
    && typeof cue.startMs === 'number' && Number.isFinite(cue.startMs) && cue.startMs >= 0
    && typeof cue.endMs === 'number' && Number.isFinite(cue.endMs) && cue.endMs > cue.startMs
    && typeof cue.text === 'string' && cue.text.trim().length > 0 && cue.text.length <= MAX_CUE_TEXT_LENGTH
    && (cue.textStart === undefined || (typeof cue.textStart === 'number' && Number.isSafeInteger(cue.textStart) && cue.textStart >= 0))
    && (cue.textEnd === undefined || (typeof cue.textEnd === 'number' && Number.isSafeInteger(cue.textEnd) && cue.textEnd >= 0))
}

export function parsePlainText(input: string, title = '我的阅读'): ReaderImportResult {
  const text = input.replace(/^\uFEFF/, '').trim()
  if (!text) throw new ReaderImportError('empty', '没有可导入的文本。')
  return { title: title.trim() || '我的阅读', text, format: 'plain-text' }
}

export function parseHtmlText(input: string, title = '我的阅读'): ReaderImportResult {
  const text = decodeHtmlEntities(input.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|article|section|h[1-6])\s*>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\s+([,.!?;:])/g, '$1').replace(/\n\s*\n+/g, '\n').trim()
  if (!text) throw new ReaderImportError('empty', '网页中没有可导入的文本。')
  return { title: title.trim() || '网页文本', text, format: 'html' }
}

function parseTimestamp(value: string) {
  const match = value.match(/^(?:(\d{1,2}):)?(\d{2}):(\d{2})[,.](\d{3})$/)
  if (!match) return null
  const hours = Number(match[1] ?? 0)
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  const milliseconds = Number(match[4])
  if (minutes >= 60 || seconds >= 60) return null
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + milliseconds
}

function parseSubtitle(input: string, format: 'srt' | 'vtt'): ReaderCue[] {
  if (byteLength(input) > DEFAULT_MAX_SUBTITLE_BYTES) throw new ReaderImportError('unsupported', `${format.toUpperCase()} 字幕过大，请拆分后再导入。`)
  const normalized = input.replace(/^\uFEFF/, '').replace(/\r/g, '').trim()
  if (format === 'vtt' && !/^WEBVTT(?:\s|$)/i.test(normalized.split('\n')[0]?.trim() ?? '')) {
    throw new ReaderImportError('unsupported', 'VTT 必须以 WEBVTT 头开始。')
  }
  const blocks = normalized.split(/\n{2,}/).map(block => block.trim()).filter(Boolean)
  const cues: ReaderCue[] = []
  let malformedCue = false
  for (const block of blocks) {
    if (format === 'vtt' && /^(WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/i.test(block)) continue
    const lines = block.split('\n')
    const timingIndex = lines.findIndex(line => line.includes('-->'))
    if (timingIndex < 0) {
      malformedCue = true
      continue
    }
    const timing = lines[timingIndex].match(/(\d{1,2}:\d{2}:\d{2}[,.]\d{3}|\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{3}|\d{2}:\d{2}[,.]\d{3})/)
    if (!timing) {
      malformedCue = true
      continue
    }
    const startValue = timing[1].split(':').length === 2 ? `00:${timing[1]}` : timing[1]
    const endValue = timing[2].split(':').length === 2 ? `00:${timing[2]}` : timing[2]
    const startMs = parseTimestamp(startValue)
    const endMs = parseTimestamp(endValue)
    const text = lines.slice(timingIndex + 1).join(' ').replace(/<[^>]+>/g, '').trim()
    if (startMs === null || endMs === null || endMs <= startMs || !text) {
      malformedCue = true
      continue
    }
    if (cues.length >= MAX_SUBTITLE_CUES) throw new ReaderImportError('unsupported', `${format.toUpperCase()} 字幕 cue 数量过多，请拆分后再导入。`)
    cues.push({ id: `${format}-${cues.length + 1}`, startMs, endMs, text })
  }
  if (malformedCue || !cues.length) throw new ReaderImportError('unsupported', `没有识别到完整有效的 ${format.toUpperCase()} 字幕 cue。`)
  return cues
}

export function parseSrt(input: string, title = 'SRT 字幕'): ReaderImportResult {
  const cues = parseSubtitle(input, 'srt')
  return { title: title.trim() || 'SRT 字幕', text: cues.map(cue => cue.text).join(' '), format: 'srt', cues }
}

export function parseVtt(input: string, title = 'VTT 字幕'): ReaderImportResult {
  const cues = parseSubtitle(input, 'vtt')
  return { title: title.trim() || 'VTT 字幕', text: cues.map(cue => cue.text).join(' '), format: 'vtt', cues }
}

export function parseReaderImport(input: string, format: 'plain-text' | 'html' | 'srt' | 'vtt', title = ''): ReaderImportResult {
  if (format === 'html') return parseHtmlText(input, title)
  if (format === 'srt') return parseSrt(input, title)
  if (format === 'vtt') return parseVtt(input, title)
  return parsePlainText(input, title)
}

const remoteErrors = new Map<string, string>([
  ['A URL is required.', '请先输入文章 URL。'],
  ['The URL is too long.', '文章 URL 过长，请缩短后重试。'],
  ['The URL is invalid.', '请输入有效的文章 URL。'],
  ['Only http and https URLs are allowed.', '只支持 http(s) URL。'],
  ['The remote target is not allowed.', '导入服务不允许访问该地址，请使用公开的网页地址。'],
  ['Imported content is invalid.', '网页内容无效，请检查地址或粘贴正文。'],
  ['Origin is not allowed.', '导入服务不允许当前站点访问，请检查服务来源设置。'],
  ['Import service configuration is invalid.', '导入服务配置无效，请检查服务设置。'],
  ['Import service is unavailable.', '导入服务暂不可用，请确认服务已启动。'],
  ['The imported response is too large.', '网页内容过大，请分段粘贴正文。'],
  ['The remote request timed out.', '目标网页请求超时，请稍后重试。'],
  ['The remote content could not be fetched.', '无法获取目标网页，请检查文章地址或粘贴正文。'],
  ['The remote content type is not supported.', '不支持该网页的内容类型，请导入文本或 HTML。'],
  ['The remote content has no readable text.', '网页中没有可读取的正文，请直接粘贴文本。']
])

async function readRemoteResponse(response: Response, limit: number) {
  const tooLarge = () => new ReaderImportError('remote-failed', '导入结果过大，请分段粘贴正文。')
  if (Number(response.headers?.get?.('content-length')) > limit) throw tooLarge()
  let payload: Partial<ReaderImportResult> & { error?: unknown }
  try {
    const raw = typeof response.text === 'function' ? await response.text() : JSON.stringify(await response.json())
    if (byteLength(raw) > limit) throw tooLarge()
    payload = JSON.parse(raw)
  } catch (error) {
    if (error instanceof ReaderImportError) throw error
    if (response.ok) throw new ReaderImportError('remote-failed', '导入服务返回了无法读取的内容。')
    payload = {}
  }
  if (!response.ok) {
    const message = typeof payload?.error === 'string' ? remoteErrors.get(payload.error) : undefined
    throw new ReaderImportError('remote-failed', message ?? `导入服务请求失败（HTTP ${response.status}）。`)
  }
  return payload
}

export async function importRemoteText(url: string, serviceUrl?: string, options: RemoteImportOptions = {}): Promise<ReaderImportResult> {
  let parsedUrl: URL
  try { parsedUrl = new URL(url.trim()) } catch { throw new ReaderImportError('invalid-url', '请输入有效的 http(s) URL。') }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new ReaderImportError('invalid-url', '只支持 http(s) URL，不抓取视频二进制。')
  if (!serviceUrl?.trim()) throw new ReaderImportError('service-unavailable', '未配置远程导入服务；你仍可以粘贴纯文本或 SRT/VTT。')
  const timeoutMs = Math.max(1, options.timeoutMs ?? DEFAULT_REMOTE_TIMEOUT_MS)
  const maxResponseBytes = Math.max(1, options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES)
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let payload: Awaited<ReturnType<typeof readRemoteResponse>>
  const cancel = () => controller.abort()
  if (options.signal?.aborted) throw new DOMException('已取消导入', 'AbortError')
  options.signal?.addEventListener('abort', cancel, { once: true })
  try {
    const cancelled = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => {
        reject(options.signal?.aborted
          ? new DOMException('已取消导入', 'AbortError')
          : new ReaderImportError('remote-failed', '远程导入请求超时；请改用纯文本或字幕粘贴。'))
      }, { once: true })
      timer = setTimeout(cancel, timeoutMs)
    })
    const request = fetch(`${serviceUrl.trim().replace(/\/$/, '')}/api/import/text`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: parsedUrl.toString() }), signal: controller.signal
    }).then(response => readRemoteResponse(response, maxResponseBytes))
    payload = await Promise.race([request, cancelled])
  } catch (error) {
    if (error instanceof ReaderImportError || options.signal?.aborted) throw error
    throw new ReaderImportError('remote-failed', '远程导入服务不可用或被 CORS 拒绝；请改用纯文本或字幕粘贴。')
  } finally {
    options.signal?.removeEventListener('abort', cancel)
    if (timer) clearTimeout(timer)
  }

  if (typeof payload?.text !== 'string' || !payload.text.trim()) {
    throw new ReaderImportError('remote-failed', '导入结果缺少可读正文。')
  }
  if (payload.cues !== undefined && (!Array.isArray(payload.cues) || payload.cues.length > MAX_SUBTITLE_CUES || !payload.cues.every(isValidCue))) {
    throw new ReaderImportError('remote-failed', '导入结果中的字幕格式无效或条数超限。')
  }
  let audioUrl: string | undefined
  if (payload.audioUrl !== undefined) {
    try {
      audioUrl = payload.audioUrl.trim()
      if (!/^https?:\/\//i.test(audioUrl) || !new URL(audioUrl).hostname) throw new Error()
    } catch {
      throw new ReaderImportError('remote-failed', '导入结果中的音频地址必须是有效的 http(s) URL。')
    }
  }
  return { title: typeof payload.title === 'string' && payload.title.trim() ? payload.title : parsedUrl.hostname, text: payload.text.trim(), format: payload.format === 'html' ? 'html' : 'url', cues: payload.cues, audioUrl }
}
