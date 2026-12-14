import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { Sidebar, type Page } from './Sidebar'
import { STORAGE_KEYS } from '../lib/storageKeys'

test('folded navigation retains a working persisted appearance switch', async () => {
  localStorage.setItem(STORAGE_KEYS.theme, 'light')
  const user = userEvent.setup()
  render(<Sidebar page="home" onChange={() => undefined}/>)
  await user.click(screen.getByRole('button', { name: '打开导航菜单' }))
  await user.click(screen.getByRole('button', { name: '切换至深色外观' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark')
  await user.click(screen.getByRole('button', { name: '切换至浅色外观' }))
  expect(document.documentElement.dataset.theme).toBe('light')
  localStorage.removeItem(STORAGE_KEYS.theme)
})

test('drawer exposes named navigation controls and marks only the current page', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Sidebar page="home" onChange={onChange}/>)
  expect(screen.queryByRole('navigation', { name: '主要导航' })).toBeNull()
  const trigger = screen.getByRole('button', { name: '打开导航菜单' })
  await user.click(trigger)
  const navigation = screen.getByRole('navigation', { name: '主要导航' })
  const home = screen.getByRole('button', { name: '跟打练习' })
  const reader = screen.getByRole('button', { name: '阅读练习' })
  expect(navigation.contains(home)).toBe(true)
  expect(home.getAttribute('aria-current')).toBe('page')
  expect(reader.hasAttribute('aria-current')).toBe(false)
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  await user.click(reader)
  expect(onChange).toHaveBeenCalledWith('reader' satisfies Page)
  expect(screen.queryByRole('dialog', { name: '导航菜单' })).toBeNull()
})

test('drawer opens sentence typing directly and disables the completed daily action', async () => {
  const user = userEvent.setup()
  const onSentences = vi.fn()
  render(<Sidebar page="study" onStudy={vi.fn()} completedToday dailyLabel="今日学习已完成" onDaily={vi.fn()} onChange={vi.fn()} onSentences={onSentences}/>)
  await user.click(screen.getByRole('button', { name: '打开导航菜单' }))
  expect(screen.getByRole('button', { name: '录入学习内容' }).getAttribute('aria-current')).toBe('page')
  expect((screen.getByRole('button', { name: '今日学习已完成' }) as HTMLButtonElement).disabled).toBe(true)
  await user.click(screen.getByRole('button', { name: '句子打字' }))
  expect(onSentences).toHaveBeenCalledOnce()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('drawer navigation is keyboard operable and preserves accessible names', async () => {
  const user = userEvent.setup()
  const onChange = vi.fn()
  render(<Sidebar page="words" onChange={onChange}/>)
  const trigger = screen.getByRole('button', { name: '打开导航菜单' })
  trigger.focus()
  await user.keyboard('{Enter}')
  const review = screen.getByRole('button', { name: '复习巩固' })
  review.focus()
  await user.keyboard('{Enter}')
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith('review' satisfies Page)
  expect(screen.queryByRole('dialog')).toBeNull()
})
