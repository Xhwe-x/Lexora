import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { SentenceAnalysis } from '../../features/sentences/analysis'
import type { Word } from '../../features/words/types'
import { PracticeHints } from './PracticeHints'

const word: Word = {
  id: 'ability', en: 'ability', zh: '能力', example: 'Practice improves your ability to speak.', exampleZh: '练习提高你的能力。', level: 'A2', category: '学习',
  meanings: [{ text: '能力', partOfSpeech: '名词' }], collocations: ['improve your ability']
}

const draft: SentenceAnalysis = {
  sentence: word.example, reviewed: false,
  spans: [{ id: 'object', start: 18, end: 30, text: 'your ability', kind: 'object' }]
}

const reviewed: SentenceAnalysis = {
  sentence: word.example, reviewed: true,
  spans: [{ id: 'object', start: 18, end: 30, text: 'your ability', kind: 'object' }],
  targets: [{ wordId: word.id, start: 23, end: 30, roleId: 'object' }],
  review: { reviewedBy: 'tester', reviewedAt: '2026-10-11T09:00:00.000Z' }
}

test('records each available hint once, keeps disabled sentence roles inert, and preserves shown state across collapse', async () => {
  const user = userEvent.setup()
  const onAssistShown = vi.fn()
  const onReveal = vi.fn()
  render(<PracticeHints word={word} analysis={draft} onAssistShown={onAssistShown} onReveal={onReveal}/>)

  await user.click(screen.getByRole('button', { name: '需要提示' }))
  const partOfSpeech = screen.getByRole('button', { name: /L3 · 词性/ })
  const context = screen.getByRole('button', { name: /L4 · 语境/ })
  const sentenceRole = screen.getByRole('button', { name: /L5 · 句子成分/ })
  await user.click(partOfSpeech)
  await user.click(partOfSpeech)
  await user.click(context)
  await user.click(sentenceRole)

  expect(onAssistShown.mock.calls.map(([assist]) => assist)).toEqual(['part-of-speech', 'context'])
  expect((sentenceRole as HTMLButtonElement).disabled).toBe(true)
  expect(onReveal).not.toHaveBeenCalled()

  await user.click(screen.getByRole('button', { name: '需要提示' }))
  expect(screen.queryByRole('button', { name: /L3 · 词性/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: '需要提示' }))
  expect(screen.getByText('名词')).toBeTruthy()
  expect(screen.getByText('搭配：improve your _____')).toBeTruthy()
})

test('routes only L6 to answer reveal and records reviewed sentence-role hints when explicitly available', async () => {
  const user = userEvent.setup()
  const onAssistShown = vi.fn()
  const onReveal = vi.fn()
  render(<PracticeHints word={word} analysis={reviewed} onAssistShown={onAssistShown} onReveal={onReveal}/>)

  await user.click(screen.getByRole('button', { name: '需要提示' }))
  await user.click(screen.getByRole('button', { name: /L5 · 句子成分/ }))
  expect(onAssistShown).toHaveBeenCalledWith('sentence-role')
  expect(screen.getByText('目标词所在片段：宾语')).toBeTruthy()

  await user.click(screen.getByRole('button', { name: /L6 · 答案/ }))
  expect(onReveal).toHaveBeenCalledTimes(1)
  expect(onAssistShown).toHaveBeenCalledTimes(1)
})
