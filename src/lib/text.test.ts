import { expect, test } from 'vitest'
import { stripTrailingChineseFullStops } from './text'

test('strips one or more trailing Chinese full stops', () => {
  expect(stripTrailingChineseFullStops('你好。')).toBe('你好')
  expect(stripTrailingChineseFullStops('你好。。')).toBe('你好')
})

test('preserves interior full stops and trailing question marks', () => {
  expect(stripTrailingChineseFullStops('你好。世界。')).toBe('你好。世界')
  expect(stripTrailingChineseFullStops('你好？')).toBe('你好？')
})
