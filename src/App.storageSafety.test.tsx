import { navigateApp } from './phase1TestUtils'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { restoreBackupRecovery } from './features/backup'
import { STORAGE_KEYS } from './lib/storageKeys'
import { makeReaderDocument } from './features/reader/state'
import { createArticleReviewPack } from './features/reader/reviewPack'
import { defaultReaderContent } from './features/reader/catalog'
import { seedCompletedOnboarding } from './phase1TestUtils'

beforeEach(() => {
  localStorage.clear()
  seedCompletedOnboarding()
})

afterEach(() => {
  sessionStorage.clear()
  vi.useRealTimers()
  localStorage.clear()
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('invalid owned storage pauses App without rewriting, removing, or exporting unrelated raw entries', async () => {
  const invalid = '{"dailyCount":"unsafe"}'
  localStorage.setItem(STORAGE_KEYS.settings, invalid)
  localStorage.setItem('auth-token', 'secret-token-must-not-export')
  const createObjectURL = vi.fn((value: Blob) => { void value; return 'blob:raw' })
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  render(<App />)

  expect(screen.getByRole('alert')).toBeTruthy()
  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.settings)).toBe(invalid))
  await userEvent.setup().click(screen.getByRole('button', { name: '导出原始记录' }))
  expect(createObjectURL).toHaveBeenCalled()
  const blob = createObjectURL.mock.calls.at(-1)?.[0]
  expect(blob).toBeInstanceOf(Blob)
  const exported = await (blob as Blob).text()
  const rawExport = JSON.parse(exported) as { records: Array<{ key: string; raw: string | null }> }
  expect(rawExport.records).toContainEqual({ key: STORAGE_KEYS.settings, raw: invalid })
  expect(exported).not.toContain('secret-token-must-not-export')
})

test('storage getter refusal pauses App without saving or removing any record', () => {
  const progressRaw = '{}'
  localStorage.setItem(STORAGE_KEYS.progress, progressRaw)
  const originalGetItem = Storage.prototype.getItem
  const originalSetItem = Storage.prototype.setItem
  const originalRemoveItem = Storage.prototype.removeItem
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
    if (key === STORAGE_KEYS.settings) throw new Error('blocked')
    return originalGetItem.call(this, key)
  })
  const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
    return originalSetItem.call(this, key, value)
  })
  const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key: string) {
    return originalRemoveItem.call(this, key)
  })

  render(<App />)

  expect(screen.getByRole('alert')).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.progress)).toBe(progressRaw)
  expect(setItem).not.toHaveBeenCalled()
  expect(removeItem).not.toHaveBeenCalled()
})

test('legacy migration is committed only when every preflight read is safe', async () => {
  const legacySettings = JSON.stringify({ dailyCount: 8 })
  localStorage.setItem('english-garden:settings', legacySettings)
  localStorage.setItem(STORAGE_KEYS.progress, '{bad')
  render(<App />)
  expect(screen.getByRole('alert')).toBeTruthy()
  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.settings)).toBeNull())
  expect(localStorage.getItem('english-garden:settings')).toBe(legacySettings)
})

test('valid legacy settings migrate after the safe bootstrap', async () => {
  localStorage.setItem('english-garden:settings', JSON.stringify({ dailyCount: 8 }))
  render(<App />)
  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.settings)).toBe(JSON.stringify({ dailyCount: 8 })))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('a valid but expired active session is cleared after bootstrap', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 21, 12, 0))
  const snapshot = {
    version: 1,
    id: 'expired-active-session',
    date: '2026-10-20',
    mode: 'daily',
    reviewReason: 'scheduled',
    queue: [{ id: 'new:ability:intro:0:0', wordId: 'ability', exerciseType: 'intro', source: 'new', attempt: 0, earliestStep: 0, core: true }],
    coreTotal: 1,
    completedCore: 0,
    step: 0,
    results: {},
    startedAt: '2026-10-20T10:00:00.000Z',
    updatedAt: '2026-10-20T10:01:00.000Z'
  }
  localStorage.setItem(STORAGE_KEYS.activeSession, JSON.stringify(snapshot))

  render(<App />)

  await waitFor(() => {
    expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBeNull()
    expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
  })
  expect(screen.queryByRole('button', { name: '继续练习' })).toBeNull()
})

test('a failed migration never removes the legacy manual draft', async () => {
  const raw = JSON.stringify({
    version: 1, id: 'legacy', mode: 'review', reviewReason: 'manual', date: '2026-09-01',
    queue: [{ id: 'one', source: 'practice', reviewReason: 'manual', exerciseType: 'typing', wordId: 'ability', attempt: 0, earliestStep: 0, core: true }],
    coreTotal: 1, completedCore: 0, step: 0, results: {}, startedAt: '2026-09-01T10:00:00.000Z', updatedAt: '2026-09-01T10:01:00.000Z'
  })
  localStorage.setItem(STORAGE_KEYS.activeSession, raw)
  const original = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === STORAGE_KEYS.manualSession) throw new Error('quota')
    original.call(this, key, value)
  })
  render(<StrictMode><App/></StrictMode>)
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.activeSession)).toBe(raw)
  expect(localStorage.getItem(STORAGE_KEYS.manualSession)).toBeNull()
})

test('StrictMode quota failure pauses once and recovery export includes the changed in-memory settings', async () => {
  const user = userEvent.setup()
  render(<StrictMode><App /></StrictMode>)
  await navigateApp(user, 'my')

  const originalSetItem = Storage.prototype.setItem
  const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
    if (key === STORAGE_KEYS.settings) throw new Error('quota')
    return originalSetItem.call(this, key, value)
  })
  await waitFor(() => expect(screen.getByRole('button', { name: '增加每日新词' })).toBeTruthy())
  await user.click(screen.getByRole('button', { name: '增加每日新词' }))
  await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(setItem.mock.calls.filter(([key]) => key === STORAGE_KEYS.settings)).toHaveLength(1)

  let exported: Blob | undefined
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn((value: Blob) => { exported = value; return 'blob:recovery' }) })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  await user.click(screen.getByRole('button', { name: '下载当前恢复备份' }))
  await waitFor(() => expect(exported).toBeTruthy())
  const backup = JSON.parse(await exported!.text()) as { state: { settings: { dailyCount: number } } }
  expect(backup.state.settings.dailyCount).toBe(9)
})

test('Reader review-pack deletion is authoritative in the next App sync snapshot', async () => {
  const user = userEvent.setup()
  const readerDocument = makeReaderDocument(defaultReaderContent.text, defaultReaderContent.title)
  const pack = createArticleReviewPack({
    contentId: defaultReaderContent.id,
    title: defaultReaderContent.title,
    savedWordIds: ['ability'],
    prompts: [{ id: 'understanding', type: 'comprehension', prompt: 'What matters?' }]
  })
  localStorage.setItem(STORAGE_KEYS.readerDocument, JSON.stringify(readerDocument))
  localStorage.setItem(STORAGE_KEYS.readerReviewPack, JSON.stringify(pack))
  render(<App />)

  await navigateApp(user, 'reader')
  await waitFor(() => expect(screen.getByRole('button', { name: '返回文章' })).toBeTruthy())
  await user.click(screen.getByRole('button', { name: '返回文章' }))
  await user.click(screen.getAllByRole('button', { name: /继续阅读/ })[0])
  await user.click(screen.getByRole('button', { name: '内容库' }))
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).toBeNull()

  await navigateApp(user, 'my')
  await user.click(screen.getByText('数据与隐私'))
  let exported: Blob | undefined
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn((value: Blob) => { exported = value; return 'blob:backup' }) })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  await user.click(screen.getByRole('button', { name: '导出备份' }))
  await waitFor(() => expect(exported).toBeTruthy())
  const backup = JSON.parse(await exported!.text()) as { state: { readerReviewPack: unknown } }
  expect(backup.state.readerReviewPack).toBeNull()
})

async function downloadSyntheticState(state: Record<string, unknown>) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: 1, data: state }) })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  await navigateApp(user, 'my')
  await user.type(await screen.findByLabelText('Token'), 'fixture-token')
  await user.click(screen.getByRole('button', { name: '下载状态' }))
  await user.click(screen.getByRole('button', { name: '下载并应用' }))
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
}

function saveSyntheticReader() {
  const readerDocument = makeReaderDocument('This is an entirely synthetic reading fixture.', 'Offline Test Fixture')
  const pack = createArticleReviewPack({ contentId: readerDocument.id, title: readerDocument.title, savedWordIds: ['ability'], prompts: [{ id: 'fixture', type: 'comprehension', prompt: 'What is the test?' }] })
  const docRaw = ' ' + JSON.stringify(readerDocument)
  const packRaw = ' ' + JSON.stringify(pack)
  localStorage.setItem(STORAGE_KEYS.readerDocument, docRaw)
  localStorage.setItem(STORAGE_KEYS.readerReviewPack, packRaw)
  return { docRaw, packRaw }
}

test('sync downloads with omitted reader fields preserves their exact local bytes', async () => {
  const { docRaw, packRaw } = saveSyntheticReader()
  render(<App />)
  await downloadSyntheticState({ version: 1, settings: { dailyCount: 4 } })
  expect(await screen.findByText('已下载并应用同步状态。')).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.readerDocument)).toBe(docRaw)
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).toBe(packRaw)
})

test('sync can explicitly clear both reader fields via null', async () => {
  saveSyntheticReader()
  render(<App />)
  await downloadSyntheticState({ version: 1, readerDocument: null, readerReviewPack: null })
  expect(await screen.findByText('已下载并应用同步状态。')).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.readerDocument)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).toBeNull()
})

test('late sync quota failure restores raw bytes and prior recovery without changing visible settings or reporting success', async () => {
  const { docRaw, packRaw } = saveSyntheticReader()
  const settingsRaw = ' { "dailyCount": 8 } '
  const previousRecovery = ' { "fixture": "old rolling point" } '
  localStorage.setItem(STORAGE_KEYS.settings, settingsRaw)
  localStorage.setItem(STORAGE_KEYS.backupRecovery, previousRecovery)
  const remove = Storage.prototype.removeItem
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key) {
    if (key === STORAGE_KEYS.readerReviewPack) throw new DOMException('full', 'QuotaExceededError')
    return remove.call(this, key)
  })
  render(<App />)
  await downloadSyntheticState({ version: 1, settings: { dailyCount: 4 }, readerReviewPack: null })
  await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.settings)).toBe(settingsRaw))
  expect(localStorage.getItem(STORAGE_KEYS.readerDocument)).toBe(docRaw)
  expect(localStorage.getItem(STORAGE_KEYS.readerReviewPack)).toBe(packRaw)
  expect(localStorage.getItem(STORAGE_KEYS.backupRecovery)).toBe(previousRecovery)
  expect(await screen.findByText(/同步应用失败.*已恢复/)).toBeTruthy()
  expect(screen.queryByText('已下载并应用同步状态。')).toBeNull()
  expect((screen.getByRole('textbox', { name: '每日新词数量' }) as HTMLInputElement).value).toBe('8')
})

test('unrelated damaged local-only record does not block a sync download or get rewritten by sync recovery', async () => {
  render(<App />)
  localStorage.setItem(STORAGE_KEYS.studyLibrary, '{corrupt-local-only')
  await downloadSyntheticState({ version: 1, settings: { dailyCount: 4 } })
  expect(await screen.findByText('已下载并应用同步状态。')).toBeTruthy()
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBe('{corrupt-local-only')
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.backupRecovery)!)).toMatchObject({ scope: 'sync', values: { [STORAGE_KEYS.settings]: null } })
  expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.backupRecovery)!).values).not.toHaveProperty(STORAGE_KEYS.studyLibrary)
  restoreBackupRecovery()
  expect(localStorage.getItem(STORAGE_KEYS.settings)).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.studyLibrary)).toBe('{corrupt-local-only')
})

test('confirmed App reset clears practice UI, vocabulary filters and placement draft but keeps theme and unrelated records', async () => {
  localStorage.setItem('lexora.practice.ui.v1', JSON.stringify({ soundEnabled: true, soundVolume: 0.5 }))
  localStorage.setItem('lexora:vocabulary-filters', '{}')
  localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify('dark'))
  localStorage.setItem('unowned-local-record', 'keep')
  sessionStorage.setItem('lexora:placement-draft-v1', '{}')
  sessionStorage.setItem('unowned-session-record', 'keep')
  const user = userEvent.setup()
  render(<App />)
  await navigateApp(user, 'my')
  await user.click(await screen.findByText('数据与隐私'))
  await user.click(screen.getByRole('button', { name: '重置所有记录' }))
  await user.click(screen.getByRole('button', { name: '重置学习记录' }))
  expect(localStorage.getItem('lexora.practice.ui.v1')).toBeNull()
  expect(localStorage.getItem('lexora:vocabulary-filters')).toBeNull()
  expect(sessionStorage.getItem('lexora:placement-draft-v1')).toBeNull()
  expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe(JSON.stringify('dark'))
  expect(localStorage.getItem('unowned-local-record')).toBe('keep')
  expect(sessionStorage.getItem('unowned-session-record')).toBe('keep')
})
