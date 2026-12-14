import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { StudyLibraryTransfer } from './StudyLibraryTransfer'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import * as storageSafety from '../../lib/storageSafety'

const word = { id: 'word-1', type: 'word', en: 'ability', zh: '能力', chunks: [{ text: 'ability', kind: 'word' }] }
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks() })

test('exports only library entries with a date in the filename', async () => {
  const user = userEvent.setup()
  const download = vi.spyOn(storageSafety, 'downloadJson').mockImplementation(() => {})
  localStorage.setItem(STORAGE_KEYS.studyLibrary, JSON.stringify({ version: 1, entries: [word] }))
  localStorage.setItem(STORAGE_KEYS.progress, '{"private":true}')
  render(<StudyLibraryTransfer onSaved={vi.fn()}/>)
  await user.click(screen.getByRole('button', { name: '导出学习库' }))
  expect(download).toHaveBeenCalledWith(expect.stringMatching(/^lexora-library-\d{4}-\d{2}-\d{2}\.json$/), { version: 1, entries: [word] })
})

test('previews before confirmation, merges duplicates, and rejects invalid input without writing', async () => {
  const user = userEvent.setup()
  const saved = vi.fn()
  const initial = JSON.stringify({ version: 1, entries: [word] })
  localStorage.setItem(STORAGE_KEYS.studyLibrary, initial)
  render(<StudyLibraryTransfer onSaved={saved}/>)
  const input = screen.getByLabelText('选择学习库文件')
  const imported = { version: 1, entries: [{ ...word, id: 'duplicate' }, { id: 'sentence', type: 'sentence', en: 'Hello.', zh: '你好。' }] }
  await user.upload(input, new File([JSON.stringify(imported)], 'library.json', { type: 'application/json' }))
  await screen.findByText('将新增 1 条、跳过 1 条。')
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBe(initial)
  await user.click(screen.getByRole('button', { name: '确认导入' }))
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.studyLibrary)!).entries).toHaveLength(2)
  expect(saved).toHaveBeenCalledOnce()
  const after = localStorage.getItem(STORAGE_KEYS.studyLibrary)
  await user.upload(input, new File(['{broken'], 'invalid.json', { type: 'application/json' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/JSON/))
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBe(after)
})

test('does not overwrite changes made after the preview', async () => {
  const user = userEvent.setup()
  render(<StudyLibraryTransfer onSaved={vi.fn()}/>)
  await user.upload(screen.getByLabelText('选择学习库文件'), new File([JSON.stringify({ version: 1, entries: [word] })], 'library.json', { type: 'application/json' }))
  await screen.findByText('将新增 1 条、跳过 0 条。')
  const other = JSON.stringify({ version: 1, entries: [{ ...word, id: 'other', en: 'other' }] })
  localStorage.setItem(STORAGE_KEYS.studyLibrary, other)
  await user.click(screen.getByRole('button', { name: '确认导入' }))
  expect(screen.getByRole('status').textContent).toMatch(/已改变/)
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBe(other)
})

test('library transfer picker is not an additional keyboard or assistive technology target', () => {
  render(<StudyLibraryTransfer onSaved={vi.fn()}/>)
  const picker = document.querySelector<HTMLInputElement>('input[type="file"]')!
  expect(picker.tabIndex).toBe(-1)
  expect(picker.getAttribute('aria-hidden')).toBe('true')
  expect(screen.getByRole('button', { name: '导入学习库' })).toBeTruthy()
})
