import { describe, expect, test } from 'vitest'
import { blankSnapshot, type StudySnapshot } from './library'
import { loadStudy, saveStudy, type StudyStorage } from './storage'

class MemoryStorage implements StudyStorage {
  values = new Map<string, string>()
  failRead = false
  failWrite = false
  getItem(key: string) { if (this.failRead) throw new Error('read'); return this.values.get(key) ?? null }
  setItem(key: string, value: string) { if (this.failWrite) throw new Error('quota'); this.values.set(key, value) }
}

const valid: StudySnapshot = {
  version: 1,
  entries: [{ id: 'word-1', type: 'word', en: 'ability', zh: '能力' }]
}

describe('study storage', () => {
  test('round-trips valid snapshots and supports optimistic expected snapshots', () => {
    const storage = new MemoryStorage()
    expect(saveStudy(valid, storage)).toEqual({ ok: true })
    expect(loadStudy(storage)).toEqual({ snapshot: valid, writeBlocked: false })
    const next = { ...valid, entries: [...valid.entries, { id: 'phrase-1', type: 'phrase' as const, en: 'take a break', zh: '休息一下' }] }
    expect(saveStudy(next, storage, valid)).toEqual({ ok: true })
    expect(loadStudy(storage).snapshot).toEqual(next)
    expect(saveStudy(valid, storage, valid)).toMatchObject({ ok: false, code: 'conflict' })
    expect(loadStudy(storage).snapshot).toEqual(next)
  })

  test('malformed JSON and invalid snapshots preserve raw storage and block writes', () => {
    const storage = new MemoryStorage()
    storage.values.set('lexora:study-library-v1', '{broken')
    const malformed = loadStudy(storage)
    expect(malformed.snapshot).toEqual(blankSnapshot())
    expect(malformed.writeBlocked).toBe(true)
    expect(malformed.issue).toContain('JSON')
    expect(saveStudy(valid, storage)).toMatchObject({ ok: false, code: 'invalid' })
    expect(storage.values.get('lexora:study-library-v1')).toBe('{broken')

    storage.values.set('lexora:study-library-v1', JSON.stringify({ version: 1, entries: [{ id: 'broken' }] }))
    expect(loadStudy(storage).writeBlocked).toBe(true)
  })

  test('read and quota failures fail closed without overwriting data', () => {
    const storage = new MemoryStorage()
    storage.failRead = true
    expect(loadStudy(storage).writeBlocked).toBe(true)
    expect(saveStudy(valid, storage)).toMatchObject({ ok: false, code: 'unavailable' })
    expect(saveStudy({ version: 1, entries: Array(501).fill(valid.entries[0]) }, storage)).toMatchObject({ ok: false, code: 'limit' })
    storage.failRead = false
    expect(saveStudy(valid, storage)).toEqual({ ok: true })
    const before = storage.values.get('lexora:study-library-v1')
    storage.failWrite = true
    expect(saveStudy({ ...valid, entries: [] }, storage)).toMatchObject({ ok: false, code: 'quota' })
    expect(storage.values.get('lexora:study-library-v1')).toBe(before)
  })
})
