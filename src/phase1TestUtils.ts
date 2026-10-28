import { screen } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { STORAGE_KEYS } from './lib/storageKeys'

type User = ReturnType<typeof userEvent.setup>

export function seedCompletedOnboarding() {
  localStorage.setItem(STORAGE_KEYS.onboardingComplete, JSON.stringify(true))
}

export async function openAppMenu(user: User) {
  const trigger = screen.queryByRole('button', { name: '课程菜单' }) ?? screen.getByRole('button', { name: '打开导航菜单' })
  await user.click(trigger)
}

export async function navigateApp(user: User, page: 'home' | 'words' | 'reader' | 'review' | 'my') {
  const labels = { home: '跟打练习', words: '单词学习', reader: '阅读练习', review: '复习巩固', my: '学习统计 / 全局设置' }
  await openAppMenu(user)
  await user.click(screen.getByRole('button', { name: labels[page] }))
}

export async function openCourseConfiguration(user: User) {
  await openAppMenu(user)
  const button = screen.queryByRole('button', { name: '课程与练习设置' })
  if (button) await user.click(button)
  else await user.click(screen.getByText('课程与练习设置', { selector: 'summary' }))
  return screen.findByRole('region', { name: '课程与练习设置' })
}

export async function openRecentAttempts(user: User) {
  await user.click(screen.getByRole('button', { name: '更多操作' }))
  await user.click(await screen.findByRole('button', { name: '最近手动作答' }))
}
