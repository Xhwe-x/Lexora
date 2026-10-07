import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { Vocabulary } from './Vocabulary'
import type { VocabularyFilters } from '../features/words/filter'
import type { Word } from '../features/words/types'

const vocabularyWords: Word[] = [
  { id: 'alpha', en: 'alpha', zh: '甲', example: 'Alpha.', exampleZh: '甲。', level: 'A1', category: '日常', track: 'daily' },
  { id: 'bravo', en: 'bravo', zh: '乙', example: 'Bravo.', exampleZh: '乙。', level: 'A2', category: '学习', track: 'exam' },
  { id: 'charlie', en: 'charlie', zh: '丙', example: 'Charlie.', exampleZh: '丙。', level: 'B1', category: '交流', track: 'shared' }
]

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
  })
})

test('keeps all four vocabulary filters as custom listboxes and forwards their values', async () => {
  const user = userEvent.setup()
  const onFiltersChange = vi.fn<(filters: VocabularyFilters) => void>()
  const { container } = render(<Vocabulary allWords={vocabularyWords} progress={{}} onFiltersChange={onFiltersChange}/>)

  expect(container.querySelector('select')).toBeNull()
  expect(container.querySelector('option')).toBeNull()

  const filters = [
    ['学习状态', '学习中', { status: 'learning' }],
    ['级别', 'A2', { level: 'A2' }],
    ['学习路径', '共享', { track: 'shared' }],
    ['排序方式', '字母顺序', { sort: 'alpha' }]
  ] as const
  for (const [label, option, expected] of filters) {
    await user.click(screen.getByRole('button', { name: label }))
    expect(screen.getByRole('listbox', { name: label })).toBeTruthy()
    expect(screen.getAllByRole('option').length).toBeGreaterThan(1)
    await user.click(screen.getByRole('option', { name: option }))
    expect(onFiltersChange).toHaveBeenLastCalledWith(expect.objectContaining(expected))
    expect(container.querySelector('select')).toBeNull()
  }

  expect(onFiltersChange).toHaveBeenCalledTimes(4)
})
