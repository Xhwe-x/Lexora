import { normalizeAnswer } from '../../learning/exercises'

export type CharacterDiffKind = 'equal' | 'insert' | 'delete' | 'replace'
export type CharacterDiffSegment = { kind: CharacterDiffKind; expected: string; submitted: string }
export type CharacterDiff = { normalizedExpected: string; normalizedSubmitted: string; segments: CharacterDiffSegment[]; truncated: boolean; simplified?: boolean }
export type LiveCharacterState = { raw: string; normalizedIndex?: number; state: 'normal' | 'match' | 'mismatch' | 'ignored' }

const MAX_ALIGNMENT_CELLS = 65_536
export const MAX_CHARACTER_DIFF_INPUT = 512
export const MAX_LIVE_CHARACTER_INPUT = 256

/** Presentation-only alignment using the same normalization as typing grading. */
export function characterDiff(expected: string, submitted: string): CharacterDiff {
  const truncated = expected.length > MAX_CHARACTER_DIFF_INPUT || submitted.length > MAX_CHARACTER_DIFF_INPUT
  const normalizedExpected = normalizeAnswer(expected.slice(0, MAX_CHARACTER_DIFF_INPUT))
  const normalizedSubmitted = normalizeAnswer(submitted.slice(0, MAX_CHARACTER_DIFF_INPUT))
  const expectedChars = Array.from(normalizedExpected)
  const submittedChars = Array.from(normalizedSubmitted)
  if ((expectedChars.length + 1) * (submittedChars.length + 1) > MAX_ALIGNMENT_CELLS) {
    return { normalizedExpected, normalizedSubmitted, segments: fallbackSegments(normalizedExpected, normalizedSubmitted), truncated, simplified: true }
  }
  const costs = Array.from({ length: expectedChars.length + 1 }, () => Array<number>(submittedChars.length + 1).fill(0))
  for (let i = 0; i <= expectedChars.length; i += 1) costs[i][0] = i
  for (let j = 0; j <= submittedChars.length; j += 1) costs[0][j] = j
  for (let i = 1; i <= expectedChars.length; i += 1) for (let j = 1; j <= submittedChars.length; j += 1) {
    costs[i][j] = expectedChars[i - 1] === submittedChars[j - 1] ? costs[i - 1][j - 1] : Math.min(costs[i - 1][j] + 1, costs[i][j - 1] + 1, costs[i - 1][j - 1] + 1)
  }
  const reversed: CharacterDiffSegment[] = []
  let i = expectedChars.length
  let j = submittedChars.length
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && expectedChars[i - 1] === submittedChars[j - 1] && costs[i][j] === costs[i - 1][j - 1]) { reversed.push({ kind: 'equal', expected: expectedChars[--i], submitted: submittedChars[--j] }); continue }
    if (i > 0 && j > 0 && costs[i][j] === costs[i - 1][j - 1] + 1) { reversed.push({ kind: 'replace', expected: expectedChars[--i], submitted: submittedChars[--j] }); continue }
    if (j > 0 && costs[i][j] === costs[i][j - 1] + 1) { reversed.push({ kind: 'insert', expected: '', submitted: submittedChars[--j] }); continue }
    reversed.push({ kind: 'delete', expected: expectedChars[--i], submitted: '' })
  }
  return { normalizedExpected, normalizedSubmitted, segments: coalesce(reversed.reverse()), truncated }
}

/** Maps raw input glyphs to the normalized expected prefix; colors stay normal unless enabled. */
export function getLiveCharacterStates(expected: string, rawInput: string, enabled = false): LiveCharacterState[] {
  const normalizedExpected = Array.from(normalizeAnswer(expected.slice(0, MAX_LIVE_CHARACTER_INPUT)))
  const rawChars = Array.from(rawInput.slice(0, MAX_LIVE_CHARACTER_INPUT))
  const states: LiveCharacterState[] = rawChars.map(raw => ({ raw, state: enabled ? 'ignored' : 'normal' }))
  let normalizedIndex = 0
  let seenContent = false
  let pendingSpace: number[] = []
  for (let index = 0; index < rawChars.length; index += 1) {
    const raw = rawChars[index]
    if (/[.?!,;:]/.test(raw)) continue
    if (/\s/.test(raw)) { pendingSpace.push(index); continue }
    if (seenContent && pendingSpace.length) {
      const expectedChar = normalizedExpected[normalizedIndex]
      for (const spaceIndex of pendingSpace) states[spaceIndex] = { raw: rawChars[spaceIndex], normalizedIndex, state: enabled ? (expectedChar === ' ' ? 'match' : 'mismatch') : 'normal' }
      normalizedIndex += 1
    }
    pendingSpace = []
    seenContent = true
    const normalized = normalizeAnswer(raw)
    if (!normalized) continue
    const expectedChar = normalizedExpected[normalizedIndex]
    states[index] = { raw, normalizedIndex, state: enabled ? (normalized === expectedChar ? 'match' : 'mismatch') : 'normal' }
    normalizedIndex += 1
  }
  return states
}

function coalesce(segments: CharacterDiffSegment[]): CharacterDiffSegment[] {
  return segments.reduce<CharacterDiffSegment[]>((all, segment) => {
    const previous = all.at(-1)
    if (previous?.kind === segment.kind) { previous.expected += segment.expected; previous.submitted += segment.submitted } else all.push(segment)
    return all
  }, [])
}

function fallbackSegments(expected: string, submitted: string): CharacterDiffSegment[] {
  let prefix = 0
  while (prefix < expected.length && prefix < submitted.length && expected[prefix] === submitted[prefix]) prefix += 1
  const segments: CharacterDiffSegment[] = prefix ? [{ kind: 'equal', expected: expected.slice(0, prefix), submitted: submitted.slice(0, prefix) }] : []
  const remainingExpected = expected.slice(prefix)
  const remainingSubmitted = submitted.slice(prefix)
  if (remainingExpected && remainingSubmitted) segments.push({ kind: 'replace', expected: remainingExpected, submitted: remainingSubmitted })
  else if (remainingExpected) segments.push({ kind: 'delete', expected: remainingExpected, submitted: '' })
  else if (remainingSubmitted) segments.push({ kind: 'insert', expected: '', submitted: remainingSubmitted })
  return segments
}
