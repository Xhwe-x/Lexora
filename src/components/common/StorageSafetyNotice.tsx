import { useEffect, useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import type { BackupFile, BackupSnapshot, describeBackupReplacement } from '../../features/backup'
import type { SyncState } from '../../features/sync/client'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { downloadJson } from '../../lib/storageSafety'
import { Button } from '../ui/button'
import { BackupReplacementImpact } from '../backup/BackupReplacementImpact'
import { Modal } from './Modal'

const MAX_BACKUP_BYTES = 10 * 1024 * 1024

type RawEntry = { key: string; raw: string | null }
type PendingRestore = { file: BackupFile; impact: ReturnType<typeof describeBackupReplacement> }

export function StorageSafetyNotice({ issues, rawEntries, snapshot, onRestore, onReset }: {
  issues: string[]
  rawEntries: RawEntry[]
  snapshot: SyncState
  onRestore: (file: BackupFile, skipRecovery?: boolean, signal?: AbortSignal) => void | Promise<void>
  onReset?: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const importTriggerRef = useRef<HTMLButtonElement>(null)
  const resetTriggerRef = useRef<HTMLButtonElement>(null)
  const restoreCancelRef = useRef<HTMLButtonElement>(null)
  const resetCancelRef = useRef<HTMLButtonElement>(null)
  const selectGenerationRef = useRef(0)
  const restoreFlightRef = useRef<AbortController | undefined>(undefined)
  const mountedRef = useRef(false)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      selectGenerationRef.current++
      restoreFlightRef.current?.abort()
      restoreFlightRef.current = undefined
    }
  }, [])
  const [pending, setPending] = useState<PendingRestore>()
  const [restoring, setRestoring] = useState(false)
  const [message, setMessage] = useState('')
  const [rawDownloaded, setRawDownloaded] = useState(false)
  const [saved, setSaved] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const allowEmergency = (issues.includes('invalid') || issues.includes('write-failed')) && !issues.includes('unavailable')
  const unavailable = issues.includes('unavailable') || issues.includes('write-failed')
  const exportCurrent = async () => {
    try {
      const { createBackup, readBackupSnapshot } = await import('../../features/backup')
      if (!mountedRef.current) return
      let local: BackupSnapshot | undefined
      try { local = readBackupSnapshot() } catch { /* damaged storage: the in-memory state is still exportable */ }
      const backup = createBackup(snapshot, local?.practicePreferences, new Date(), local)
      downloadJson(`lexora-recovery-${backup.exportedAt.slice(0, 10)}.json`, backup, { compact: true, maxBytes: MAX_BACKUP_BYTES })
      setMessage('已发起当前内存恢复备份下载。' + (local ? '' : '部分本地数据无法读取，请另存原始记录。'))
    } catch (error) {
      if (mountedRef.current) setMessage(error instanceof RangeError ? '当前恢复备份超过 10 MiB，无法生成可导入的文件；可尝试导出原始记录。' : '无法创建当前内存恢复备份；请先导出原始记录。')
    }
  }
  const closeRestore = () => {
    restoreFlightRef.current?.abort()
    restoreFlightRef.current = undefined
    setRestoring(false)
    setPending(undefined)
  }
  const restore = async (skipRecovery?: boolean) => {
    if (!pending || restoreFlightRef.current) return
    const attempt = new AbortController()
    restoreFlightRef.current = attempt
    setRestoring(true)
    try {
      await onRestore(pending.file, skipRecovery, attempt.signal)
    } catch (error) {
      if (!attempt.signal.aborted) setMessage(error instanceof Error ? error.message : skipRecovery ? '强制恢复失败。' : '恢复失败；原始记录仍被保留。')
    } finally {
      if (restoreFlightRef.current === attempt) {
        restoreFlightRef.current = undefined
        setRestoring(false)
        setPending(undefined)
      }
    }
  }
  const exportRaw = () => {
    try {
      const metadata = new Set<string>([STORAGE_KEYS.syncServiceUrl, STORAGE_KEYS.syncEtag])
      const entries = new Map(rawEntries.filter(entry => !metadata.has(entry.key)).map(({ key, raw }) => [key, raw]))
      let complete = true
      // Capture the current values, not only the records read during bootstrap.
      for (const key of Object.values(STORAGE_KEYS)) {
        if (metadata.has(key)) continue
        try {
          const value = localStorage.getItem(key)
          if (value !== null) entries.set(key, value)
          else entries.delete(key)
        } catch { complete = false }
      }
      downloadJson('lexora-raw-storage-' + new Date().toISOString().slice(0, 10) + '.json', {
        format: 'lexora-raw-storage-export', notImportable: true, exportedAt: new Date().toISOString(),
        records: [...entries].map(([key, raw]) => ({ key, raw }))
      }, { compact: true, maxBytes: MAX_BACKUP_BYTES })
      setRawDownloaded(complete)
      setSaved(false)
      setMessage(complete ? '已发起原始记录下载。请检查文件是否保存成功。' : '部分原始记录无法读取，暂不能强制恢复。')
    } catch (error) {
      setRawDownloaded(false); setSaved(false)
      setMessage(error instanceof RangeError ? '原始记录超过 10 MiB，未改动本地数据，暂不能执行紧急操作。' : '无法导出原始记录，未改动本地数据。')
    }
  }
  const select = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const selected = ++selectGenerationRef.current
    closeRestore()
    setResetOpen(false)
    if (file.size > MAX_BACKUP_BYTES) { setMessage('备份文件不能超过 10 MiB。'); return }
    try {
      const raw = await file.text()
      if (selected !== selectGenerationRef.current) return
      const module = await import('../../features/backup').catch(() => undefined)
      if (selected !== selectGenerationRef.current) return
      if (!module) { setMessage('无法加载备份验证功能；可先导出原始记录。'); return }
      const fileBackup = module.parseBackup(raw)
      setPending({ file: fileBackup, impact: module.describeBackupReplacement(fileBackup) })
      setMessage('备份已验证。确认后将覆盖备份管理的 Lexora 学习记录。')
    } catch {
      if (selected !== selectGenerationRef.current) return
      setMessage('所选文件不是当前版本可恢复的 Lexora 备份。')
    }
  }
  return <main className="storageSafetyNotice" role="alert">
    <h1>学习记录需要先恢复</h1>
    <p>{unavailable ? '浏览器存储当前不可用或未能保存。为保护现有记录，Lexora 已暂停写入。' : '检测到无法确认有效的本地学习记录。为保护原始内容，Lexora 已暂停写入。'}</p>
    <p>你可以先下载当前内存中的有效恢复备份，或导出原始记录留存；原始记录不能直接导入。</p>
    <div className="storageSafetyActions">
      <Button type="button" onClick={exportCurrent}><Download size={16}/>下载当前恢复备份</Button>
      <Button type="button" variant="secondary" onClick={exportRaw}><Download size={16}/>导出原始记录</Button>
      <Button ref={importTriggerRef} type="button" variant="secondary" onClick={() => inputRef.current?.click()}><Upload size={16}/>导入备份恢复</Button>
    </div>
    <input ref={inputRef} className="srOnly" tabIndex={-1} aria-hidden="true" type="file" accept="application/json,.json" onChange={select}/>
    {message && <p role="status">{message}</p>}
    {allowEmergency && rawDownloaded && <section>
      <p>本地记录损坏或存储空间不足时，可跳过预写恢复点。强制覆盖或重置可能造成无法恢复的数据丢失。</p>
      <label><input type="checkbox" checked={saved} onChange={event => setSaved(event.target.checked)}/>我已确认原始记录文件保存成功</label>
      {onReset && <Button ref={resetTriggerRef} type="button" variant="destructive" disabled={!saved} onClick={() => { selectGenerationRef.current++; closeRestore(); setResetOpen(true) }}>强制重置</Button>}
    </section>}
    {onReset && <Modal open={resetOpen && saved} onClose={() => setResetOpen(false)} triggerRef={resetTriggerRef} initialFocusRef={resetCancelRef} ariaLabel="确认强制重置" className="confirmationDialog">
      <p>将移除所有本地学习数据，包括自定义学习库、句子阅读记录和恢复点。原始记录不能直接导入。</p>
      <div className="confirmationActions">
        <Button ref={resetCancelRef} type="button" variant="secondary" onClick={() => setResetOpen(false)}>取消</Button>
        <Button type="button" variant="destructive" onClick={() => {
          try { onReset() } catch { setMessage('重置失败，请保留原始记录并检查存储权限。'); setResetOpen(false) }
        }}>确认强制重置</Button>
      </div>
    </Modal>}
    {pending && <Modal open={true} onClose={closeRestore} triggerRef={importTriggerRef} initialFocusRef={restoreCancelRef} ariaLabel="确认覆盖本地学习记录" className="confirmationDialog">
      <p>恢复会用这份已验证的备份覆盖 Lexora 学习记录。浏览器本地存储不支持跨多项原子写入；Lexora 会先尝试创建恢复点，并在失败时尝试回滚。</p>
      <BackupReplacementImpact impact={pending.impact}/>
      {allowEmergency && rawDownloaded && <p>{pending.file.schemaVersion === 1 || pending.file.manualSession === undefined
        ? '若跳过恢复点，还会清除损坏的手动练习或引导标记，以便重新启动；有效的省略记录仍保留。'
        : '若跳过恢复点，也会清除损坏的引导标记，以便重新启动。'}</p>}
      <div className="confirmationActions">
        <Button ref={restoreCancelRef} type="button" variant="secondary" onClick={closeRestore}>取消</Button>
        <Button type="button" variant="destructive" disabled={restoring} onClick={() => { void restore() }}>覆盖并恢复</Button>
        {allowEmergency && rawDownloaded && <Button type="button" variant="destructive" disabled={!saved || restoring} onClick={() => { void restore(true) }}>跳过恢复点并强制覆盖</Button>}
      </div>
    </Modal>}
  </main>
}
