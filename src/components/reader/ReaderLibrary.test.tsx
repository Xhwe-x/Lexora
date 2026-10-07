import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { ReaderLibrary } from './ReaderLibrary'
import { readerContents } from '../../features/reader/catalog'
import { makeReaderDocument } from '../../features/reader/state'

test('mobile filter sheet applies a filter and returns focus to its trigger', async () => {
  const user = userEvent.setup()
  const currentContent = readerContents[0]
  render(<ReaderLibrary
    contents={readerContents.slice(0, 2)}
    currentContent={currentContent}
    document={makeReaderDocument(currentContent.text, currentContent.title)}
    onContinue={vi.fn()}
    onSelectContent={vi.fn()}
    onOpenEditor={vi.fn()}
    onOpenImport={vi.fn()}
    onUseExample={vi.fn()}
    importTriggerRef={{ current: null }}
  />)

  const trigger = screen.getByRole('button', { name: '筛选' })
  await user.click(trigger)
  const dialog = screen.getByRole('dialog', { name: '筛选阅读内容' })
  const level = within(dialog).getByRole('button', { name: '难度' })
  await user.click(level)
  await user.click(screen.getByRole('option', { name: 'A1' }))
  expect(level.textContent).toContain('A1')
  expect(within(dialog).getByRole('button', { name: /查看 0 篇内容/ })).not.toBeNull()

  await user.click(within(dialog).getByRole('button', { name: /查看 0 篇内容/ }))
  expect(screen.queryByRole('dialog', { name: '筛选阅读内容' })).toBeNull()
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(document.activeElement).toBe(trigger)
  expect(screen.getByText('没有符合当前筛选的内容。')).not.toBeNull()
})

test('desktop reader filters use the custom listbox and preserve the selected value', async () => {
  const user = userEvent.setup()
  const currentContent = readerContents[0]
  render(<ReaderLibrary
    contents={readerContents.slice(0, 2)}
    currentContent={currentContent}
    document={makeReaderDocument(currentContent.text, currentContent.title)}
    onContinue={vi.fn()}
    onSelectContent={vi.fn()}
    onOpenEditor={vi.fn()}
    onOpenImport={vi.fn()}
    onUseExample={vi.fn()}
    importTriggerRef={{ current: null }}
  />)

  const direction = screen.getByRole('radiogroup', { name: '阅读方向' })
  expect(within(direction).getByRole('radio', { name: '全部' }).getAttribute('aria-checked')).toBe('true')
  const kind = screen.getByRole('button', { name: '类型' })
  await user.click(kind)
  expect(screen.getByRole('listbox', { name: '类型' })).not.toBeNull()
  expect(document.querySelector('select')).toBeNull()
  expect(document.querySelector('option')).toBeNull()
  await user.click(screen.getByRole('option', { name: '故事' }))

  expect(kind.textContent).toContain('故事')
  expect(screen.queryByRole('listbox', { name: '类型' })).toBeNull()
})
