import { expect, test } from 'vitest'
import { capitalizeSentenceInitial, stripTrailingChineseFullStops } from './text'

test('strips one or more trailing Chinese full stops', () => {
  expect(stripTrailingChineseFullStops('你好。')).toBe('你好')
  expect(stripTrailingChineseFullStops('你好。。')).toBe('你好')
})

test('preserves interior full stops and trailing question marks', () => {
  expect(stripTrailingChineseFullStops('你好。世界。')).toBe('你好。世界')
  expect(stripTrailingChineseFullStops('你好？')).toBe('你好？')
})

test('capitalizes only a display sentence initial after whitespace or an opening quote', () => {
  expect(capitalizeSentenceInitial(' i study English.')).toBe(' I study English.')
  expect(capitalizeSentenceInitial('"i study English."')).toBe('"I study English."')
  expect(capitalizeSentenceInitial('i study english every day.')).toBe('I study english every day.')
  expect(capitalizeSentenceInitial('3 days later')).toBe('3 days later')
})
