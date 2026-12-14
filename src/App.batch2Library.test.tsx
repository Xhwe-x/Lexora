import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App'
import { STORAGE_KEYS } from './lib/storageKeys'
import { seedCompletedOnboarding } from './phase1TestUtils'
import type { ReviewEvent } from './learning/reviewHistory'

const read = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')
const button = (name: string | RegExp) => screen.findByRole('button', { name }, { timeout: 5000 })

function open(page: 'words' | 'review' | 'my') {
  window.history.replaceState(null, '', '#/' + page)
  return render(<App/>)
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  seedCompletedOnboarding()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '#/')
})

test('Vocabulary only offers reset for active filters and sends the matching words to manual practice', async () => {
  const user = userEvent.setup()
  open('words')
  const search = await screen.findByRole('searchbox', { name: '搜索单词' }, { timeout: 5000 })
  const query = (value: string) => fireEvent.change(search, { target: { value } })
  expect(screen.queryByText('清除筛选')).toBeNull()
  query('  ')
  expect(screen.queryByText('清除筛选')).toBeNull()
  query('not-a-lexora-entry')
  expect(screen.getByRole('heading', { name: '没有匹配的单词' })).toBeTruthy()
  await user.click(await button('清除筛选'))
  expect((search as HTMLInputElement).value).toBe('')
  expect(screen.queryByText('清除筛选')).toBeNull()
  query('AbILiTy')
  expect(screen.getByRole('heading', { name: 'ability' })).toBeTruthy()
  expect(read(STORAGE_KEYS.vocabularyFilters).query).toBe('AbILiTy')
  await user.click(await button('练习当前筛选的 1 个词'))
  await screen.findByRole('textbox', { name: /^输入英文单词/ }, { timeout: 5000 })
  expect(read(STORAGE_KEYS.manualSession)).toMatchObject({ reviewReason: 'manual', queue: [{ wordId: 'ability' }] })
  expect(read(STORAGE_KEYS.activeSession)).toBeNull()
}, 20000)

function seedDue() {
  localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({
    ability: { status: 'learning', correct: 1, wrong: 0, nextReviewAt: '2020-01-01T00:00:00.000Z' }
  }))
}

test('Review starts from due words, saves a graded answer and clears the completed session', async () => {
  seedDue()
  const user = userEvent.setup()
  open('review')
  await user.click(await button(/^开始复习/))
  const input = await screen.findByRole('textbox', { name: /^输入英文单词/ }, { timeout: 5000 })
  expect(read(STORAGE_KEYS.activeSession)).toMatchObject({ reviewReason: 'scheduled', queue: [{ wordId: 'ability' }] })
  await user.type(input, 'ability')
  await user.keyboard('{Enter}')
  await user.click(await button(/^继续.*Enter/))
  expect(await screen.findByRole('heading', { name: '本轮复习完成了' })).toBeTruthy()
  await waitFor(() => expect(read(STORAGE_KEYS.activeSession)).toBeNull())
  expect(read(STORAGE_KEYS.reviewHistory)).toMatchObject([{ wordId: 'ability', result: 'pass', reviewReason: 'scheduled' }])
  expect(read(STORAGE_KEYS.progress).ability.correct).toBe(2)
  expect(read(STORAGE_KEYS.manualSession)).toBeNull()
}, 15000)

test('Review groups resume and discard together on reload; only explicit discard removes the pending session', async () => {
  seedDue()
  const previous = read(STORAGE_KEYS.progress)
  const user = userEvent.setup()
  const first = open('review')
  await user.click(await button(/^开始复习/))
  await screen.findByRole('textbox', { name: /^输入英文单词/ }, { timeout: 5000 })
  const draft = read(STORAGE_KEYS.activeSession)
  expect(draft.reviewReason).toBe('scheduled')
  first.unmount()
  open('review')
  const actions = within(await screen.findByRole('group', { name: '复习操作' }))
  expect(actions.getByRole('button', { name: '继续复习' })).toBeTruthy()
  const discard = actions.getByRole('button', { name: '放弃上次进度' })
  await user.click(discard)
  await user.click(await button('取消'))
  expect(read(STORAGE_KEYS.activeSession)).toEqual(draft)
  await user.click(discard)
  await user.click(await button('确认放弃'))
  expect(read(STORAGE_KEYS.activeSession)).toBeNull()
  expect(read(STORAGE_KEYS.progress)).toEqual(previous)
  expect(await button(/^开始复习/)).toBeTruthy()
}, 15000)

test('Review empty state presents both alternatives in one accessible action group', async () => {
  const user = userEvent.setup()
  open('review')
  await screen.findByRole('heading', { name: '今天没有到期复习' }, { timeout: 5000 })
  const actions = within(screen.getByRole('group', { name: '其他学习方式' }))
  expect(actions.getByRole('button', { name: '去阅读一会儿' })).toBeTruthy()
  await user.click(actions.getByRole('button', { name: '看看最近学过的词' }))
  expect(await screen.findByRole('heading', { name: '单词库' }, { timeout: 5000 })).toBeTruthy()
}, 15000)

test('My shows four non-empty evidence meters and lets the learner retake placement without erasing history', async () => {
  const user = userEvent.setup()
  const base = { wordId: 'ability', at: new Date().toISOString(), source: 'scheduled-review', result: 'pass', attempt: 0 } as const
  const events: ReviewEvent[] = [
    { ...base, id: 'meaning', skill: 'meaning', exerciseType: 'choice' },
    { ...base, id: 'context', skill: 'context', exerciseType: 'cloze' },
    { ...base, id: 'spelling', skill: 'spelling', exerciseType: 'typing' }
  ]
  localStorage.setItem(STORAGE_KEYS.reviewHistory, JSON.stringify(events))
  open('my')
  const signals = within(await screen.findByLabelText('近期练习信号', {}, { timeout: 5000 }))
  for (const name of ['词义', '语境', '主动回忆', '拼写']) {
    const meter = signals.getByRole('meter', { name: name + '样本量' })
    expect(meter.getAttribute('aria-valuenow')).toBe('1')
    expect(meter.querySelector('span')?.style.width).toBe('20%')
  }
  await user.click(await button('重新测评'))
  expect(await screen.findByRole('heading', { name: '先选一个想去的方向。' }, { timeout: 5000 })).toBeTruthy()
  expect(read(STORAGE_KEYS.reviewHistory)).toEqual(events)
}, 15000)
