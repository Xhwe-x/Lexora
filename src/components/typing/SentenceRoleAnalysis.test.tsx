import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { SentenceAnalysis } from '../../features/sentences/analysis'
import { SentenceRoleAnalysis } from './SentenceRoleAnalysis'

const sentence = 'Practice improves your ability to speak.'
const draft: SentenceAnalysis = {
  sentence, reviewed: false,
  spans: [{ id: 'predicate', start: 9, end: 17, text: 'improves', kind: 'predicate' }]
}
const reviewed: SentenceAnalysis = {
  sentence, reviewed: true,
  spans: [
    { id: 'subject', start: 0, end: 8, text: 'Practice', kind: 'subject', meaning: '练习' },
    { id: 'predicate', start: 9, end: 17, text: 'improves', kind: 'predicate', meaning: '提高' },
    { id: 'object', start: 18, end: 30, text: 'your ability', kind: 'object', meaning: '你的能力' },
    { id: 'modifier', start: 31, end: 40, text: 'to speak.', kind: 'modifier', meaning: '说话' }
  ],
  review: { reviewedBy: 'tester', reviewedAt: '2026-10-11T09:00:00.000Z' }
}

test('does not render role labels for an unreviewed, mismatched, or position-invalid analysis', () => {
  const { rerender } = render(<SentenceRoleAnalysis analysis={draft} expectedSentence={sentence}/>)
  expect(screen.getByRole('region', { name: '参考表达' })).toBeTruthy()
  expect(screen.queryByRole('list')).toBeNull()

  rerender(<SentenceRoleAnalysis analysis={reviewed} expectedSentence="Practice improves your ability"/>)
  expect(screen.getByRole('region', { name: '参考表达' })).toBeTruthy()
  expect(screen.queryByRole('list')).toBeNull()

  rerender(<SentenceRoleAnalysis analysis={{ ...reviewed, spans: [{ ...reviewed.spans[1], end: 18 }, ...reviewed.spans.slice(0, 1), ...reviewed.spans.slice(2)] }} expectedSentence={sentence}/>)
  expect(screen.getByRole('region', { name: '参考表达' })).toBeTruthy()
  expect(screen.queryByRole('list')).toBeNull()
})

test('renders reviewed spans and speaks the exact source span', async () => {
  const user = userEvent.setup()
  const onSpeak = vi.fn()
  render(<SentenceRoleAnalysis analysis={reviewed} expectedSentence={sentence} onSpeak={onSpeak}/>)

  expect(screen.getByRole('list')).toBeTruthy()
  expect(screen.getByText('主语')).toBeTruthy()
  expect(screen.getByText('谓语')).toBeTruthy()
  expect(screen.getByText('宾语')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /improves.*谓语/ }))
  expect(onSpeak).toHaveBeenCalledWith('improves')
})
