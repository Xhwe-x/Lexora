import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { useImmersivePractice } from './useImmersivePractice'

const KEY = 'lexora.practice.immersive.meta.v1'
const validMark = { id: 'kept', text: 'ability', zh: '能力', type: 'word', kind: 'new', updatedAt: 1 }
const malformed = { id: '', text: 7, zh: '坏数据', type: 'word', kind: 'new', updatedAt: -1 }

function Probe() {
  const practice = useImmersivePractice()
  function fill() {
    for (let index = 0; index < 81; index += 1) {
      practice.mark({ id: `mark-${index}`, text: `word-${index}`, zh: '词', type: 'word', kind: 'new' })
      practice.record({ id: `metric-${index}`, text: `word-${index}`, zh: '词', type: 'word', mode: 'normal', elapsedMs: index, errors: 0, typedCount: index, revealed: false })
    }
  }
  return <>
    <output data-testid="mark-count">{practice.marks.length}</output>
    <output data-testid="metric-count">{practice.metrics.length}</output>
    <button type="button" onClick={fill}>填充</button>
  </>
}

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

test('filters malformed metadata without erasing the original stored payload on mount', () => {
  const stored = JSON.stringify({ preserve: 'bad-field', marks: [malformed, validMark], metrics: [{ nope: true }] })
  localStorage.setItem(KEY, stored)

  render(<Probe />)

  expect(screen.getByTestId('mark-count').textContent).toBe('1')
  expect(screen.getByTestId('metric-count').textContent).toBe('0')
  expect(localStorage.getItem(KEY)).toBe(stored)
})

test('metadata producers keep only the newest eighty marks and metrics', () => {
  render(<Probe />)

  fireEvent.click(screen.getByRole('button', { name: '填充' }))

  const stored = JSON.parse(localStorage.getItem(KEY)!) as { marks: unknown[]; metrics: unknown[] }
  expect(stored.marks).toHaveLength(80)
  expect(stored.metrics).toHaveLength(80)
  expect((stored.marks[0] as { id: string }).id).toBe('mark-80')
  expect((stored.metrics[0] as { id: string }).id).toBe('metric-80')
})
