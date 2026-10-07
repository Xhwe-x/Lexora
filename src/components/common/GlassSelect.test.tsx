import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { GlassSelect } from './GlassSelect'

function Harness() {
  const [value, setValue] = useState('all')
  return <>
    <GlassSelect
      id="test-select"
      label="状态"
      value={value}
      onChange={setValue}
      options={[{ value: 'all', label: '全部' }, { value: 'learning', label: '学习中' }, { value: 'known', label: '较稳定' }]}
    />
    <output aria-label="当前状态">{value}</output>
  </>
}

test('opens a themed listbox with a selected option and supports keyboard selection', async () => {
  const user = userEvent.setup()
  render(<Harness />)

  const trigger = screen.getByRole('button', { name: '状态' })
  await user.click(trigger)

  const listbox = screen.getByRole('listbox', { name: '状态' })
  expect(listbox).not.toBeNull()
  expect(document.documentElement.dataset.glassOverlay).toBe('true')
  expect(screen.getByRole('option', { name: '全部' }).getAttribute('aria-selected')).toBe('true')

  await user.keyboard('{ArrowDown}{Enter}')
  expect(screen.getByLabelText('当前状态').textContent).toBe('learning')
  expect(screen.queryByRole('listbox', { name: '状态' })).toBeNull()
  expect(document.activeElement).toBe(trigger)
  expect(document.documentElement.dataset.glassOverlay).toBeUndefined()
})

test('supports arrow navigation, Escape focus return, and outside click close', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const trigger = screen.getByRole('button', { name: '状态' })

  await user.click(trigger)
  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
  expect(screen.getByLabelText('当前状态').textContent).toBe('known')

  await user.click(trigger)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('listbox', { name: '状态' })).toBeNull()
  expect(document.activeElement).toBe(trigger)
  expect(document.documentElement.dataset.glassOverlay).toBeUndefined()

  await user.click(trigger)
  await user.click(document.body)
  expect(screen.queryByRole('listbox', { name: '状态' })).toBeNull()
  expect(document.documentElement.dataset.glassOverlay).toBeUndefined()
})

test('exposes combobox state and supports Home/End plus Space selection', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const trigger = screen.getByRole('button', { name: '状态' })

  expect(trigger.getAttribute('aria-haspopup')).toBe('listbox')
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(trigger.getAttribute('aria-controls')).toContain('test-select-listbox')

  trigger.focus()
  await user.keyboard(' ')
  const listbox = screen.getByRole('listbox', { name: '状态' })
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(listbox.getAttribute('aria-activedescendant')).toContain('test-select-listbox-option-0')

  listbox.focus()
  await user.keyboard('{Home}')
  expect(listbox.getAttribute('aria-activedescendant')).toContain('test-select-listbox-option-0')
  await user.keyboard('{End}')
  expect(listbox.getAttribute('aria-activedescendant')).toContain('test-select-listbox-option-2')
  await user.keyboard('{Enter}')
  expect(screen.getByLabelText('当前状态').textContent).toBe('known')
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(trigger)
  expect(document.documentElement.dataset.glassOverlay).toBeUndefined()
})

test('collapses the portal before focus leaves on Tab', async () => {
  render(<Harness />)
  const trigger = screen.getByRole('button', { name: '状态' })

  fireEvent.click(trigger)
  fireEvent.keyDown(trigger, { key: 'Tab' })
  expect(screen.queryByRole('listbox', { name: '状态' })).toBeNull()
  expect(document.activeElement).toBe(trigger)
})

test('focuses the portal synchronously after opening before a frame can run', () => {
  render(<Harness />)
  const trigger = screen.getByRole('button', { name: '状态' })

  fireEvent.click(trigger)

  expect(document.activeElement).toBe(screen.getByRole('listbox', { name: '状态' }))
})

test('closes and restores focus on an immediate trigger Tab without waiting for a frame', () => {
  render(<Harness />)
  const trigger = screen.getByRole('button', { name: '状态' })

  fireEvent.click(trigger)
  fireEvent.keyDown(trigger, { key: 'Tab' })

  expect(screen.queryByRole('listbox', { name: '状态' })).toBeNull()
  expect(document.activeElement).toBe(trigger)
})

test('uses the custom listbox only and does not render native select options', async () => {
  const user = userEvent.setup()
  const { container } = render(<Harness />)
  const trigger = screen.getByRole('button', { name: '状态' })

  expect(container.querySelector('select')).toBeNull()
  expect(container.querySelector('option')).toBeNull()
  await user.click(trigger)
  expect(screen.getByRole('listbox', { name: '状态' })).toBeTruthy()
  expect(container.querySelector('select')).toBeNull()
  expect(document.body.querySelectorAll('select')).toHaveLength(0)
  expect(screen.getAllByRole('option')).toHaveLength(3)
})
