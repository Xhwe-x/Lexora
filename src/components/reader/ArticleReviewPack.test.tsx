import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ArticleReviewPack } from './ArticleReviewPack'
import type { ArticleReviewPack as ArticleReviewPackData } from '../../features/reader/reviewPack'

const pack: ArticleReviewPackData = {
  version: 1,
  contentId: 'article-1',
  title: 'A useful article',
  savedWordIds: ['ability'],
  prompts: [{ id: 'article-1-cloze-ability-0', type: 'cloze', prompt: 'Practice improves your _____.', answer: 'ability', wordId: 'ability', contextSentence: 'Practice improves your ability.', skill: 'context' }],
  completedAt: '2026-09-08T10:00:00.000Z',
  progress: 100
}

test('Article review blocks composing Enter and click from grading, then accepts Enter after composition ends', () => {
  render(<ArticleReviewPack pack={pack} onBack={vi.fn()} onOpenReview={vi.fn()}/>)
  const input = screen.getByRole('textbox', { name: '你的答案' })
  fireEvent.change(input, { target: { value: 'ability' } })
  fireEvent.compositionStart(input)
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
  fireEvent.click(screen.getByRole('button', { name: '检查答案' }))

  expect(screen.queryByText('正确。')).toBeNull()
  expect(screen.getByRole('button', { name: '检查答案' })).toBeTruthy()

  fireEvent.compositionEnd(input)
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(screen.getByText('正确。')).toBeTruthy()
})
