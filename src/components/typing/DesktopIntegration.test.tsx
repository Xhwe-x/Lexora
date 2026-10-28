import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ImmersivePracticeLayout } from './ImmersivePracticeLayout'

const { isDesktopMock, getCurrentWindowMock, isFullscreenMock, setFullscreenMock } = vi.hoisted(() => ({
  isDesktopMock: vi.fn(),
  getCurrentWindowMock: vi.fn(),
  isFullscreenMock: vi.fn(),
  setFullscreenMock: vi.fn(),
}))

vi.mock('../../lib/platform', () => ({ isDesktop: isDesktopMock }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: getCurrentWindowMock }))

const entries = [
  { id: 'cat', text: 'cat', zh: '猫', type: 'word' as const },
  { id: 'dog', text: 'dog', zh: '狗', type: 'word' as const },
]

function renderLayout() {
  return render(
    <ImmersivePracticeLayout
      id="cat"
      title="单词练习"
      chinese="猫"
      expected="cat"
      completed={0}
      total={2}
      entries={entries}
    >
      <div>练习内容</div>
    </ImmersivePracticeLayout>,
  )
}

async function clickFullscreen() {
  fireEvent.click(screen.getByRole('button', { name: '更多操作' }))
  const more = screen.getByRole('dialog', { name: '更多操作' })
  fireEvent.click(within(more).getByRole('button', { name: '切换全屏' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '更多操作' })).toBeNull())
}

beforeEach(() => {
  localStorage.clear()
  isDesktopMock.mockReset()
  getCurrentWindowMock.mockReset()
  isFullscreenMock.mockReset()
  setFullscreenMock.mockReset()
  getCurrentWindowMock.mockReturnValue({ isFullscreen: isFullscreenMock, setFullscreen: setFullscreenMock })
  isFullscreenMock.mockResolvedValue(false)
  setFullscreenMock.mockResolvedValue(undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
})

test('desktop More > fullscreen queries and toggles the native Tauri window', async () => {
  isDesktopMock.mockReturnValue(true)
  renderLayout()

  await clickFullscreen()

  expect(getCurrentWindowMock).toHaveBeenCalledOnce()
  await waitFor(() => expect(isFullscreenMock).toHaveBeenCalledOnce())
  expect(setFullscreenMock).toHaveBeenCalledWith(true)
})

test('desktop fullscreen failures surface the permission notice', async () => {
  isDesktopMock.mockReturnValue(true)
  isFullscreenMock.mockRejectedValueOnce(new Error('permission denied'))
  renderLayout()

  await clickFullscreen()

  expect((await screen.findByRole('status')).textContent).toBe('无法切换窗口全屏，请检查应用权限。')
  expect(getCurrentWindowMock).toHaveBeenCalledOnce()
})

test('web fullscreen keeps the DOM fallback and does not call Tauri window APIs', async () => {
  isDesktopMock.mockReturnValue(false)
  const requestFullscreenMock = vi.fn().mockResolvedValue(undefined)
  const exitFullscreenMock = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: requestFullscreenMock })
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFullscreenMock })
  renderLayout()

  await clickFullscreen()

  expect(requestFullscreenMock).toHaveBeenCalledOnce()
  expect(exitFullscreenMock).not.toHaveBeenCalled()
  expect(getCurrentWindowMock).not.toHaveBeenCalled()

  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.querySelector('.immersivePractice') })
  await clickFullscreen()

  expect(exitFullscreenMock).toHaveBeenCalledOnce()
  expect(getCurrentWindowMock).not.toHaveBeenCalled()
})
