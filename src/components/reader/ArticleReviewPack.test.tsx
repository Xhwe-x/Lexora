import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { ArticleReviewPack } from './ArticleReviewPack'
import type { Word } from '../../features/words/types'
import { createArticleReviewPack, type ArticleReviewPack as ArticleReviewPackData } from '../../features/reader/reviewPack'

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

test('feedback focuses Continue; the next Enter advances exactly once to the next answer', async () => {
  const user = userEvent.setup()
  render(<ArticleReviewPack pack={{ ...pack, prompts: [...pack.prompts, { ...pack.prompts[0], id: 'second' }] }} onBack={vi.fn()} onOpenReview={vi.fn()}/>)
  await user.type(screen.getByRole('textbox'), 'ability{Enter}')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '继续' }))
  await user.keyboard('{Enter}')
  expect(screen.getByText('2 / 2 提示')).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByRole('textbox'))
})

test('the fourth prompt masks the target in context, hints in Chinese and grades the displayed form', () => {
  const text = 'First. Second. She wrote a letter.'
  const words = [{ id: 'a', zh: '第一' }, { id: 'b', zh: '第二' }, { id: 'c', en: 'write', zh: '写' }] as Word[]
  const review = createArticleReviewPack({
    contentId: 'article', title: 'Notes', text, words, savedWordIds: words.map(word => word.id),
    interactions: ['First', 'Second', 'wrote'].map((token, i) => ({
      token, occurrenceStart: text.indexOf(token), wordId: words[i].id,
      contextSentence: '', lookedUpAt: '2026-01-01', savedToVocabulary: true
    }))
  })
  const recall = review.prompts[3]
  expect(recall).toMatchObject({ type: 'recall', skill: 'recall', answer: 'wrote', contextSentence: 'She wrote a letter.' })
  expect(recall.prompt).toContain('She _____ a letter.')
  expect(recall.prompt).toContain('释义：写')
  expect(recall.prompt).not.toContain('wrote')
  render(<ArticleReviewPack pack={{ ...review, prompts: [recall] }} savedWords={words} onBack={vi.fn()} onOpenReview={vi.fn()}/>)
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: 'wrote' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(screen.getByText('正确。')).toBeTruthy()
})

test('restored legacy recall text cannot reveal the answer before grading', () => {
  const recall = { ...pack.prompts[0], type: 'recall' as const, prompt: '根据这句语境，回忆目标词：Practice improves your ability.' }
  render(<ArticleReviewPack pack={{ ...pack, prompts: [recall] }} savedWords={[{ id: 'ability', zh: '能力' } as Word]} onBack={vi.fn()} onOpenReview={vi.fn()}/>)
  expect(document.querySelector('.articleReviewPrompt')?.textContent).not.toContain('ability')
  expect(screen.getByText(/释义：能力/)).toBeTruthy()
})
