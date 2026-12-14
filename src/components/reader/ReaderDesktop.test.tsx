import { fireEvent, render, screen, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { Reader } from '../Reader'
import { ReaderImportDialog } from './ReaderImportDialog'
import { ReaderAudioControls } from './ReaderAudioControls'
import { ReaderLibrary } from './ReaderLibrary'
import { makeReaderDocument } from '../../features/reader/state'
import { defaultReaderContent, readerContents } from '../../features/reader/catalog'

const { isDesktopMock } = vi.hoisted(() => ({ isDesktopMock: vi.fn(() => false) }))
vi.mock('../../lib/platform', () => ({ isDesktop: isDesktopMock }))

const srt = '1\n00:00:01,000 --> 00:00:02,000\nHello there.\n'

beforeEach(() => isDesktopMock.mockReturnValue(false))
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

test('desktop hides Settings sync, Reader URL import, optional remote audio, and external audio playback', async () => {
  isDesktopMock.mockReturnValue(true)
  const onImported = vi.fn()
  render(<ReaderImportDialog open serviceUrl="http://sync.test" onClose={vi.fn()} onImported={onImported}/>)

  expect(screen.queryByRole('button', { name: 'URL' })).toBeNull()
  expect(screen.queryByLabelText('可选音频 URL')).toBeNull()
  expect(screen.getByRole('button', { name: 'SRT' })).toBeTruthy()
  await screen.getByRole('button', { name: 'SRT' }).click()
  fireEvent.change(screen.getByLabelText('粘贴 SRT 字幕'), { target: { value: srt } })
  await screen.getByRole('button', { name: '导入并阅读' }).click()
  expect(onImported).toHaveBeenCalledWith(expect.objectContaining({ format: 'srt', text: 'Hello there.' }))

  const callbacks = { onCueChange: vi.fn(), onProgress: vi.fn(), onPersist: vi.fn() }
  render(<ReaderAudioControls audioUrl="https://cdn.example.test/audio.mp3" fallbackText="Hello" cues={[]} {...callbacks}/>)
  expect(screen.queryByRole('audio', { name: '文章音频' })).toBeNull()
  expect(screen.getByText('桌面端使用浏览器语音播放')).toBeTruthy()
})

test('web preserves URL and remote-audio controls while same-origin, blob, and data audio remain playable on desktop', () => {
  const callbacks = { onCueChange: vi.fn(), onProgress: vi.fn(), onPersist: vi.fn() }
  isDesktopMock.mockReturnValue(false)
  render(<ReaderImportDialog open serviceUrl="http://sync.test" onClose={vi.fn()} onImported={vi.fn()}/>)
  expect(screen.getByRole('button', { name: 'URL' })).toBeTruthy()
  expect(screen.getByLabelText('可选音频 URL')).toBeTruthy()
  cleanup()

  isDesktopMock.mockReturnValue(true)
  for (const audioUrl of [`${window.location.origin}/audio.mp3`, 'blob:https://example.test/audio', 'data:audio/mpeg;base64,AAAA']) {
    const view = render(<ReaderAudioControls audioUrl={audioUrl} fallbackText="Hello" cues={[]} {...callbacks}/>)
    expect(document.querySelector('audio[aria-label="文章音频"]')?.getAttribute('src')).toBe(audioUrl)
    view.unmount()
  }
})

test.each([
  [true, '导入文本 / 字幕'],
  [false, '导入 URL / 字幕'],
])('Reader library keeps the correct import gate label for desktop=%s', (desktop, label) => {
  isDesktopMock.mockReturnValue(desktop)
  render(<ReaderLibrary contents={readerContents} currentContent={defaultReaderContent} document={makeReaderDocument(defaultReaderContent.text, defaultReaderContent.title)} onContinue={vi.fn()} onSelectContent={vi.fn()} onOpenEditor={vi.fn()} onOpenImport={vi.fn()} onUseExample={vi.fn()}/>)
  expect(screen.getByRole('button', { name: label })).toBeTruthy()
})

test('desktop external audio hides progress, omits the media element, and leaves stored progress intact', () => {
  isDesktopMock.mockReturnValue(true)
  const article = { ...makeReaderDocument('Listen in private.'), audioUrl: '//cdn.example.test/voice.mp3', audioProgress: 63, audioTimeMs: 6300 }
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(article))
  const view = render(<Reader allWords={[]} progress={{}} interactions={[]} onSaveWord={vi.fn()} onInteraction={vi.fn()}/>)
  fireEvent.click(screen.getByRole('button', { name: /继续阅读/ }))
  expect(screen.queryByText('收听进度')).toBeNull()
  expect(document.querySelector('audio')).toBeNull()
  fireEvent(window, new Event('pagehide'))
  view.unmount()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.readerDocument)!)).toEqual(article)
})

test('audio restoration and page lifecycle events do not reset saved progress before playback or a seek', () => {
  const callbacks = { onCueChange: vi.fn(), onProgress: vi.fn(), onPersist: vi.fn() }
  const view = render(<ReaderAudioControls audioUrl="/sample.mp3" initialProgress={63} initialTimeMs={6300} fallbackText="Hello" {...callbacks}/>)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { value: 10 })
  fireEvent.pause(audio)
  fireEvent.timeUpdate(audio)
  fireEvent.loadedMetadata(audio)
  expect(audio.currentTime).toBe(6.3)
  fireEvent.seeked(audio)
  fireEvent.timeUpdate(audio)
  fireEvent(window, new Event('pagehide'))
  fireEvent(document, new Event('visibilitychange'))
  view.unmount()
  expect(callbacks.onPersist).not.toHaveBeenCalled()
  expect(callbacks.onProgress).not.toHaveBeenCalled()
})

test('only changed playback is persisted, including last throttled update on exit and intentional seek to zero', () => {
  const callbacks = { onCueChange: vi.fn(), onProgress: vi.fn(), onPersist: vi.fn() }
  const view = render(<ReaderAudioControls audioUrl="/sample.mp3" fallbackText="Hello" {...callbacks}/>)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { value: 10 })
  fireEvent.play(audio)
  audio.currentTime = 4
  fireEvent.timeUpdate(audio)
  expect(callbacks.onPersist).toHaveBeenCalledWith(40, 4000)
  audio.currentTime = 0
  fireEvent.seeked(audio)
  expect(callbacks.onPersist).toHaveBeenLastCalledWith(0, 0)
  audio.currentTime = 2
  fireEvent.timeUpdate(audio)
  view.unmount()
  expect(callbacks.onPersist).toHaveBeenLastCalledWith(20, 2000)
})

test('no audio article never writes audio on visibility, page exit or unmount', () => {
  const onPersist = vi.fn()
  const view = render(<ReaderAudioControls fallbackText="Hello" onCueChange={vi.fn()} onProgress={vi.fn()} onPersist={onPersist}/>)
  fireEvent(window, new Event('pagehide'))
  fireEvent(window, new Event('beforeunload'))
  fireEvent(document, new Event('visibilitychange'))
  view.unmount()
  expect(onPersist).not.toHaveBeenCalled()
})

function requestImport() {
  fireEvent.click(screen.getByRole('button', { name: 'URL' }))
  expect(screen.queryByLabelText('标题')).toBeNull()
  fireEvent.change(screen.getByLabelText('粘贴文章 URL'), { target: { value: 'https://example.test/article' } })
  fireEvent.click(screen.getByRole('button', { name: '导入并阅读' }))
}

test.each([
  ['http://settings.test/', 'http://env.test', 'http://settings.test/api/import/text'],
  [undefined, 'http://env.test/', 'http://env.test/api/import/text'],
  [undefined, '', 'http://127.0.0.1:8787/api/import/text']
])('imports through configured service (saved=%s, env=%s) and maps JSON status to a single useful error', async (saved, env, endpoint) => {
  if (saved) localStorage.setItem(STORAGE_KEYS.syncServiceUrl, JSON.stringify(saved))
  vi.stubEnv('VITE_LEXORA_SERVICE_URL', env)
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'The remote target is not allowed.' }), { status: 400 }))
  vi.stubGlobal('fetch', fetch)
  const props = { onImported: vi.fn(), onClose: vi.fn() }
  const view = render(<ReaderImportDialog open {...props}/>)
  requestImport()
  expect((await screen.findByRole('alert')).textContent).toBe('导入服务不允许访问该地址，请使用公开的网页地址。')
  expect(fetch).toHaveBeenCalledWith(endpoint, expect.objectContaining({ method: 'POST' }))
  view.rerender(<ReaderImportDialog open={false} {...props}/>)
  view.rerender(<ReaderImportDialog open {...props}/>)
  expect(screen.queryByRole('alert')).toBeNull()
  expect((screen.getByLabelText('粘贴纯文本') as HTMLTextAreaElement).value).toBe('')
})

test.each(['close', 'unmount'])('pending remote requests are aborted and late results ignored on %s', async action => {
  let complete!: (response: Response) => void
  const fetch = vi.fn((_url: string, _options: RequestInit) => new Promise<Response>(resolve => { complete = resolve }))
  vi.stubGlobal('fetch', fetch)
  const props = { onImported: vi.fn(), onClose: vi.fn() }
  const view = render(<ReaderImportDialog open {...props}/>)
  requestImport()
  const signal = fetch.mock.calls[0][1].signal!
  if (action === 'close') fireEvent.click(screen.getByRole('button', { name: '关闭导入' }))
  else view.unmount()
  expect(signal.aborted).toBe(true)
  complete(new Response(JSON.stringify({ text: 'Late stale article' })))
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(props.onImported).not.toHaveBeenCalled()
})

test.each([
  [null, '正文'], [{ text: '  ' }, '正文'], [{ text: 'Body', cues: [{}] }, '字幕'],
  [{ text: 'Body', audioUrl: 'file:///invalid' }, '音频'], [{ text: 'Body', audioUrl: 'https://' }, '音频']
] as const)('a successful response with invalid local content is not mislabeled CORS (%j)', async (payload, label) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(payload))))
  const onImported = vi.fn()
  render(<ReaderImportDialog open onImported={onImported} onClose={vi.fn()}/>)
  requestImport()
  const error = await screen.findByRole('alert')
  expect(error.textContent).toContain(label)
  expect(error.textContent).not.toContain('CORS')
  expect(onImported).not.toHaveBeenCalled()
})

test('the audio timeline is keyboard accessible and explicit seeks clamp to metadata bounds', () => {
  const callbacks = { onCueChange: vi.fn(), onProgress: vi.fn(), onPersist: vi.fn() }
  render(<ReaderAudioControls audioUrl="/sample.mp3" initialProgress={33} initialTimeMs={10000} fallbackText="Hello" {...callbacks}/>)
  const timeline = screen.getByRole('slider', { name: '文章音频进度' }) as HTMLInputElement
  expect(timeline.disabled).toBe(true)
  const audio = document.querySelector('audio')!
  Object.defineProperty(audio, 'duration', { value: 30 })
  fireEvent.loadedMetadata(audio)
  fireEvent.seeked(audio)
  expect(timeline.disabled).toBe(false)
  expect(timeline.value).toBe('10')
  expect(timeline.getAttribute('aria-valuetext')).toBe('00:10 / 00:30')
  expect(callbacks.onPersist).not.toHaveBeenCalled()
  const back = screen.getByRole('button', { name: '后退 5 秒' })
  const forward = screen.getByRole('button', { name: '快进 5 秒' })
  fireEvent.click(back)
  fireEvent.seeked(audio)
  expect(audio.currentTime).toBe(5)
  expect(callbacks.onPersist).toHaveBeenLastCalledWith(17, 5000)
  fireEvent.change(timeline, { target: { value: '28' } })
  fireEvent.seeked(audio)
  fireEvent.click(forward)
  fireEvent.seeked(audio)
  expect(audio.currentTime).toBe(30)
  expect(timeline.value).toBe('30')
  expect(callbacks.onPersist).toHaveBeenLastCalledWith(100, 30000)
  fireEvent.change(timeline, { target: { value: '1' } })
  fireEvent.seeked(audio)
  fireEvent.click(back)
  fireEvent.seeked(audio)
  expect(audio.currentTime).toBe(0)
  expect(callbacks.onPersist).toHaveBeenLastCalledWith(0, 0)
})
