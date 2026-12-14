import { fireEvent, render, screen, within } from '@testing-library/react'
import { playTypingSound } from '../typing/typingSounds'
vi.mock('../typing/typingSounds', async importOriginal => ({ ...await importOriginal<typeof import('../typing/typingSounds')>(), playTypingSound: vi.fn() }))
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { ExerciseFeedback } from './ExerciseFeedback'
import type { Word } from '../../features/words/types'
import type { SessionItem } from '../../learning/types'

const word: Word = {
  id: 'ability',
  en: 'ability',
  zh: '能力',
  example: 'Practice improves your ability to speak.',
  exampleZh: '练习提高你的口语能力。',
  level: 'A2',
  category: '学习',
  meanings: [{ text: '能力', partOfSpeech: '名词', usageNote: '表示能够完成某事的本领。' }, { text: '才干' }],
  collocations: ['improve your ability']
}

const item: SessionItem = {
  id: 'practice:ability:typing:0:0',
  wordId: word.id,
  exerciseType: 'typing',
  source: 'practice',
  reviewReason: 'manual',
  skill: 'recall',
  attempt: 0,
  earliestStep: 0,
  core: true
}

const evidence = { assists: ['length'] as const, independent: false, revealed: false }

test('manual wrong comparison keeps the submitted answer and uses it in the follow-up', async () => {
  const user = userEvent.setup()
  render(<ExerciseFeedback result="wrong" word={word} submittedAnswer="abilty" item={item} evidence={evidence} onContinue={vi.fn()}/>)

  expect(screen.getByRole('status').textContent).toContain('你的答案')
  expect(screen.getByRole('status').textContent).toContain('参考表达')
  expect(screen.getByRole('status').textContent).not.toContain('刚才的答案')

  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  expect(screen.getByRole('textbox', { name: '输入搭配拼写' })).toBeTruthy()
  const footer = within(screen.getByRole('contentinfo'))
  expect(footer.getByRole('button', { name: /显示答案/ })).toBeTruthy()
  expect(footer.getByRole('button', { name: /提交/ })).toBeTruthy()
  const previousAnswer = document.querySelector('.followupPreviousAnswer')!
  expect(previousAnswer.textContent).toContain('abilty')
  expect(previousAnswer.textContent).not.toContain('刚才的答案 ability')
})

test('manual comparison stays compact while the reading step retains word details', async () => {
  const user = userEvent.setup()
  render(<ExerciseFeedback result="wrong" word={word} submittedAnswer="abilty" item={item} evidence={evidence} onContinue={vi.fn()}/>)

  const status = screen.getByRole('status')
  expect(status.querySelector('.feedbackExplain')).toBeNull()
  expect(status.textContent).not.toContain('表示能够完成某事的本领')
  expect(status.textContent).not.toContain('improve your ability')

  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  await user.click(screen.getByRole('button', { name: '跳过到品读' }))

  expect(screen.getByRole('region', { name: '品读' })).toBeTruthy()
  await user.click(screen.getByText('为什么？'))
  expect(screen.getByText('表示能够完成某事的本领', { exact: false })).toBeTruthy()
  expect(screen.getByText('常见搭配：improve your ability', { exact: false })).toBeTruthy()
  expect(screen.getByText('更多释义')).toBeTruthy()
  expect(screen.getByText('Practice improves your ability to speak.')).toBeTruthy()
  expect(document.querySelectorAll('.answerCompare')).toHaveLength(0)
})

test('manual reading Enter and Ctrl+; are ignored while an edit control owns the event', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  render(<ExerciseFeedback result="wrong" word={word} submittedAnswer="abilty" item={item} evidence={evidence} onContinue={onContinue}/>)
  await user.click(screen.getByRole('button', { name: /继续.*Enter/ }))
  await user.click(screen.getByRole('button', { name: '跳过到品读' }))

  const edit = screen.getByRole('button', { name: '编辑整句中文' })
  fireEvent.keyDown(edit, { key: 'Enter' })
  fireEvent.keyDown(edit, { key: ';', ctrlKey: true })
  expect(onContinue).not.toHaveBeenCalled()
})

test('feedback uses the selected sound style and plays once per answer', () => {
  const settings = { soundStyle: 'typewriter' as const }
  const sound = vi.mocked(playTypingSound)
  sound.mockClear()
  const view = render(<ExerciseFeedback {...settings} result="wrong" word={word} item={item} soundEnabled soundVolume={0.65} onContinue={vi.fn()}/>)
  expect(sound).toHaveBeenCalledExactlyOnceWith('error', 0.65, 'typewriter')
  view.rerender(<ExerciseFeedback {...settings} result="wrong" word={word} item={item} soundEnabled soundVolume={0.5} onContinue={vi.fn()}/>)
  expect(sound).toHaveBeenCalledTimes(1)
})
