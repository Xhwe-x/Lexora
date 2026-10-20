import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import { WordSlot } from './WordSlot'

test('renders blank todo slots with target-length CSS metadata and no hint glyph', () => {
  const { container } = render(<WordSlot target="minute" typed="" state="todo" hint="" />)
  const slot = container.querySelector('.immersiveWordSlot') as HTMLElement

  expect(slot.dataset.state).toBe('todo')
  expect(slot.style.getPropertyValue('--n')).toBe('6')
  expect(container.querySelector('.immersiveWordSlotTyped')).toBeNull()
  expect(container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('')
})

test('shows the typed prefix and keeps the active state separate from done state', () => {
  const { container, rerender } = render(<WordSlot target="give" typed="gi" state="active" hint="" />)
  const slot = container.querySelector('.immersiveWordSlot') as HTMLElement
  expect(slot.dataset.state).toBe('active')
  expect(container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('gi')

  rerender(<WordSlot target="give" typed="give" state="done" hint="" />)
  expect(container.querySelector<HTMLElement>('.immersiveWordSlot')?.dataset.state).toBe('done')
  expect(container.querySelector('.immersiveWordSlotTyped')?.textContent).toBe('give')
})

test('renders an explicit hint only when supplied by the active preference mode', () => {
  const { container } = render(<WordSlot target="give" typed="" state="active" hint="g" />)
  expect(container.querySelector('.immersiveWordSlotHint')?.textContent).toBe('g')
})

