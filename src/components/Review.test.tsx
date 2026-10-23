import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Review } from './Review'
import type { Word } from '../features/words/types'
import type { ActiveSessionSnapshot } from '../learning/activeSession'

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

function activeReview(reviewReason?: ActiveSessionSnapshot['reviewReason']): ActiveSessionSnapshot {
  return {
    version: 1,
    id: 'review-visibility-session',
    date: '2026-10-08',
    mode: 'review',
    ...(reviewReason ? { reviewReason } : {}),
    queue: [],
    coreTotal: 1,
    completedCore: 0,
    step: 0,
    results: {},
    startedAt: '2026-10-08T10:00:00.000Z',
    updatedAt: '2026-10-08T10:01:00.000Z'
  }
}

afterEach(() => vi.useRealTimers())

test('recent review labels use the local calendar at midnight', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 8, 8, 0, 1))
  render(<Review allWords={[word]} progress={{}} history={[{ id: 'r1', wordId: word.id, at: new Date(2026, 8, 8, 0, 0).toISOString(), source: 'due', exerciseType: 'typing', result: 'pass', attempt: 0 }]} dueWords={[]} readerInteractions={[]} onStart={vi.fn()} onGoReader={vi.fn()} onGoWords={vi.fn()}/>)
  expect(screen.getByText('今天')).toBeTruthy()
})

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

test('manual practice snapshots do not appear as resumable review work', () => {
  render(<Review
    allWords={[word]}
    progress={{}}
    history={[]}
    dueWords={[]}
    readerInteractions={[]}
    activeSession={activeReview('manual')}
    onStart={vi.fn()}
    onResume={vi.fn()}
    onGoReader={vi.fn()}
    onGoWords={vi.fn()}
  />)

  expect(screen.queryByRole('heading', { name: '上次复习还没有结束' })).toBeNull()
  expect(screen.getByRole('heading', { name: '今天没有到期复习' })).toBeTruthy()
})

test.each([
  ['scheduled', 'scheduled'],
  ['legacy undefined reason', undefined]
] as const)('%s review snapshots remain resumable', (_label, reviewReason) => {
  const onResume = vi.fn()
  render(<Review
    allWords={[word]}
    progress={{}}
    history={[]}
    dueWords={[]}
    readerInteractions={[]}
    activeSession={activeReview(reviewReason)}
    onStart={vi.fn()}
    onResume={onResume}
    onGoReader={vi.fn()}
    onGoWords={vi.fn()}
  />)

  expect(screen.getByRole('heading', { name: '上次复习还没有结束' })).toBeTruthy()
  expect(screen.getByRole('button', { name: /继续复习/ })).toBeTruthy()
})
