import test from 'node:test'
import assert from 'node:assert/strict'
import { getActiveCue, getAudioProgress } from '../../src/features/reader/audioSync.ts'

type AudioSyncModule = typeof import('../../src/features/reader/audioSync.ts')

async function loadAudioSync(): Promise<Partial<AudioSyncModule>> {
  try {
    return await import('../../src/features/reader/audioSync.ts')
  } catch {
    return {}
  }
}

const cues = [
  { id: 'first', startMs: 0, endMs: 1000, text: 'First sentence.' },
  { id: 'second', startMs: 1000, endMs: 3000, text: 'Second sentence.' }
]

test('getActiveCue selects the first, middle and final cue while excluding out-of-range times', () => {
  assert.equal(getActiveCue(cues, -1), undefined)
  assert.equal(getActiveCue(cues, 0)?.id, 'first')
  assert.equal(getActiveCue(cues, 1500)?.id, 'second')
  assert.equal(getActiveCue(cues, 3000), undefined)
  assert.equal(getActiveCue(cues, 10_000), undefined)
})

test('getAudioProgress clamps before, during and after the cue range', () => {
  assert.equal(getAudioProgress(cues, -1), 0)
  assert.equal(getAudioProgress(cues, 0), 0)
  assert.equal(getAudioProgress(cues, 1500), 50)
  assert.equal(getAudioProgress(cues, 3000), 100)
  assert.equal(getAudioProgress(cues, 10_000), 100)
})

test('positionCuesInText maps duplicate cue text to successive occurrences', async () => {
  const mod = await loadAudioSync()
  assert.equal(typeof mod.positionCuesInText, 'function', 'positionCuesInText should exist')
  const text = 'Hello world. Hello world.'
  const positioned = mod.positionCuesInText!(
    text,
    [
      { id: 'first', startMs: 0, endMs: 1000, text: 'Hello world.' },
      { id: 'second', startMs: 1000, endMs: 2000, text: 'Hello world.' }
    ]
  )

  assert.deepEqual(positioned.map(cue => [cue.textStart, cue.textEnd]), [[0, 12], [13, 25]])
})

test('positionCuesInText tolerates light whitespace differences and leaves unmatched cues unpositioned', async () => {
  const mod = await loadAudioSync()
  assert.equal(typeof mod.positionCuesInText, 'function', 'positionCuesInText should exist')
  const positioned = mod.positionCuesInText!('Hello   world.', [
    { id: 'spaces', startMs: 0, endMs: 1000, text: 'Hello world.' },
    { id: 'missing', startMs: 1000, endMs: 2000, text: 'Not in article.' }
  ])

  assert.deepEqual([positioned[0].textStart, positioned[0].textEnd], [0, 14])
  assert.equal(positioned[1].textStart, undefined)
  assert.equal(positioned[1].textEnd, undefined)
})
