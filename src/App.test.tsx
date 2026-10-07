import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App'
import { STORAGE_KEYS } from './lib/storageKeys'
import { todayKey } from './lib/storage'

const activeSession = {
  version: 1 as const,
  id: 'root-reset-session',
  date: todayKey(),
  mode: 'review' as const,
  reviewReason: 'manual' as const,
  queue: [{
    id: 'practice:ability:typing:0:0',
    wordId: 'ability',
    exerciseType: 'typing' as const,
    source: 'practice' as const,
    reviewReason: 'manual' as const,
    skill: 'recall' as const,
    attempt: 0,
    earliestStep: 0,
    core: true
  }],
  coreTotal: 1,
  completedCore: 0,
  step: 0,
  results: {},
  startedAt: '2026-09-08T10:00:00.000Z',
  updatedAt: '2026-09-08T10:01:00.000Z'
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

test('root reset confirmation opens before data effects and cancel/Escape preserve storage and restore focus', async () => {
  const user = userEvent.setup()
  const storedSession = JSON.stringify(activeSession)
  localStorage.setItem(STORAGE_KEYS.activeSession, storedSession)
  render(<App />)

  await user.click(screen.getByRole('button', { name: '我的' }))
  await user.click(screen.getByText('数据与隐私'))
  const resetTrigger = screen.getByRole('button', { name: '重置所有记录' })
  await user.click(resetTrigger)

  screen.getByRole('dialog', { name: '重置学习记录？' })
  expect(screen.getByRole('button', { name: '重置学习记录' })).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(storedSession)
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '取消' }))

  await user.click(screen.getByRole('button', { name: '取消' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '重置学习记录？' })).toBeNull())
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(storedSession)
  expect(document.activeElement).toBe(resetTrigger)

  await user.click(resetTrigger)
  fireEvent.keyDown(screen.getByRole('dialog', { name: '重置学习记录？' }), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '重置学习记录？' })).toBeNull())
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(storedSession)
  expect(document.activeElement).toBe(resetTrigger)
})
