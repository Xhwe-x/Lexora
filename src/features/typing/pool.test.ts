import { expect, test } from 'vitest'
import { getTypingPool } from './pool'
import type { Word } from '../words/types'

function word(id: string, level: Word['level'], en = id): Word {
  return { id, en, zh: id, example: `${en}.`, exampleZh: `${id}。`, level, category: '学习' }
}

test('getTypingPool keeps the first occurrence order while deduplicating and filtering levels', () => {
  const firstA2 = word('shared', 'A2', 'first')
  const duplicateA1 = word('shared', 'A1', 'duplicate')
  const secondA1 = word('second', 'A1')
  const thirdB1 = word('third', 'B1')

  expect(getTypingPool([firstA2, duplicateA1, secondA1, thirdB1], 'all')).toEqual([firstA2, secondA1, thirdB1])
  expect(getTypingPool([firstA2, duplicateA1, secondA1, thirdB1], 'A1')).toEqual([duplicateA1, secondA1])
  expect(getTypingPool([firstA2, duplicateA1, secondA1, thirdB1], 'B1')).toEqual([thirdB1])
})
