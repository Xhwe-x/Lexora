import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { My } from './My'

test('My recognizes a seven-day streak using local calendar dates', () => {
  const learningHistory = Array.from({ length: 7 }, (_, index) => ({
    date: `2026-08-${String(index + 24).padStart(2, '0')}`,
    coreExercises: 1,
    reviewEvents: 0,
    learnedWordIds: [],
    readerWordIds: []
  }))

  render(<My
    allWords={[]}
    progress={{}}
    reviewHistory={[]}
    learningHistory={learningHistory}
    dailyCount={8}
    maxDaily={8}
    onCount={() => undefined}
    onReset={() => undefined}
    onStartToday={() => undefined}
    onGoReader={() => undefined}
  />)

  expect(screen.getByText('连续学习 7 天')).toBeTruthy()
})

test('My records the 100th recall milestone on its local calendar date', () => {
  const reviewHistory = Array.from({ length: 100 }, (_, index) => ({
    id: `recall-${index + 1}`,
    wordId: 'ability',
    at: (index === 99
      ? new Date(2026, 8, 1, 0, 30, 0)
      : new Date(`2026-08-31T12:${String(index % 60).padStart(2, '0')}:00`)
    ).toISOString(),
    source: 'new' as const,
    exerciseType: 'typing' as const,
    result: 'pass' as const,
    attempt: 0
  }))

  render(<My
    allWords={[]}
    progress={{}}
    reviewHistory={reviewHistory}
    learningHistory={[]}
    dailyCount={8}
    maxDaily={8}
    onCount={() => undefined}
    onReset={() => undefined}
    onStartToday={() => undefined}
    onGoReader={() => undefined}
  />)

  expect(screen.getByText('完成 100 次主动回忆')).toBeTruthy()
  expect(screen.getByText('9月1日 达成')).toBeTruthy()
})
