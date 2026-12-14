import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SentenceReadingPanel } from './SentenceReadingPanel'
import { STORAGE_KEYS } from '../../lib/storageKeys'

beforeEach(() => localStorage.clear())
afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

test.each(['I like tea.', 'She is happy.', 'Give me a book.', 'I study English'])('generates and saves grouped reading cards for %s', async sentence => {
  const user = userEvent.setup()
  render(<SentenceReadingPanel sentence={sentence} chinese="中文翻译"/>)

  await user.click(screen.getByRole('button', { name: '生成成分分析' }))

  expect(screen.getByRole('status').textContent).toContain('成分分析已生成')
  expect(screen.getByRole('region', { name: '参考表达' })).toBeTruthy()
  expect(screen.getAllByText(/主语|谓语|宾语|表语|间接宾语/).length).toBeGreaterThan(0)
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.sentenceReading)!) as { records: Array<{ sentence: string; source: string }> }
  expect(stored.records).toEqual([expect.objectContaining({ sentence, source: 'local-generator' })])
})

test('unsupported generation reports an explicit failure without creating a cache record', async () => {
  const user = userEvent.setup()
  render(<SentenceReadingPanel sentence="Can you dance tea?" chinese=""/>)

  await user.click(screen.getByRole('button', { name: '生成成分分析' }))

  expect(screen.getByRole('status').textContent).toContain('暂时无法分析')
  expect(localStorage.getItem(STORAGE_KEYS.sentenceReading)).toBeNull()
})

test('translation edits persist across remount and storage failure keeps the draft', async () => {
  const user = userEvent.setup()
  const sentence = 'I like tea.'
  const view = render(<SentenceReadingPanel sentence={sentence} chinese="我喜欢茶。"/>)

  await user.click(screen.getByRole('button', { name: '编辑整句中文' }))
  const textarea = screen.getByRole('textbox', { name: '整句中文' })
  await user.clear(textarea)
  await user.type(textarea, '我真的喜欢茶。')
  await user.click(screen.getByRole('button', { name: '保存翻译' }))
  expect(screen.getByText('我真的喜欢茶。')).toBeTruthy()

  view.unmount()
  render(<SentenceReadingPanel sentence={sentence} chinese="默认翻译"/>)
  expect(screen.getByText('我真的喜欢茶。')).toBeTruthy()

  await user.click(screen.getByRole('button', { name: '编辑整句中文' }))
  const draft = screen.getByRole('textbox', { name: '整句中文' })
  await user.clear(draft)
  await user.type(draft, '失败时仍保留')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
  await user.click(screen.getByRole('button', { name: '保存翻译' }))
  expect((screen.getByRole('textbox', { name: '整句中文' }) as HTMLTextAreaElement).value).toBe('失败时仍保留')
  expect(screen.getByRole('status').textContent).toContain('保存失败')
})

test('translation Enter is guarded during IME, repeats, and edit controls', async () => {
  const user = userEvent.setup()
  render(<SentenceReadingPanel sentence="I like tea." chinese="我喜欢茶。"/>)
  await user.click(screen.getByRole('button', { name: '编辑整句中文' }))
  const textarea = screen.getByRole('textbox', { name: '整句中文' })

  fireEvent.compositionStart(textarea)
  fireEvent.keyDown(textarea, { key: 'Enter', repeat: true, nativeEvent: { isComposing: true } })
  expect(screen.getByRole('textbox', { name: '整句中文' })).toBeTruthy()
  fireEvent.keyDown(textarea, { key: 'Enter', nativeEvent: { isComposing: true } })
  expect(screen.getByRole('textbox', { name: '整句中文' })).toBeTruthy()
})

test('sentence display casing leaves the generated reading record keyed by the raw sentence', async () => {
  const user = userEvent.setup()
  const sentence = 'i study english.'
  render(<SentenceReadingPanel sentence={sentence} chinese="我学习英语。" />)

  await user.click(screen.getByRole('button', { name: '生成成分分析' }))

  expect(screen.getByText('I')).toBeTruthy()
  expect(screen.getByText('english.')).toBeTruthy()
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.sentenceReading)!) as { records: Array<{ sentence: string }> }
  expect(stored.records).toEqual([expect.objectContaining({ sentence })])
})

test('reading conflict offers reload without discarding the local unsaved input', async () => {
  const { saveSentenceReading, loadSentenceReading } = await import('../../features/sentences/reading')
  const user = userEvent.setup()
  const sentence = 'A synthetic sentence.'
  saveSentenceReading(sentence, { translation: '初始。' })
  render(<SentenceReadingPanel sentence={sentence}/>)
  await user.click(screen.getByRole('button', { name: '编辑整句中文' }))
  const input = screen.getByRole('textbox', { name: '整句中文' }) as HTMLTextAreaElement
  await user.clear(input)
  await user.type(input, '草稿。')
  saveSentenceReading(sentence, { translation: '新窗口已保存。' })
  await user.click(screen.getByRole('button', { name: '保存翻译' }))
  const refresh = screen.getByRole('button', { name: /刷新.*本地记录/ })
  expect(input.value).toBe('草稿。')
  expect(loadSentenceReading(sentence).translation).toBe('新窗口已保存。')
  await user.click(refresh)
  expect(input.value).toBe('草稿。')
  await user.click(screen.getByRole('button', { name: '保存翻译' }))
  expect(loadSentenceReading(sentence).translation).toBe('草稿。')
})
