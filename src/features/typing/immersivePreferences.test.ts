import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement, Fragment } from 'react'
import { beforeEach, expect, test } from 'vitest'
import {
  DEFAULT_IMMERSIVE_PREFERENCES,
  IMMERSIVE_PREFERENCES_KEY,
  readImmersivePreferences,
  useImmersivePreferences
} from './immersivePreferences'

function Harness() {
  const { preferences, setMode, setAutoNext, setShowHints } = useImmersivePreferences()
  return createElement(Fragment, null,
    createElement('output', { 'aria-label': '沉浸模式' }, preferences.mode),
    createElement('output', { 'aria-label': '自动下一题' }, String(preferences.autoNext)),
    createElement('output', { 'aria-label': '显示提示' }, String(preferences.showHints)),
    createElement('button', { type: 'button', onClick: () => setMode(preferences.mode === 'normal' ? 'easy' : 'hard') }, '切换模式'),
    createElement('button', { type: 'button', onClick: () => setAutoNext(!preferences.autoNext) }, '切换自动下一题'),
    createElement('button', { type: 'button', onClick: () => setShowHints(!preferences.showHints) }, '切换提示')
  )
}

beforeEach(() => localStorage.clear())

test('reads defaults and fails closed for malformed or invalid preferences', () => {
  expect(readImmersivePreferences()).toEqual(DEFAULT_IMMERSIVE_PREFERENCES)

  localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, '{broken')
  expect(readImmersivePreferences()).toEqual(DEFAULT_IMMERSIVE_PREFERENCES)

  localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, JSON.stringify({ mode: 'other', autoNext: 'yes' }))
  expect(readImmersivePreferences()).toEqual(DEFAULT_IMMERSIVE_PREFERENCES)
})

test('falls back to defaults when the window localStorage getter is unavailable', () => {
  const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
  Object.defineProperty(window, 'localStorage', { configurable: true, get: () => { throw new Error('blocked') } })
  try {
    expect(readImmersivePreferences()).toEqual(DEFAULT_IMMERSIVE_PREFERENCES)
  } finally {
    if (descriptor) Object.defineProperty(window, 'localStorage', descriptor)
  }
})

test('persists mode and auto-next independently under a dedicated key', async () => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: false }))
  render(createElement(Harness))

  expect(screen.getByLabelText('沉浸模式').textContent).toBe('normal')
  expect(screen.getByLabelText('自动下一题').textContent).toBe('true')
  expect(screen.getByLabelText('显示提示').textContent).toBe('false')
  fireEvent.click(screen.getByRole('button', { name: '切换模式' }))
  fireEvent.click(screen.getByRole('button', { name: '切换自动下一题' }))
  fireEvent.click(screen.getByRole('button', { name: '切换提示' }))

  await waitFor(() => expect(JSON.parse(localStorage.getItem(IMMERSIVE_PREFERENCES_KEY) ?? '{}')).toEqual({ mode: 'easy', autoNext: false, showHints: true, answerMode: 'follow' }))
  expect(localStorage.getItem('lexora.practice.ui.v1')).toBe(JSON.stringify({ soundEnabled: false }))
  expect(localStorage.getItem('lexora:active-session')).toBeNull()
  expect(localStorage.getItem('lexora:word-progress')).toBeNull()
})

test('restores persisted preferences without importing unrelated fields', () => {
  localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, JSON.stringify({ mode: 'hard', autoNext: false, extra: true }))
  render(createElement(Harness))

  expect(screen.getByLabelText('沉浸模式').textContent).toBe('hard')
  expect(screen.getByLabelText('自动下一题').textContent).toBe('false')
})

test('persists the follow default and reads answer mode only from the dedicated key', () => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ answerMode: 'free', mode: 'hard' }))
  expect(readImmersivePreferences().answerMode).toBe('follow')

  localStorage.setItem(IMMERSIVE_PREFERENCES_KEY, JSON.stringify({ mode: 'normal', autoNext: true, answerMode: 'free' }))
  expect(readImmersivePreferences()).toMatchObject({ mode: 'normal', autoNext: true, answerMode: 'free' })
})
