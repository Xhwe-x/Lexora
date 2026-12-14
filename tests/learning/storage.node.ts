import test from 'node:test'
import assert from 'node:assert/strict'

test('storage key registry includes every reset-sensitive Lexora record', async () => {
  let mod: Partial<typeof import('../../src/lib/storageKeys.ts')> = {}
  try {
    mod = await import('../../src/lib/storageKeys.ts')
  } catch {
    // The RED assertion below should identify the missing implementation.
  }

  assert.equal(typeof mod.STORAGE_KEYS, 'object', 'STORAGE_KEYS should exist')
  assert.equal(mod.STORAGE_KEYS?.readerReviewPack, 'lexora:reader-review-pack')
  assert.equal(mod.STORAGE_KEYS?.activeSession, 'lexora:active-session')
  assert.equal(mod.STORAGE_KEYS?.manualSession, 'lexora:manual-practice-session')
  assert.equal(mod.STORAGE_KEYS?.immersivePreferences, 'lexora.practice.immersive.v1')
  assert.equal(mod.STORAGE_KEYS?.immersiveMeta, 'lexora.practice.immersive.meta.v1')
  assert.equal(mod.STORAGE_KEYS?.placementProfile, 'lexora:placement-profile')
  assert.equal(mod.STORAGE_KEYS?.progress, 'lexora:word-progress')
  assert.equal(mod.STORAGE_KEYS?.dailyPlan, 'lexora:daily-plan')
  assert.equal(mod.STORAGE_KEYS?.dailyCompletion, 'lexora:daily-completion')
})
