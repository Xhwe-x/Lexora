import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { Review } from './Review'
import type { Word } from '../features/words/types'

const word: Word = {
  id: 'useful',
  en: 'useful',
  zh: '有用的',
  example: 'This is useful.',
  exampleZh: '这很有用。',
  level: 'A2',
  category: '学习'
}

function readerInteraction(contextSentence: string) {
  return {
    token: 'useful',
    wordId: word.id,
    documentId: 'small-habit',
    occurrenceStart: 42,
    contextSentence,
    lookedUpAt: '2026-09-08T10:00:00.000Z',
    savedToVocabulary: true
  }
}

function renderReview(readerInteractions: ReturnType<typeof readerInteraction>[], onStart = vi.fn()) {
  render(<Review
    allWords={[word]}
    progress={{}}
    history={[]}
    dueWords={[]}
    readerInteractions={readerInteractions}
    onStart={onStart}
    onGoReader={vi.fn()}
    onGoWords={vi.fn()}
  />)
  return onStart
}

test('reader-word review action passes a valid context keyed by word id', async () => {
  const user = userEvent.setup()
  const onStart = renderReview([readerInteraction('A useful habit can last.')])

  await user.click(screen.getByRole('button', { name: /阅读生词/ }))

  expect(onStart).toHaveBeenCalledWith(['useful'], 'reader', {
    useful: { sentence: 'A useful habit can last.', answer: 'useful', type: 'context-choice' }
  })
})

test('reader-word review action omits unresolved context instead of passing invalid exercise data', async () => {
  const user = userEvent.setup()
  const onStart = renderReview([readerInteraction('A habit can last.')])

  await user.click(screen.getByRole('button', { name: /阅读生词/ }))

  expect(onStart).toHaveBeenCalledWith(['useful'], 'reader', {})
})
