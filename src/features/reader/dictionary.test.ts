import { expect, test } from 'vitest'
import type { Word } from '../words/types'
import { findReaderWord } from './dictionary'

const dictionary = new Map(['ability', 'box', 'card', 'read', 'run', 'hope', 'try', 'stop', 'watch', 'new', 'news']
  .map(en => [en, { en } as Word]))

test.each([
  ['abilities', 'ability'], ['boxes', 'box'], ['cards', 'card'], ['reading', 'read'],
  ['running', 'run'], ['hoping', 'hope'], ['tried', 'try'], ['stopped', 'stop'],
  ['watches', 'watch'], ['news', 'news'], ['unlisted', undefined]
])('looks up %s locally with exact match taking precedence', (token, expected) => {
  expect(findReaderWord(dictionary, token!)?.en).toBe(expected)
})

test.each([
  ['USES', 'use'], ['Used', 'use'], ['using', 'use'], ['wrote', 'write'], ['CHOSE', 'choose'],
  ['forgot', 'forget'], ['left', 'leave'], ['spent', 'spend'], ['understood', 'understand'],
  ['built', 'build'], ['spoken', 'speak'], ['brought', 'bring'], ['began', 'begin'],
  ['felt', 'feel'], ['kept', 'keep'], ['meant', 'mean']
])('matches %s to the attested local headword %s, not a shorter stem', (token, headword) => {
  const local = new Map(['us', headword].map(en => [en, { en } as Word]))
  expect(findReaderWord(local, token)?.en).toBe(headword)
  local.set(token.toLowerCase(), { en: 'exact' } as Word)
  expect(findReaderWord(local, token)?.en).toBe('exact')
})

test.each([['spoke', 'speak'], ['written', 'write'], ['chosen', 'choose'], ['forgotten', 'forget']])(
  'looks up additional local irregular %s as %s', (token, headword) => {
    const local = new Map([[headword, { en: headword } as Word]])
    expect(findReaderWord(local, token)?.en).toBe(headword)
  }
)
