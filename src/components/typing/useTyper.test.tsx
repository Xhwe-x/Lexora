import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { useTyper } from './useTyper'

function Harness() {
  const typer = useTyper('cat dog')
  return <>
    <output aria-label="word-index">{typer.state.currentWordIndex}</output>
    <output aria-label="typed">{typer.state.accepted.join('|')}</output>
    <output aria-label="errors">{typer.state.errors}</output>
    <button type="button" onClick={() => typer.input('cat')}>type-first</button>
    <button type="button" onClick={() => typer.input('cat dog')}>type-batched</button>
    <button type="button" onClick={() => typer.input('x')}>wrong</button>
    <button type="button" onClick={() => typer.input(' dog')}>type-second</button>
    <button type="button" onClick={() => typer.backspace()}>backspace</button>
  </>
}

test('keeps the reducer source minimal while deriving legacy progress for callers', () => {
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: 'type-first' }))
  expect(screen.getByLabelText('word-index').textContent).toBe('1')
  expect(screen.getByLabelText('typed').textContent).toBe('cat|')
  expect(screen.getByLabelText('errors').textContent).toBe('0')
})

test('rejects wrong input and applies same-press previous-word backspace', () => {
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: 'wrong' }))
  expect(screen.getByLabelText('errors').textContent).toBe('1')
  expect(screen.getByLabelText('typed').textContent).toBe('|')

  fireEvent.click(screen.getByRole('button', { name: 'type-first' }))
  fireEvent.click(screen.getByRole('button', { name: 'type-second' }))
  fireEvent.click(screen.getByRole('button', { name: 'backspace' }))
  expect(screen.getByLabelText('word-index').textContent).toBe('1')
  expect(screen.getByLabelText('typed').textContent).toBe('cat|do')
})

test('accepts a batched multi-key input atomically across word boundaries', () => {
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: 'type-batched' }))

  expect(screen.getByLabelText('word-index').textContent).toBe('2')
  expect(screen.getByLabelText('typed').textContent).toBe('cat|dog')
  expect(screen.getByLabelText('errors').textContent).toBe('0')
})
