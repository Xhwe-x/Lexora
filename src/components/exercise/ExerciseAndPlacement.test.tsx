import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { useState } from 'react'
import { ChoiceExercise } from './ChoiceExercise'
import { IntroExercise } from './IntroExercise'
import { TypingExercise } from './TypingExercise'
import { ClozeExercise } from './ClozeExercise'
import { ExerciseFeedback } from '../feedback/ExerciseFeedback'
import { PlacementOnboarding } from '../PlacementOnboarding'
import type { Word } from '../../features/words/types'
import type { SessionItem } from '../../learning/types'
import { words } from '../../data/words'
import { getPlacementQuestions, isPlacementProfile, type PlacementProfile } from '../../learning/placement'
import { reconcileDailyState } from '../../learning/dailyState'

const word: Word = { id: 'ability', en: 'ability', zh: '能力', example: 'Practice improves your ability.', exampleZh: '练习提高你的能力。', level: 'A2', category: '学习' }

function installMatchMedia() {
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) })
}

test('Intro continues on Enter after its primary action receives focus', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  render(<IntroExercise word={word} onContinue={onContinue}/>)
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /继续/ })))
  await user.keyboard('{Enter}')
  expect(onContinue).toHaveBeenCalledTimes(1)
})

test('Choice submits exactly once on Enter for the selected option', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  function ControlledChoice() {
    const [selected, setSelected] = useState<string>()
    return <ChoiceExercise word={word} options={['ability', 'advice']} selected={selected} onSelect={setSelected} onSubmit={onSubmit}/>
  }
  render(<ControlledChoice/>)
  const option = screen.getByRole('button', { name: /ability/ })
  await user.click(option)
  option.focus()
  await user.keyboard('{Enter}')
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('Typing submits once when Enter is pressed in the input', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  render(<TypingExercise word={word} value="ability" disabled={false} onChange={() => undefined} onSubmit={onSubmit}/>)
  screen.getByRole('textbox').focus()
  await user.keyboard('{Enter}')
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('disabled manual typing also disables every progressive hint action', () => {
  const onAssistShown = vi.fn()
  const onReveal = vi.fn()
  const hintWord: Word = { ...word, meanings: [{ text: '能力', partOfSpeech: '名词' }], collocations: ['improve your ability'] }
  const props = {
    word: hintWord, value: '', disabled: false, onChange: () => undefined, onSubmit: vi.fn(), onAssistShown, onReveal,
    manualPractice: true, helpers: { length: false, firstLetter: false, liveColor: false }
  } as const
  const { rerender } = render(<TypingExercise {...props}/>)

  fireEvent.click(screen.getByRole('button', { name: '需要提示' }))
  rerender(<TypingExercise {...props} disabled/>)

  const toggle = screen.getByRole('button', { name: '需要提示' }) as HTMLButtonElement
  expect(toggle.disabled).toBe(true)
  const hintButtons = screen.getAllByRole('button').filter(button => /^L[1-6] ·/.test(button.textContent ?? '')) as HTMLButtonElement[]
  expect(hintButtons).toHaveLength(6)
  expect(hintButtons.every(button => button.disabled)).toBe(true)
  for (const button of hintButtons) fireEvent.click(button)
  expect(onAssistShown).not.toHaveBeenCalled()
  expect(onReveal).not.toHaveBeenCalled()
})

test('Typing shows the Chinese word prompt and normalized context without changing submission', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  render(<TypingExercise word={word} value="ability" disabled={false} onChange={() => undefined} onSubmit={onSubmit}/>)

  expect(screen.getByRole('heading', { name: '能力' }).textContent).toBe('能力')
  expect(screen.getByText('语境：练习提高你的能力').textContent).toBe('语境：练习提高你的能力')
  screen.getByRole('textbox').focus()
  await user.keyboard('{Enter}')
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('Cloze blocks IME Enter, form submit, and button submit until composition ends', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  const context = { sentence: 'Practice improves your ability.', answer: 'ability', type: 'cloze' as const }
  render(<ClozeExercise word={word} context={context} value="ability" disabled={false} onChange={() => undefined} onSubmit={onSubmit}/>)
  const input = screen.getByRole('textbox', { name: '' })
  const form = input.closest('form')!
  fireEvent.compositionStart(input)
  await user.keyboard('{Enter}')
  fireEvent.submit(form)
  await user.click(screen.getByRole('button', { name: '检查答案' }))

  expect(onSubmit).not.toHaveBeenCalled()
  fireEvent.compositionEnd(input)
  fireEvent.submit(form)
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('Cloze uses the shared sound policy for typing, deletion, Space, and Enter', () => {
  const onSound = vi.fn()
  const context = { sentence: 'Practice improves your ability.', answer: 'ability', type: 'cloze' as const }
  render(<ClozeExercise word={word} context={context} value="ability" disabled={false} onChange={() => undefined} onSubmit={() => undefined} onSound={onSound}/>)
  const input = screen.getByRole('textbox', { name: '' })

  fireEvent.keyDown(input, { key: 'a' })
  fireEvent.keyDown(input, { key: 'Backspace' })
  fireEvent.keyDown(input, { key: ' ' })
  fireEvent.keyDown(input, { key: 'Enter' })
  fireEvent.keyDown(input, { key: 'a', repeat: true })
  fireEvent.keyDown(input, { key: 'a', ctrlKey: true })

  expect(onSound.mock.calls.map(([sound]) => sound)).toEqual(['key', 'backspace', 'space', 'return'])
})

test('Feedback continues once from its focused Enter action', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  const item: SessionItem = { id: 'choice-1', wordId: 'ability', exerciseType: 'choice', source: 'new', attempt: 0, earliestStep: 0, core: true }
  render(<ExerciseFeedback result="right" word={word} item={item} onContinue={onContinue}/>)
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /继续/ })))
  await user.keyboard('{Enter}')
  expect(onContinue).toHaveBeenCalledTimes(1)
})

test('Placement records an answer without revealing context feedback mid-assessment', async () => {
  installMatchMedia()
  const user = userEvent.setup()
  const questions = [{ id: 'context-ability', level: 'A2' as const, skill: 'context' as const, prompt: 'Practice _____ your ability.', contextHint: '能力', feedback: 'Practice improves your ability.', explanation: '能力', options: ['ability', 'advice'], answer: 'ability', wordId: 'ability', track: 'shared' as const }]
  render(<PlacementOnboarding questions={questions} onComplete={() => undefined}/>)
  await user.click(screen.getByRole('button', { name: /开始 A2/ }))
  await user.click(screen.getByRole('button', { name: /ability/ }))
  await user.click(screen.getByRole('button', { name: /确认答案/ }))
  expect(screen.getByText('答案已记录')).not.toBeNull()
  expect(screen.queryByText(/完整句子|正确句子|错误原因/)).toBeNull()
})

test('Placement blocks composing English answers but submits normally after composition ends', () => {
  installMatchMedia()
  const onComplete = vi.fn()
  const questions = [{ id: 'meaning-ability', level: 'A2' as const, skill: 'meaning' as const, prompt: '能力', contextHint: '', feedback: 'ability', explanation: '能力', options: [], answer: 'ability', wordId: 'ability', track: 'shared' as const }]
  render(<PlacementOnboarding questions={questions} onComplete={onComplete}/>)
  fireEvent.click(screen.getByRole('button', { name: /开始 A2/ }))
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: 'ability' } })
  fireEvent.compositionStart(input)
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
  fireEvent.submit(input.closest('form')!)
  expect(screen.queryByText('答案已记录')).toBeNull()

  fireEvent.compositionEnd(input)
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(screen.getByText('答案已记录')).toBeTruthy()
  expect(onComplete).not.toHaveBeenCalled()
})

test('a new learner completing Placement receives a valid profile that generates today\'s learning content', async () => {
  installMatchMedia()
  const user = userEvent.setup()
  const questions = getPlacementQuestions()
  let completedProfile: PlacementProfile | undefined
  let generatedState: ReturnType<typeof reconcileDailyState> | undefined

  render(<PlacementOnboarding questions={questions} onComplete={profile => {
    completedProfile = profile
    generatedState = reconcileDailyState({
      now: new Date('2026-08-31T09:00:00.000+08:00'),
      plan: null,
      completion: null,
      dailyCount: 5,
      progress: {},
      readerPriorityIds: [],
      placementProfile: profile,
      allWords: words
    })
  }}/>)

  await user.click(screen.getByRole('button', { name: /开始 A2 起点测评/ }))
  for (const question of questions) {
    if (question.options.length) {
      const choices = screen.getByRole('group', { name: '测评选项' })
      await user.click(within(choices).getByRole('button', { name: new RegExp(question.answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }))
    } else {
      await user.type(screen.getByRole('textbox'), question.answer)
    }
    await user.click(screen.getByRole('button', { name: /确认答案/ }))
    await user.click(screen.getByRole('button', { name: question === questions.at(-1) ? /查看结果/ : /下一题/ }))
  }
  await user.click(screen.getByRole('button', { name: /继续今日学习/ }))

  assertPlacementProfile(completedProfile)
  expect(generatedState?.plan.date).toBe('2026-08-31')
  expect(generatedState?.plan.count).toBe(5)
  expect(generatedState?.plan.wordIds.length).toBeGreaterThan(0)
  expect(generatedState?.plan.wordIds.every(id => words.some(word => word.id === id))).toBe(true)
}, 10000)

function assertPlacementProfile(profile: PlacementProfile | undefined): asserts profile is PlacementProfile {
  expect(profile).toBeDefined()
  expect(isPlacementProfile(profile)).toBe(true)
  expect(profile?.answeredQuestionIds).toHaveLength(24)
}
