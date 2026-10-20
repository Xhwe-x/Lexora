import { expect, test } from 'vitest'
import { exampleAnalysisBySentence, getExampleAnalysis } from './exampleAnalysis'

test('getExampleAnalysis returns exact sentence spans as an unreviewed draft', () => {
  const expected = [
    ['Practice improves your ability to speak.', [['Practice', 'subject'], ['improves', 'predicate'], ['your ability', 'object'], ['to speak.', 'modifier']]],
    ['I accept your suggestion.', [['I', 'subject'], ['accept', 'predicate'], ['your suggestion.', 'object']]],
    ['Small steps help you achieve big goals.', [['Small steps', 'subject'], ['help', 'predicate'], ['you', 'object'], ['achieve big goals.', 'complement']]],
    ['She gave me useful advice.', [['She', 'subject'], ['gave', 'predicate'], ['me', 'indirect-object'], ['useful advice.', 'direct-object']]],
    ['Do not be afraid to make mistakes.', [['Do not be', 'predicate'], ['afraid', 'predicative'], ['to make mistakes.', 'complement']]],
    ['I agree with your idea.', [['I', 'subject'], ['agree', 'predicate'], ['with your idea.', 'complement']]]
  ] as const

  expect(Object.keys(exampleAnalysisBySentence)).toHaveLength(expected.length)
  for (const [sentence, roles] of expected) {
    const analysis = getExampleAnalysis(sentence)
    expect(analysis).toMatchObject({ sentence, reviewed: false })
    expect(analysis?.spans.map(({ text, kind }) => [text, kind])).toEqual(roles)
    expect(analysis?.spans.every(span => sentence.slice(span.start, span.end) === span.text)).toBe(true)
  }
})

test('getExampleAnalysis does not infer roles for unknown or non-exact sentences', () => {
  expect(getExampleAnalysis('Practice improves your ability to speak')).toBeUndefined()
  expect(getExampleAnalysis('An unknown sentence.')).toBeUndefined()
  expect(getExampleAnalysis('constructor')).toBeUndefined()
  expect(getExampleAnalysis('toString')).toBeUndefined()
})

