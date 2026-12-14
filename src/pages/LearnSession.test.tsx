import { openRecentAttempts } from '../phase1TestUtils'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { LearnSession } from './LearnSession'
import type { Word } from '../features/words/types'
import type { ActiveSessionSnapshot } from '../learning/activeSession'
import type { ReviewEvent } from '../learning/reviewHistory'
import { playTypingSound } from '../components/typing/typingSounds'

vi.mock('../lib/speech', () => ({
  cancelSpeechRequest: vi.fn(),
  speakWithRequest: vi.fn(() => ({ token: 77, started: true })),
  setSpeechRate: vi.fn()
}))
import { speakWithRequest } from '../lib/speech'

const soundMocks = vi.hoisted(() => {
  const state = { master: true, feedback: true }
  const playTypingSound = vi.fn((sound: 'key' | 'backspace' | 'space' | 'return' | 'success' | 'error') => {
    if (!state.master || ((sound === 'success' || sound === 'error') && !state.feedback)) return
  })
  return {
    state,
    playTypingSound,
    prepareTypingSounds: vi.fn(),
    setTypingSoundEnabled: vi.fn((next: boolean) => { state.master = next }),
    setTypingSoundVolume: vi.fn(),
    setTypingFeedbackSoundEnabled: vi.fn((next: boolean) => { state.feedback = next }),
    getTypingAudioState: vi.fn(() => ({ supported: false, initialized: false, state: 'unsupported' as const, activeVoices: 0 }))
  }
})
vi.mock('../components/typing/typingSounds', () => soundMocks)

beforeEach(() => { localStorage.clear() })

const playTypingSoundMock = vi.mocked(playTypingSound)
const speakWithRequestMock = vi.mocked(speakWithRequest)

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

async function skipManualFollowup(user: ReturnType<typeof userEvent.setup>) {
  const comparisonContinue = screen.queryByRole('button', { name: /继续.*Enter/ })
  if (comparisonContinue) await user.click(comparisonContinue)
  const skip = screen.queryByRole('button', { name: '跳过到品读' })
  if (skip) await user.click(skip)
  const nextOrSummary = await waitFor(() => screen.queryByRole('button', { name: /下一题.*Enter/ }) ?? screen.queryByText('本轮复习完成了'))
  if (nextOrSummary instanceof HTMLButtonElement) await user.click(nextOrSummary)
}

async function revealManualAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '更多操作' }))
  const dialog = await screen.findByRole('dialog', { name: '更多操作' })
  await user.click(within(dialog).getByRole('button', { name: '显示答案' }))
  const input = await screen.findByRole('textbox', { name: /^输入英文单词/ })
  await waitFor(() => expect(document.activeElement).toBe(input))
  await user.keyboard('{Enter}')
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
  expect(onSnapshotChange.mock.calls.some(([value]) => value?.pendingFeedback?.submittedAnswer === 'advice')).toBe(true)
  expect(screen.getByRole('status').textContent).toContain('advice')

  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  expect(onRate.mock.calls.length).toBe(0)
  expect(playTypingSound).not.toHaveBeenCalled()
  expect(onSnapshotChange.mock.calls.length).toBeGreaterThan(0)
})

test('real word typing forwards key sounds through LearnSession', async () => {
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

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'a')

  expect(playTypingSound).toHaveBeenCalledWith('key', expect.any(Number), 'soft')
})

test('feedback mute and volume changes do not replay an already displayed result', async () => {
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

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status')).toBeTruthy()
  const feedbackSounds = () => playTypingSoundMock.mock.calls.filter(([sound]) => sound === 'success' || sound === 'error')
  expect(playTypingSoundMock.mock.calls.filter(([sound]) => sound === 'key')).not.toHaveLength(0)
  expect(feedbackSounds()).toHaveLength(1)

  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('checkbox', { name: '音效总开关' }))
  fireEvent.change(screen.getByRole('complementary', { name: '练习偏好' }).querySelector('input[type="range"]')!, { target: { value: '0.7' } })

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

  expect(soundMocks.setTypingSoundEnabled).toHaveBeenCalledWith(false)
  expect(soundMocks.state.master).toBe(false)
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status')).toBeTruthy()
  expect(soundMocks.state.master).toBe(false)
  const callsWhileMuted = playTypingSoundMock.mock.calls.length

  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('checkbox', { name: '音效总开关' }))
  expect(playTypingSoundMock.mock.calls.length).toBe(callsWhileMuted)
})

test('manual blank submission shows an inline error without grading or feedback sound', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  vi.mocked(playTypingSound).mockClear()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'blank-manual-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={onRate}/>)

  await user.keyboard('{Enter}')

  expect(screen.getByRole('status').textContent).toContain('请先完成当前句')
  expect(onRate).not.toHaveBeenCalled()
  expect(playTypingSound).not.toHaveBeenCalledWith('success', expect.any(Number), expect.any(String))
  expect(playTypingSound).not.toHaveBeenCalledWith('error', expect.any(Number), expect.any(String))
})

test('manual exercise shows the latest eight manual history records in the recent drawer', async () => {
  const historyWords = Array.from({ length: 9 }, (_, index) => ({ ...word, id: `history-word-${index}`, en: `history-${index}`, zh: `历史${index}` }))
  const reviewHistory: ReviewEvent[] = Array.from({ length: 9 }, (_, index) => ({
    id: `manual-history-${index}`, wordId: historyWords[index].id, at: `2026-09-0${index + 1}T10:00:00.000Z`, source: 'practice', reviewReason: 'manual',
    exerciseType: 'typing', skill: 'recall', result: index === 6 ? 'pass' : index === 7 ? 'fail' : index % 2 ? 'pass' : 'fail', attempt: index,
    ...(index === 7 ? { assists: [], independent: false, revealed: false } : index === 6 ? { assists: [], independent: true, revealed: false } : {})
  }))
  render(<LearnSession mode="review" allWords={[word, ...historyWords]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'manual-log-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual', queue: [typingItem], coreTotal: 1,
    completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} reviewReason="manual" reviewHistory={reviewHistory} onExit={vi.fn()} onRate={vi.fn()}/>)

  const user = userEvent.setup()
  await openRecentAttempts(user)
  const drawer = screen.getByRole('dialog', { name: '最近手动作答' })
  const log = drawer.querySelector('dl')!
  expect([...log.querySelectorAll('dt')].map(node => node.textContent)).toEqual(['history-8', 'history-7', 'history-6', 'history-5', 'history-4', 'history-3', 'history-2', 'history-1'])
  expect(log.textContent).toContain('未使用辅助')
  expect(log.textContent).toContain('独立')
  expect(document.querySelector('.immersivePractice .manualAttemptLog')).toBeNull()
})

test('malformed persisted manual assistance is rendered safely in the recent drawer without claiming independence', async () => {
  const malformedHistory = [
    { id: 'malformed-array', wordId: 'ability', at: '2026-09-08T10:00:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'pass', attempt: 0, assists: 'broken', independent: false, revealed: false },
    { id: 'malformed-kind', wordId: 'ability', at: '2026-09-08T10:01:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'fail', attempt: 0, assists: ['not-a-real-kind'], independent: false, revealed: false },
    { id: 'malformed-independent', wordId: 'ability', at: '2026-09-08T10:02:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'pass', attempt: 0, assists: [], independent: 'yes', revealed: false },
    { id: 'malformed-revealed', wordId: 'ability', at: '2026-09-08T10:03:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'fail', attempt: 0, assists: [], independent: false, revealed: 'yes' },
    { id: 'malformed-result', wordId: 'ability', at: '2026-09-08T10:04:00.000Z', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', skill: 'recall', result: 'fail', attempt: 0, assists: [], independent: true, revealed: false }
  ] as unknown as ReviewEvent[]
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'malformed-history-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual', queue: [typingItem], coreTotal: 1,
    completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} reviewReason="manual" reviewHistory={malformedHistory} onExit={vi.fn()} onRate={vi.fn()}/> )

  const user = userEvent.setup()
  await openRecentAttempts(user)
  const drawer = screen.getByRole('dialog', { name: '最近手动作答' })
  const log = drawer.querySelector('dl')!
  expect(log.querySelectorAll('div')).toHaveLength(5)
  for (const row of log.querySelectorAll('dd')) expect(row.textContent).toContain('辅助详情不可用')
  expect(log.textContent).toContain('辅助详情不可用')
  expect(log.textContent).not.toContain('undefined')
  expect(log.textContent).not.toContain('独立')
  expect(log.textContent).not.toContain('未使用辅助')
  expect(document.querySelector('.immersivePractice .manualAttemptLog')).toBeNull()
})

test('completed manual summary keeps the history details disclosure', () => {
  const reviewHistory: ReviewEvent[] = [{
    id: 'summary-history', wordId: 'ability', at: '2026-09-08T10:00:00.000Z', source: 'practice', reviewReason: 'manual',
    exerciseType: 'typing', skill: 'recall', result: 'pass', attempt: 0, assists: [], independent: true, revealed: false
  }]
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} reviewReason="manual" reviewHistory={reviewHistory} initialSnapshot={{
    version: 1, id: 'manual-summary-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual', queue: [], coreTotal: 1,
    completedCore: 1, step: 1, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={vi.fn()}/> )

  const log = document.querySelector('.manualAttemptLog')!
  expect(log).toBeTruthy()
  expect(log.querySelectorAll('dl > div')).toHaveLength(1)
  expect(log.textContent).toContain('独立')
})

test('manual auto pronunciation never speaks before answer feedback and only speaks after a correct result', async () => {
  speakWithRequestMock.mockClear()
  const user = userEvent.setup()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'auto-pronounce-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={vi.fn()}/>)

  await new Promise(resolve => setTimeout(resolve, 200))
  expect(speakWithRequestMock).not.toHaveBeenCalled()
  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(speakWithRequestMock).toHaveBeenCalledWith('ability', 'en-US', expect.objectContaining({ onEnd: expect.any(Function), onError: expect.any(Function) })))
  await user.click(await waitFor(() => screen.getByRole('button', { name: /继续.*Enter/ })))
  await user.click(await waitFor(() => screen.getByRole('button', { name: '跳过到品读' })))
  await new Promise(resolve => setTimeout(resolve, 200))
  expect(speakWithRequestMock).toHaveBeenCalledWith('ability', 'en-US', expect.objectContaining({ onEnd: expect.any(Function), onError: expect.any(Function) }))
})

test('restored current assistance is included in manual evidence and remains non-independent', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'restored-assistance-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, currentAssistance: { itemId: typingItem.id, assists: ['first-letter', 'part-of-speech'] },
    startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={onRate}/>)

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')

  expect(onRate).toHaveBeenCalledWith(word, true, typingItem, { assists: ['first-letter', 'live-color', 'part-of-speech'], independent: false, revealed: false })
  expect(screen.getByText('辅助答对')).toBeTruthy()
})

test('manual hint display state resets for the next item and same-word retry', async () => {
  const user = userEvent.setup()
  const onRate = vi.fn()
  const hintWord = { ...word, meanings: [{ text: '能力', partOfSpeech: '名词' }], collocations: ['improve your ability'] }
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false }))
  render(<LearnSession mode="review" allWords={[hintWord]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'hint-reset-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={onRate}/> )

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)
  expect(onRate).toHaveBeenCalledWith(hintWord, false, typingItem, { assists: ['live-color', 'answer'], independent: false, revealed: true })
  await skipManualFollowup(user)

  for (let index = 0; index < 3 && !screen.queryByRole('textbox', { name: /^输入英文单词/ }); index += 1) {
    await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  }
  const retryInput = await waitFor(() => screen.getByRole('textbox', { name: /^输入英文单词/ }))
  await user.type(retryInput, 'ability')
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(2)
  expect(onRate.mock.calls[1]?.[3]).toEqual({ assists: ['live-color'], independent: false, revealed: false })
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

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'abilty')
  await user.keyboard('{Enter}')
  await revealManualAndSubmit(user)
  expect(onRate).toHaveBeenCalledTimes(1)
  expect(onRate).toHaveBeenCalledWith(word, false, typingItem, { assists: ['live-color', 'answer'], independent: false, revealed: true })
  expect(screen.getByRole('status')).toBeTruthy()
  expect(screen.getByText('你的答案')).toBeTruthy()

  const gradedSnapshot = onSnapshotChange.mock.calls.map(([value]) => value).find(value => value?.pendingFeedback?.itemId === typingItem.id)
  expect(gradedSnapshot?.pendingFeedback?.submittedAnswer).toBe('abil')
  expect(gradedSnapshot?.coreTotal).toBe(1)
  expect(screen.queryByRole('textbox', { name: /^输入英文单词/ })).toBeNull()
  expect(screen.getByRole('heading', { name: '能力' })).toBeTruthy()
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(1)
  await skipManualFollowup(user)
  expect(onSnapshotChange.mock.calls.some(([value]) => value?.pendingFeedback?.submittedAnswer === 'abil')).toBe(true)
  expect(onSnapshotChange.mock.calls.some(([value]) => value?.step === 1 && !value?.pendingFeedback && !value?.currentAssistance)).toBe(true)
  expect(screen.queryByText('下一步正在准备。')).toBeNull()
  expect(screen.getByText('错词重试')).toBeTruthy()
  await waitFor(() => expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy())

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(2)
  expect(onRate.mock.calls[1]?.[1]).toBe(true)
  expect(onRate.mock.calls[1]?.[2]).toEqual(expect.objectContaining({ source: 'retry', attempt: 1, core: false }))
  await skipManualFollowup(user)

  expect(screen.getByText('本组练习完成了')).toBeTruthy()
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
  await user.click(within(screen.getByRole('dialog', { name: '确认退出学习' })).getByRole('button', { name: '保留进度退出' }))
  expect(onExit).toHaveBeenCalledTimes(1)
})

test('graded word followup restores focus to the current action when preferences close', async () => {
  const user = userEvent.setup()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{
    version: 1, id: 'graded-focus-session', date: '2026-09-08', mode: 'review', reviewReason: 'manual',
    queue: [typingItem], coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-09-08T10:00:00.000Z', updatedAt: '2026-09-08T10:01:00.000Z'
  }} onExit={vi.fn()} onRate={vi.fn()}/>)

  await user.type(screen.getByRole('textbox', { name: /^输入英文单词/ }), 'ability')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(screen.getByRole('status')).toBeTruthy())
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await new Promise(resolve => setTimeout(resolve, 0))

  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  const input = await waitFor(() => screen.getByRole('textbox', { name: /^输入(搭配|例句)拼写/ }))
  expect(document.activeElement).toBe(input)
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await user.click(screen.getByRole('button', { name: '练习偏好' }))
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(document.activeElement).toBe(input)
})

test.each(['free', 'follow'] as const)('manual %s input automatically pronounces exactly once across completion and review', async answerMode => {
  const user = userEvent.setup()
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false, answerMode }))
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ autoPronounce: true }))
  speakWithRequestMock.mockClear()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{ ...snapshot(), queue: [typingItem], pendingFeedback: undefined }} onExit={vi.fn()} onRate={vi.fn()} />)
  const input = screen.getByRole('textbox', { name: /^输入英文单词/ })
  await user.type(input, word.en)
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: /^继续.*Enter/ }))
  const skip = screen.queryByRole('button', { name: '跳过到品读' })
  if (skip) await user.click(skip)
  expect(screen.getByRole('region', { name: '品读' })).toBeTruthy()
  await new Promise(resolve => setTimeout(resolve, 240))
  expect(speakWithRequestMock.mock.calls.filter(([text]) => text === word.en)).toHaveLength(1)
})

test.each(['follow', 'free'] as const)('a simulated write failure in %s never grades until a retry successfully saves', async answerMode => {
  const user = userEvent.setup()
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false, answerMode }))
  let writable = false
  const save = vi.fn((next: ActiveSessionSnapshot | null) => !next?.pendingFeedback || writable)
  const onRate = vi.fn()
  render(<LearnSession mode="review" allWords={[word]} dueWords={[]} newWords={[]} initialSnapshot={{ ...snapshot(), queue: [typingItem], pendingFeedback: undefined }} onExit={vi.fn()} onRate={onRate} onSnapshotChange={save} />)
  const input = screen.getByRole('textbox', { name: /^输入英文单词/ })
  await user.type(input, word.en)
  await user.keyboard('{Enter}')
  expect(onRate).not.toHaveBeenCalled()
  expect(screen.getAllByText(/检查存储/).length).toBeGreaterThan(0)
  expect(screen.getByRole('textbox', { name: /^输入英文单词/ })).toBe(input)
  expect((input as HTMLInputElement).value).toBe(word.en)
  writable = true
  await user.keyboard('{Enter}')
  expect(onRate).toHaveBeenCalledTimes(1)
  expect(onRate).toHaveBeenCalledWith(word, true, expect.objectContaining({ reviewReason: 'manual', skill: answerMode === 'free' ? 'spelling' : 'recall' }), expect.objectContaining({ revealed: false }))
})
