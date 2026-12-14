import { useEffect, useRef, useState, type RefObject } from 'react'
import { FileText, Link2, X } from 'lucide-react'
import { importRemoteText, parseReaderImport, type ReaderImportResult } from '../../features/reader/importers'
import { Modal } from '../common/Modal'
import { Button } from '../ui/button'
import { isDesktop } from '../../lib/platform'

import { loadJson } from '../../lib/storage'
import { STORAGE_KEYS } from '../../lib/storageKeys'

type ImportProps = { open: boolean; triggerRef?: RefObject<HTMLButtonElement | null>; serviceUrl?: string; onClose: () => void; onImported: (result: ReaderImportResult) => void }

export function ReaderImportDialog(props: ImportProps) {
  return props.open ? <ImportForm {...props}/> : null
}

function getReaderServiceUrl(fallback?: string) {
  const saved = loadJson<unknown>(STORAGE_KEYS.syncServiceUrl, null)
  const configured = import.meta.env.VITE_LEXORA_SERVICE_URL
  return (typeof saved === 'string' && saved.trim()) || fallback?.trim() || configured?.trim() || 'http://127.0.0.1:8787'
}

function ImportForm({ serviceUrl, onClose, onImported, triggerRef }: ImportProps) {
  const [format, setFormat] = useState<'url' | 'plain-text' | 'html' | 'srt' | 'vtt'>('plain-text')
  const [title, setTitle] = useState('')
  const [audioUrl, setAudioUrl] = useState('')
  const desktop = isDesktop()
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const requestRef = useRef<AbortController | null>(null)
  useEffect(() => () => requestRef.current?.abort(), [])
  const close = () => {
    requestRef.current?.abort()
    onClose()
  }

  const submit = async () => {
    if (loading || requestRef.current) return
    if (!input.trim()) { setError(format === 'url' ? '请先输入文章 URL。' : '请先粘贴内容。'); return }
    if (!desktop && format !== 'url' && audioUrl.trim()) {
      try {
        const parsedAudioUrl = new URL(audioUrl.trim())
        if (!['http:', 'https:'].includes(parsedAudioUrl.protocol)) throw new Error('unsupported protocol')
      } catch {
        setError('音频地址必须是 http(s) URL；也可以留空继续导入文本。')
        return
      }
    }
    setError('')
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    try {
      const result = format === 'url' ? await importRemoteText(input, getReaderServiceUrl(serviceUrl), { signal: controller.signal }) : parseReaderImport(input, format, title)
      if (controller.signal.aborted) return
      onImported(format === 'url' || desktop || !audioUrl.trim() ? result : { ...result, audioUrl: audioUrl.trim() })
    } catch (cause) {
      if (controller.signal.aborted) return
      setError(cause instanceof Error ? cause.message : '导入失败，请检查输入格式。')
    } finally {
      requestRef.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  const selectFormat = (next: typeof format) => {
    if (loading) return
    if ((format === 'url') !== (next === 'url')) setInput('')
    setFormat(next)
    setError('')
  }
  return <Modal open triggerRef={triggerRef} onClose={close} initialFocusRef={inputRef} labelledBy="reader-import-title" className="readerImportDialog"><header><div><h2 id="reader-import-title">导入阅读内容</h2></div><button className="iconOnly" type="button" onClick={close} aria-label="关闭导入"><X size={19}/></button></header><div className="readerImportModes" role="group" aria-label="导入格式" style={{ flexWrap: 'wrap' }}>{(['plain-text', 'html', 'srt', 'vtt', ...(!desktop ? ['url' as const] : [])] as const).map(mode => <button key={mode} className={format === mode ? 'active' : ''} type="button" disabled={loading} aria-pressed={format === mode} onClick={() => selectFormat(mode)}>{mode === 'plain-text' ? <><FileText size={15}/>纯文本</> : mode === 'html' ? 'HTML' : mode === 'url' ? <><Link2 size={15}/>URL</> : mode.toUpperCase()}</button>)}</div>{format !== 'url' && <label className="readerImportTitle">标题<input value={title} onChange={event => setTitle(event.target.value)} placeholder="我的阅读"/></label>}{format !== 'url' && !desktop && <label className="readerImportTitle">可选音频 URL<input value={audioUrl} onChange={event => setAudioUrl(event.target.value)} placeholder="https://…/audio.mp3" inputMode="url"/></label>}<label className="readerImportInput">{format === 'url' ? '粘贴文章 URL' : format === 'plain-text' ? '粘贴纯文本' : format === 'html' ? '粘贴 HTML 文本' : `粘贴 ${format.toUpperCase()} 字幕`}<textarea ref={inputRef} readOnly={loading} value={input} onChange={event => setInput(event.target.value)} placeholder={format === 'url' ? 'https://…' : format === 'html' ? '<article>…</article>' : format === 'plain-text' ? '粘贴一段你想读的英文…' : '粘贴字幕内容…'} /></label>{format === 'url' && <p className="readerImportNote">URL 仅通过已配置的 Lexora 服务提取文本或字幕；不下载视频，也不处理视频二进制。</p>}{format !== 'url' && <p className="readerImportNote">{desktop ? '本地导入只处理文本、HTML 或字幕。' : '本地导入只处理文本、HTML 或字幕；音频 URL 为可选项，不会下载或处理视频。'}</p>}{error && <p className="readerImportError" role="alert">{error}</p>}<footer><Button variant="secondary" type="button" onClick={close}>取消</Button><Button type="button" disabled={loading} onClick={submit}>{loading ? '导入中…' : '导入并阅读'}</Button></footer></Modal>
}
