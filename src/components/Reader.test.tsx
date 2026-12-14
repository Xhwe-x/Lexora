import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi, beforeEach } from 'vitest'
import { Reader } from './Reader'
import type { Word } from '../features/words/types'
import { makeReaderDocument } from '../features/reader/state'
import { STORAGE_KEYS } from '../lib/storageKeys'
import { defaultReaderContent } from '../features/reader/catalog'
import { createArticleReviewPack } from '../features/reader/reviewPack'

function mockReaderViewport(compact: boolean, narrow: boolean) {
  const matchMedia = vi.fn((query: string) => ({
    matches: query === '(max-width: 1100px)' ? compact : query === '(max-width: 620px)' ? narrow : false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }))
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia })
  return matchMedia
}

beforeEach(() => {
  localStorage.clear()
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('Reader desktop view has no inspector modal and restores clicked occurrence focus on Escape', async () => {
  mockReaderViewport(false, false)
  const readerDocument = makeReaderDocument('First ability sentence. Second ability sentence.', 'Focus test')
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(readerDocument))
  const onInteraction = vi.fn()
  render(<Reader allWords={[{ id: 'ability', en: 'ability', zh: '能力', example: 'Ability matters.', exampleZh: '能力很重要。', level: 'A2', category: '学习' }]} progress={{}} interactions={[]} onInteraction={onInteraction} onSaveWord={() => undefined}/>)
  await waitFor(() => expect(screen.getByRole('button', { name: /继续阅读/ })).not.toBeNull())
  await fireEvent.click(screen.getByRole('button', { name: /继续阅读/ }))
  const words = screen.getAllByRole('button', { name: 'ability' })
  const readerWords = [...document.querySelectorAll('.readingText .readerWord')] as HTMLButtonElement[]
  words[0].focus()
  await waitFor(() => expect(words[0].getAttribute('tabindex')).toBe('0'))
  fireEvent.keyDown(words[0], { key: 'ArrowRight' })
  await waitFor(() => expect(globalThis.document.activeElement).toBe(readerWords[2]))
  await fireEvent.click(words[1])
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(onInteraction).toHaveBeenCalledWith(expect.objectContaining({ occurrenceStart: readerDocument.text.lastIndexOf('ability') }))
  fireEvent.keyDown(document, { key: 'Escape' })
  await waitFor(() => expect(globalThis.document.activeElement).toBe(words[1]))
})

test('Reader narrow view opens one inspector sheet and restores the clicked occurrence after Escape', async () => {
  mockReaderViewport(true, true)
  const readerDocument = makeReaderDocument('First ability sentence. Second ability sentence.', 'Narrow focus test')
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(readerDocument))
  render(<Reader allWords={[{ id: 'ability', en: 'ability', zh: '能力', example: 'Ability matters.', exampleZh: '能力很重要。', level: 'A2', category: '学习' }]} progress={{}} interactions={[]} onInteraction={vi.fn()} onSaveWord={() => undefined}/> )

  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: /继续阅读/ }))
  const word = screen.getAllByRole('button', { name: 'ability' })[0]
  await user.click(word)
  const sheet = await screen.findByRole('dialog', { name: 'ability 词汇信息' })
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(sheet.classList.contains('readerSheet')).toBe(true)
  expect(sheet.parentElement?.matches('.modalBackdrop.readerSheetBackdrop')).toBe(true)
  expect(within(sheet).getByRole('button', { name: '关闭词卡' }).getAttribute('type')).toBe('button')

  fireEvent.keyDown(document, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'ability 词汇信息' })).toBeNull())
  await waitFor(() => expect(globalThis.document.activeElement).toBe(word))
})

test('Reader preserves the selected font preference across remounts', async () => {
  const readerDocument = makeReaderDocument('A short ability sentence.', 'Font preference')
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(readerDocument))
  const props = { allWords: [], progress: {}, interactions: [], onInteraction: vi.fn(), onSaveWord: vi.fn() }
  const user = userEvent.setup()
  const view = render(<Reader {...props}/>)

  await user.click(screen.getByRole('button', { name: /继续阅读/ }))
  await user.click(screen.getByRole('button', { name: '阅读设置' }))
  const settings = screen.getByRole('dialog', { name: '阅读设置' })
  const font = within(settings).getByRole('button', { name: '字体' })
  await user.click(font)
  expect(screen.queryByRole('listbox', { name: '字体' })).not.toBeNull()
  await user.click(screen.getByRole('option', { name: 'Sans' }))

  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.readerDocument)!).settings.font).toBe('sans')
  expect(document.querySelector('.readingCanvas')?.classList.contains('sans')).toBe(true)
  view.unmount()

  render(<Reader {...props}/>)
  await user.click(screen.getByRole('button', { name: /继续阅读/ }))
  expect(document.querySelector('.readingCanvas')?.classList.contains('sans')).toBe(true)
})

test('Reader reports a document save failure with the changed in-memory document', async () => {
  const readerDocument = makeReaderDocument('A short ability sentence.', 'Save failure')
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(readerDocument))
  const onPersistenceFailure = vi.fn()
  const originalSetItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
    if (key === STORAGE_KEYS.readerDocument) throw new Error('quota')
    return originalSetItem.call(this, key, value)
  })
  const user = userEvent.setup()
  render(<Reader allWords={[]} progress={{}} interactions={[]} onInteraction={vi.fn()} onSaveWord={vi.fn()} onPersistenceFailure={onPersistenceFailure}/>)

  await user.click(screen.getByRole('button', { name: /继续阅读/ }))
  await user.click(screen.getByRole('button', { name: '阅读设置' }))
  const settings = screen.getByRole('dialog', { name: '阅读设置' })
  await user.click(within(settings).getByRole('button', { name: '字体' }))
  await user.click(screen.getByRole('option', { name: 'Sans' }))

  expect(screen.getByRole('alert').textContent).toContain('未能保存阅读内容')
  expect(onPersistenceFailure).toHaveBeenCalledWith(expect.objectContaining({ document: expect.objectContaining({ settings: expect.objectContaining({ font: 'sans' }) }), reviewPack: null }))
  expect(localStorage.getItem(STORAGE_KEYS.readerDocument)).toBe(JSON.stringify(readerDocument))
})

test('Reader reports review-pack removal failure and preserves the raw pack', async () => {
  const pack = createArticleReviewPack({
    contentId: defaultReaderContent.id,
    title: defaultReaderContent.title,
    savedWordIds: ['ability'],
    prompts: [{ id: 'understanding', type: 'comprehension', prompt: 'What matters?' }]
  })
  localStorage.setItem(STORAGE_KEYS.readerReviewPack, JSON.stringify(pack))
  const onPersistenceFailure = vi.fn()
  const onGoReview = vi.fn((_ids, _context, started) => started())
  const originalRemoveItem = Storage.prototype.removeItem
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key: string) {
    if (key === STORAGE_KEYS.readerReviewPack) throw new Error('blocked')
    return originalRemoveItem.call(this, key)
  })
  const user = userEvent.setup()
  const word: Word = { id: 'ability', en: 'ability', zh: '能力', example: 'Ability matters.', exampleZh: '能力很重要。', level: 'A2', category: '学习' }
  render(<Reader allWords={[word]} progress={{}} interactions={[]} onInteraction={vi.fn()} onSaveWord={vi.fn()} onGoReview={onGoReview} onPersistenceFailure={onPersistenceFailure}/>)

  await user.click(screen.getByRole('button', { name: '跳过 / 继续' }))
  await user.click(screen.getByRole('button', { name: /完成并进入复习/ }))

  expect(screen.getByRole('alert').textContent).toContain('未能清除阅读复习包')
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).toBe(JSON.stringify(pack))
  expect(onPersistenceFailure).toHaveBeenCalledWith(expect.objectContaining({ reviewPack: pack }))
})

test('valid article review handoff calls unified review and clears the persisted pack', async () => {
  const onGoReview = vi.fn()
  const word: Word = { id: 'ability', en: 'ability', zh: '能力', example: 'Ability matters.', exampleZh: '能力很重要。', level: 'A2', category: '学习' }
  const pack = createArticleReviewPack({
    contentId: defaultReaderContent.id,
    title: defaultReaderContent.title,
    savedWordIds: [word.id],
    prompts: [{ id: 'cloze', type: 'cloze', prompt: '_____ matters.', answer: 'Ability', wordId: word.id, contextSentence: 'Ability matters.', skill: 'context' }]
  })
  localStorage.setItem(STORAGE_KEYS.readerReviewPack, JSON.stringify(pack))
  const props = { allWords: [word], progress: {}, interactions: [], onInteraction: vi.fn(), onSaveWord: vi.fn(), onGoReview }
  const view = render(<Reader {...props} />)

  const user = userEvent.setup()
  await user.type(screen.getByLabelText('你的答案'), 'ability')
  await user.click(screen.getByRole('button', { name: '检查答案' }))
  await user.click(screen.getByRole('button', { name: '继续' }))
  const handoff = screen.getByRole('button', { name: /完成并进入复习/ })
  expect((handoff as HTMLButtonElement).disabled).toBe(false)
  await user.click(handoff)

  expect(onGoReview).toHaveBeenCalledWith([word.id], {
    ability: { sentence: 'Ability matters.', answer: 'ability', type: 'cloze' }
  }, expect.any(Function))
  // The App may resume the original SRS session instead. No acknowledgement means no deletion.
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).toEqual(JSON.stringify(pack))
  expect(document.querySelector('.articleReviewPack')).not.toBeNull()
  act(() => { onGoReview.mock.calls[0][2]() })
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).toBeNull()
  expect(document.querySelector('.articleReviewPack')).toBeNull()

  view.unmount()
  render(<Reader {...props} />)
  expect(document.querySelector('.articleReviewPack')).toBeNull()
  expect(onGoReview).toHaveBeenCalledTimes(1)
})

test('article review with unknown saved words does not handoff or clear the persisted pack', async () => {
  const onGoReview = vi.fn()
  const pack = createArticleReviewPack({
    contentId: defaultReaderContent.id,
    title: defaultReaderContent.title,
    savedWordIds: ['unknown-word'],
    prompts: [{ id: 'understanding', type: 'comprehension', prompt: 'What matters?' }]
  })
  localStorage.setItem(STORAGE_KEYS.readerReviewPack, JSON.stringify(pack))
  render(<Reader allWords={[]} progress={{}} interactions={[]} onInteraction={vi.fn()} onSaveWord={vi.fn()} onGoReview={onGoReview}/>)

  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '跳过 / 继续' }))
  const handoff = screen.getByRole('button', { name: /完成并进入复习/ })
  expect((handoff as HTMLButtonElement).disabled).toBe(true)
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).not.toBeNull()
  expect(onGoReview).not.toHaveBeenCalled()
})

test('article review pack persists when returning to the article and clears on a true library transition', async () => {
  const pack = createArticleReviewPack({
    contentId: defaultReaderContent.id,
    title: defaultReaderContent.title,
    savedWordIds: ['ability'],
    prompts: [{ id: 'understanding', type: 'comprehension', prompt: 'What matters?' }]
  })
  localStorage.setItem(STORAGE_KEYS.readerReviewPack, JSON.stringify(pack))
  const word: Word = { id: 'ability', en: 'ability', zh: '能力', example: 'Ability matters.', exampleZh: '能力很重要。', level: 'A2', category: '学习' }
  const props = { allWords: [word], progress: {}, interactions: [], onInteraction: vi.fn(), onSaveWord: vi.fn() }
  const view = render(<Reader {...props} />)

  expect(document.querySelector('.articleReviewPack')).not.toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).not.toBeNull()
  view.rerender(<Reader {...props} />)
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).not.toBeNull()

  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '返回文章' }))
  expect(document.querySelector('.articleReviewPack')).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).not.toBeNull()

  await user.click(screen.getByRole('button', { name: /^继续阅读$/ }))
  await user.click(screen.getByRole('button', { name: '内容库' }))
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).toBeNull()
})

function renderArticle(text: string, scrollProgress = 0) {
  const article = { ...makeReaderDocument(text, 'My article'), scrollProgress }
  const word: Word = { id: 'ability', en: 'ability', zh: '能力', example: 'Ability matters.', exampleZh: '能力很重要。', level: 'A2', category: '学习' }
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(article))
  const props = { allWords: [word], progress: {}, interactions: [], onInteraction: vi.fn(), onSaveWord: vi.fn() }
  const view = render(<Reader {...props}/>)
  fireEvent.click(screen.getByRole('button', { name: /继续阅读/ }))
  return { ...props, article, word, view }
}

test('saving a restored headword keeps the surface token and occurrence for article review', () => {
  const { article, word, onInteraction, onSaveWord } = renderArticle('My abilities. Your abilities.')
  fireEvent.click(screen.getAllByRole('button', { name: 'abilities' })[1])
  expect(screen.getByText(/原型词/).textContent).toContain('ability')
  expect(screen.queryByText(word.exampleZh!)).toBeNull()
  const identity = { token: 'abilities', documentId: article.id, wordId: 'ability', occurrenceStart: article.text.lastIndexOf('abilities'), contextSentence: 'Your abilities.' }
  expect(onInteraction).toHaveBeenCalledWith(expect.objectContaining({ ...identity, savedToVocabulary: false }))
  fireEvent.click(screen.getByRole('button', { name: '加入学习' }))
  expect(onSaveWord).toHaveBeenCalledWith(word, expect.objectContaining({ ...identity, savedToVocabulary: true }))
})

test('continue restores before writing, coalesces scroll events, and flushes the last position on leaving', async () => {
  const { article } = renderArticle('Long article.', 47)
  const canvas = document.querySelector<HTMLDivElement>('.readingCanvas')!
  Object.defineProperties(canvas, { scrollHeight: { value: 1200 }, clientHeight: { value: 200 } })
  const write = vi.spyOn(Storage.prototype, 'setItem')
  fireEvent.scroll(canvas)
  expect(write).not.toHaveBeenCalled()
  await waitFor(() => expect(canvas.scrollTop).toBe(470))
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.readerDocument)!)).toEqual(article)
  for (const position of [520, 580, 760]) {
    canvas.scrollTop = position
    fireEvent.scroll(canvas)
  }
  expect(write).not.toHaveBeenCalled()
  await waitFor(() => expect(write).toHaveBeenCalledOnce())
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.readerDocument)!).scrollProgress).toBe(76)
  canvas.scrollTop = 810
  fireEvent.scroll(canvas)
  fireEvent.click(screen.getByRole('button', { name: '内容库' }))
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.readerDocument)!).scrollProgress).toBe(81)
})

test('reading settings close one layer per Escape, respect IME, enforce font bounds and dismiss outside', async () => {
  renderArticle('A tiny article.')
  const user = userEvent.setup()
  const settings = screen.getByRole('button', { name: '阅读设置' })
  await user.click(settings)
  const smaller = screen.getByRole('button', { name: '减小字号' }) as HTMLButtonElement
  const larger = screen.getByRole('button', { name: '增大字号' }) as HTMLButtonElement
  fireEvent.click(smaller)
  fireEvent.click(smaller)
  expect(smaller.disabled).toBe(true)
  for (let i = 0; i < 4; i++) fireEvent.click(larger)
  expect(larger.disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: '行距' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(screen.getByRole('dialog', { name: '阅读设置' })).toBeTruthy()
  fireEvent.keyDown(document, { key: 'Escape', isComposing: true })
  expect(screen.getByRole('dialog', { name: '阅读设置' })).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(settings)
  await user.click(settings)
  fireEvent.pointerDown(document.body)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('empty drafts cannot be saved, draft dismiss and replacing custom articles require separate confirmations', async () => {
  const { article } = renderArticle('My original story.')
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '编辑文本' }))
  const text = screen.getByPlaceholderText('粘贴你想阅读的英文文本…')
  fireEvent.change(text, { target: { value: '  ' } })
  expect((screen.getByRole('button', { name: '保存并阅读' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText('0 词')).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog', { name: '放弃未保存的修改？' })).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog', { name: '编辑阅读文本' })).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '关闭编辑器' }))
  await user.click(screen.getByRole('button', { name: '放弃修改' }))
  await user.click(screen.getByRole('button', { name: '内容库' }))
  await user.click(screen.getByRole('button', { name: '使用示例文章' }))
  await user.click(screen.getByRole('button', { name: '取消' }))
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.readerDocument)!)).toEqual(article)
  await user.click(screen.getByRole('button', { name: '使用示例文章' }))
  await user.click(screen.getByRole('button', { name: '替换并阅读' }))
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.readerDocument)!).text).toBe(defaultReaderContent.text)
})

test('instant restoration ignores partial positions until both frames and never rewrites completion', () => {
  vi.useFakeTimers()
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => frames.push(callback)))
  const { view } = renderArticle('Complete article.', 100)
  const canvas = document.querySelector<HTMLDivElement>('.readingCanvas')!
  const scrollTo = vi.fn(({ top }: ScrollToOptions) => { canvas.scrollTop = top! })
  Object.defineProperties(canvas, { scrollHeight: { value: 1200 }, clientHeight: { value: 200 }, scrollTo: { value: scrollTo } })
  const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEYS.readerDocument)!).scrollProgress
  act(() => vi.advanceTimersByTime(0))
  expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: 'instant' })
  for (const pos of [100, 550]) {
    canvas.scrollTop = pos
    fireEvent.scroll(canvas)
    fireEvent(window, new Event('pagehide'))
    expect(saved()).toBe(100)
    expect(screen.getByText('这篇读完了')).toBeTruthy()
    act(() => frames.shift()!(16))
  }
  canvas.scrollTop = 710
  fireEvent.scroll(canvas)
  fireEvent(window, new Event('pagehide'))
  expect(saved()).toBe(71)
  view.unmount()
})

test('a built-in article title is kept by the modal editor and destructive discard is explicit', () => {
  render(<Reader allWords={[]} progress={{}} interactions={[]} onInteraction={vi.fn()} onSaveWord={vi.fn()}/>)
  fireEvent.click(screen.getByRole('button', { name: /^继续阅读$/ }))
  fireEvent.click(screen.getByRole('button', { name: '编辑文本' }))
  const title = screen.getByLabelText('标题') as HTMLInputElement
  expect(title.value).toBe(defaultReaderContent.title)
  expect(title.closest('.modalBackdrop.editorBackdrop')).toBeTruthy()
  fireEvent.change(title, { target: { value: 'Changed' } })
  fireEvent.click(screen.getByRole('button', { name: '关闭编辑器' }))
  expect(screen.getByRole('button', { name: '放弃修改' }).getAttribute('data-variant')).toBe('destructive')
})

test('import returns focus to the library trigger even if opened by a pointer without focus', async () => {
  render(<Reader allWords={[]} progress={{}} interactions={[]} onInteraction={vi.fn()} onSaveWord={vi.fn()}/>)
  const trigger = screen.getByRole('button', { name: /导入.*字幕/ })
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('button', { name: '关闭导入' }))
  await waitFor(() => expect(document.activeElement === trigger).toBe(true))
})

test('returning from article review observes the remounted reading canvas', () => {
  const observe = vi.fn()
  vi.stubGlobal('ResizeObserver', class { observe = observe; disconnect() {} })
  const article = { ...makeReaderDocument('An ability.', 'Notes'), scrollProgress: 100 }
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(article))
  const saved = { token: 'ability', wordId: 'a', documentId: article.id, contextSentence: article.text, lookedUpAt: '2026-01-01', savedToVocabulary: true }
  render(<Reader allWords={[{ en: 'ability', id: 'a', zh: '能力' } as Word]} progress={{}} interactions={[saved]} onInteraction={vi.fn()} onSaveWord={vi.fn()} onGoReview={vi.fn()}/>)
  fireEvent.click(screen.getByRole('button', { name: /继续阅读/ }))
  const first = document.querySelector('.readingCanvas')
  expect(observe).toHaveBeenCalledWith(first)
  fireEvent.click(screen.getByRole('button', { name: /复习本文已保存词/ }))
  expect(document.querySelector('.readingCanvas')).toBeNull()
  observe.mockClear()
  fireEvent.click(screen.getByRole('button', { name: '返回文章' }))
  const next = document.querySelector('.readingCanvas')
  expect(next).not.toBe(first)
  expect(observe).toHaveBeenCalledWith(next)
})

test('Reader does not keep or reopen a compact word inspector when opening the article review', () => {
  mockReaderViewport(true, true)
  const article = { ...makeReaderDocument('An ability.', 'Review focus'), scrollProgress: 100 }
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(article))
  const saved = { token: 'ability', wordId: 'a', documentId: article.id, contextSentence: article.text, lookedUpAt: '2026-01-01', savedToVocabulary: true }
  render(<Reader allWords={[{ en: 'ability', id: 'a', zh: '能力' } as Word]} progress={{}} interactions={[saved]} onInteraction={vi.fn()} onSaveWord={vi.fn()} onGoReview={vi.fn()}/>)
  fireEvent.click(screen.getByRole('button', { name: /继续阅读/ }))
  const review = screen.getByRole('button', { name: /复习本文已保存词/ })
  fireEvent.click(screen.getByRole('button', { name: 'ability' }))
  expect(screen.getByRole('dialog', { name: 'ability 词汇信息' })).toBeTruthy()
  fireEvent.click(review)
  expect(screen.queryByRole('dialog', { name: 'ability 词汇信息', hidden: true })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '返回文章' }))
  expect(screen.queryByRole('dialog', { name: 'ability 词汇信息' })).toBeNull()
})

test('Reader leaves the first word-card control focused on the small viewport', () => {
  vi.useFakeTimers()
  const matchMedia = mockReaderViewport(true, true)
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(makeReaderDocument('An ability.', 'Focus test')))
  render(<Reader allWords={[{ en: 'ability', id: 'a', zh: '能力' } as Word]} progress={{}} interactions={[]} onInteraction={vi.fn()} onSaveWord={vi.fn()}/>)
  fireEvent.click(screen.getByRole('button', { name: /继续阅读/ }))
  fireEvent.click(screen.getByRole('button', { name: 'ability' }))
  act(() => vi.advanceTimersByTime(1))
  expect(document.activeElement).toBe(within(screen.getByRole('dialog')).getByRole('button', { name: '关闭词卡' }))
  expect(matchMedia).not.toHaveBeenCalledWith('(max-width: 620px)')
})
