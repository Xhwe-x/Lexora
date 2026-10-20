import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { SentenceAnswerCards } from './SentenceAnswerCards'
import type { SentenceAnalysis } from '../../features/sentences/analysis'

const sentence = 'Practice improves your ability.'

const reviewed: SentenceAnalysis = {
  sentence,
  reviewed: true,
  spans: [
    { id: 'subject', start: 0, end: 8, text: 'Practice', kind: 'subject', meaning: '谁' },
    { id: 'predicate', start: 9, end: 17, text: 'improves', kind: 'predicate', meaning: '做什么' },
    { id: 'object', start: 18, end: 30, text: 'your ability', kind: 'object', meaning: '什么' }
  ],
  review: { reviewedBy: 'teacher', reviewedAt: '2026-10-12T00:00:00.000Z' }
}

test('draft or mismatched analysis keeps sentence roles behind the review gate', () => {
  const draft: SentenceAnalysis = { ...reviewed, reviewed: false }
  const { rerender } = render(<SentenceAnswerCards sentence={sentence} chinese="练习提高能力。" analysis={draft}/>)

  expect(screen.getByText(sentence)).toBeTruthy()
  expect(document.querySelectorAll('[class*="role-"]')).toHaveLength(0)

  rerender(<SentenceAnswerCards sentence="A different sentence." analysis={reviewed}/>)
  expect(screen.queryByText('Practice')).toBeNull()
  expect(document.querySelectorAll('[class*="role-"]')).toHaveLength(0)
})

test('reviewed analysis renders exact reviewed spans and meanings', () => {
  render(<SentenceAnswerCards sentence={sentence} analysis={reviewed}/>)

  expect(screen.getByText('Practice')).toBeTruthy()
  expect(screen.getByText('improves')).toBeTruthy()
  expect(screen.getByText('your ability')).toBeTruthy()
  expect(screen.getByText('谁')).toBeTruthy()
  expect(screen.getByText('做什么')).toBeTruthy()
  expect(screen.getByText('什么')).toBeTruthy()
  expect(document.querySelectorAll('.sentenceAnswerCard')).toHaveLength(3)
})
