import test from 'node:test'
import assert from 'node:assert/strict'
import { recordSessionAttempt, summarizeSessionResults } from '../../src/learning/sessionResults.ts'
import type { SessionItem } from '../../src/learning/types.ts'

function item(overrides: Partial<SessionItem>): SessionItem {
  return {
    id: 'new:ability:choice:0:0',
    wordId: 'ability',
    exerciseType: 'choice',
    source: 'new',
    attempt: 0,
    earliestStep: 0,
    core: true,
    ...overrides
  }
}

test('session summary separates completed steps, graded attempts, first pass, errors and retries', () => {
  let results = {}
  results = recordSessionAttempt(results, item({ id: 'intro', exerciseType: 'intro' }), true)
  results = recordSessionAttempt(results, item({ id: 'choice-first' }), true)
  results = recordSessionAttempt(results, item({ id: 'typing-second', exerciseType: 'typing' }), false)
  results = recordSessionAttempt(results, item({
    id: 'retry-typing',
    exerciseType: 'typing',
    source: 'retry',
    attempt: 1,
    earliestStep: 2,
    core: false
  }), true)

  const summary = summarizeSessionResults(results)

  assert.equal(summary.stepsCompleted ?? summary.coreAttempts, 3)
  assert.equal(summary.gradedAttempts, 3)
  assert.equal(summary.firstPassCorrect, 1)
  assert.equal(summary.wordsWithErrors, 1)
  assert.equal(summary.retryAttempts, 1)
})

test('counts only the first core graded item per word as first-pass correct', () => {
  let results = {}
  results = recordSessionAttempt(results, item({ id: 'choice-core', exerciseType: 'choice' }), true)
  results = recordSessionAttempt(results, item({ id: 'typing-core', exerciseType: 'typing' }), true)

  const summary = summarizeSessionResults(results)

  assert.equal(summary.firstPassCorrect, 1)
  assert.equal(summary.gradedAttempts, 2)
  assert.equal(summary.wordsWithErrors, 0)
})

test('producer attempts produce an accurate retry-aware session summary', () => {
  let results = {}
  results = recordSessionAttempt(results, item({ id: 'choice-core', exerciseType: 'choice' }), false)
  results = recordSessionAttempt(results, item({ id: 'typing-retry', exerciseType: 'typing', source: 'retry', attempt: 1, earliestStep: 2, core: false }), true)
  results = recordSessionAttempt(results, item({ id: 'choice-retry', exerciseType: 'choice', source: 'retry', attempt: 2, earliestStep: 4, core: false }), true)

  assert.deepEqual(summarizeSessionResults(results), {
    coreAttempts: 1,
    firstTryCorrect: 0,
    errorAttempts: 1,
    retryAttempts: 2,
    retriedWords: 1,
    weakWordIds: ['ability'],
    stepsCompleted: 1,
    gradedAttempts: 3,
    firstPassCorrect: 0,
    wordsWithErrors: 1
  })
})
