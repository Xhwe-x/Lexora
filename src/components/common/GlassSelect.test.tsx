import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { GlassSelect } from './GlassSelect'
import { Modal } from './Modal'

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

function ManyOptionHarness() {
  const [value, setValue] = useState('option-0')
  const options = Array.from({ length: 8 }, (_, index) => ({ value: `option-${index}`, label: `选项 ${index + 1}` }))
  return <GlassSelect id="geometry-select" label="几何状态" value={value} onChange={setValue} options={options}/>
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

test('keeps a narrow viewport menu inside the document client width', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 320 })
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 320 })
  render(<Harness />)
  const trigger = screen.getByRole('button', { name: '状态' })
  vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({ left: 280, top: 24, right: 320, bottom: 68, width: 40, height: 44, x: 280, y: 24, toJSON: () => ({}) } as DOMRect)

  fireEvent.click(trigger)
  const listbox = screen.getByRole('listbox', { name: '状态' })
  const right = Number.parseFloat(listbox.style.left) + Number.parseFloat(listbox.style.width)
  expect(right).toBeLessThanOrEqual(document.documentElement.clientWidth - 8)
})

test('short viewport limits menu height while retaining every option and closes cleanly after resize', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 640 })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 260 })
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 640 })
  render(<ManyOptionHarness />)
  const trigger = screen.getByRole('button', { name: '几何状态' })
  vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({ left: 80, top: 200, right: 240, bottom: 244, width: 160, height: 44, x: 80, y: 200, toJSON: () => ({}) } as DOMRect)

  fireEvent.click(trigger)
  const listbox = screen.getByRole('listbox', { name: '几何状态' })
  expect(Number.parseFloat(listbox.style.maxHeight)).toBeLessThanOrEqual(185)
  expect(within(listbox).getAllByRole('option')).toHaveLength(8)

  fireEvent(window, new Event('resize'))
  fireEvent.keyDown(listbox, { key: 'Escape' })
  expect(screen.queryByRole('listbox', { name: '几何状态' })).toBeNull()
  expect(document.activeElement).toBe(trigger)
})

test('a single outside pointer click closes only the GlassSelect, not its parent modal', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<Modal open onClose={onClose} ariaLabel="Parent dialog"><Harness/></Modal>)
  const dialog = screen.getByRole('dialog', { name: 'Parent dialog' })
  const trigger = within(dialog).getByRole('button', { name: '状态' })
  const backdrop = dialog.parentElement!
  await user.click(trigger)
  expect(screen.getByRole('listbox')).toBeTruthy()

  await user.click(backdrop)
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(onClose).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(trigger)
  await user.click(backdrop)
  expect(onClose).toHaveBeenCalledTimes(1)
})
