import { fireEvent, render, screen, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ReaderImportDialog } from './ReaderImportDialog'
import { ReaderAudioControls } from './ReaderAudioControls'
import { ReaderLibrary } from './ReaderLibrary'
import { makeReaderDocument } from '../../features/reader/state'
import { defaultReaderContent, readerContents } from '../../features/reader/catalog'

const { isDesktopMock } = vi.hoisted(() => ({ isDesktopMock: vi.fn(() => false) }))
vi.mock('../../lib/platform', () => ({ isDesktop: isDesktopMock }))

const srt = '1\n00:00:01,000 --> 00:00:02,000\nHello there.\n'

beforeEach(() => isDesktopMock.mockReturnValue(false))
afterEach(() => { cleanup(); vi.clearAllMocks() })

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
