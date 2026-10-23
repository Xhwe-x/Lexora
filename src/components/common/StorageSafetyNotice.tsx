import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { createBackup, parseBackup, type BackupFile } from '../../features/backup'
import type { SyncState } from '../../features/sync/client'
import { downloadJson } from '../../lib/storageSafety'
import { Button } from '../ui/button'

type RawEntry = { key: string; raw: string | null }

export function StorageSafetyNotice({ issues, rawEntries, snapshot, onRestore }: {
  issues: string[]
  rawEntries: RawEntry[]
  snapshot: SyncState
  onRestore: (file: BackupFile) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<BackupFile>()
  const [message, setMessage] = useState('')
  const unavailable = issues.includes('unavailable') || issues.includes('write-failed')
  const exportCurrent = () => {
    try { const backup = createBackup(snapshot); downloadJson(`lexora-recovery-${backup.exportedAt.slice(0, 10)}.json`, backup); setMessage('已发起当前内存恢复备份下载。') } catch { setMessage('无法创建当前内存恢复备份；请先导出原始记录。') }
  }
  const exportRaw = () => downloadJson(`lexora-raw-storage-${new Date().toISOString().slice(0, 10)}.json`, {
    format: 'lexora-raw-storage-export', notImportable: true, exportedAt: new Date().toISOString(), records: rawEntries
  })
  const select = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try { setPending(parseBackup(await file.text())); setMessage('备份已验证。确认后将覆盖 Lexora 学习记录。') } catch { setPending(undefined); setMessage('所选文件不是当前版本可恢复的 Lexora 备份。') }
  }
  return <main className="storageSafetyNotice" role="alert">
    <h1>学习记录需要先恢复</h1>
    <p>{unavailable ? '浏览器存储当前不可用或未能保存。为保护现有记录，Lexora 已暂停写入。' : '检测到无法确认有效的本地学习记录。为保护原始内容，Lexora 已暂停写入。'}</p>
    <p>你可以先下载当前内存中的有效恢复备份，或导出原始记录留存；原始记录不能直接导入。</p>
    <div className="storageSafetyActions">
      <Button type="button" onClick={exportCurrent}><Download size={16}/>下载当前恢复备份</Button>
      <Button type="button" variant="secondary" onClick={exportRaw}><Download size={16}/>导出原始记录</Button>
      <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()}><Upload size={16}/>导入备份恢复</Button>
    </div>
    <input ref={inputRef} className="srOnly" type="file" accept="application/json,.json" onChange={select}/>
    {message && <p role="status">{message}</p>}
    {pending && <section className="storageSafetyConfirm" role="dialog" aria-label="确认覆盖本地学习记录">
      <p>恢复会用这份已验证的备份覆盖 Lexora 学习记录。浏览器本地存储不支持跨多项原子写入；Lexora 会先尝试创建恢复点，并在失败时尝试回滚。</p>
      <Button type="button" variant="secondary" onClick={() => setPending(undefined)}>取消</Button>
      <Button type="button" onClick={() => { try { onRestore(pending) } catch (error) { setMessage(error instanceof Error ? error.message : '恢复失败；原始记录仍被保留。'); setPending(undefined) } }}>覆盖并恢复</Button>
    </section>}
  </main>
}
