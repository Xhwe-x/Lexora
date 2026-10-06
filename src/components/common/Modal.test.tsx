import { useRef, useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { Modal } from './Modal'

function Harness() {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  return <>
    <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>Open modal</button>
    <Modal open={open} onClose={() => setOpen(false)} triggerRef={triggerRef} ariaLabel="Test modal">
      <button type="button">First action</button>
      <button type="button">Last action</button>
    </Modal>
  </>
}

function BoundaryHarness({ backdropClosable = true }: { backdropClosable?: boolean }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  return <>
    <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>Open boundary modal</button>
    <Modal open={open} onClose={() => setOpen(false)} triggerRef={triggerRef} ariaLabel="Boundary modal" backdropClosable={backdropClosable}>
      <button type="button">Confirm</button>
      <button type="button">Cancel</button>
    </Modal>
  </>
}

test('Modal traps Tab, closes on Escape, and restores the trigger focus', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const trigger = screen.getByRole('button', { name: 'Open modal' })
  await user.click(trigger)

  expect(screen.getByRole('dialog', { name: 'Test modal' })).not.toBeNull()
  expect(document.documentElement.dataset.glassOverlay).toBe('true')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'First action' }))
  await user.tab({ shift: true })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Last action' }))
  await user.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'First action' }))

  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Test modal' }), { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'Test modal' })).toBeNull()
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(document.activeElement).toBe(trigger)
  expect(document.documentElement.dataset.glassOverlay).toBeUndefined()
})

test('Modal closes only at the backdrop boundary when enabled and releases overlay state', async () => {
  const user = userEvent.setup()
  const { rerender } = render(<BoundaryHarness />)
  const trigger = screen.getByRole('button', { name: 'Open boundary modal' })
  await user.click(trigger)
  const dialog = screen.getByRole('dialog', { name: 'Boundary modal' })
  const backdrop = dialog.parentElement!

  await user.click(screen.getByRole('button', { name: 'Confirm' }))
  expect(screen.getByRole('dialog', { name: 'Boundary modal' })).not.toBeNull()
  expect(document.documentElement.dataset.glassOverlay).toBe('true')
  fireEvent.mouseDown(backdrop)
  expect(screen.queryByRole('dialog', { name: 'Boundary modal' })).toBeNull()
  expect(document.documentElement.dataset.glassOverlay).toBeUndefined()

  rerender(<BoundaryHarness backdropClosable={false} />)
  const disabledBoundaryTrigger = screen.getByRole('button', { name: 'Open boundary modal' })
  await user.click(disabledBoundaryTrigger)
  const disabledBoundaryDialog = screen.getByRole('dialog', { name: 'Boundary modal' })
  fireEvent.mouseDown(disabledBoundaryDialog.parentElement!)
  expect(screen.getByRole('dialog', { name: 'Boundary modal' })).not.toBeNull()
  fireEvent.keyDown(disabledBoundaryDialog, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'Boundary modal' })).toBeNull()
  expect(document.documentElement.dataset.glassOverlay).toBeUndefined()
})
