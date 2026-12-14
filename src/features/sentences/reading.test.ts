import { expect, test } from 'vitest'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { getPresetSentenceParts } from './parts'
import { loadSentenceReading, saveSentenceReading } from './reading'

class MemoryStorage {
  values = new Map<string, string>()
  getItem = (key: string) => this.values.get(key) ?? null
  setItem = (key: string, value: string) => { this.values.set(key, value) }
}

function raw(storage: MemoryStorage) {
  return storage.values.get(STORAGE_KEYS.sentenceReading)
}

test('translation-only cache records load with the preset parts and can be overridden independently', () => {
  const storage = new MemoryStorage()
  const sentence = 'I study English every day.'
  const preset = getPresetSentenceParts(sentence)!

  expect(saveSentenceReading(sentence, { translation: '我每天都在学习英语。' }, storage).ok).toBe(true)
  expect(loadSentenceReading(sentence, storage)).toMatchObject({
    translation: '我每天都在学习英语。',
    translationEdited: true,
    sentenceParts: preset.sentenceParts,
    source: 'preset'
  })

  const override = preset.sentenceParts.map((group, groupIndex) => groupIndex === 0
    ? { ...group, words: group.words.map(word => ({ ...word, zh: '自定义' })) }
    : group)
  expect(saveSentenceReading(sentence, { sentenceParts: override, source: 'local-generator' }, storage).ok).toBe(true)
  expect(loadSentenceReading(sentence, storage)).toMatchObject({
    translation: '我每天都在学习英语。',
    sentenceParts: override,
    source: 'local-generator'
  })
})

test('saving a translation preserves parts and exact sentence identity prevents cache inheritance', () => {
  const storage = new MemoryStorage()
  const sentence = 'I study English every day.'
  const generated = getPresetSentenceParts(sentence)!.sentenceParts

  expect(saveSentenceReading(sentence, { sentenceParts: generated, source: 'local-generator' }, storage).ok).toBe(true)
  expect(saveSentenceReading(sentence, { translation: '他们读一本书' }, storage).ok).toBe(true)
  expect(loadSentenceReading(sentence, storage).sentenceParts).toEqual(generated)
  expect(loadSentenceReading('i study English every day.', storage).translation).toBeUndefined()
  expect(loadSentenceReading('I study  English every day.', storage).translation).toBeUndefined()
})

test('malformed JSON and schema leave raw records intact and block writes', () => {
  const storage = new MemoryStorage()
  const malformed = '{broken'
  storage.values.set(STORAGE_KEYS.sentenceReading, malformed)

  expect(loadSentenceReading('I study English every day.', storage)).toMatchObject({ writeBlocked: true })
  expect(raw(storage)).toBe(malformed)
  expect(saveSentenceReading('I study English every day.', { translation: '新翻译' }, storage).ok).toBe(false)
  expect(raw(storage)).toBe(malformed)

  const invalidSchema = JSON.stringify({ version: 1, records: [{ sentence: 'I study English every day.', translation: '有效', extra: true }] })
  storage.values.set(STORAGE_KEYS.sentenceReading, invalidSchema)
  expect(loadSentenceReading('I study English every day.', storage)).toMatchObject({ writeBlocked: true })
  expect(raw(storage)).toBe(invalidSchema)
})

test('quota failure keeps the previous saved record unchanged', () => {
  const storage = new MemoryStorage()
  const sentence = 'I study English every day.'
  expect(saveSentenceReading(sentence, { translation: '旧翻译' }, storage).ok).toBe(true)
  const before = raw(storage)
  storage.setItem = () => { throw new Error('quota') }

  expect(saveSentenceReading(sentence, { translation: '新翻译' }, storage).ok).toBe(false)
  expect(raw(storage)).toBe(before)
  expect(loadSentenceReading(sentence, storage).translation).toBe('旧翻译')
})

test('sentence reading storage caps translation-only records at 300', () => {
  const storage = new MemoryStorage()
  for (let index = 0; index < 300; index += 1) {
    expect(saveSentenceReading(`Custom sentence ${index}`, { translation: `翻译 ${index}` }, storage).ok).toBe(true)
  }

  expect(saveSentenceReading('Custom sentence 300', { translation: '翻译 300' }, storage).ok).toBe(false)
  expect(JSON.parse(raw(storage)!).records).toHaveLength(300)
})

test('sentence edits report conflict, quota, and malformed data independently', () => {
  const storage = new MemoryStorage()
  const text = 'Example.'
  const baseline = loadSentenceReading(text, storage)
  saveSentenceReading(text, { translation: '例子。' }, storage)
  expect(saveSentenceReading(text, { translation: '修改' }, storage, baseline)).toMatchObject({ ok: false, code: 'conflict' })
  expect(saveSentenceReading(text, { translation: '' }, storage)).toMatchObject({ ok: false, code: 'invalid' })
  storage.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
  expect(saveSentenceReading(text, { translation: '修改' }, storage)).toMatchObject({ ok: false, code: 'quota' })
})

test('runtime quota errors named only in their message still report a quota failure', () => {
  const storage = { getItem: () => null, setItem: () => { throw new Error('storage quota exceeded') } }
  expect(saveSentenceReading('Keep a note.', { translation: '记一笔。' }, storage)).toMatchObject({ ok: false, code: 'quota' })
})
