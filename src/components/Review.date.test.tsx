import { render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Review } from './Review'

afterEach(() => vi.useRealTimers())

test('Review labels a review event by its local yesterday', () => {
  vi.useFakeTimers()
  const now = new Date(2026, 8, 8, 0, 30)
  vi.setSystemTime(now)
  const yesterday = new Date(2026, 8, 7, 23, 59)

  render(<Review
    allWords={[]}
    progress={{}}
    history={[{ id: 'yesterday', wordId: 'missing', at: yesterday.toISOString(), source: 'due', exerciseType: 'typing', result: 'pass', attempt: 0 }]}
    dueWords={[]}
    readerInteractions={[]}
    onStart={() => undefined}
    onGoReader={() => undefined}
    onGoWords={() => undefined}
  />)

  expect(screen.getByText('昨天')).toBeTruthy()
})
