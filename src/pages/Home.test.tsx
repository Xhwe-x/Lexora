import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { Home } from './Home'
import type { PlacementProfile } from '../learning/placement'
import type { LearningDayRecord } from '../learning/learningHistory'
import type { Word } from '../features/words/types'

const placementProfile: PlacementProfile = {
  version: 1,
  completedAt: '2026-08-30T00:00:00.000Z',
  level: 'A2',
  goal: 'both',
  primaryTrack: 'daily',
  dailyRatio: 60,
  examRatio: 40,
  overallScore: 60,
  skillScores: { meaning: 50, context: 50, recall: 50, spelling: 50 },
  recommendation: 'A2',
  answeredQuestionIds: []
}

function typingWord(index: number, level: Word['level'] = 'A1'): Word {
  return { id: `typing-${index}`, en: `word${index}`, zh: `词${index}`, example: `Use word${index}.`, exampleZh: `使用词${index}。`, level, category: '学习' }
}

const sixTypingWords = Array.from({ length: 6 }, (_, index) => typingWord(index + 1))
const groupedTypingWords = [...Array.from({ length: 10 }, (_, index) => typingWord(index + 1)), typingWord(11, 'B1')]

test('Home exposes the active daily session as the primary resume CTA', async () => {
  const user = userEvent.setup()
  const onResume = vi.fn()
  render(<Home dueCount={2} newWords={[]} progress={{}} completedToday={false} placementProfile={placementProfile} activeSession={{ version: 1, id: 'daily', date: '2026-08-30', mode: 'daily', queue: [], coreTotal: 18, completedCore: 6, step: 6, results: {}, startedAt: '2026-08-30T10:00:00.000Z', updatedAt: '2026-08-30T10:10:00.000Z' }} onResume={onResume} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined}/> )
  const button = screen.getByRole('button', { name: '继续练习' })
  await user.click(button)
  expect(onResume).toHaveBeenCalledTimes(1)
})

test('Home shows the due count in both daily and review entry labels', () => {
  render(<Home dueCount={3} newWords={[]} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onGoReview={() => undefined} />)
  expect(screen.getByRole('button', { name: /3 个待复习/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: '复习巩固（3）' })).toBeTruthy()
})

test('Home starts direct word typing without placement and forwards level and count', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  const onStart = vi.fn()
  render(<Home dueCount={2} newWords={[]} allWords={[typingWord(1, 'A2')]} progress={{}} completedToday={false} onStart={onStart} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('button', { name: '练习难度' }))
  await user.click(screen.getByRole('option', { name: 'A2' }))
  await user.click(screen.getByRole('button', { name: '减少练习数量' }))
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(onStartTyping).toHaveBeenCalledWith('words', 'A2', 5, 0)
  expect(onStart).not.toHaveBeenCalled()
})

test('Home forwards the second group and exposes the final partial group', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  render(<Home dueCount={0} newWords={[]} allWords={sixTypingWords} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('button', { name: '减少练习数量' }))
  await user.click(screen.getByRole('button', { name: '下一组' }))

  expect(screen.getByText('第 2 / 2 组')).toBeTruthy()
  expect(screen.getByText('本组 1 个')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(onStartTyping).toHaveBeenCalledWith('words', 'all', 5, 1)
})

test('Home resets the group when count or level changes and reports a small B1 group accurately', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  render(<Home dueCount={0} newWords={[]} allWords={groupedTypingWords} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('button', { name: '减少练习数量' }))
  await user.click(screen.getByRole('button', { name: '下一组' }))
  await user.click(screen.getByRole('button', { name: '增加练习数量' }))
  expect(screen.getByText('第 1 / 2 组')).toBeTruthy()
  expect(screen.getByText('本组 10 个')).toBeTruthy()

  await user.click(screen.getByRole('button', { name: '下一组' }))
  await user.click(screen.getByRole('button', { name: '练习难度' }))
  await user.click(screen.getByRole('option', { name: 'B1' }))

  expect(screen.getByText('第 1 / 1 组')).toBeTruthy()
  expect(screen.getByText('本组 1 个')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(onStartTyping).toHaveBeenCalledWith('words', 'B1', 10, 0)
})

test('Home hides word-only controls for sentence typing and forwards the sentence mode', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  render(<Home dueCount={0} newWords={[]} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('radio', { name: '句子' }))
  expect(screen.queryByRole('button', { name: '练习难度' })).toBeNull()
  expect(screen.queryByRole('group', { name: '练习数量' })).toBeNull()
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(onStartTyping).toHaveBeenCalledWith('sentences', 'all', 6, 0)
})

test('Home resumes an active snapshot instead of replacing it with a new typing launch', async () => {
  const user = userEvent.setup()
  const onResume = vi.fn()
  const onStartTyping = vi.fn()
  render(<Home dueCount={0} newWords={[]} progress={{}} completedToday={false} activeSession={{ version: 1, id: 'typing-session', date: '2026-09-08', mode: 'review', queue: [], coreTotal: 2, completedCore: 1, step: 1, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z' }} onResume={onResume} onStartTyping={onStartTyping} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined}/>)

  await user.click(screen.getByRole('button', { name: '继续练习' }))

  expect(onResume).toHaveBeenCalledTimes(1)
  expect(onStartTyping).not.toHaveBeenCalled()
})

test('Home renders the current practice heading without legacy date copy', () => {
  render(<Home now={new Date(2026, 8, 7, 9, 30)} dueCount={0} newWords={[]} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} />)

  expect(screen.getByRole('heading', { level: 1, name: '练习' })).toBeTruthy()
  expect(screen.queryByText(/2026/)).toBeNull()
})

test('Home module controls route to the existing learning pages', async () => {
  const user = userEvent.setup()
  const onGoWords = vi.fn()
  const onGoReader = vi.fn()
  const onGoReview = vi.fn()
  const onGoMy = vi.fn()
  render(<Home dueCount={0} newWords={[]} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onGoWords={onGoWords} onGoReader={onGoReader} onGoReview={onGoReview} onGoMy={onGoMy} />)

  await user.click(screen.getByRole('button', { name: '单词学习' }))
  await user.click(screen.getByRole('button', { name: '阅读练习' }))
  await user.click(screen.getByRole('button', { name: '复习巩固' }))
  await user.click(screen.getByRole('button', { name: '学习统计' }))

  expect(onGoWords).toHaveBeenCalledTimes(1)
  expect(onGoReader).toHaveBeenCalledTimes(1)
  expect(onGoReview).toHaveBeenCalledTimes(1)
  expect(onGoMy).toHaveBeenCalledTimes(1)
})

test('Home starts a first session when there is no placement profile', async () => {
  const user = userEvent.setup()
  const onStart = vi.fn()
  render(<Home dueCount={0} newWords={[]} progress={{}} completedToday={false} onStart={onStart} onReview={() => undefined} onSettings={() => undefined} />)

  await user.click(screen.getByRole('button', { name: /开始第一次学习/ }))
  expect(onStart).toHaveBeenCalledTimes(1)
})

test('Home offers free review after today is complete', async () => {
  const user = userEvent.setup()
  const onReview = vi.fn()
  render(<Home dueCount={0} newWords={[]} progress={{}} completedToday placementProfile={placementProfile} onStart={() => undefined} onReview={onReview} onSettings={() => undefined} />)

  const button = screen.getByRole('button', { name: /自由复习/ })
  await user.click(button)
  expect(onReview).toHaveBeenCalledTimes(1)
})

test('Home disables an empty word pool and recovers to all levels', async () => {
  const user = userEvent.setup()
  const onStartTyping = vi.fn()
  render(<Home dueCount={0} newWords={[]} allWords={[typingWord(1, 'A1')]} progress={{}} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartTyping={onStartTyping}/>)

  await user.click(screen.getByRole('button', { name: '练习难度' }))
  await user.click(screen.getByRole('option', { name: 'B1' }))
  const start = screen.getByRole('button', { name: '加入学习列表' }) as HTMLButtonElement
  expect(start.disabled).toBe(true)
  expect(document.querySelector('.typingHomeRecovery')?.textContent).toContain('这个难度暂时没有可练单词。')
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(onStartTyping).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: '查看全部难度' }))
  expect((screen.getByRole('button', { name: '加入学习列表' }) as HTMLButtonElement).disabled).toBe(false)
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(onStartTyping).toHaveBeenCalledWith('words', 'all', 10, 0)
})

test('Home sends the selected word-only group to the manual practice entry', async () => {
  const user = userEvent.setup()
  const onStartManualPractice = vi.fn()
  const group = [typingWord(1), typingWord(2)]
  const existingProgress = { status: 'learning' as const, correct: 4, wrong: 1, correctStreak: 2, nextReviewAt: '2099-01-01T00:00:00.000Z', lastReviewedAt: '2026-10-01T00:00:00.000Z' }
  render(<Home dueCount={0} newWords={[]} allWords={group} progress={{ [group[0].id]: existingProgress }} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartManualPractice={onStartManualPractice}/>)

  await user.click(screen.getByRole('button', { name: '词库补练' }))

  expect(onStartManualPractice).toHaveBeenCalledTimes(1)
  expect(onStartManualPractice).toHaveBeenCalledWith(group.map(word => word.id))
})

test('Home keeps the manual entry available while an active session is present for App to resume', async () => {
  const user = userEvent.setup()
  const onStartManualPractice = vi.fn()
  const activeSession = { version: 1 as const, id: 'active-review', date: '2026-10-20', mode: 'review' as const, queue: [], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-10-20T10:00:00.000Z', updatedAt: '2026-10-20T10:01:00.000Z' }
  const group = [typingWord(1)]
  render(<Home dueCount={0} newWords={[]} allWords={group} progress={{}} completedToday={false} activeSession={activeSession} onResume={() => undefined} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} onStartManualPractice={onStartManualPractice}/> )

  await user.click(screen.getByRole('button', { name: '词库补练' }))

  expect(onStartManualPractice).toHaveBeenCalledWith([group[0].id])
  expect(screen.getByRole('button', { name: '继续练习' })).toBeTruthy()
})

test('Home marks only days with learning evidence as active in the current week', () => {
  const learningHistory: LearningDayRecord[] = [
    { date: '2026-09-07', coreExercises: 1, reviewEvents: 0, learnedWordIds: [], readerWordIds: [] },
    { date: '2026-09-08', coreExercises: 0, reviewEvents: 0, learnedWordIds: [], readerWordIds: [] },
    { date: '2026-09-09', coreExercises: 0, reviewEvents: 0, learnedWordIds: ['word-1'], readerWordIds: [] }
  ]
  render(<Home now={new Date(2026, 8, 9, 9, 30)} dueCount={0} newWords={[]} progress={{}} learningHistory={learningHistory} completedToday={false} onStart={() => undefined} onReview={() => undefined} onSettings={() => undefined} />)

  const monday = screen.getByText('7', { selector: 'b' }).parentElement
  const tuesday = screen.getByText('8', { selector: 'b' }).parentElement
  const wednesday = screen.getByText('9', { selector: 'b' }).parentElement
  expect(monday?.className).toContain('is-active')
  expect(tuesday?.className).not.toContain('is-active')
  expect(wednesday?.className).toContain('is-active')
  expect(wednesday?.className).toContain('is-today')
})
