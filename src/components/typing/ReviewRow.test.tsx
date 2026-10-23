import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { ReviewRow } from './ReviewRow'

beforeEach(() => localStorage.clear())

test('renders authored sentence groups as review cards and exposes the Chinese translation', () => {
  render(<ReviewRow expected="I study English every day." chinese="我每天学习英语。" />)

  expect(document.querySelectorAll('.immersiveReviewCard')).toHaveLength(4)
  expect(screen.getByText('主语')).toBeTruthy()
  expect(screen.getByText('谓语')).toBeTruthy()
  expect(screen.getByText('我每天学习英语。')).toBeTruthy()
  expect(screen.getByText('I')).toBeTruthy()
  expect(screen.getByText('every')).toBeTruthy()
  expect(screen.getByText('day.')).toBeTruthy()
})

test('omits missing token metadata and falls back when the multiword sentence has no card data', () => {
  render(<ReviewRow expected="an unlisted sentence." chinese="未收录句子" />)

  expect(document.querySelector('.immersiveReviewFallback')).toBeTruthy()
  expect(document.querySelector('.immersiveReviewCard')).toBeNull()
  expect(screen.getByText('an unlisted sentence.')).toBeTruthy()
  expect(screen.getByText('未收录句子')).toBeTruthy()
})

test('renders a custom single-word card from English and Chinese without inventing metadata', () => {
  render(<ReviewRow expected="unlisted-token" chinese="未收录词" />)

  expect(document.querySelector('.immersiveReviewFallback')).toBeNull()
  expect(document.querySelectorAll('.immersiveReviewCard')).toHaveLength(1)
  expect(screen.getByText('Unlisted-token')).toBeTruthy()
  expect(screen.getAllByText('未收录词')).toHaveLength(2)
  expect(document.querySelector('.immersiveReviewWord small')).toBeNull()
  expect(document.querySelector('.immersiveReviewRole')).toBeNull()
})

test('maps POS to the card tone and keeps the sentence translation in one scoped row', () => {
  render(<ReviewRow expected="quickly" chinese="快速地" sourceWordId="quickly" />)

  const card = document.querySelector('.immersiveReviewCard') as HTMLElement
  expect(card.dataset.tone).toBe('word')
  expect(card.style.getPropertyValue('--review-color')).toBe('var(--review-word)')
  expect(document.querySelector('.immersiveReviewWord')?.getAttribute('data-tone')).toBe('adverbial')
  expect(screen.getAllByText('副词')).toHaveLength(2)
  expect(document.querySelectorAll('.immersiveReviewTranslation')).toHaveLength(1)
})

test('replays the sentence through the existing callback', () => {
  const onPlay = vi.fn()
  render(<ReviewRow expected="an unlisted sentence." chinese="未收录句子" onPlay={onPlay} />)
  fireEvent.click(screen.getByRole('button', { name: '播放发音' }))
  expect(onPlay).toHaveBeenCalledTimes(1)
})

test('sentence display casing handles a quote prefix and leaves numeric initials unchanged', () => {
  const { unmount } = render(<ReviewRow expected={'"i study english."'} chinese="我学习英语。" displaySentenceInitial />)
  expect(screen.getByText('"I study english."')).toBeTruthy()
  expect(screen.queryByText('"i study english."')).toBeNull()

  unmount()
  render(<ReviewRow expected="3 days later" chinese="三天后" displaySentenceInitial />)
  expect(screen.getByText('3 days later')).toBeTruthy()
})

test('phrase fallback keeps its authored initial when sentence display casing is off', () => {
  render(<ReviewRow expected="take a break" chinese="休息一下" />)
  expect(screen.getByText('take a break')).toBeTruthy()
})
