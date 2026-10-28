import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { RotateCcw, ShieldCheck } from 'lucide-react'
import { commitDailyCountDraft } from '../learning/settings'
import { downloadSyncState, getSyncServiceUrl, uploadSyncState, type SyncState } from '../features/sync/client'
import { loadJson, saveJson } from '../lib/storage'
import { STORAGE_KEYS } from '../lib/storageKeys'
import { Modal } from './common/Modal'
import { Button } from './ui/button'
import { BackupControls, type BackupControlsProps } from './backup/BackupControls'
import { isDesktop } from '../lib/platform'

export function Settings({ dailyCount, max, onCount, onReset, syncSnapshot, onSyncDownload, backup }: { dailyCount: number; max: number; onCount: (v: number) => void; onReset: (trigger: HTMLButtonElement) => void; syncSnapshot?: SyncState; onSyncDownload?: (state: SyncState) => void; backup?: BackupControlsProps }) {
  const [draft, setDraft] = useState(String(dailyCount))
  const [serviceUrl, setServiceUrl] = useState(() => getSyncServiceUrl(loadJson(STORAGE_KEYS.syncServiceUrl, (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_LEXORA_SERVICE_URL)))
  const [token, setToken] = useState('')
  const [syncStatus, setSyncStatus] = useState('')
  const [syncBusy, setSyncBusy] = useState(false)
  const [downloadConfirmOpen, setDownloadConfirmOpen] = useState(false)
  const downloadTriggerRef = useRef<HTMLButtonElement>(null)
  useEffect(() => setDraft(String(dailyCount)), [dailyCount])
  const commit = () => { const next = commitDailyCountDraft(draft, dailyCount, max); setDraft(String(next)); if (next !== dailyCount) onCount(next) }
  const saveServiceUrl = () => {
    if (saveJson(STORAGE_KEYS.syncServiceUrl, serviceUrl.trim())) return true
    setSyncStatus('浏览器未能保存同步服务地址；为避免使用未保存的地址，未发起同步请求。')
    return false
  }
  const sync = async (action: 'upload' | 'download') => {
    if (!syncSnapshot && action === 'upload') { setSyncStatus('当前没有可同步的本地状态。'); return }
    if (!saveServiceUrl()) return
    setSyncBusy(true)
    setSyncStatus('同步中…')
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 15_000)
    try {
      const options = { serviceUrl, token, signal: controller.signal }
      if (action === 'upload') await uploadSyncState(syncSnapshot!, options)
      else {
        const result = await downloadSyncState(options)
        onSyncDownload?.(result.data)
      }
      setSyncStatus(action === 'upload' ? '已上传当前本地状态。' : '已下载并应用同步状态。')
    } catch (error) {
      setSyncStatus(error instanceof Error ? error.message : '同步失败，请检查服务地址与 token。')
    } finally {
      window.clearTimeout(timer)
      setSyncBusy(false)
    }
  }

  return <section className="settingsSection">
    <div className="sectionHeading"><div><h2>设置</h2></div></div>
    <div className="settingsList">
      <div className="settingsRow planSetting"><div><strong>每日新词</strong><span>稳定节奏比一次学很多更重要；调整会在下一次新学习日生效。</span></div><div className="compactCount"><button aria-label="减少每日新词" type="button" onClick={() => { const next = Math.max(1, dailyCount - 1); setDraft(String(next)); onCount(next) }}>−</button><input aria-label="每日新词数量" name="daily-new-words" inputMode="numeric" value={draft} onChange={event => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter') { commit(); event.currentTarget.blur() } }}/><button aria-label="增加每日新词" type="button" onClick={() => { const next = Math.min(max, dailyCount + 1); setDraft(String(next)); onCount(next) }}>＋</button></div></div>
      <div className="settingsRow"><div><strong>声音</strong><span>打字音效可在练习偏好中调整；英文发音由浏览器和设备提供</span></div><span className="settingsValue">练习偏好</span></div>
      <div className="settingsRow"><div><strong>动画</strong><span>自动遵从系统的“减少动态效果”设置</span></div><span className="settingsValue">跟随系统</span></div>
      <div className="settingsRow"><div><strong>阅读偏好</strong><span>在阅读页调整字号、行距、正文宽度与字体。</span></div><span className="settingsValue">阅读页 Aa</span></div>
      {!isDesktop() && <div className="settingsRow syncSettingRow"><div><strong>可选同步</strong><span>默认只保存在本地；点击按钮后才会访问同步服务。</span></div><div className="syncControls"><label htmlFor="sync-service-url">服务地址<input id="sync-service-url" name="sync-service-url" type="url" autoComplete="url" value={serviceUrl} onChange={event => setServiceUrl(event.target.value)} onBlur={saveServiceUrl} placeholder="http://localhost:8787" /></label><label htmlFor="sync-token">Token<input id="sync-token" name="sync-token" type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)} placeholder="仅保存在当前页面" /></label><div className="syncActions"><Button variant="secondary" type="button" disabled={syncBusy} onClick={() => sync('upload')}>上传状态</Button><Button ref={downloadTriggerRef} variant="secondary" type="button" disabled={syncBusy} onClick={() => setDownloadConfirmOpen(true)}>下载状态</Button></div><span className="syncStatus" role="status" aria-live="polite">{syncStatus}</span></div></div>}
      {backup && <div className="settingsRow backupSettingRow"><BackupControls {...backup}/></div>}
    </div>
    <details className="privacyDetails"><summary><span><ShieldCheck aria-hidden="true" size={18}/><b>数据与隐私</b></span></summary><div className="privacyBody"><p>学习数据默认只保存在此浏览器；只有你手动点击上传时，才会发送到配置的同步服务。</p><div className="dangerPanel"><div><strong>危险操作</strong><span>重置会清除 Lexora 与旧版本 English Garden 的本地学习记录和设置。</span></div><Button variant="destructive" type="button" onClick={event => onReset(event.currentTarget)}><RotateCcw aria-hidden="true" size={16}/> 重置所有记录</Button></div></div></details>
    <Modal open={downloadConfirmOpen} onClose={() => setDownloadConfirmOpen(false)} triggerRef={downloadTriggerRef} labelledBy="sync-download-title" className="confirmationDialog"><h2 id="sync-download-title">下载并应用同步状态？</h2><p>下载会替换当前本地学习记录；应用前会自动保存一份备份。</p><div className="confirmationActions"><Button variant="secondary" type="button" onClick={() => setDownloadConfirmOpen(false)}>取消</Button><Button type="button" onClick={() => { setDownloadConfirmOpen(false); void sync('download') }}>下载并应用</Button></div></Modal>
  </section>
}
