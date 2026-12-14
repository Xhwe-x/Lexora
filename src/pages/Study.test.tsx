import { openRecentAttempts } from '../phase1TestUtils'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ComponentProps } from 'react'
import * as studySpeech from '../lib/speech'
import { Study } from './Study'
import { loadStudy } from '../features/study/storage'
import { STORAGE_KEYS } from '../lib/storageKeys'
import type { StudyEntry, StudySnapshot } from '../features/study/library'

const word: StudyEntry = { id: 'word-1', type: 'word', en: 'ability', zh: '能力' }
const phrase: StudyEntry = { id: 'phrase-1', type: 'phrase', en: 'take a break', zh: '休息一下', sourceWordId: word.id }
const sentence: StudyEntry = { id: 'sentence-1', type: 'sentence', en: 'Practice improves your ability.', zh: '练习提高你的能力。', sourceWordId: word.id, context: '课堂语境' }

function seed(snapshot: StudySnapshot) {
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify(snapshot))
}

function renderStudy(snapshot: StudySnapshot = { version: 1, entries: [] }, props: Partial<ComponentProps<typeof Study>> = {}) {
  seed(snapshot)
  return render(<Study initial={snapshot} onExit={() => undefined} {...props}/>)
}

async function revealAndSubmit(user: ReturnType<typeof userEvent.setup>, label: RegExp) {
  await user.click(screen.getByRole('button', { name: '更多操作' }))
  const dialog = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(dialog).getByRole('button', { name: '显示答案' }))
  const input = await screen.findByRole('textbox', { name: label })
  await waitFor(() => expect(document.activeElement).toBe(input))
  await user.keyboard('{Enter}')
}

async function clickStudyFeedbackAction(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  const action = await within(screen.getByRole('status')).findByRole('button', { name })
  await user.click(action)
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('crypto', { randomUUID: vi.fn(() => `study-${Math.random()}`) })
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  vi.unstubAllGlobals()
})

test('empty study library keeps Start disabled until a valid entry is saved', async () => {
  const user = userEvent.setup()
  renderStudy()

  expect((screen.getByRole('button', { name: '开始测试' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(screen.getByRole('status').textContent).toContain('单词中文可留空')

  await user.type(screen.getByLabelText('英文'), 'ability')
  await user.type(screen.getByLabelText('中文'), '能力')
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(screen.getByText('ability')).toBeTruthy()
  expect((screen.getByRole('button', { name: '开始测试' }) as HTMLButtonElement).disabled).toBe(false)
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!)).toMatchObject({ entries: [expect.objectContaining({ en: 'ability', zh: '能力' })] })
})

test('entry editing, source selection, dedupe and deletion preserve stable IDs', async () => {
  const user = userEvent.setup()
  renderStudy({ version: 1, entries: [word] })

  await user.selectOptions(screen.getByLabelText('类型'), 'phrase')
  await user.type(screen.getByLabelText('英文'), 'take a break')
  await user.type(screen.getByLabelText('中文'), '休息一下')
  await user.selectOptions(screen.getByLabelText('关联单词（可选）'), word.id)
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  const savedPhrase = saved.entries.find(entry => entry.type === 'phrase')!
  expect(savedPhrase).toMatchObject({ sourceWordId: word.id })

  const phraseRow = screen.getByText('take a break').closest('li')!
  await within(phraseRow).getByRole('button', { name: '编辑' }).click()
  const english = screen.getByLabelText('英文') as HTMLInputElement
  await user.clear(english)
  await user.type(english, 'take a short break')
  await user.click(screen.getByRole('button', { name: '保存修改' }))
  const edited = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(edited.entries.find(entry => entry.id === savedPhrase.id)).toMatchObject({ en: 'take a short break', sourceWordId: word.id })

  await user.selectOptions(screen.getByLabelText('类型'), 'phrase')
  await user.selectOptions(screen.getByLabelText('关联单词（可选）'), word.id)
  await user.type(screen.getByLabelText('英文'), ' TAKE A SHORT BREAK ')
  await user.type(screen.getByLabelText('中文'), '另一个翻译')
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(screen.getByRole('status').textContent).toContain('相同类型、英文和关联词的内容已存在')
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!).entries).toHaveLength(2)

  await within(screen.getByText('take a short break').closest('li')!).getByRole('button', { name: '删除' }).click()
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!).entries).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: '取消' }))
  await user.click(within(screen.getByText('take a short break').closest('li')!).getByRole('button', { name: '删除' }))
  await user.click(screen.getByRole('button', { name: '确认删除' }))
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!).entries).toHaveLength(1)
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!).entries[0].id).toBe(word.id)
})

test('editing a cue preserves chunks, while changing the target clears stale chunks', async () => {
  const user = userEvent.setup()
  const chunks = [{ text: 'ability', kind: 'word' as const, meaning: '能力' }]
  renderStudy({ version: 1, entries: [{ ...word, chunks }] })

  const row = screen.getByText('ability').closest('li')!
  await within(row).getByRole('button', { name: '编辑' }).click()
  const chinese = screen.getByLabelText('中文')
  await user.clear(chinese)
  await user.type(chinese, '才能')
  await user.click(screen.getByRole('button', { name: '保存修改' }))
  let saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(saved.entries[0]).toMatchObject({ zh: '才能', chunks })

  await within(screen.getByText('ability').closest('li')!).getByRole('button', { name: '编辑' }).click()
  const english = screen.getByLabelText('英文')
  await user.clear(english)
  await user.type(english, 'capability')
  expect(screen.getByRole('alert').textContent).toContain('保存将清除原有词块')
  await user.click(screen.getByRole('button', { name: '保存修改' }))
  saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(saved.entries[0]).toMatchObject({ en: 'capability' })
  expect(saved.entries[0].chunks).toBeUndefined()
})

test('bulk import uses quoted CSV and preserves mixed type rows and line errors', async () => {
  const user = userEvent.setup()
  renderStudy()
  await user.click(screen.getByText('批量导入'))
  await user.type(screen.getByLabelText('批量文本'), 'word:ability,能力\nphrase:"take, a break","休息一下","课堂,语境"\nsentence:Practice improves your ability.\t练习提高你的能力。\nunknown-word\nsentence:missing-only')
  await user.click(screen.getByRole('button', { name: '导入文本' }))

  expect(screen.getByRole('status').textContent).toContain('已保存 4 条')
  expect(screen.getByRole('status').textContent).toContain('第 5 行')
  const snapshot = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(snapshot.entries.map(entry => [entry.type, entry.en, entry.context])).toEqual([
    ['word', 'ability', undefined],
    ['phrase', 'take, a break', '课堂,语境'],
    ['sentence', 'Practice improves your ability.', undefined],
    ['word', 'unknown-word', undefined]
  ])
})

test('a three-type frozen run keeps its content through live edits and records wrong, reveal and correct results', async () => {
  const user = userEvent.setup()
  renderStudy({ version: 1, entries: [word, phrase, sentence] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))

  const wordInput = screen.getByRole('textbox', { name: /^输入英文单词/ })
  await user.type(wordInput, 'abilty')
  await user.keyboard('{Enter}')
  await revealAndSubmit(user, /^输入英文单词/)
  await clickStudyFeedbackAction(user, /下一题/)

  const phraseInput = screen.getByRole('textbox', { name: /^输入英文短语/ })
  await revealAndSubmit(user, /^输入英文短语/)
  expect(screen.getByRole('status').textContent).toContain('已查看答案')
  await clickStudyFeedbackAction(user, /下一题/)

  await user.type(screen.getByRole('textbox', { name: /^输入英文句子/ }), sentence.en)
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status').textContent).toContain('回答正确')
  await clickStudyFeedbackAction(user, /查看测试结果/)
  expect(screen.getByRole('heading', { name: '测试结果' })).toBeTruthy()
  expect(screen.getByText('该词所在短语的拼写')).toBeTruthy()
  expect(screen.getByText('该词所在例句的拼写')).toBeTruthy()
  expect([...document.querySelectorAll('.studyResult')].some(node => node.textContent?.includes('take a break'))).toBe(true)
  await user.click(screen.getByRole('button', { name: '进入品读' }))
  expect(screen.getByRole('heading', { name: '品读' })).toBeTruthy()
  expect(screen.getByText('ability')).toBeTruthy()
  expect(document.body.textContent).toContain('take a break')
  expect(screen.getByText('Practice improves your ability.')).toBeTruthy()

  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(stored.run?.stage).toBe('reading')
  expect(stored.run?.entries.map(entry => entry.id)).toEqual([word.id, phrase.id, sentence.id])
  expect(stored.run?.results).toEqual([
    expect.objectContaining({ id: word.id, answer: 'abil', correct: false, revealed: true, assists: ['live-color', 'answer'] }),
    expect.objectContaining({ id: phrase.id, answer: '', correct: false, revealed: true, assists: ['live-color', 'answer'] }),
    expect.objectContaining({ id: sentence.id, correct: true, revealed: false })
  ])
  expect(phraseInput).toBeTruthy()
})

test('write blocked and stale storage failures retain editor input and do not advance a run', async () => {
  const user = userEvent.setup()
  renderStudy({ version: 1, entries: [word] }, { initialIssue: '学习列表格式无效；原始记录已保留。', writeBlocked: true })
  const english = screen.getByLabelText('英文') as HTMLInputElement
  await user.type(english, 'new entry')
  expect(english.value).toBe('new entry')
  expect((screen.getByRole('button', { name: '加入学习列表' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByRole('status').textContent).toContain('学习列表格式无效')

  const current = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(current.entries).toEqual([word])
})

test('a frozen run continues after every live entry is edited away and reads frozen content in order', async () => {
  const user = userEvent.setup()
  const second: StudyEntry = { id: 'word-2', type: 'word', en: 'adapt', zh: '适应' }
  renderStudy({ version: 1, entries: [word, second] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  await user.click(screen.getByRole('button', { name: '返回录入' }))

  for (const _ of [word, second]) {
    await user.click(screen.getAllByRole('button', { name: '删除' })[0])
    await user.click(screen.getByRole('button', { name: '确认删除' }))
  }
  expect(screen.getByText('学习列表（0 / 500）')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '继续本次测试' }))

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), word.en)
  await user.keyboard('{Enter}')
  await clickStudyFeedbackAction(user, /下一题/)
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), second.en)
  await user.keyboard('{Enter}')
  await clickStudyFeedbackAction(user, /查看测试结果/)
  await user.click(screen.getByRole('button', { name: '进入品读' }))

  expect(document.body.textContent).toContain('ability')
  expect(document.body.textContent).toContain('adapt')
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(stored.entries).toEqual([])
  expect(stored.run?.entries.map(entry => entry.id)).toEqual([word.id, second.id])
})

test('quota failure keeps editor input and does not create a run', async () => {
  const user = userEvent.setup()
  const snapshot: StudySnapshot = { version: 1, entries: [word] }
  seed(snapshot)
  const originalSetItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
    if (key === STORAGE_KEYS.studyLibrary) throw new Error('quota')
    return originalSetItem.call(this, key, value)
  })
  render(<Study initial={snapshot} onExit={() => undefined}/>)
  const english = screen.getByLabelText('英文') as HTMLInputElement
  await user.type(english, 'new entry')
  await user.type(screen.getByLabelText('中文'), '新条目')
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(english.value).toBe('new entry')
  expect(screen.getAllByRole('status').some(node => node.textContent?.includes('保存失败'))).toBe(true)
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!)).toEqual(snapshot)
})

test('an external valid storage change keeps submitted text but prevents a stale run result', async () => {
  const user = userEvent.setup()
  const snapshot: StudySnapshot = { version: 1, entries: [word] }
  renderStudy(snapshot)
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify(snapshot))
  const input = screen.getByRole('textbox', { name: /^输入英文单词/ }) as HTMLInputElement
  await user.type(input, word.en)

  expect(input.value).toBe(word.en)
  await waitFor(() => expect(screen.getAllByRole('status').some(node => node.textContent?.includes('学习列表已在其他页面改变'))).toBe(true))
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!)).toEqual(snapshot)
  expect(screen.queryByRole('button', { name: /下一题/ })).toBeNull()
})

test('a persisted completed run requires explicit results continuation after reload', async () => {
  const completed: StudySnapshot = {
    version: 1,
    entries: [word],
    run: { entries: [word], index: 0, results: [{ id: word.id, answer: word.en, correct: true, revealed: false, assists: [] }], draft: word.en, assists: [], stage: 'results' }
  }
  renderStudy(completed)
  expect(screen.queryByRole('heading', { name: '测试结果' })).toBeNull()
  await userEvent.setup().click(screen.getByRole('button', { name: '查看测试结果' }))
  expect(screen.getByRole('heading', { name: '测试结果' })).toBeTruthy()
})

test('Study recent attempts use frozen run entries and results without the global review ledger', async () => {
  const user = userEvent.setup()
  const liveEntry: StudyEntry = { id: 'live-only', type: 'word', en: 'changed', zh: '已编辑内容' }
  const history = JSON.stringify([{ id: 'manual-history', wordId: word.id, at: '2026-10-20T00:00:00.000Z', result: 'pass' }])
  localStorage.setItem(STORAGE_KEYS.reviewHistory, history)
  const snapshot: StudySnapshot = {
    version: 1,
    entries: [liveEntry],
    run: {
      entries: [word, phrase, sentence], index: 0,
      results: [
        { id: word.id, answer: 'abilty', correct: false, revealed: false, assists: ['length', 'live-color'] },
        { id: phrase.id, answer: '', correct: false, revealed: true, assists: ['answer'] }
      ],
      draft: 'abilty', assists: ['length', 'live-color'], stage: 'test'
    }
  }
  renderStudy(snapshot)

  await user.click(screen.getByRole('button', { name: '继续本次测试' }))
  await openRecentAttempts(user)
  const recent = await screen.findByRole('dialog', { name: '最近手动作答' })

  expect(within(recent).getByRole('heading', { name: '本次测试作答' })).toBeTruthy()
  expect(within(recent).getByText('第 1 题 · 单词')).toBeTruthy()
  expect(within(recent).getByText('第 2 题 · 短语')).toBeTruthy()
  expect(recent.textContent).toContain('abilty')
  expect(recent.textContent).toContain('take a break')
  expect(within(recent).getByText('已查看答案')).toBeTruthy()
  expect(within(recent).queryByText('第 3 题 · 句子')).toBeNull()
  expect(within(recent).queryByText('暂无手动作答记录')).toBeNull()
  expect(within(recent).queryByText(/2026|分钟前|刚刚/)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.reviewHistory)).toBe(history)
})

test('Study immersive input rejects nonmatching characters while the legacy buffer contract remains separate', async () => {
  const user = userEvent.setup()
  renderStudy({ version: 1, entries: [word] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  const input = screen.getByRole('textbox', { name: /^输入英文单词/ }) as HTMLInputElement
  const oversized = 'a'.repeat(8001)

  fireEvent.change(input, { target: { value: oversized } })
  expect(input.value).toBe('a')
  expect(screen.queryByRole('alert')).toBeNull()

  fireEvent.change(input, { target: { value: 'ability' } })
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status').textContent).toContain('回答正确')
}, 30000)

test('sentence comparison capitalizes only the reference while frozen storage keeps raw casing', async () => {
  const user = userEvent.setup()
  const rawSentence: StudyEntry = { id: 'sentence-raw', type: 'sentence', en: 'i study english.', zh: '我学习英语。' }
  const nextWord: StudyEntry = { id: 'word-next', type: 'word', en: 'ability', zh: '能力' }
  const snapshot: StudySnapshot = {
    version: 1,
    entries: [],
    run: {
      entries: [rawSentence, nextWord],
      index: 0,
      results: [{ id: rawSentence.id, answer: 'i study english.', correct: true, revealed: false, assists: [] }],
      draft: 'i study english.',
      assists: [],
      stage: 'test'
    }
  }
  renderStudy(snapshot)

  await user.click(screen.getByRole('button', { name: '继续本次测试' }))
  const answerRow = screen.getByText('你的答案').parentElement!
  const referenceRow = screen.getByText('参考表达').parentElement!
  expect(answerRow.textContent).toContain('i study english.')
  expect(answerRow.textContent).not.toContain('I study english.')
  expect(referenceRow.textContent).toContain('I study english.')

  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(stored.run?.entries[0]?.en).toBe('i study english.')
  expect(stored.run?.results[0]?.answer).toBe('i study english.')
})

test('study draft changes are coalesced, pagehide flushes pending edits and restart requires confirmation', async () => {
  const user = userEvent.setup()
  const view = renderStudy({ version: 1, entries: [word] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  const input = screen.getByRole('textbox', { name: /^输入英文单词/ })
  const current = () => JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  const writes = vi.spyOn(Storage.prototype, 'setItem')
  const studyWrites = () => writes.mock.calls.filter(([key]) => key === STORAGE_KEYS.studyLibrary)
  vi.useFakeTimers()
  try {
    fireEvent.keyDown(input, { key: 'a' })
    const before = studyWrites().length
    fireEvent.keyDown(input, { key: 'b' })
    fireEvent.keyDown(input, { key: 'i' })
    act(() => { vi.advanceTimersByTime(299) })
    expect(studyWrites()).toHaveLength(before)
    act(() => { vi.advanceTimersByTime(1) })
    expect(studyWrites()).toHaveLength(before + 1)
    expect(current().run?.draft).toBe('abi')
    fireEvent.keyDown(input, { key: 'l' })
    fireEvent(window, new Event('pagehide'))
    expect(current().run?.draft).toBe('abil')
    act(() => { vi.advanceTimersByTime(400) })
    expect(studyWrites()).toHaveLength(before + 2)
  } finally { vi.useRealTimers() }
  view.unmount()
  renderStudy(current())
  const restart = screen.getByRole('button', { name: '重新开始本列表测试' })
  await user.click(restart)
  const dialog = screen.getByRole('dialog', { name: '重新开始本列表测试？' })
  const cancel = within(dialog).getByRole('button', { name: '取消' })
  await user.click(cancel)
  expect(current().run?.draft).toBe('abil')
  await user.click(restart)
  await user.click(screen.getByRole('button', { name: '确认重新开始' }))
  expect(current().run?.draft).toBe('')
  expect(current().entries).toEqual([word])
})

test('Study free reveal waits for explicit confirmation and survives a reload without credit', async () => {
  const user = userEvent.setup()
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false, answerMode: 'free' }))
  const view = renderStudy({ version: 1, entries: [word] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  await user.keyboard('{Control>};{/Control}')
  const pending = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(pending.run?.results).toEqual([])
  expect(pending.run?.assists).toContain('answer')
  expect(screen.queryByText(/参考答案：/)).not.toBeNull()
  view.unmount()
  const restored = loadStudy()
  expect(restored.writeBlocked).toBe(false)
  expect(restored.snapshot).toEqual(pending)
  render(<Study initial={restored.snapshot} onExit={vi.fn()} />)
  await user.click(screen.getByRole('button', { name: '继续本次测试' }))
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), word.en)
  await user.keyboard('{Enter}')
  const graded = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot
  expect(graded.run?.results[0]).toMatchObject({ answer: word.en, correct: false, revealed: true, assists: ['answer'] })
})

test('Study oversized uncommitted native input keeps every character and does not masquerade as failed storage', async () => {
  const user = userEvent.setup()
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false, answerMode: 'free' }))
  renderStudy({ version: 1, entries: [word] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  const input = screen.getByRole('textbox', { name: /^输入英文单词/ }) as HTMLInputElement
  const oversized = 'a'.repeat(8001)
  input.value = oversized
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(screen.queryByText(/检查存储/)).toBeNull()
  expect(screen.queryByText(/请输入|输入最多 8000 字符/)).not.toBeNull()
  expect(input.value).toBe(oversized)
  expect((JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!) as StudySnapshot).run?.results).toEqual([])
})

test('Study free grading restores its automatic voice request', async () => {
  const user = userEvent.setup()
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false, answerMode: 'free' }))
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ autoPronounce: true }))
  const speak = vi.spyOn(studySpeech, 'speak').mockReturnValue(true)
  renderStudy({ version: 1, entries: [word] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), word.en)
  await user.keyboard('{Enter}')
  expect(speak).toHaveBeenCalledTimes(1)
  expect(speak).toHaveBeenCalledWith(word.en)
})

const studyAttemptDriver = vi.hoisted(() => ({ submit: undefined as ((answer: string) => unknown) | undefined }))
vi.mock('../components/typing/WordTypingInput', async () => {
  const actual = await vi.importActual<typeof import('../components/typing/WordTypingInput')>('../components/typing/WordTypingInput')
  return { ...actual, WordTypingInput: (props: Parameters<typeof actual.WordTypingInput>[0]) => {
    if (props.inputId === 'study-spelling-input') studyAttemptDriver.submit = answer => props.onAttemptSubmit
      ? props.onAttemptSubmit({ answerMode: 'free', answer, elapsedMs: 0, errors: 0, typedCount: answer.length, assists: [], independent: false, revealed: false, currentWordIndex: 0 })
      : props.onSubmit?.(answer)
    return <actual.WordTypingInput {...props} />
  } }
})

test('Study reports oversized input as a rejected submission, not the storage failure result', async () => {
  const user = userEvent.setup()
  renderStudy({ version: 1, entries: [word] })
  await user.click(screen.getByRole('button', { name: '开始测试' }))
  act(() => { expect(studyAttemptDriver.submit?.('a'.repeat(8001))).toEqual({ kind: 'mismatch' }) })
})
