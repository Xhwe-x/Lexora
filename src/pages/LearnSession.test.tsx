import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { LearnSession } from './LearnSession'
import type { Word } from '../features/words/types'
import type { ActiveSessionSnapshot } from '../learning/activeSession'
import { playTypingSound } from '../components/typing/typingSounds'

vi.mock('../components/typing/typingSounds', () => ({
  playTypingSound: vi.fn(),
  prepareTypingSounds: vi.fn(),
  setTypingSoundEnabled: vi.fn(),
  setTypingSoundVolume: vi.fn()
}))

const playTypingSoundMock = vi.mocked(playTypingSound)

const word: Word = {
  id: 'ability', en: 'ability', zh: '能力', example: 'Practice improves your ability.', exampleZh: '练习提高你的能力。', level: 'A2', category: '学习'
}

const item = {
  id: 'practice:ability:choice:0:0', wordId: 'ability', exerciseType: 'choice' as const, source: 'practice' as const,
  reviewReason: 'manual' as const, skill: 'meaning' as const, attempt: 0, earliestStep: 0, core: true
}

const typingItem = {
  id: 'practice:ability:typing:0:0', wordId: 'ability', exerciseType: 'typing' as const, source: 'practice' as const,
  reviewReason: 'manual' as const, skill: 'recall' as const, attempt: 0, earliestStep: 0, core: true
}

function snapshot(): ActiveSessionSnapshot {
  return {
    version: 1, id: 'review-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [item], coreTotal: 1, completedCore: 0, step: 0, results: {},
    pendingFeedback: { itemId: item.id, result: 'wrong', submittedAnswer: 'advice' },
    startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }
}

test('restored pending feedback disables a second grading attempt until continue', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  vi.mocked(playTypingSound).mockClear()
  const onSnapshotChange = vi.fn()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={snapshot()}
    onExit={vi.fn()}
    onRate={onRate}
    onSnapshotChange={onSnapshotChange}
  />)

  expect(screen.getByRole('status')).not.toBeNull()
  expect(screen.getByText('与参考表达不同')).not.toBeNull()
  const options = screen.getByRole('group', { name: '英文选项' })
  for (const option of options.querySelectorAll('button')) expect((option as HTMLButtonElement).disabled).toBe(true)

  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  expect(onRate.mock.calls.length).toBe(0)
  expect(playTypingSound).not.toHaveBeenCalled()
  expect(onSnapshotChange.mock.calls.length).toBeGreaterThan(0)
})

test('real word typing forwards key sounds through LearnSession', async () => {
  localStorage.clear()
  vi.mocked(playTypingSound).mockClear()
  const user = userEvent.setup()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={{
      version: 1, id: 'typing-sound-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
      queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {},
      startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
    }}
    onExit={vi.fn()}
    onRate={vi.fn()}
  />)

  await user.type(screen.getByRole('textbox', { name: '输入英文单词' }), 'a')

  expect(playTypingSound).toHaveBeenCalledWith('key', expect.any(Number))
})

test('feedback mute and volume changes do not replay an already displayed result', async () => {
  localStorage.clear()
  vi.mocked(playTypingSound).mockClear()
  const user = userEvent.setup()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={{
      version: 1, id: 'feedback-sound-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
      queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {},
      startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
    }}
    onExit={vi.fn()}
    onRate={vi.fn()}
  />)

  await user.type(screen.getByRole('textbox', { name: '输入英文单词' }), 'ability')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status')).toBeTruthy()
  const feedbackSounds = () => playTypingSoundMock.mock.calls.filter(([sound]) => sound === 'success' || sound === 'error')
  expect(playTypingSoundMock.mock.calls.filter(([sound]) => sound === 'key')).not.toHaveLength(0)
  expect(feedbackSounds()).toHaveLength(1)

  await user.click(screen.getByRole('button', { name: '关闭按键音效' }))
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  fireEvent.change(screen.getByRole('slider', { name: '音量' }), { target: { value: '0.7' } })

  expect(feedbackSounds()).toHaveLength(1)
})

test('feedback graded while muted does not play later when sound is enabled', async () => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: false, soundVolume: .32, sentenceInputMode: 'full' }))
  vi.mocked(playTypingSound).mockClear()
  const user = userEvent.setup()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={{
      version: 1, id: 'muted-feedback-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
      queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {},
      startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
    }}
    onExit={vi.fn()}
    onRate={vi.fn()}
  />)

  await user.type(screen.getByRole('textbox', { name: '输入英文单词' }), 'ability')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status')).toBeTruthy()
  expect(playTypingSound).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: '开启按键音效' }))
  expect(playTypingSound).not.toHaveBeenCalled()
})

test('reader review grades a context task with reader reason and skill evidence', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[word]}
    newWords={[]}
    reviewReason="reader"
    reviewContextByWordId={{ ability: { sentence: 'Practice improves your ability.', answer: 'ability', type: 'context-choice' } }}
    onExit={vi.fn()}
    onRate={onRate}
  />)

  await user.click(screen.getByRole('button', { name: /ability/ }))
  await user.click(screen.getByRole('button', { name: /确认答案/ }))

  expect(onRate).toHaveBeenCalledWith(word, true, expect.objectContaining({
    source: 'practice',
    reviewReason: 'reader',
    exerciseType: 'context-choice',
    skill: 'context'
  }))
})

test('typing failure is graded once, retries once, and keeps retry work out of core progress', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  const onSnapshotChange = vi.fn()
  render(<LearnSession
    mode="review"
    allWords={[word]}
    dueWords={[]}
    newWords={[]}
    initialSnapshot={{
      version: 1, id: 'typing-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
      queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {},
      startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
    }}
    onExit={vi.fn()}
    onRate={onRate}
    onSnapshotChange={onSnapshotChange}
  />)

  await user.type(screen.getByRole('textbox', { name: '输入英文单词' }), 'abilty')
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(1)
  expect(onRate).toHaveBeenCalledWith(word, false, typingItem)
  expect(screen.getByText('与参考表达不同')).toBeTruthy()

  const gradedSnapshot = onSnapshotChange.mock.calls.map(([value]) => value).find(value => value?.pendingFeedback?.itemId === typingItem.id)
  expect(gradedSnapshot?.pendingFeedback?.submittedAnswer).toBe('abilty')
  expect(gradedSnapshot?.coreTotal).toBe(1)
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  expect(screen.getByRole('heading', { name: '下一步正在准备。' })).toBeTruthy()
  expect(screen.getByLabelText('本轮复习已完成 1 / 1')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))

  await user.type(screen.getByRole('textbox', { name: '输入英文单词' }), 'ability')
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(2)
  expect(onRate.mock.calls[1]?.[1]).toBe(true)
  expect(onRate.mock.calls[1]?.[2]).toEqual(expect.objectContaining({ source: 'retry', attempt: 1, core: false }))
  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))

  expect(screen.getByText('本轮复习完成了')).toBeTruthy()
  const summary = screen.getByLabelText('本轮学习总结')
  expect(within(summary).getByText('首次答对').parentElement?.querySelector('strong')?.textContent).toBe('0')
  expect(within(summary).getByText('曾答错').parentElement?.querySelector('strong')?.textContent).toBe('1')
  expect(within(summary).getByText('已重试').parentElement?.querySelector('strong')?.textContent).toBe('1')
})

test('LearnSession exit confirmation cancels without exiting and confirms once with focus restoration', async () => {
  const user = userEvent.setup()
  const onExit = vi.fn()
  const exitSnapshot = { ...snapshot(), step: 1, pendingFeedback: undefined }
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={exitSnapshot} onExit={onExit} onRate={vi.fn()}/>)

  const exitButton = screen.getByRole('button', { name: '退出学习' })
  await user.click(exitButton)
  expect(screen.getByRole('dialog', { name: '确认退出学习' })).not.toBeNull()
  await user.click(screen.getByRole('button', { name: '继续学习' }))
  expect(screen.queryByRole('dialog', { name: '确认退出学习' })).toBeNull()
  expect(onExit).not.toHaveBeenCalled()
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(document.activeElement).toBe(exitButton)

  await user.click(exitButton)
  await user.click(within(screen.getByRole('dialog', { name: '确认退出学习' })).getByRole('button', { name: '退出学习' }))
  expect(onExit).toHaveBeenCalledTimes(1)
})
