import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { ReviewRow } from './ReviewRow'
import type { Item } from '../../features/typing/types'

beforeEach(() => localStorage.clear())

const sentenceItem: Item = {
  id: 'sentence', cue: '我每天学习英语。', target: 'I study English every day.', chunks: [
    { text: 'I', kind: 'word', phonetic: '/aɪ/', meaning: '我', pos: '代词' },
    { text: 'study', kind: 'word', phonetic: '/ˈstʌdi/', meaning: '学习', pos: '动词' },
    { text: 'English', kind: 'word', phonetic: '/ˈɪŋɡlɪʃ/', meaning: '英语', pos: '名词' },
    { text: 'every day.', kind: 'phrase' }
  ]
}

test('renders authored sentence groups as review cards and exposes the Chinese translation', () => {
  render(<ReviewRow item={sentenceItem} />)

  expect(document.querySelectorAll('.immersiveReviewCard')).toHaveLength(4)
  expect(screen.getAllByText('代词')).toHaveLength(1)
  expect(screen.getAllByText('动词')).toHaveLength(1)
  expect(screen.getByText('我每天学习英语。')).toBeTruthy()
  expect(screen.getByText('I')).toBeTruthy()
  expect(screen.getByText('every day.')).toBeTruthy()
})

test('omits missing token metadata and falls back when the multiword sentence has no card data', () => {
  render(<ReviewRow item={{ id: 'unknown', cue: '未收录句子', target: 'an unlisted sentence.' }} />)

  expect(document.querySelector('.immersiveReviewFallback')).toBeTruthy()
  expect(document.querySelector('.immersiveReviewCard')).toBeNull()
  expect(screen.getByText('an unlisted sentence.')).toBeTruthy()
  expect(screen.getByText('未收录句子')).toBeTruthy()
})

test('renders a custom single-word card from English and Chinese without inventing metadata', () => {
  render(<ReviewRow item={{ id: 'word', cue: '未收录词', target: 'unlisted-token', chunks: [{ text: 'unlisted-token', kind: 'word', meaning: '未收录词' }] }} />)

  expect(document.querySelector('.immersiveReviewFallback')).toBeNull()
  expect(document.querySelectorAll('.immersiveReviewCard')).toHaveLength(1)
  expect(screen.getByText('unlisted-token')).toBeTruthy()
  expect(screen.queryByText('Unlisted-token')).toBeNull()
  expect(screen.getAllByText('未收录词')).toHaveLength(2)
  expect(document.querySelector('.immersiveReviewWord small')).toBeNull()
  expect(document.querySelector('.immersiveReviewRole')).toBeNull()
})

test('maps POS to the card tone and keeps the sentence translation in one scoped row', () => {
  render(<ReviewRow item={{ id: 'quickly', cue: '快速地', target: 'quickly', chunks: [{ text: 'quickly', kind: 'word', meaning: '快速地', pos: '副词' }] }} />)

  const card = document.querySelector('.immersiveReviewCard') as HTMLElement
  expect(card.dataset.tone).toBe('adverbial')
  expect(card.style.getPropertyValue('--review-color')).toBe('var(--review-adverbial)')
  expect(document.querySelector('.immersiveReviewWord')?.getAttribute('data-tone')).toBe('adverbial')
  expect(screen.getAllByText('副词')).toHaveLength(1)
  expect(document.querySelectorAll('.immersiveReviewTranslation')).toHaveLength(1)
})

test('replays the sentence through the existing callback', () => {
  const onPlay = vi.fn()
  render(<ReviewRow item={{ id: 'unknown', cue: '未收录句子', target: 'an unlisted sentence.' }} onPlay={onPlay} />)
  fireEvent.click(screen.getByRole('button', { name: '播放发音' }))
  expect(onPlay).toHaveBeenCalledTimes(1)
})

test('sentence display casing handles a quote prefix and leaves numeric initials unchanged', () => {
  const { unmount } = render(<ReviewRow item={{ id: 'quote', cue: '我学习英语。', target: '"i study english."' }} displaySentenceInitial />)
  expect(screen.getByText('"I study english."')).toBeTruthy()
  expect(screen.queryByText('"i study english."')).toBeNull()

  unmount()
  render(<ReviewRow item={{ id: 'number', cue: '三天后', target: '3 days later' }} displaySentenceInitial />)
  expect(screen.getByText('3 days later')).toBeTruthy()
})

test('phrase fallback keeps its authored initial when sentence display casing is off', () => {
  render(<ReviewRow item={{ id: 'phrase', cue: '休息一下', target: 'take a break' }} displaySentenceInitial={false} />)
  expect(screen.getByText('take a break')).toBeTruthy()
})

test('capitalizes only the first review chunk and keeps its known POS color', () => {
  render(<ReviewRow item={{ id: 'cat', cue: '猫', target: 'cat nap', chunks: [
    { text: 'cat', kind: 'word', pos: '名词', meaning: '猫' },
    { text: 'nap', kind: 'word', pos: '动词', meaning: '小睡' }
  ] }} displaySentenceInitial />)

  expect(screen.getByText('Cat')).toBeTruthy()
  expect(screen.getByText('nap')).toBeTruthy()
  const firstCard = document.querySelector('.immersiveReviewCard') as HTMLElement
  expect(firstCard.dataset.tone).toBe('object')
  expect(firstCard.style.getPropertyValue('--review-color')).toBe('var(--review-object)')
})
