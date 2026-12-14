import { act, fireEvent, render, screen, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { QuickStudyAddPanel } from './QuickStudyAddPanel'
import { STUDY_MAX_ENTRIES, type StudyEntry } from '../../features/study/library'
import { STORAGE_KEYS } from '../../lib/storageKeys'

const { getAiMock } = vi.hoisted(() => ({ getAiMock: vi.fn() }))
vi.mock('../../ai', () => ({ getAi: getAiMock }))

function renderPanel(initialType: 'word' | 'sentence' = 'word') {
  const onClose = vi.fn()
  const onSaved = vi.fn()
  const onPractice = vi.fn()
  render(<QuickStudyAddPanel open initialType={initialType} onClose={onClose} onSaved={onSaved} onPractice={onPractice}/>)
  return { onClose, onSaved, onPractice }
}

function storedEntries() {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary) ?? '{"version":1,"entries":[]}') as { version: number; entries: StudyEntry[] }
}

test('reopening after a draft starts a clean requested tab without losing saved entries', async () => {
  const user = userEvent.setup()
  getAiMock.mockReturnValue({ analyze: vi.fn().mockResolvedValue([{ text: 'hello', chunks: [{ text: 'hello', kind: 'word' }] }]) })
  const props = { onClose: vi.fn(), onSaved: vi.fn(), onPractice: vi.fn() }
  const view = render(<QuickStudyAddPanel {...props} open initialType="word"/>)
  await user.type(screen.getByLabelText('输入内容'), 'hello 你好')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  await screen.findByRole('heading', { name: '确认分析' })
  view.rerender(<QuickStudyAddPanel {...props} open={false} initialType="word"/>)
  view.rerender(<QuickStudyAddPanel {...props} open initialType="sentence"/>)
  expect((screen.getByPlaceholderText('Give me a minute. | 给我一分钟。') as HTMLTextAreaElement).value).toBe('')
  expect(screen.queryByRole('heading', { name: '确认分析' })).toBeNull()
  expect((screen.getByRole('button', { name: '确认保存' }) as HTMLButtonElement).disabled).toBe(true)
  expect(storedEntries().entries.map(entry => entry.en)).toEqual(['hello'])
})

beforeEach(() => {
  localStorage.clear()
  getAiMock.mockReset()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
})

test('word and sentence tabs preview parsed English/Chinese rows, preserve duplicates, and keep the panel open after saving', async () => {
  const user = userEvent.setup()
  const { onSaved, onPractice } = renderPanel()
  const input = screen.getByLabelText('输入内容')
  await user.type(input, 'ability 能力\nability 能力\nhello')

  expect(screen.getByText('缺释义')).toBeTruthy()
  expect(screen.getByText('重复')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  expect(storedEntries().entries.map(entry => ({ en: entry.en, zh: entry.zh }))).toEqual([
    { en: 'ability', zh: '能力' },
    { en: 'hello', zh: '' },
  ])
  expect(onSaved).toHaveBeenCalledOnce()
  expect(screen.getByRole('dialog', { name: '添加学习内容' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '去练习' }))
  expect(onPractice).toHaveBeenCalledOnce()

  cleanup()
  renderPanel('sentence')
  const sentenceInput = screen.getByLabelText('输入内容')
  await user.type(sentenceInput, '给我一分钟。 | Give me a minute.')
  expect(screen.getByText('Give me a minute.')).toBeTruthy()
  expect(screen.getByText('给我一分钟。')).toBeTruthy()
})

test('quick-added unlinked words stay distinct from linked words and analysis receives the new id', async () => {
  const user = userEvent.setup()
  const linked: StudyEntry = { id: 'linked-ability', type: 'word', en: 'ability', zh: '能力', sourceWordId: 'ability' }
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify({ version: 1, entries: [linked] }))
  const analyze = vi.fn().mockResolvedValue([])
  getAiMock.mockReturnValue({ analyze })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'ability 能力')
  await user.click(screen.getByRole('button', { name: '确认保存' }))

  const saved = storedEntries().entries
  expect(saved).toHaveLength(2)
  const unlinked = saved.find(entry => entry.sourceWordId === undefined)
  expect(unlinked).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  await waitFor(() => expect(analyze).toHaveBeenCalledOnce())
  expect(analyze.mock.calls[0][0]).toEqual([{ id: unlinked!.id, target: 'ability', cue: '能力' }])
  expect(analyze.mock.calls[0][0][0].id).not.toBe(linked.id)
})

test('normalized sentence duplicates resolve the existing id and preserve its custom context', async () => {
  const user = userEvent.setup()
  const existing: StudyEntry = { id: 'sentence-context', type: 'sentence', en: 'Hello world.', zh: '你好', context: 'custom sentence context' }
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify({ version: 1, entries: [existing] }))
  const analyze = vi.fn().mockResolvedValue([])
  getAiMock.mockReturnValue({ analyze })
  renderPanel('sentence')
  await user.type(screen.getByLabelText('输入内容'), '你好|Hello   world.')
  await user.click(screen.getByRole('button', { name: '确认保存' }))

  expect(storedEntries().entries).toEqual([existing])
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  await waitFor(() => expect(analyze).toHaveBeenCalledOnce())
  expect(analyze.mock.calls[0][0]).toEqual([{ id: existing.id, target: existing.en, cue: existing.zh }])
  expect(storedEntries().entries).toEqual([existing])
})

test('invalid 501-row and 301-character input disables save and does not write storage', async () => {
  const user = userEvent.setup()
  renderPanel()
  const input = screen.getByLabelText('输入内容')
  fireEvent.change(input, { target: { value: Array.from({ length: 501 }, (_, index) => `word-${index}`).join('\n') } })
  expect((screen.getByRole('button', { name: '确认保存' }) as HTMLButtonElement).disabled).toBe(true)
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBeNull()

  fireEvent.change(input, { target: { value: `${'a'.repeat(301)} 词` } })
  expect((screen.getByRole('button', { name: '确认保存' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: '关闭' }))
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBeNull()
})

test('capacity overflow is atomic and leaves the existing 500-entry snapshot unchanged', async () => {
  const existing = Array.from({ length: STUDY_MAX_ENTRIES }, (_, index) => ({ id: `existing-${index}`, type: 'word' as const, en: `word-${index}`, zh: `词${index}` }))
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify({ version: 1, entries: existing }))
  const user = userEvent.setup()
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'new-word 新词')
  await user.click(screen.getByRole('button', { name: '确认保存' }))

  expect(storedEntries().entries).toEqual(existing)
  expect(screen.getByRole('status').textContent).toContain('容量不足')
})

test('local analysis keeps mixed valid drafts, reports discarded count, and persists edited phrase chunks', async () => {
  const user = userEvent.setup()
  const analyze = vi.fn().mockResolvedValue([
    { text: 'a minute', cue: '一分钟', chunks: [{ text: 'a minute', kind: 'phrase' }] },
    { text: '', chunks: [] },
  ])
  getAiMock.mockReturnValue({ description: '本地分析', analyze })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'a minute 一分钟')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))

  await waitFor(() => expect(screen.getByText(/已丢弃 1 条无效结果/)).toBeTruthy())
  expect(screen.queryByRole('textbox', { name: '输入内容' })).toBeNull()
  expect(screen.getByRole('button', { name: '返回添加' })).toBeTruthy()
  const chunkEditor = screen.getAllByRole('textbox').at(-1) as HTMLTextAreaElement
  await user.clear(chunkEditor)
  await user.type(chunkEditor, 'a minute | 一分钟')
  await user.click(screen.getByRole('button', { name: '导入已确认分析' }))

  const saved = storedEntries().entries.find(entry => entry.chunks)
  expect(saved).toBeTruthy()
  expect(saved!.chunks).toEqual([{ text: 'a minute', kind: 'phrase', meaning: '一分钟' }])
  expect(screen.queryByRole('button', { name: '返回添加' })).toBeNull()
  expect(screen.getByRole('textbox', { name: '输入内容' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '确认分析' })).toBeNull()
})

test('all-invalid analysis reports every discarded row and never creates a confirmation section', async () => {
  const user = userEvent.setup()
  getAiMock.mockReturnValue({ analyze: vi.fn().mockResolvedValue([{ text: '', chunks: [] }, { text: 'x', chunks: [{ text: '', kind: 'word' }] }]) })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'hello 你好')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))

  await waitFor(() => expect(screen.getByText(/已丢弃 2 条无效结果/)).toBeTruthy())
  expect(screen.queryByRole('heading', { name: '确认分析' })).toBeNull()
})

test('an analyzer failure, including a null optional registration, stays recoverable in the panel', async () => {
  const user = userEvent.setup()
  getAiMock.mockReturnValue(null)
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'hello 你好')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))

  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('分析未完成'))
})

test('cancelling or closing an in-flight analysis aborts it and ignores a late result', async () => {
  const user = userEvent.setup()
  let resolve: ((value: unknown) => void) | undefined
  let signal: AbortSignal | undefined
  const analyze = vi.fn().mockImplementation((_items: unknown, activeSignal: AbortSignal) => {
    signal = activeSignal
    return new Promise<unknown>(complete => { resolve = complete })
  })
  getAiMock.mockReturnValue({ analyze })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'hello 你好')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  await screen.findByRole('button', { name: '取消分析' })
  await user.click(screen.getByRole('button', { name: '关闭' }))
  expect(signal?.aborted).toBe(true)
  resolve?.([{ text: 'old', chunks: [{ text: 'old', kind: 'word' }] }])
  await waitFor(() => expect(screen.queryByRole('heading', { name: '确认分析' })).toBeNull())
})

test('saved entries expose selection controls so local analysis only receives selected items', async () => {
  const user = userEvent.setup()
  const analyze = vi.fn().mockResolvedValue([])
  getAiMock.mockReturnValue({ analyze })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'ability 能力\nfocus 专注')
  await user.click(screen.getByRole('button', { name: '确认保存' }))

  const ability = screen.getByRole('checkbox', { name: /ability.*能力/i })
  const focus = screen.getByRole('checkbox', { name: /focus.*专注/i })
  await user.click(focus)
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))

  await waitFor(() => expect(analyze).toHaveBeenCalledOnce())
  expect(analyze.mock.calls[0][0]).toEqual([{ id: expect.any(String), target: 'ability', cue: '能力' }])
  expect((ability as HTMLInputElement).checked).toBe(true)
  expect((focus as HTMLInputElement).checked).toBe(false)
})

test('Go Practice aborts pending analysis when the parent closes the still-mounted panel', async () => {
  const user = userEvent.setup()
  let resolve: ((value: unknown) => void) | undefined
  let signal: AbortSignal | undefined
  const analyze = vi.fn().mockImplementation((_items: unknown, activeSignal: AbortSignal) => {
    signal = activeSignal
    return new Promise<unknown>(complete => { resolve = complete })
  })
  getAiMock.mockReturnValue({ analyze })
  function ControlledPanel() {
    const [open, setOpen] = useState(true)
    return <QuickStudyAddPanel open={open} initialType="word" onClose={() => setOpen(false)} onSaved={() => undefined} onPractice={() => setOpen(false)}/>
  }

  // The panel owns the cancellation lifecycle even when its parent only toggles open.
  render(<ControlledPanel />)
  await user.type(screen.getByLabelText('输入内容'), 'hello 你好')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  await screen.findByRole('button', { name: '取消分析' })
  await user.click(screen.getByRole('button', { name: '去练习' }))

  expect(signal?.aborted).toBe(true)
  resolve?.([{ text: 'late', chunks: [{ text: 'late', kind: 'word' }] }])
  expect(screen.queryByRole('heading', { name: '确认分析' })).toBeNull()
})

test('analysis draft English, cue, and chunk editors have accessible names', async () => {
  const user = userEvent.setup()
  getAiMock.mockReturnValue({ analyze: vi.fn().mockResolvedValue([{ text: 'hello', cue: '你好', chunks: [{ text: 'hello', kind: 'word' }] }]) })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'hello 你好')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  const confirmation = await screen.findByRole('heading', { name: '确认分析' })
  const region = confirmation.closest('section') as HTMLElement

  expect((within(region).getByRole('textbox', { name: '英文' }) as HTMLInputElement).value).toBe('hello')
  expect((within(region).getByRole('textbox', { name: '释义' }) as HTMLInputElement).value).toBe('你好')
  expect((within(region).getByRole('textbox', { name: '词块' }) as HTMLTextAreaElement).value).toContain('hello')
})

test('analysis import retains custom duplicate context and edited English gets a new id', async () => {
  const user = userEvent.setup()
  const existing: StudyEntry = { id: 'reader-entry', type: 'word', en: 'hello', zh: '你好', context: 'custom reader context' }
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify({ version: 1, entries: [existing] }))
  const analyze = vi.fn()
    .mockResolvedValueOnce([{ text: 'hello', cue: '你好', chunks: [{ text: 'hello', kind: 'word' }] }])
    .mockResolvedValueOnce([{ text: 'hello revised', cue: '你好', chunks: [{ text: 'hello', kind: 'word' }, { text: 'revised', kind: 'word' }] }])
  getAiMock.mockReturnValue({ analyze })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'hello 你好')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  await screen.findByRole('heading', { name: '确认分析' })
  await user.click(screen.getByRole('button', { name: '导入已确认分析' }))

  const afterDuplicate = storedEntries().entries.find(entry => entry.id === existing.id)
  expect(afterDuplicate).toMatchObject({ id: existing.id, en: 'hello', context: existing.context })

  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  await screen.findByRole('heading', { name: '确认分析' })
  const confirmation = screen.getByRole('heading', { name: '确认分析' }).closest('section') as HTMLElement
  const english = within(confirmation).getByRole('textbox', { name: '英文' }) as HTMLInputElement
  expect(english.value).toBe('hello revised')
  await user.click(screen.getByRole('button', { name: '导入已确认分析' }))

  const finalEntries = storedEntries().entries
  expect(finalEntries.find(entry => entry.id === existing.id)).toMatchObject({ en: 'hello', context: existing.context })
  const edited = finalEntries.find(entry => entry.en === 'hello revised')
  expect(edited).toMatchObject({ en: 'hello revised', zh: '你好' })
  expect(edited?.id).not.toBe(existing.id)
})

test('editing an analysis draft onto another existing target rejects the collision atomically', async () => {
  const user = userEvent.setup()
  const beta: StudyEntry = { id: 'beta-existing', type: 'word', en: 'beta', zh: '贝塔', context: 'beta context' }
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify({ version: 1, entries: [beta] }))
  getAiMock.mockReturnValue({ analyze: vi.fn().mockResolvedValue([{ text: 'ability', cue: '能力', chunks: [{ text: 'ability', kind: 'word' }] }]) })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'ability 能力')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  const confirmation = (await screen.findByRole('heading', { name: '确认分析' })).closest('section') as HTMLElement
  const english = within(confirmation).getByRole('textbox', { name: '英文' })
  await user.clear(english)
  await user.type(english, 'beta')
  const beforeImport = localStorage.getItem(STORAGE_KEYS.studyLibrary)
  await user.click(within(screen.getByRole('dialog', { name: '添加学习内容' })).getByRole('button', { name: '导入已确认分析' }))

  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBe(beforeImport)
  expect(storedEntries().entries.find(entry => entry.id === beta.id)).toEqual(beta)
})

test('manual chunk edits are revalidated and reject malformed five-column imports without changing storage', async () => {
  const user = userEvent.setup()
  getAiMock.mockReturnValue({ analyze: vi.fn().mockResolvedValue([{ text: 'hello', cue: '你好', chunks: [{ text: 'hello', kind: 'word' }] }]) })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'hello 你好')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  await screen.findByRole('heading', { name: '确认分析' })
  const before = localStorage.getItem(STORAGE_KEYS.studyLibrary)
  const chunkEditor = screen.getAllByRole('textbox').at(-1) as HTMLTextAreaElement
  await user.clear(chunkEditor)
  await user.type(chunkEditor, 'hello | 你好 | noun | /h/ | extra')
  await user.click(screen.getByRole('button', { name: '导入已确认分析' }))
  expect(screen.getByRole('status').textContent).toContain('请修正内容和词块')
  expect(screen.getByRole('alert').textContent).toContain('每行最多 4 列')
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBe(before)
})

test('reviewed analysis uses the pinned footer action and does not offer a destructive shortcut to practice', async () => {
  const user = userEvent.setup()
  getAiMock.mockReturnValue({ description: '合成提供方：仅在本地分析', analyze: vi.fn().mockResolvedValue([{ text: 'hello', chunks: [{ text: 'hello', kind: 'word' }] }]) })
  renderPanel()
  await user.type(screen.getByLabelText('输入内容'), 'hello 你好')
  await user.click(screen.getByRole('button', { name: '确认保存' }))
  await user.click(screen.getByRole('button', { name: '可选本地分析' }))
  const action = await screen.findByRole('button', { name: '导入已确认分析' })
  expect(action.closest('footer')).toBeTruthy()
  expect(action.getAttribute('data-variant')).toBe('default')
  expect(screen.queryByRole('button', { name: '去练习' })).toBeNull()
})

test('a hanging analyzer times out and leaves the saved entries available for retry', async () => {
  vi.useFakeTimers()
  try {
    const analyze = vi.fn((_entries: unknown, _signal: AbortSignal) => new Promise(() => {}))
    getAiMock.mockReturnValue({ description: '测试分析', analyze })
    renderPanel()
    fireEvent.change(screen.getByLabelText('输入内容'), { target: { value: 'hello 你好' } })
    fireEvent.click(screen.getByRole('button', { name: '确认保存' }))
    fireEvent.click(screen.getByRole('button', { name: '可选本地分析' }))
    expect(screen.getByRole('button', { name: '分析中…' })).toBeTruthy()
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(screen.getByRole('status').textContent).toMatch(/超时/)
    expect(analyze.mock.calls[0][1].aborted).toBe(true)
    expect((screen.getByRole('button', { name: '可选本地分析' }) as HTMLButtonElement).disabled).toBe(false)
    expect(storedEntries().entries.map(entry => entry.en)).toEqual(['hello'])
  } finally {
    vi.useRealTimers()
  }
})

test('a confirmed JSON import offers practice without asking for a text entry', async () => {
  const user = userEvent.setup()
  const { onSaved, onPractice } = renderPanel()
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  const json = { version: 1, entries: [{ id: 'fixture-id', type: 'word', en: 'seed', zh: '种子' }] }
  await user.upload(input, new File([JSON.stringify(json)], 'fixture.json', { type: 'application/json' }))
  await user.click(await screen.findByRole('button', { name: '确认导入' }))
  expect(onSaved).toHaveBeenCalledOnce()
  await user.click(await screen.findByRole('button', { name: '去练习' }))
  expect(onPractice).toHaveBeenCalledOnce()
  expect(storedEntries().entries.map(entry => entry.en)).toEqual(['seed'])
})

test('shows the configured local analyzer description before asking the user to run it', () => {
  getAiMock.mockReturnValue({ description: '合成提供方：仅在本地分析', analyze: vi.fn() })
  renderPanel()
  expect(screen.getByText('合成提供方：仅在本地分析')).toBeTruthy()
})
