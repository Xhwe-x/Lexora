import { beforeEach, expect, test } from 'vitest'
import { getReviewModel } from './reviewCards'
import { saveSentenceReading } from '../sentences/reading'

beforeEach(() => localStorage.clear())

test('builds grouped sentence cards from the existing sentence-part metadata', () => {
  const model = getReviewModel('I study English every day.', '我每天学习英语。')

  expect(model.fallback).toBe(false)
  expect(model.translation).toBe('我每天学习英语。')
  expect(model.cards.map(card => card.role)).toEqual(['主语', '谓语', '宾语', '状语'])
  expect(model.cards[2]?.words.map(word => word.text)).toEqual(['English'])
  expect(model.cards[3]?.words.map(word => word.text)).toEqual(['every', 'day.'])
  expect(model.cards[3]?.words.every(word => word.ipa && word.zh && word.pos)).toBe(true)
})

test('uses the source Word metadata for a single word without inventing IPA', () => {
  const model = getReviewModel('ability', '能力')

  expect(model.fallback).toBe(false)
  expect(model.cards).toHaveLength(1)
  expect(model.cards[0]?.words).toEqual([{ text: 'ability', ipa: '', zh: '能力', pos: expect.any(String), tone: 'object' }])
})

test('maps adverb metadata to the adverbial tone and keeps a mismatched source id from leaking POS', () => {
  const adverb = getReviewModel('quickly', '快速地', 'quickly')
  expect(adverb.cards[0]?.words[0]).toMatchObject({ zh: '快速地', pos: '副词', tone: 'adverbial' })

  const mismatched = getReviewModel('ability', '正式释义', 'accept')
  expect(mismatched.cards[0]?.words[0]).toMatchObject({ zh: '正式释义', pos: '名词', tone: 'object' })
  expect(mismatched.cards[0]?.words[0]?.pos).not.toBe('动词')
})

test('maps the English adverb POS before the verb substring', () => {
  expect(saveSentenceReading('quickly', {
    translation: '快速移动',
    source: 'local-generator',
    sentenceParts: [{ role: '状语', words: [{ text: 'quickly', ipa: '/ˈkwɪkli/', zh: '快速地', pos: 'adverb' }] }]
  })).toBe(true)

  const model = getReviewModel('quickly', '快速移动')
  expect(model.cards[0]?.words[0]).toMatchObject({ pos: 'adverb', tone: 'adverbial' })
})

test('falls back to plain English and Chinese when no word-level metadata exists', () => {
  const model = getReviewModel('an unlisted sentence.', '未收录句子')

  expect(model).toEqual({ cards: [], translation: '未收录句子', fallback: true })
})

test('builds a custom single-word card from English and Chinese even without IPA or POS', () => {
  const model = getReviewModel('unlisted-token', '未收录词')

  expect(model.fallback).toBe(false)
  expect(model.cards).toEqual([{
    key: 'unlisted-token',
    tone: 'word',
    words: [{ text: 'unlisted-token', ipa: '', zh: '未收录词', pos: '' }]
  }])
})

test('keeps local sentence-reading overrides and their grouping order', () => {
  const custom = {
    sentence: 'I study English every day.',
    source: 'local-generator',
    sentenceParts: [
      { role: '主语', words: [{ text: 'I', ipa: '/aɪ/', zh: '我', pos: '代词' }] },
      { role: '谓语', words: [{ text: 'study', ipa: '/ˈstʌdi/', zh: '学习', pos: '动词' }] },
      { role: '宾语', words: [
        { text: 'English', ipa: '/ˈɪŋɡlɪʃ/', zh: '英语', pos: '名词' },
        { text: 'every', ipa: '/ˈevri/', zh: '每一', pos: '限定词' },
        { text: 'day.', ipa: '/deɪ/', zh: '天', pos: '名词' }
      ] }
    ]
  } as const
  expect(saveSentenceReading(custom.sentence, { sentenceParts: custom.sentenceParts, source: custom.source, translation: '旧翻译' })).toBe(true)

  const model = getReviewModel(custom.sentence, '旧翻译')
  expect(model.translation).toBe('旧翻译')
  expect(model.cards.map(card => card.role)).toEqual(['主语', '谓语', '宾语'])
  expect(model.cards[2]?.words.map(word => word.text)).toEqual(['English', 'every', 'day.'])
})
