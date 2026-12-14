import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronRight, RotateCcw, ShieldCheck } from 'lucide-react'
import { commitDailyCountDraft } from '../learning/settings'
import { clearRemoteSyncState, downloadSyncState, getSyncServiceUrl, normalizeSyncServiceUrl, strongSyncEtag, SyncConflictError, testSyncConnection, uploadSyncState, type SyncDownloadHandler, type SyncState } from '../features/sync/client'
import { loadJson, saveJson } from '../lib/storage'
import { STORAGE_KEYS } from '../lib/storageKeys'
import { SegmentedControl } from './common/SegmentedControl'
import { currentThemePreference, saveTheme, themeChange, type ThemePreference } from '../lib/theme'
import { Modal } from './common/Modal'
import { Button } from './ui/button'
import { BackupControls, type BackupControlsProps } from './backup/BackupControls'
import { isDesktop } from '../lib/platform'

const themeChoices: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: 'auto', label: '自动' }, { value: 'light', label: '浅色' }, { value: 'dark', label: '深色' }
]

type SyncTarget = { serviceUrl: string; token: string; ifMatch: string | null }
type SyncAction = 'upload' | 'download' | 'health' | 'delete'
type SyncConflict = { action: 'upload' | 'delete'; target: SyncTarget; currentEtag: string | null }

function savedServiceUrl() {
  return getSyncServiceUrl(loadJson(STORAGE_KEYS.syncServiceUrl, import.meta.env.VITE_LEXORA_SERVICE_URL))
}

function savedServiceBase() {
  try { return normalizeSyncServiceUrl(savedServiceUrl()) } catch { return null }
}

function savedSyncEtag() {
  try { return strongSyncEtag(window.localStorage.getItem(STORAGE_KEYS.syncEtag)) } catch { return null }
}

function saveSyncEtag(etag: string | null) {
  try {
    if (etag) window.localStorage.setItem(STORAGE_KEYS.syncEtag, etag)
    else window.localStorage.removeItem(STORAGE_KEYS.syncEtag)
    return true
  } catch { return false }
}

export function Settings({ dailyCount, max, onCount, onReset, syncSnapshot, onSyncDownload, backup }: { dailyCount: number; max: number; onCount: (v: number) => void; onReset: (trigger: HTMLButtonElement) => void; syncSnapshot?: SyncState; onSyncDownload?: SyncDownloadHandler; backup?: BackupControlsProps }) {
  const [draft, setDraft] = useState(String(dailyCount))
  const [serviceUrl, setServiceUrl] = useState(savedServiceUrl)
  const [theme, setTheme] = useState(currentThemePreference)
  const [token, setToken] = useState('')
  const [syncStatus, setSyncStatus] = useState('')
  const [syncBusy, setSyncBusy] = useState(false)
  const [recoveryVersion, setRecoveryVersion] = useState(0)
  const request = useRef<AbortController | null>(null)
  const [downloadTarget, setDownloadTarget] = useState<SyncTarget | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SyncTarget | null>(null)
  const [conflict, setConflict] = useState<SyncConflict | null>(null)
  const uploadTriggerRef = useRef<HTMLButtonElement>(null)
  const downloadTriggerRef = useRef<HTMLButtonElement>(null)
  const deleteTriggerRef = useRef<HTMLButtonElement>(null)
  const cancelDownloadRef = useRef<HTMLButtonElement>(null)
  const keepRemoteRef = useRef<HTMLButtonElement>(null)
  const cancelConflictRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const updateTheme = () => setTheme(currentThemePreference())
    const updateAddress = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEYS.syncServiceUrl && event.key !== null) return
      const current = savedServiceUrl()
      if (current === serviceUrl) return
      request.current?.abort()
      setServiceUrl(current)
      setToken('')
      setConflict(null)
      setDownloadTarget(null)
      setDeleteTarget(null)
    }
    window.addEventListener(themeChange, updateTheme)
    window.addEventListener('storage', updateAddress)
    return () => {
      window.removeEventListener(themeChange, updateTheme)
      window.removeEventListener('storage', updateAddress)
    }
  }, [serviceUrl])
  useEffect(() => () => {
    request.current?.abort()
    request.current = null
  }, [])
  useEffect(() => setDraft(String(dailyCount)), [dailyCount])
  const commit = () => { const next = commitDailyCountDraft(draft, dailyCount, max); setDraft(String(next)); if (next !== dailyCount) onCount(next) }
  const saveServiceUrl = () => {
    try {
      const address = normalizeSyncServiceUrl(serviceUrl)
      if (savedServiceBase() !== address && !saveSyncEtag(null)) {
        setSyncStatus('浏览器未能清除旧服务的同步版本；未更换服务地址。')
        return null
      }
      if (saveJson(STORAGE_KEYS.syncServiceUrl, address)) return address
      setSyncStatus('浏览器未能保存同步服务地址；为避免使用未保存的地址，未发起同步请求。')
    } catch (error) {
      setSyncStatus(error instanceof Error ? error.message : '请输入有效的同步服务地址。')
    }
    return null
  }
  const prepareTarget = (): SyncTarget | null => {
    if (!token.trim()) { setSyncStatus('请输入同步 Token。'); return null }
    const address = saveServiceUrl()
    return address ? { serviceUrl: address, token: token.trim(), ifMatch: savedSyncEtag() } : null
  }
  const sync = async (action: SyncAction, confirmed?: SyncTarget) => {
    if (isDesktop() || request.current || (action === 'delete' && !confirmed)) return
    if (!syncSnapshot && action === 'upload') { setSyncStatus('当前没有可同步的本地状态。'); return }
    const target = action === 'health' ? null : confirmed ?? prepareTarget()
    if (action !== 'health' && !target) return
    if (target && target.serviceUrl !== savedServiceBase()) {
      setSyncStatus('同步服务地址已变更，请重新确认操作。')
      return
    }
    setSyncBusy(true)
    setSyncStatus(action === 'health' ? '正在测试连接…' : action === 'delete' ? '正在清除云端状态…' : '同步中…')
    const controller = new AbortController()
    request.current = controller
    const stillCurrent = () => {
      controller.signal.throwIfAborted()
      if (target && target.serviceUrl !== savedServiceBase()) throw new Error('同步服务地址已变更，请重新确认操作。')
    }
    let timedOut = false
    const timer = window.setTimeout(() => { timedOut = true; controller.abort() }, 15_000)
    try {
      if (action === 'health') {
        await testSyncConnection({ serviceUrl, signal: controller.signal })
        stillCurrent()
        setSyncStatus('连接正常。未发送 Token 或学习数据。')
        return
      }
      if (!target) return
      const options = { ...target, signal: controller.signal }
      let etag: string | null = null
      if (action === 'delete') await clearRemoteSyncState(options)
      else if (action === 'upload' && syncSnapshot) etag = (await uploadSyncState(syncSnapshot, options)).etag ?? null
      else if (action === 'download') {
        const result = await downloadSyncState(options)
        stillCurrent()
        if (!onSyncDownload) throw new Error('无法应用下载内容。')
        try { await onSyncDownload(result.data, controller.signal) }
        finally { if (request.current === controller && !controller.signal.aborted) setRecoveryVersion(value => value + 1) }
        etag = result.etag ?? null
      }
      stillCurrent()
      const saved = saveSyncEtag(etag)
      const outcome = action === 'delete' ? '已清除云端状态，本地学习记录不变。'
        : action === 'upload' ? '已上传当前本地状态。' : '已下载并应用同步状态。'
      setSyncStatus(saved ? outcome : outcome + '浏览器未能保存同步版本，请在下次上传前先下载核对。')
    } catch (error) {
      if (request.current !== controller) return
      if (!controller.signal.aborted && error instanceof SyncConflictError && (action === 'upload' || action === 'delete') && target && target.serviceUrl === savedServiceBase()) {
        if (action === 'delete' && error.currentEtag === null) {
          const cleared = savedSyncEtag() !== target.ifMatch || saveSyncEtag(null)
          setSyncStatus(cleared ? '云端状态已被其他设备清除。' : '云端状态已被其他设备清除，但浏览器未能清除本地同步版本。')
          return
        }
        setConflict({ action, target, currentEtag: error.currentEtag })
      }
      setSyncStatus(timedOut ? '同步请求超时，请检查服务地址后重试。'
        : controller.signal.aborted ? '已取消同步请求。'
          : error instanceof Error && /[\u4e00-\u9fff]/.test(error.message) ? error.message : '同步失败，请检查服务地址与 Token。')
    } finally {
      window.clearTimeout(timer)
      if (request.current === controller) {
        request.current = null
        setSyncBusy(false)
      }
    }
  }

  return <section className="settingsSection">
    <div className="sectionHeading"><div><h2>设置</h2></div></div>
    <div className="settingsList">
      <div className="settingsRow planSetting"><div><strong>每日新词</strong><span>稳定节奏比一次学很多更重要；调整会在下一次新学习日生效。</span></div><div className="compactCount"><button aria-label="减少每日新词" type="button" disabled={dailyCount <= 1} onClick={() => { const next = Math.max(1, dailyCount - 1); setDraft(String(next)); onCount(next) }}>−</button><input aria-label="每日新词数量" name="daily-new-words" inputMode="numeric" value={draft} onChange={event => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter') { commit(); event.currentTarget.blur() } }}/><button aria-label="增加每日新词" type="button" disabled={dailyCount >= max} onClick={() => { const next = Math.min(max, dailyCount + 1); setDraft(String(next)); onCount(next) }}>＋</button></div></div>
      <div className="settingsRow"><div><strong>外观</strong><span>选择浅色、深色，或跟随系统。</span></div><SegmentedControl ariaLabel="外观模式" value={theme} onChange={saveTheme} items={themeChoices}/></div>
      {!isDesktop() && <div className="settingsRow syncSettingRow"><div><strong>可选同步</strong><span>仅手动同步进度、计划、学习记录、阅读内容和日常学习会话。自定义学习库、句子阅读记录、练习偏好和手动练习会话仅保存在本地。</span></div><div className="syncControls"><label htmlFor="sync-service-url">服务地址<input id="sync-service-url" name="sync-service-url" type="url" autoComplete="url" disabled={syncBusy} value={serviceUrl} onChange={event => { setServiceUrl(event.target.value); setToken('') }} onBlur={saveServiceUrl} placeholder={getSyncServiceUrl()} /></label><label htmlFor="sync-token">Token<input id="sync-token" name="sync-token" type="password" autoComplete="off" disabled={syncBusy} value={token} onChange={event => setToken(event.target.value)} placeholder="仅保存在当前页面" /></label><div className="syncActions"><Button variant="secondary" type="button" ref={uploadTriggerRef} disabled={syncBusy} onClick={() => void sync('upload')}>上传状态</Button><Button ref={downloadTriggerRef} variant="secondary" type="button" disabled={syncBusy} onClick={() => setDownloadTarget(prepareTarget())}>下载状态</Button><Button variant="secondary" type="button" disabled={syncBusy} onClick={() => void sync('health')}>连接测试</Button><Button ref={deleteTriggerRef} variant="ghost" type="button" disabled={syncBusy} onClick={() => setDeleteTarget(prepareTarget())}>清除云端状态</Button>{syncBusy && <Button type="button" variant="ghost" onClick={() => request.current?.abort()}>取消</Button>}</div><span className="syncStatus" role="status" aria-live="polite">{syncStatus}</span></div></div>}
      {backup && <div className="settingsRow backupSettingRow"><BackupControls {...backup} recoveryVersion={recoveryVersion}/></div>}
    </div>
    <details className="privacyDetails"><summary><span><ShieldCheck aria-hidden="true" size={18}/><b>数据与隐私</b></span><ChevronRight size={18} aria-hidden="true"/></summary><div className="privacyBody"><p>学习数据默认只保存在此浏览器；只有你手动点击上传时，才会发送到配置的同步服务。</p><div className="dangerPanel"><div><strong>危险操作</strong><span>重置会清除 Lexora 与旧版本 English Garden 的本地学习记录和设置，包括自定义学习库和句子阅读记录。</span></div><Button variant="destructive" type="button" onClick={event => onReset(event.currentTarget)}><RotateCcw aria-hidden="true" size={16}/> 重置所有记录</Button></div></div></details>
    <Modal open={deleteTarget !== null} onClose={() => setDeleteTarget(null)} triggerRef={deleteTriggerRef} initialFocusRef={keepRemoteRef} labelledBy="sync-clear-title" className="confirmationDialog"><h2 id="sync-clear-title">清除云端状态？</h2><p>这会清除当前 Token 在此服务上的同步状态，无法撤销。本机学习记录不会改变。</p><p className="syncTarget">服务地址：{deleteTarget?.serviceUrl}</p><div className="confirmationActions"><Button ref={keepRemoteRef} variant="secondary" type="button" onClick={() => setDeleteTarget(null)}>保留云端状态</Button><Button variant="destructive" type="button" onClick={() => { const target = deleteTarget; setDeleteTarget(null); if (target) void sync('delete', target) }}>确认清除云端状态</Button></div></Modal>
    <Modal open={downloadTarget !== null} onClose={() => setDownloadTarget(null)} triggerRef={downloadTriggerRef} initialFocusRef={cancelDownloadRef} labelledBy="sync-download-title" className="confirmationDialog"><h2 id="sync-download-title">下载并应用同步状态？</h2><p>只应用此次下载含有的同步记录，未包含的本地记录保持不变。写入前会为本次改动保存恢复点。</p><div className="confirmationActions"><Button ref={cancelDownloadRef} variant="secondary" type="button" onClick={() => setDownloadTarget(null)}>取消</Button><Button type="button" onClick={() => { const target = downloadTarget; setDownloadTarget(null); if (target) void sync('download', target) }}>下载并应用</Button></div></Modal>
    <Modal open={conflict !== null} onClose={() => setConflict(null)} triggerRef={conflict?.action === 'delete' ? deleteTriggerRef : uploadTriggerRef} initialFocusRef={cancelConflictRef} labelledBy="sync-conflict-title" className="confirmationDialog">
      <h2 id="sync-conflict-title">云端状态已变更</h2>
      <p>{conflict?.action === 'delete' ? '没有清除云端状态。' : '这次上传没有覆盖云端状态。'}下载会应用云端提供的记录，并在本机保存恢复点。</p>
      <div className="confirmationActions">
        <Button ref={cancelConflictRef} variant="secondary" type="button" onClick={() => setConflict(null)}>取消</Button>
        <Button type="button" onClick={() => { const target = conflict?.target; setConflict(null); if (target) void sync('download', target) }}>先下载云端状态</Button>
        {conflict?.action === 'upload' && <Button type="button" variant="destructive" onClick={() => {
          const target = { ...conflict.target, ifMatch: conflict.currentEtag }
          setConflict(null)
          void sync('upload', target)
        }}>{conflict.currentEtag ? '强制覆盖云端' : '仅向空云端上传'}</Button>}
      </div>
    </Modal>
  </section>
}
