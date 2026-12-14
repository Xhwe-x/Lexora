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

test('library searches article text, labels completion, and lets users clear an exam route from the same card', async () => {
  const user = userEvent.setup()
  const current = readerContents[0]
  const contents = [{ ...current, text: 'Only here: tremendous.' }, ...readerContents.slice(1)]
  render(<ReaderLibrary contents={contents} currentContent={current}
    document={{ ...makeReaderDocument(current.text, current.title), scrollProgress: 100 }}
    onContinue={vi.fn()} onSelectContent={vi.fn()} onOpenEditor={vi.fn()} onOpenImport={vi.fn()} onUseExample={vi.fn()}/>)
  expect(screen.getByText(/已读完/)).toBeTruthy()
  expect(screen.queryByText(/还剩 0%/)).toBeNull()
  await user.type(screen.getByRole('searchbox'), 'Tremendous')
  expect(screen.getByText('1 篇内容')).toBeTruthy()
  const route = screen.getByRole('button', { name: /^CET-4/ })
  const results = screen.getByRole('heading', { name: '推荐阅读' }).closest('.readerResultsHeading') as HTMLElement
  results.scrollIntoView = vi.fn()
  await user.click(route)
  expect(route.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: '取消筛选：CET-4' })).toBeTruthy()
  expect(results.scrollIntoView).toHaveBeenCalledOnce()
  await user.click(route)
  expect(route.getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByText(`${contents.length} 篇内容`)).toBeTruthy()
})
