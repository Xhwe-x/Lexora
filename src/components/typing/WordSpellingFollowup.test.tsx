import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { WordSpellingFollowup } from './WordSpellingFollowup'
import { ImmersivePracticeLayout } from './ImmersivePracticeLayout'
import { speakWithRequest } from '../../lib/speech'
import type { Word } from '../../features/words/types'

vi.mock('../../lib/speech', () => ({
  setSpeechRate: vi.fn(),
  speakWithRequest: vi.fn(() => ({ token: 1, started: true })),
  cancelSpeechRequest: vi.fn(),
}))

const word: Word = {
  id: 'ability', en: 'ability', zh: '能力', example: 'Practice improves your ability to speak.', exampleZh: '练习提高你的口语能力。', level: 'A2', category: '学习',
  collocations: ['improve your ability']
}

test('wrong then right spelling advances through preview, example, and reading exactly once', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  render(<WordSpellingFollowup word={word} onContinue={onContinue}/>)

  const start = await waitFor(() => screen.getByRole('button', { name: '开始拼写' }))
  expect(document.activeElement).toBe(start)
  await user.click(start)

  const collocationInput = await waitFor(() => screen.getByRole('textbox', { name: '输入搭配拼写' }))
  expect(document.activeElement).toBe(collocationInput)
  await user.type(collocationInput, 'wrong')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status').textContent).toContain('请先完成当前句')
  expect(onContinue).not.toHaveBeenCalled()

  await user.clear(collocationInput)
  await user.type(collocationInput, 'improve your ability')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('region', { name: '例句拼写' })).toBeTruthy()
  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))

  const exampleInput = await waitFor(() => screen.getByRole('textbox', { name: '输入例句拼写' }))
  expect(document.activeElement).toBe(exampleInput)
  await user.type(exampleInput, word.example)
  await user.keyboard('{Enter}')
  expect(screen.getByRole('region', { name: '品读' })).toBeTruthy()
  const continueButton = await waitFor(() => screen.getByRole('button', { name: /下一题.*Enter/ }))
  expect(document.activeElement).toBe(continueButton)
  await user.keyboard('{Enter}')
  expect(onContinue).toHaveBeenCalledTimes(1)
}, 12000)

test('skip goes directly to reading and missing material starts at reading', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  const view = render(<WordSpellingFollowup word={word} onContinue={onContinue}/>)
  await user.click(await waitFor(() => screen.getByRole('button', { name: '跳过到品读' })))
  expect(screen.getByRole('region', { name: '品读' })).toBeTruthy()
  await user.click(await waitFor(() => screen.getByRole('button', { name: /下一题.*Enter/ })))
  expect(onContinue).toHaveBeenCalledTimes(1)

  view.unmount()
  const emptyWord = { ...word, collocations: undefined, example: '', exampleZh: '' }
  render(<WordSpellingFollowup word={emptyWord} onContinue={onContinue}/>)
  const continueButton = await waitFor(() => screen.getByRole('button', { name: /下一题.*Enter/ }))
  expect(document.activeElement).toBe(continueButton)
  await user.keyboard('{Enter}')
  expect(onContinue).toHaveBeenCalledTimes(2)
})

test('IME Enter does not submit a spelling step until composition ends', async () => {
  const user = userEvent.setup()
  render(<WordSpellingFollowup word={word} onContinue={() => undefined}/>)
  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const input = await waitFor(() => screen.getByRole('textbox', { name: '输入搭配拼写' }))
  await user.type(input, 'improve your ability')
  fireEvent.compositionStart(input)
  fireEvent.keyDown(input, { key: 'Enter', nativeEvent: { isComposing: true } })
  expect(screen.getByRole('region', { name: '搭配拼写' })).toBeTruthy()
  fireEvent.compositionEnd(input)
  await new Promise(resolve => setTimeout(resolve, 100))
  await user.keyboard('{Enter}')
  expect(screen.getByRole('region', { name: '例句拼写' })).toBeTruthy()
})

test('Reveal on a collocation exposes that step target before moving to reading', async () => {
  const user = userEvent.setup()
  render(<WordSpellingFollowup word={word} onContinue={() => undefined}/>)
  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const input = await waitFor(() => screen.getByRole('textbox', { name: '输入搭配拼写' }))

  fireEvent.keyDown(input, { key: ';', ctrlKey: true })
  await user.keyboard('{Enter}')

  await waitFor(() => expect(screen.getByRole('region', { name: '品读' })).toBeTruthy())
  expect(screen.getByText('improve your ability')).toBeTruthy()
})

test('collocation hints keep authored casing while example hints use sentence initial display casing', async () => {
  const user = userEvent.setup()
  const lowerExampleWord = { ...word, example: 'practice improves your ability to speak.' }
  render(<WordSpellingFollowup word={lowerExampleWord} onContinue={() => undefined} helpers={{ length: false, firstLetter: true, liveColor: false }} />)

  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const collocationInput = await waitFor(() => screen.getByRole('textbox', { name: '输入搭配拼写' }))
  await user.type(collocationInput, 'improve your ability')
  expect(document.body.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('improve')
  await user.keyboard('{Enter}')

  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const exampleInput = await waitFor(() => screen.getByRole('textbox', { name: '输入例句拼写' }))
  await user.type(exampleInput, 'practice improves your ability to speak.')
  expect(document.body.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('Practice')
})

test('nested follow-up owns the sentence prompt and completion voice without changing formal progress', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  const onFormalPlay = vi.fn()
  vi.mocked(speakWithRequest).mockClear()
  render(<ImmersivePracticeLayout id="ability" title="正式练习" chinese="能力" expected="ability" completed={2} total={4} onPlay={onFormalPlay}>
    <WordSpellingFollowup word={word} onContinue={onContinue}/>
  </ImmersivePracticeLayout>)

  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const collocationInput = await waitFor(() => screen.getByRole('textbox', { name: '输入搭配拼写' }))
  for (const key of 'improve your ability') fireEvent.keyDown(collocationInput, { key })
  await user.keyboard('{Enter}')

  await user.click(await waitFor(() => screen.getByRole('button', { name: '开始拼写' })))
  const main = screen.getByRole('main')
  expect(main.querySelector('.immersiveChinese')?.textContent).toBe(word.exampleZh)
  const exampleInput = await waitFor(() => screen.getByRole('textbox', { name: '输入例句拼写' }))
  vi.mocked(speakWithRequest).mockClear()
  for (const key of word.example) fireEvent.keyDown(exampleInput, { key })

  expect(vi.mocked(speakWithRequest)).toHaveBeenCalledWith(word.example, 'en-US', expect.objectContaining({ onEnd: expect.any(Function), onError: expect.any(Function) }))
  expect(onFormalPlay).not.toHaveBeenCalled()
  expect(onContinue).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')

  await waitFor(() => expect(screen.getByRole('region', { name: '品读' })).toBeTruthy())
  expect(main.querySelector('.immersiveChinese')?.textContent).toBe('能力')
})

test('nested spelling owns ArrowRight and footer actions until reading, then advances once and retries in place', async () => {
  const onContinue = vi.fn()
  const onNavigate = vi.fn()
  const singleStepWord = { ...word, collocations: undefined }
  render(<ImmersivePracticeLayout id="ability" title="正式练习" chinese="能力" expected="ability" completed={2} total={4} submitted onNavigate={onNavigate}>
    <WordSpellingFollowup startInSpelling word={singleStepWord} onContinue={onContinue}/>
  </ImmersivePracticeLayout>)

  const input = await waitFor(() => screen.getByRole('textbox', { name: '输入例句拼写' }))
  fireEvent.keyDown(input, { key: 'ArrowRight' })
  expect(onContinue).not.toHaveBeenCalled()
  expect(onNavigate).not.toHaveBeenCalled()
  expect(screen.getByRole('status').textContent).toContain('请先完成当前句')

  fireEvent.click(screen.getByRole('button', { name: '确认并前进' }))
  expect(onContinue).not.toHaveBeenCalled()
  expect(onNavigate).not.toHaveBeenCalled()

  fireEvent.keyDown(input, { key: ';', ctrlKey: true })
  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(screen.getByRole('region', { name: '品读' })).toBeTruthy())
  expect(screen.getAllByText(singleStepWord.example).length).toBeGreaterThan(0)

  fireEvent.keyDown(screen.getByRole('region', { name: '品读' }), { key: 'ArrowRight' })
  expect(onContinue).toHaveBeenCalledTimes(1)
  expect(onNavigate).not.toHaveBeenCalled()
  fireEvent.keyDown(screen.getAllByText(singleStepWord.example)[0], { key: ';', ctrlKey: true })
  const retryInput = await waitFor(() => screen.getByRole('textbox', { name: '输入单词拼写' }))
  expect(retryInput).toBeTruthy()
  expect(onContinue).toHaveBeenCalledTimes(1)
})

const followupDriver = vi.hoisted(() => ({ submit: undefined as ((answer: string) => unknown) | undefined }))
vi.mock('./TypingSurface', async () => {
  const actual = await vi.importActual<typeof import('./TypingSurface')>('./TypingSurface')
  return { ...actual, TypingSurface: (props: Parameters<typeof actual.TypingSurface>[0]) => {
    followupDriver.submit = answer => props.onAttemptSubmit?.({ answerMode: 'follow', answer, elapsedMs: 0, errors: 0, typedCount: answer.length, assists: [], independent: false, revealed: false, currentWordIndex: 0 })
    return <actual.TypingSurface {...props} />
  } }
})

test('local followup emits explicit mismatch and empty results without consuming the step', () => {
  render(<WordSpellingFollowup word={word} onContinue={vi.fn()} startInSpelling />)
  act(() => { expect(followupDriver.submit?.('')).toEqual({ kind: 'empty' }) })
  act(() => { expect(followupDriver.submit?.('wrong')).toEqual({ kind: 'mismatch' }) })
  expect(screen.getByRole('region', { name: '搭配拼写' })).toBeTruthy()
  act(() => { expect(followupDriver.submit?.('improve your ability')).toEqual({ kind: 'accepted' }) })
  expect(screen.getByRole('region', { name: '例句拼写' })).toBeTruthy()
})

test('completed local followup gives the review card footer next and retry actions', async () => {
  const user = userEvent.setup()
  const onContinue = vi.fn()
  localStorage.setItem('lexora.practice.immersive.v1', JSON.stringify({ mode: 'normal', autoNext: false }))
  render(<ImmersivePracticeLayout id="ability" title="正式练习" chinese="能力" expected="ability">
    <WordSpellingFollowup word={word} onContinue={onContinue} startInSpelling />
  </ImmersivePracticeLayout>)
  await user.type(screen.getByRole('textbox', { name: '输入搭配拼写' }), 'improve your ability')
  await screen.findByRole('button', { name: '播放发音' })
  const footer = screen.getByRole('contentinfo')
  expect([...footer.querySelectorAll('button')].some(button => button.textContent?.includes('下一题'))).toBe(true)
  const retry = [...footer.querySelectorAll('button')].find(button => button.textContent?.includes('再来一次'))
  expect(retry).toBeTruthy()
  await user.click(retry!)
  expect((screen.getByRole('textbox', { name: '输入搭配拼写' }) as HTMLInputElement).value).toBe('')
  expect(onContinue).not.toHaveBeenCalled()
})
