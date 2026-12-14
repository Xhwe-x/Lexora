import { useEffect, useRef, useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { GlassSelect } from './GlassSelect'
import { Modal } from './Modal'
import { registerOverlay } from './glassOverlay'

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

function DisclosureHarness() {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  return <>
    <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>Open disclosure modal</button>
    <Modal open={open} onClose={() => setOpen(false)} triggerRef={triggerRef} ariaLabel="Disclosure modal">
      <details>
        <summary>More details</summary>
        <button type="button">Closed child action</button>
      </details>
      <button type="button">Final action</button>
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

test('Modal includes the native summary in the focus trap and skips closed disclosure descendants', async () => {
  const user = userEvent.setup()
  render(<DisclosureHarness />)
  await user.click(screen.getByRole('button', { name: 'Open disclosure modal' }))

  const summary = screen.getByText('More details')
  const final = screen.getByRole('button', { name: 'Final action' })
  const closedChild = screen.getByRole('button', { name: 'Closed child action' })
  summary.focus()
  expect(document.activeElement).toBe(summary)
  await user.tab()
  expect(document.activeElement).toBe(final)
  expect(document.activeElement).not.toBe(closedChild)

  await user.click(summary)
  await user.tab()
  expect(document.activeElement).toBe(closedChild)
})

test('full-screen portal mounts select and dialog together; Escape closes only the select first', async () => {
  const user = userEvent.setup(), close = () => {}
  const fullscreen = document.createElement('div')
  document.body.appendChild(fullscreen)
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: fullscreen })
  try {
    function HarnessWithSelect() {
      const [open, setOpen] = useState(true)
      return <Modal open={open} onClose={() => setOpen(false)} ariaLabel="Parent">
        <GlassSelect label="Nested" value="one" options={[{ value: 'one', label: 'First item' }]} onChange={close}/>
        <button type="button">Last</button>
      </Modal>
    }
    const { unmount } = render(<HarnessWithSelect/>)
    const dialog = screen.getByRole('dialog')
    expect(fullscreen.contains(dialog)).toBe(true)
    expect(document.body.style.overflow).toBe('hidden')
    dialog.focus()
    await user.tab({ shift: true })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Last' }))
    await user.click(screen.getByRole('button', { name: 'Nested' }))
    expect(fullscreen.contains(screen.getByRole('listbox'))).toBe(true)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByRole('dialog')).toBe(dialog)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    unmount()
  } finally {
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null }); fullscreen.remove()
  }
})

test('fullscreen stacks a newly opened dialog above an immersive drawer and gives it focus and Escape priority', async () => {
  const user = userEvent.setup()
  const fullscreen = document.createElement('div')
  document.body.appendChild(fullscreen)
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: fullscreen })
  const drawer = document.createElement('aside')
  drawer.className = 'immersivePanelBackdrop'
  fullscreen.appendChild(drawer)
  const closeDrawer = vi.fn()

  function FullscreenDrawerHarness() {
    const [open, setOpen] = useState(false)
    const trigger = useRef<HTMLButtonElement>(null)
    useEffect(() => registerOverlay(closeDrawer), [])
    return <>
      <button ref={trigger} type="button" onClick={() => setOpen(true)}>Drawer action</button>
      <Modal open={open} onClose={() => setOpen(false)} triggerRef={trigger} ariaLabel="Foreground dialog" backdropClassName="modalBackdrop contentFlowBackdrop">
        <button type="button">Dialog action</button>
      </Modal>
    </>
  }
  const view = render(<FullscreenDrawerHarness/>, { container: drawer })
  try {
    const trigger = screen.getByRole('button', { name: 'Drawer action' })
    await user.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Foreground dialog' })
    expect(dialog.parentElement?.parentElement).toBe(fullscreen)
    expect(dialog.parentElement?.classList.contains('dialogAboveDrawer')).toBe(true)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Dialog action' })))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Foreground dialog' })).toBeNull()
    expect(closeDrawer).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    await user.keyboard('{Escape}')
    expect(closeDrawer).toHaveBeenCalledTimes(1)
  } finally {
    view.unmount()
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
    fullscreen.remove()
  }
})

test('modal above a non-fullscreen immersive panel receives foreground stacking', () => {
  const drawer = document.createElement('aside')
  drawer.className = 'immersivePanelBackdrop'
  document.body.appendChild(drawer)
  try {
    const view = render(<Modal open onClose={vi.fn()} ariaLabel="Foreground confirmation">
      <button type="button">Confirm</button>
    </Modal>, { container: drawer })
    const dialog = screen.getByRole('dialog', { name: 'Foreground confirmation' })
    expect(dialog.parentElement?.parentElement).toBe(document.body)
    expect(dialog.parentElement?.classList.contains('dialogAboveDrawer')).toBe(true)
    view.unmount()
  } finally {
    drawer.remove()
  }
})
