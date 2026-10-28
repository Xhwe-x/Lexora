import { render, screen, waitFor, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App'
import { STORAGE_KEYS } from './lib/storageKeys'
import { sentenceLessons } from './features/sentences/data'
import { openCourseConfiguration, seedCompletedOnboarding } from './phase1TestUtils'

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
  window.history.replaceState(null, '', `${window.location.pathname}#/`)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, '', `${window.location.pathname}#/`)
})

test('Home sentence groups add only the selected two lessons to Study', async () => {
  const user = userEvent.setup()
  render(<App />)

  await openCourseConfiguration(user)
  await user.click(screen.getByRole('radio', { name: '句子' }))
  const stepper = screen.getByRole('group', { name: '句子练习数量' })
  await user.click(stepper.querySelector('button[aria-label="减少练习数量"]')!)
  await user.click(stepper.querySelector('button[aria-label="减少练习数量"]')!)
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))

  expect(await screen.findByRole('heading', { name: '录入学习内容', level: 1 })).toBeTruthy()
  await waitFor(() => expect(window.location.hash).toBe('#/study'))
  const snapshot = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary) ?? '{}') as { entries?: Array<{ type: string; en: string; zh: string }> }
  expect(snapshot.entries).toEqual(sentenceLessons.slice(0, 2).map(lesson => expect.objectContaining({ type: 'sentence', en: lesson.en, zh: lesson.cn })))
})

test('editing a sentence then adding the original lesson preserves both entries', async () => {
  const user = userEvent.setup()
  render(<App />)

  await openCourseConfiguration(user)
  await user.click(screen.getByRole('radio', { name: '句子' }))
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(await screen.findByRole('heading', { name: '录入学习内容', level: 1 })).toBeTruthy()

  const original = sentenceLessons[0]
  const firstRow = screen.getByText(original.en).closest('li')!
  await within(firstRow).getByRole('button', { name: '编辑' }).click()
  const english = screen.getByLabelText('英文') as HTMLInputElement
  await user.clear(english)
  await user.type(english, `${original.en} with a note`)
  await user.click(screen.getByRole('button', { name: '保存修改' }))
  expect(screen.getByText(`${original.en} with a note`)).toBeTruthy()

  await user.click(screen.getByRole('button', { name: '返回主页' }))
  expect(await screen.findByRole('textbox', { name: /^输入英文单词/ })).toBeTruthy()
  await openCourseConfiguration(user)
  await user.click(screen.getByRole('radio', { name: '句子' }))
  await user.click(screen.getByRole('button', { name: '加入学习列表' }))
  expect(await screen.findByRole('heading', { name: '录入学习内容', level: 1 })).toBeTruthy()

  await waitFor(() => {
    const snapshot = JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary) ?? '{}') as { entries?: Array<{ id: string; type: string; en: string }> }
    expect(snapshot.entries).toHaveLength(sentenceLessons.length + 1)
    expect(snapshot.entries?.filter(entry => entry.type === 'sentence').map(entry => entry.en)).toContain(original.en)
    expect(snapshot.entries?.map(entry => entry.en)).toContain(`${original.en} with a note`)
  })
})
