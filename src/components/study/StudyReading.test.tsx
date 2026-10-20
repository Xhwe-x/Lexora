import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { StudyReading } from './StudyReading'
import type { StudyEntry } from '../../features/study/library'

const entries: StudyEntry[] = [
  { id: 'word-1', type: 'word', en: 'ability', zh: '能力' },
  { id: 'phrase-1', type: 'phrase', en: 'take a break', zh: '休息一下' }
]

test('Enter advances each frozen reading card and the last card finishes once', async () => {
  const user = userEvent.setup()
  const onReadingComplete = vi.fn()
  render(<StudyReading entries={entries} onReadingComplete={onReadingComplete}/>)
  const cards = screen.getAllByRole('article')

  fireEvent.keyDown(cards[0], { key: 'Enter' })
  expect(document.activeElement).toBe(cards[1])
  expect(onReadingComplete).not.toHaveBeenCalled()

  fireEvent.keyDown(cards[1], { key: 'Enter' })
  expect(onReadingComplete).toHaveBeenCalledTimes(1)
  await user.click(screen.getAllByRole('button', { name: /下一题/ })[1])
  expect(onReadingComplete).toHaveBeenCalledTimes(2)
})

test('repeat or composing Enter does not advance, while Ctrl+; starts local retry', async () => {
  const user = userEvent.setup()
  const onReadingComplete = vi.fn()
  const before = structuredClone(entries)
  render(<StudyReading entries={entries} onReadingComplete={onReadingComplete}/>)
  const card = screen.getAllByRole('article')[0]

  fireEvent.keyDown(card, { key: 'Enter', repeat: true })
  fireEvent.keyDown(card, { key: 'Enter', nativeEvent: { isComposing: true } })
  expect(onReadingComplete).not.toHaveBeenCalled()

  fireEvent.keyDown(card, { key: ';', ctrlKey: true })
  const input = screen.getByRole('textbox', { name: '输入英文单词' })
  await user.type(input, 'ability')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('status').textContent).toContain('本次练习完成')
  expect(entries).toEqual(before)
  expect(onReadingComplete).not.toHaveBeenCalled()
})

test('Enter and Ctrl+; inside reading edit controls do not move the frozen card', async () => {
  const user = userEvent.setup()
  render(<StudyReading entries={[{ id: 'sentence-1', type: 'sentence', en: 'I like tea.', zh: '我喜欢茶。' }]} onReadingComplete={vi.fn()}/>)
  const edit = screen.getByRole('button', { name: '编辑整句中文' })
  fireEvent.keyDown(edit, { key: 'Enter' })
  fireEvent.keyDown(edit, { key: ';', ctrlKey: true })
  expect(screen.queryByRole('textbox', { name: '输入英文句子' })).toBeNull()
  await user.click(edit)
  expect(screen.getByRole('textbox', { name: '整句中文' })).toBeTruthy()
})
