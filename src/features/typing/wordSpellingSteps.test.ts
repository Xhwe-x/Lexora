import { expect, test } from 'vitest'
import { getWordSpellingSteps } from './wordSpellingSteps'
import type { Word } from '../words/types'

const word: Word = {
  id: 'ability', en: 'ability', zh: '能力', example: 'Practice improves your ability to speak.', exampleZh: '练习提高你的口语能力。', level: 'A2', category: '学习',
  collocations: ['ability', 'improve your ability', 'ability to do sth', 'build __ ability', '... ability']
}

test('selects the first complete collocation containing the target and preserves the example step', () => {
  expect(getWordSpellingSteps(word)).toEqual([
    { kind: 'collocation', label: '搭配拼写', english: 'improve your ability' },
    { kind: 'example', label: '例句拼写', english: word.example, chinese: word.exampleZh }
  ])
})

test('missing or placeholder material does not fabricate follow-up steps', () => {
  expect(getWordSpellingSteps({ ...word, collocations: ['ability to do sth', '... ability'], example: ' ' })).toEqual([])
  expect(getWordSpellingSteps({ ...word, collocations: undefined, example: '' })).toEqual([])
})
