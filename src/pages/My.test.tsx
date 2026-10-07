import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { My } from './My'
import { words } from '../data/words'
import type { PlacementProfile } from '../learning/placement'

const placementProfile: PlacementProfile = {
  version: 1,
  completedAt: '2026-09-08T10:00:00.000Z',
  level: 'A2',
  goal: 'daily',
  primaryTrack: 'daily',
  dailyRatio: 100,
  examRatio: 0,
  overallScore: 50,
  skillScores: { meaning: 50, context: 50, recall: 50, spelling: 50 },
  recommendation: '先建立稳定的主动回忆节奏。',
  answeredQuestionIds: []
}

function renderMy() {
  return render(<My
    allWords={[words[0]]}
    progress={{}}
    reviewHistory={[]}
    learningHistory={[]}
    dailyCount={8}
    maxDaily={12}
    placementProfile={placementProfile}
    onCount={() => undefined}
    onReset={() => undefined}
    onStartToday={vi.fn()}
    onGoReader={vi.fn()}
    onRetakePlacement={vi.fn()}
    onAdjustGoals={vi.fn()}
  />)
}

test('My keeps the real learning-plan and reading actions semantic and forwards their callbacks', async () => {
  const user = userEvent.setup()
  const onStartToday = vi.fn()
  const onGoReader = vi.fn()
  const onRetakePlacement = vi.fn()
  const onAdjustGoals = vi.fn()
  render(<My
    allWords={[words[0]]}
    progress={{}}
    reviewHistory={[]}
    learningHistory={[]}
    dailyCount={8}
    maxDaily={12}
    placementProfile={placementProfile}
    onCount={() => undefined}
    onReset={() => undefined}
    onStartToday={onStartToday}
    onGoReader={onGoReader}
    onRetakePlacement={onRetakePlacement}
    onAdjustGoals={onAdjustGoals}
  />)

  await user.click(screen.getByRole('button', { name: '开始今日学习' }))
  await user.click(screen.getByRole('button', { name: '重新测评' }))
  const goalGroup = screen.getByRole('radiogroup', { name: '调整学习目标' })
  await user.click(within(goalGroup).getByRole('radio', { name: '考试' }))
  await user.click(within(goalGroup).getByRole('radio', { name: '两者' }))
  await user.click(within(goalGroup).getByRole('radio', { name: '日常' }))
  await user.click(screen.getByRole('button', { name: '去阅读中遇见更多词' }))

  expect(onStartToday).toHaveBeenCalledTimes(1)
  expect(onRetakePlacement).toHaveBeenCalledTimes(1)
  expect(onAdjustGoals).toHaveBeenNthCalledWith(1, 'exam')
  expect(onAdjustGoals).toHaveBeenNthCalledWith(2, 'both')
  expect(onAdjustGoals).toHaveBeenNthCalledWith(3, 'daily')
  expect(onGoReader).toHaveBeenCalledTimes(1)
  expect(within(goalGroup).getByRole('radio', { name: '日常' }).getAttribute('aria-checked')).toBe('true')
})

test('My renders observed skill evidence only and does not invent positive insight bars', () => {
  renderMy()
  const insights = screen.getByLabelText('近期练习信号')
  expect(within(insights).getAllByText('样本不足')).toHaveLength(4)
  expect(within(insights).queryByText('较稳定')).toBeNull()
  expect(insights.querySelectorAll('[style*="width"]').length).toBe(0)
})

test('My labels a partial first session as recorded practice without claiming completion', () => {
  render(<My
    allWords={[words[0]]}
    progress={{}}
    reviewHistory={[]}
    learningHistory={[{ date: '2026-09-08', coreExercises: 1, reviewEvents: 0, learnedWordIds: [], readerWordIds: [] }]}
    dailyCount={8}
    maxDaily={12}
    placementProfile={placementProfile}
    onCount={() => undefined}
    onReset={() => undefined}
    onStartToday={() => undefined}
    onGoReader={() => undefined}
  />)

  expect(screen.getByText('记录第一次练习')).toBeTruthy()
  expect(screen.queryByText('完成第一次学习 Session')).toBeNull()
})
