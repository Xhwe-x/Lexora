import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { useState } from 'react'
import { ContextChoiceExercise } from './ContextChoiceExercise'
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

beforeEach(() => sessionStorage.clear())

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

test('disabled typing does not submit via keyboard or button', async () => {
  const user = userEvent.setup(), onSubmit = vi.fn()
  render(<TypingExercise word={word} value="ability" disabled onChange={() => undefined} onSubmit={onSubmit}/>)
  const input = screen.getByRole('textbox')
  expect((input as HTMLInputElement).disabled).toBe(true)
  fireEvent.submit(input.closest('form')!)
  await user.keyboard('{Enter}')
  expect(onSubmit).not.toHaveBeenCalled()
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
  const input = screen.getByRole('textbox', { name: '补全句子的英文单词' })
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
  const input = screen.getByRole('textbox', { name: '补全句子的英文单词' })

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

test('Context choice uses numeric selection and submits exactly once with Enter', async () => {
  const user = userEvent.setup(), onSubmit = vi.fn()
  function Harness() {
    const [selected, setSelected] = useState<string>()
    return <ContextChoiceExercise word={word} context={{ sentence: word.example, answer: 'ability', type: 'context-choice' as const }}
      options={['ability', 'advice']} selected={selected} onSelect={setSelected} onSubmit={onSubmit}/>
  }
  render(<Harness/>)
  const second = screen.getByRole('button', { name: /advice/ }); second.focus()
  await user.keyboard('2')
  expect(second.getAttribute('aria-pressed')).toBe('true')
  await user.keyboard('{Enter}')
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('Placement recall shows a blank, protects the draft on refresh, and confirms exit', async () => {
  installMatchMedia()
  const user = userEvent.setup(), complete = vi.fn(), exit = vi.fn()
  const questions = getPlacementQuestions().filter(q => q.id === 'recall-remember')
  const { unmount } = render(<PlacementOnboarding questions={questions} onComplete={complete} onExit={exit}/>)
  await user.click(screen.getByRole('button', { name: /开始 A2/ }))
  expect(screen.getByRole('heading').textContent).toContain('_____')
  expect(screen.queryByRole('button', { name: '上一题' })).toBeNull()
  await user.type(screen.getByRole('textbox'), 'remember this')
  expect(screen.getByText(/无需输入整句/)).toBeTruthy()
  expect((screen.getByRole('button', { name: /确认答案/ }) as HTMLButtonElement).disabled).toBe(true)
  unmount()
  render(<PlacementOnboarding questions={questions} onComplete={complete} onExit={exit}/>)
  await user.click(screen.getByRole('button', { name: '继续上次测评' }))
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('remember this')
  await user.click(screen.getByRole('button', { name: '退出起点测评' }))
  expect(screen.getByRole('dialog', { name: '退出起点测评？' })).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(exit).not.toHaveBeenCalled()
  await user.clear(screen.getByRole('textbox'))
  await user.type(screen.getByRole('textbox'), 'remember{Enter}')
  await user.click(screen.getByRole('button', { name: /查看结果/ }))
  await user.click(screen.getByRole('button', { name: /继续今日学习/ }))
  expect(complete).toHaveBeenCalledWith(expect.objectContaining({ skillScores: expect.objectContaining({ recall: 100 }) }))
})

test.each(['choice', 'context'] as const)('%s selects options 2–4 via digits, focuses them and submits those options exactly once', async mode => {
  const user = userEvent.setup()
  const submit = vi.fn()
  const options = ['ability', 'advice', 'effort', 'improvement']
  function Form() {
    const [selected, setSelected] = useState<string>()
    const props = { word, options, selected, onSelect: setSelected, onSubmit: () => submit(selected) }
    return mode === 'context'
      ? <ContextChoiceExercise {...props} context={{ type: 'context-choice', sentence: 'Practice improves your ability.', answer: 'ability' }}/>
      : <ChoiceExercise {...props}/>
  }
  render(<Form/>)
  for (const index of [1, 2, 3]) {
    const target = screen.getByRole('button', { name: new RegExp(options[index] + '$') })
    await user.keyboard(String(index + 1))
    expect(document.activeElement).toBe(target)
    await user.keyboard('{Enter}')
    expect(submit).toHaveBeenNthCalledWith(index, options[index])
  }
  expect(submit).toHaveBeenCalledTimes(3)
}, 15_000)

const placementFixture = [{ id: 'one-blank', level: 'A2' as const, skill: 'context' as const, prompt: 'Practice _____ your ability.', contextHint: '语境', feedback: 'Practice improves your ability.', explanation: '解析', options: [], answer: 'improves', wordId: 'ability', track: 'shared' as const }]

test('Placement explicitly offers to continue a saved draft, or to choose a new goal without inheriting it', async () => {
  installMatchMedia()
  const user = userEvent.setup()
  const draftKey = 'lexora:placement-draft-v1'
  const stored = JSON.stringify({ key: 'one-blank', goal: 'exam', index: 0, draft: 'impro', answers: {} })
  sessionStorage.setItem(draftKey, stored)
  const view = render(<PlacementOnboarding questions={placementFixture} onComplete={vi.fn()}/>)
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(sessionStorage.getItem(draftKey)).toBe(stored)
  await user.click(screen.getByRole('button', { name: '继续上次测评' }))
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('impro')
  view.unmount()

  render(<PlacementOnboarding questions={placementFixture} onComplete={vi.fn()}/>)
  await user.click(screen.getByRole('button', { name: '重新选择目标' }))
  expect(screen.getByRole('group', { name: '选择学习目标' })).toBeTruthy()
  expect(sessionStorage.getItem(draftKey)).toBeNull()
  await user.click(screen.getByRole('button', { name: /开始 A2/ }))
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('')
})

test('Placement cancels native repeated and IME Enter on both continuation buttons', async () => {
  installMatchMedia()
  const user = userEvent.setup()
  const onComplete = vi.fn()
  render(<PlacementOnboarding questions={placementFixture} onComplete={onComplete}/>)
  await user.click(screen.getByRole('button', { name: /开始 A2/ }))
  await user.type(screen.getByRole('textbox'), 'improves')
  await user.keyboard('{Enter}')
  const next = screen.getByRole('button', { name: /查看结果/ })
  expect(document.activeElement).toBe(next)
  for (const keys of [{ repeat: true }, { isComposing: true }, { keyCode: 229 }]) {
    expect(fireEvent.keyDown(next, { key: 'Enter', ...keys })).toBe(false)
  }
  await user.keyboard('{Enter}')
  const finish = screen.getByRole('button', { name: /继续今日学习/ })
  expect(document.activeElement).toBe(finish)
  for (const keys of [{ repeat: true }, { isComposing: true }, { keyCode: 229 }]) {
    expect(fireEvent.keyDown(finish, { key: 'Enter', ...keys })).toBe(false)
  }
  expect(onComplete).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onComplete).toHaveBeenCalledTimes(1)
})

test('Placement fills screen reader cues for the English sentence and the single-word warning', async () => {
  installMatchMedia()
  const user = userEvent.setup()
  render(<PlacementOnboarding questions={placementFixture} onComplete={vi.fn()}/>)
  await user.click(screen.getByRole('button', { name: /开始 A2/ }))
  expect(screen.getByRole('heading', { level: 1 }).getAttribute('lang')).toBe('en')
  expect(screen.getByRole('img', { name: '待填单词' })).toBeTruthy()
  await user.type(screen.getByRole('textbox'), 'two words')
  expect(screen.getByRole('alert').id).toBe('placement-single-word')
})

test('uncommitted Placement results distinguish discard from saving the assessment', async () => {
  installMatchMedia()
  const user = userEvent.setup()
  const onExit = vi.fn()
  render(<PlacementOnboarding questions={placementFixture} onComplete={vi.fn()} onExit={onExit}/>)
  await user.click(screen.getByRole('button', { name: /开始 A2/ }))
  await user.type(screen.getByRole('textbox'), 'improves')
  await user.keyboard('{Enter}{Enter}')
  await user.click(screen.getByRole('button', { name: '退出起点测评' }))
  const confirmation = screen.getByRole('dialog', { name: '退出起点测评？' })
  expect(confirmation.textContent).toContain('本次测评结果尚未保存')
  const discard = within(confirmation).getByRole('button', { name: '退出并丢弃' })
  expect(discard.getAttribute('data-variant')).toBe('destructive')
  await user.click(discard)
  expect(onExit).toHaveBeenCalledTimes(1)
  expect(sessionStorage.getItem('lexora:placement-draft-v1')).toBeNull()
})

test('Placement choice does not submit on held Enter or any IME Enter', () => {
  installMatchMedia()
  const choice = { ...placementFixture[0], id: 'choice-guard', options: ['improves', 'reads'] }
  render(<PlacementOnboarding questions={[choice]} onComplete={vi.fn()}/>)
  fireEvent.click(screen.getByRole('button', { name: /开始 A2/ }))
  const option = screen.getByRole('button', { name: /improves/ })
  fireEvent.click(option)
  for (const keys of [{ repeat: true }, { isComposing: true }, { keyCode: 229 }]) {
    expect(fireEvent.keyDown(option, { key: 'Enter', ...keys })).toBe(false)
    expect(screen.queryByText('答案已记录')).toBeNull()
  }
  fireEvent.keyDown(option, { key: 'Enter' })
  expect(screen.getByText('答案已记录')).toBeTruthy()
})

test('Placement mirrors typed recall and exposes all four scores as meters without changing scoring', () => {
  installMatchMedia()
  render(<PlacementOnboarding questions={placementFixture} onComplete={vi.fn()}/>)
  fireEvent.click(screen.getByRole('button', { name: /开始 A2/ }))
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: 'impr' } })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Practice impr your ability.')
  fireEvent.change(input, { target: { value: 'improves' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  fireEvent.click(screen.getByRole('button', { name: /查看结果/ }))
  for (const [label, expected] of [['词义识别', 0], ['语境理解', 100], ['主动回忆', 0], ['拼写与形式', 0]] as const) {
    const meter = screen.getByRole('meter', { name: label }) as HTMLMeterElement
    expect(meter.max).toBe(100)
    expect(meter.value).toBe(expected)
  }
})

test('Placement preserves the accessible blank while a recall answer contains only spaces', () => {
  installMatchMedia()
  render(<PlacementOnboarding questions={placementFixture} onComplete={vi.fn()}/>)
  fireEvent.click(screen.getByRole('button', { name: /开始 A2/ }))
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: '  ' } })
  expect(screen.getByRole('img', { name: '待填单词' }).textContent).toBe('_____')
  expect((input as HTMLInputElement).value).toBe('  ')
  fireEvent.change(input, { target: { value: ' imp ' } })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Practice  imp  your ability.')
  expect(screen.queryByRole('img', { name: '待填单词' })).toBeNull()
})
