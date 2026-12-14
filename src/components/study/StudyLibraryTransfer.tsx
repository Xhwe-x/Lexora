import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Download, Upload } from 'lucide-react'
import { exportStudyLibrary, parseStudyLibrary, previewStudyLibraryImport, STUDY_LIBRARY_MAX_BYTES, STUDY_LIBRARY_SIZE_LABEL, type StudyLibraryImportPreview } from '../../features/study/libraryTransfer'
import { loadStudy, saveStudy } from '../../features/study/storage'
import type { StudySnapshot } from '../../features/study/library'
import { downloadJson } from '../../lib/storageSafety'
import { Button } from '../ui/button'

type Preview = { baseline: StudySnapshot; result: StudyLibraryImportPreview }
type Props = { onSaved: (snapshot: StudySnapshot) => void; blocked?: boolean }

export function StudyLibraryTransfer({ onSaved, blocked = false }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [feedback, setFeedback] = useState({ message: '', error: false })
  const setMessage = (message: string, error = false) => setFeedback({ message, error })
  useEffect(() => () => { generation.current += 1 }, [])

  const exportFile = () => {
    try {
      const loaded = loadStudy()
      if (loaded.writeBlocked) throw new Error(loaded.issue ?? '无法读取学习库。')
      const date = new Date()
      const dateLabel = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
      const file = exportStudyLibrary(loaded.snapshot)
      if (new Blob([JSON.stringify(file, null, 2)]).size > STUDY_LIBRARY_MAX_BYTES) {
        setMessage(`词单超过 ${STUDY_LIBRARY_SIZE_LABEL}，请从设置导出完整备份。`, true); return
      }
      downloadJson(`lexora-library-${dateLabel}.json`, file)
      setMessage('已发起下载，请确认文件已保存。')
    } catch (error) { setMessage(error instanceof Error ? error.message : '无法导出学习库。', true) }
  }

  const selectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const revision = ++generation.current
    setPreview(null); setMessage('')
    if (file.size > STUDY_LIBRARY_MAX_BYTES) { setMessage(`文件超过 ${STUDY_LIBRARY_SIZE_LABEL} 上限，未导入。`, true); return }
    try {
      const data = parseStudyLibrary(await file.text())
      if (revision !== generation.current) return
      const loaded = loadStudy()
      if (loaded.writeBlocked) throw new Error(loaded.issue ?? '无法读取学习库。')
      setPreview({ baseline: loaded.snapshot, result: previewStudyLibraryImport(loaded.snapshot, data) })
    } catch (error) {
      if (revision === generation.current) setMessage(error instanceof Error ? error.message : '文件无效，未导入。', true)
    }
  }

  const confirmImport = () => {
    if (!preview || blocked) return
    const result = saveStudy(preview.result.snapshot, undefined, preview.baseline)
    if (!result.ok) {
      setPreview(null); setMessage(result.code === 'conflict' ? '学习库已改变，请重新选择文件预览。' : result.message, true); return
    }
    setMessage(`已新增 ${preview.result.added} 条，跳过 ${preview.result.duplicates} 条。`)
    setPreview(null); onSaved(preview.result.snapshot)
  }

  return <section className="libraryTransfer" aria-label="学习库导入与导出">
    <div className="libraryTransferHeading"><div><h3>词单分享</h3><p>仅包含学习词条和词块，不含测试进度。最多 500 条、{STUDY_LIBRARY_SIZE_LABEL}，实际可用空间受浏览器配额限制。</p></div><div className="libraryTransferActions">
      <Button type="button" variant="secondary" onClick={exportFile}><Download size={16}/>导出学习库</Button>
      <Button type="button" variant="secondary" disabled={blocked} onClick={() => fileRef.current?.click()}><Upload size={16}/>导入学习库</Button>
    </div></div>
    <input ref={fileRef} className="srOnly" tabIndex={-1} aria-hidden="true" disabled={blocked} type="file" accept="application/json,.json" aria-label="选择学习库文件" onChange={event => void selectFile(event)}/>
    {preview && <div className="libraryTransferPreview"><p>将新增 {preview.result.added} 条、跳过 {preview.result.duplicates} 条。</p><div className="libraryTransferActions"><Button type="button" variant="ghost" onClick={() => { generation.current += 1; setPreview(null); setMessage('已取消导入。') }}>取消</Button><Button type="button" disabled={blocked} onClick={confirmImport}>确认导入</Button></div></div>}
    {feedback.message && <p role="status" style={feedback.error ? { color: 'var(--danger)' } : undefined}>{feedback.message}</p>}
  </section>
}
