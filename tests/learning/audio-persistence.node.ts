import test from 'node:test'
import assert from 'node:assert/strict'

test('audio persistence throttle is pure and allows at most one write per second', async () => {
  let mod: Partial<typeof import('../../src/features/reader/audioPersistence.ts')> = {}
  try {
    mod = await import('../../src/features/reader/audioPersistence.ts')
  } catch {
    // The RED assertion below should identify the missing implementation.
  }

  assert.equal(typeof mod.shouldPersistAudio, 'function', 'shouldPersistAudio should exist')
  assert.equal(mod.shouldPersistAudio?.(null, 0), true)
  assert.equal(mod.shouldPersistAudio?.(0, 999), false)
  assert.equal(mod.shouldPersistAudio?.(0, 1000), true)
  assert.equal(mod.shouldPersistAudio?.(10_000, 10_500), false)
})
