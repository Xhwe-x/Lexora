import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { sentenceLessons } from '../features/sentences/data'
import { Home } from './Home'

function renderHome(onStartTyping: ReturnType<typeof vi.fn>, onStartSentences: ReturnType<typeof vi.fn>) {
  return render(<Home
    dueCount={0}
    newWords={[]}
    allWords={[]}
    progress={{}}
    completedToday={false}
    onStart={() => undefined}
    onReview={() => undefined}
    onSettings={() => undefined}
    onStartTyping={onStartTyping}
    onStartSentences={onStartSentences}
  />)
}

test('sentence practice uses the six shipped lessons and supports 2/4/6 grouped batches', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  const onStartSentences = vi.fn()
  renderHome(onStartTyping, onStartSentences)

  await user.click(screen.getByRole('radio', { name: '句子' }))
  expect(screen.getByText(`内置 ${sentenceLessons.length} 句 · 未分级`)).toBeTruthy()
  expect(screen.queryByRole('button', { name: '练习难度' })).toBeNull()
  expect(screen.getByRole('group', { name: '句子练习数量' }).textContent).toContain('6')
  expect(screen.getByText('第 1 / 1 组')).toBeTruthy()
  expect(screen.getByText('本组 6 句')).toBeTruthy()

  const stepper = screen.getByRole('group', { name: '句子练习数量' })
  await user.click(stepper.querySelector('button[aria-label="减少练习数量"]')!)
  await user.click(stepper.querySelector('button[aria-label="减少练习数量"]')!)
  expect(stepper.textContent).toContain('2')
  expect(screen.getByText('第 1 / 3 组')).toBeTruthy()
  expect(screen.getByText('本组 2 句')).toBeTruthy()

  await user.click(screen.getByRole('button', { name: '下一组' }))
  expect(screen.getByText('第 2 / 3 组')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(onStartTyping).toHaveBeenCalledWith('sentences', 'all', 2, 1)
  await user.click(screen.getByRole('button', { name: '直接练习这一组句子' }))
  expect(onStartSentences).toHaveBeenCalledWith(2, 1)
})
