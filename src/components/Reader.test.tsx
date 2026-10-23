import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi, beforeEach } from 'vitest'
import { Reader } from './Reader'
import type { Word } from '../features/words/types'
import { makeReaderDocument } from '../features/reader/state'
import { STORAGE_KEYS } from '../lib/storageKeys'
import { defaultReaderContent } from '../features/reader/catalog'
import { createArticleReviewPack } from '../features/reader/reviewPack'

function mockReaderViewport(compact: boolean, narrow: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: query === '(max-width: 1100px)' ? compact : query === '(max-width: 620px)' ? narrow : false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    })
  })
}

beforeEach(() => {
  localStorage.clear()
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) })
})

afterEach(() => {
  vi.restoreAllMocks()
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
  fireEvent.keyDown(window, { key: 'Escape' })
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

  fireEvent.keyDown(window, { key: 'Escape' })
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
  const onGoReview = vi.fn()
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
  })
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
