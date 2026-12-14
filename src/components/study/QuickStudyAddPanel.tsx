import { useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle, X } from 'lucide-react'
import { getAi } from '../../ai'
import { validateAnalyzeDrafts } from '../../ai/validation'
import { CHUNK_MAX_TEXT, parseChunks } from '../../features/typing/chunks'
import { parseQuickStudyImport } from '../../features/study/import'
import { makeStudyId, mergeStudyEntries, normalizeStudy, parseStudyEntry, studyKey, type StudyEntry } from '../../features/study/library'
import { loadStudy, saveStudy } from '../../features/study/storage'
import { Modal } from '../common/Modal'
import { Button } from '../ui/button'
import { StudyLibraryTransfer } from './StudyLibraryTransfer'

type Props = { open: boolean; initialType: 'word' | 'sentence'; onClose: () => void; onSaved: () => void; onPractice: () => void }
const ANALYZE_TIMEOUT_MS = 20_000
type Draft = StudyEntry & { selected: boolean; chunkText: string; originId?: string; originKey?: string }
const toChunkText = (entry: StudyEntry) => (entry.chunks ?? []).map(c => [c.text, c.meaning ?? '', c.pos ?? '', c.phonetic ?? ''].join(' | ')).join('\n')
function readChunks(value: string) {
  const rows = value.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const values = line.split('|').map(item => item.trim())
    if (!values[0] || values.length > 4) return null
    const [text, meaning, pos, phonetic] = values
    return { text, kind: /\s/u.test(text) ? 'phrase' as const : 'word' as const, ...(meaning ? { meaning } : {}), ...(pos ? { pos } : {}), ...(phonetic ? { phonetic } : {}) }
  })
  return rows.includes(null) ? null : parseChunks(rows)
}
export function QuickStudyAddPanel({ open, initialType, onClose, onSaved, onPractice }: Props) {
  const [tab, setTab] = useState<'word' | 'sentence'>('word')
  const [inputs, setInputs] = useState({ word: '', sentence: '' })
  const input = inputs[tab]
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState<StudyEntry[]>([])
  const [libraryImported, setLibraryImported] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [message, setMessage] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const generation = useRef(0)
  const parsed = useMemo(() => parseQuickStudyImport(input, tab), [input, tab])
  const cancel = () => { generation.current += 1; controller.current?.abort(); controller.current = null; setAnalyzing(false) }
  useEffect(() => () => cancel(), [])
  useEffect(() => { if (!open) cancel() }, [open])
  useEffect(() => { if (open) { setTab(initialType); setInputs({ word: '', sentence: '' }); setRowErrors({}); setSaved([]); setLibraryImported(false); setSelectedIds([]); setDrafts([]); setMessage('') } }, [initialType, open])
  if (!open) return null
  const analyzer = getAi()
  const resetForInput = (value: string) => { cancel(); setInputs(values => ({ ...values, [tab]: value })); setRowErrors({}); setSaved([]); setSelectedIds([]); setDrafts([]); setMessage('') }
  const save = () => {
    if (!parsed.entries.length || parsed.errors.length || analyzing) return
    const loaded = loadStudy()
    if (loaded.writeBlocked) { setMessage(loaded.issue ?? '学习列表无法读取，未保存。'); return }
    const merged = mergeStudyEntries(loaded.snapshot.entries, parsed.entries)
    if (merged.overflow) { setMessage(`学习列表容量不足；本次需要 ${parsed.entries.length} 条，未保存任何内容。`); return }
    const outcome = saveStudy({ ...loaded.snapshot, entries: merged.entries }, undefined, loaded.snapshot)
    if (!outcome.ok) { setMessage(outcome.message); return }
    const byKey = new Map(merged.entries.map(entry => [studyKey(entry), entry]))
    const actual = parsed.entries.map(entry => byKey.get(studyKey(entry)) ?? entry)
    setInputs(values => ({ ...values, [tab]: '' }))
    setSaved(actual); setSelectedIds(actual.map(entry => entry.id)); setMessage(`已添加 ${merged.added} 条，跳过重复 ${merged.duplicates} 条。`); onSaved()
  }
  const analyze = async () => {
    const selected = saved.filter(entry => selectedIds.includes(entry.id)); if (!selected.length || analyzing) return
    cancel(); setMessage(''); setRowErrors({}); const active = new AbortController(); const revision = ++generation.current; controller.current = active; setAnalyzing(true)
    let timedOut = false
    const timer = window.setTimeout(() => { timedOut = true; active.abort() }, ANALYZE_TIMEOUT_MS)
    try {
      const cancelled = new Promise<never>((_, reject) => {
        active.signal.addEventListener('abort', () => reject(new DOMException('Analysis cancelled', 'AbortError')), { once: true })
      })
      if (!analyzer) throw new Error('No analyzer available')
      const analysis = analyzer.analyze(selected.map(entry => ({ id: entry.id, target: entry.en, cue: entry.zh })), active.signal)
      const result = validateAnalyzeDrafts(await Promise.race([analysis, cancelled]))
      if (active.signal.aborted || revision !== generation.current) return
      const byId = new Map(selected.map(entry => [entry.id, entry]))
      const identified = new Set<string>()
      const accepted: Draft[] = []
      for (const draft of result.drafts) {
        // Only legacy analyzers may omit sourceId; an unknown ID must never bind by text.
        const matches = draft.sourceId ? [] : selected.filter(entry => normalizeStudy(entry.en) === normalizeStudy(draft.text))
        const source = draft.sourceId ? byId.get(draft.sourceId) : matches.length === 1 ? matches[0] : undefined
        if ((draft.sourceId && !source) || (source && identified.has(source.id)) || matches.length > 1) continue
        if (source) identified.add(source.id)
        const base = source ?? { id: makeStudyId(), type: tab, en: draft.text, zh: draft.cue ?? '' }
        accepted.push({
          ...base, en: draft.text, zh: draft.cue ?? base.zh, chunks: draft.chunks, selected: true,
          chunkText: toChunkText({ ...base, chunks: draft.chunks }),
          ...(source ? { originId: source.id, originKey: studyKey(source) } : {})
        })
      }
      setDrafts(accepted)
      setMessage(`本地离线切词；已丢弃 ${result.discarded + result.drafts.length - accepted.length} 条无效结果。`)
    } catch {
      if (revision === generation.current && (timedOut || !active.signal.aborted)) setMessage(timedOut ? '本地分析超时，原词条仍已保存。请重试。' : '分析未完成，请重试。')
    } finally {
      window.clearTimeout(timer)
      if (revision === generation.current) { controller.current = null; setAnalyzing(false) }
    }
  }
  const importDrafts = () => {
    const loaded = loadStudy()
    if (loaded.writeBlocked) { setMessage(loaded.issue ?? '学习列表无法读取。'); return }
    const existingByKey = new Map(loaded.snapshot.entries.map(entry => [studyKey(entry), entry]))
    const originalById = new Map(saved.map(item => [item.id, item]))
    const errors: Record<string, string> = {}
    const entries: StudyEntry[] = []
    const seen = new Set<string>()
    for (const draft of drafts.filter(item => item.selected)) {
      const chunks = readChunks(draft.chunkText)
      const original = draft.originId ? originalById.get(draft.originId) : undefined
      const id = original && studyKey({ ...original, en: draft.en.trim() }) !== draft.originKey ? makeStudyId() : original?.id ?? draft.id
      const entry = chunks && parseStudyEntry({
        id, type: draft.type, en: draft.en.trim(), zh: draft.zh.trim(), chunks,
        ...(original?.context ? { context: original.context } : {}),
        ...(original?.sourceWordId ? { sourceWordId: original.sourceWordId } : {})
      })
      if (!entry || !validateAnalyzeDrafts([{ text: entry.en, cue: entry.zh, chunks: entry.chunks }]).drafts.length) {
        errors[draft.id] = '请检查英文、释义和词块格式。每行最多 4 列，词块总数 1–50。'
        continue
      }
      if (original && JSON.stringify(existingByKey.get(studyKey(original))) !== JSON.stringify(original)) {
        errors[draft.id] = '原条目已在其他页面改变，请重新载入后分析。'
        continue
      }
      const key = studyKey(entry)
      if (seen.has(key) || (existingByKey.has(key) && existingByKey.get(key)?.id !== original?.id)) {
        errors[draft.id] = '英文与已有条目或本批次其他行重复。'
        continue
      }
      seen.add(key)
      entries.push(entry)
    }
    setRowErrors(errors)
    if (Object.keys(errors).length) { setMessage('请修正内容和词块，或取消勾选标错的行。未导入任何内容。'); return }
    if (!entries.length) return
    const merged = mergeStudyEntries(loaded.snapshot.entries, entries, { updateExisting: true })
    if (merged.overflow) { setMessage('学习列表容量不足，未导入任何内容。'); return }
    const outcome = saveStudy({ ...loaded.snapshot, entries: merged.entries }, undefined, loaded.snapshot)
    if (!outcome.ok) { setMessage(outcome.message); return }
    const refreshed = new Map(merged.entries.map(entry => [studyKey(entry), entry]))
    const accepted = entries.map(entry => refreshed.get(studyKey(entry)) ?? entry)
    setSaved(accepted)
    setSelectedIds(accepted.map(entry => entry.id))
    setDrafts([])
    onSaved()
    setMessage(`已更新/导入 ${entries.length} 条分析内容。`)
  }
  const updateDraft = (index: number, patch: Partial<Draft>) => {
    setDrafts(items => items.map((item, i) => i === index ? { ...item, ...patch } : item))
    setRowErrors(errors => ({ ...errors, [drafts[index].id]: '' }))
    setMessage('')
  }
  const changeTab = (next: 'word' | 'sentence') => {
    if (next === tab) return
    cancel(); setTab(next); setSaved([]); setSelectedIds([]); setDrafts([]); setRowErrors({}); setMessage('')
  }
  const close = () => { cancel(); onClose() }
  const reviewing = drafts.length > 0
  return <Modal open onClose={close} ariaLabel="添加学习内容" className="quickStudyModal" backdropClassName="modalBackdrop contentFlowBackdrop">
    <header className="quickStudyHeading">
      <h2>添加学习内容</h2>
      <Button type="button" variant="ghost" aria-label="关闭" onClick={close}><X aria-hidden size={20}/></Button>
    </header>
    <div className="quickStudyScroll" key={reviewing ? 'drafts' : 'input'}>
      {!reviewing ? <div className="quickEntryFields">
        <div className="quickTabs">
          <Button type="button" variant={tab === 'word' ? 'default' : 'secondary'} aria-pressed={tab === 'word'} onClick={() => changeTab('word')}>单词</Button>
          <Button type="button" variant={tab === 'sentence' ? 'default' : 'secondary'} aria-pressed={tab === 'sentence'} onClick={() => changeTab('sentence')}>句子</Button>
        </div>
        <label>输入内容<textarea value={input} onChange={event => resetForInput(event.target.value)} rows={4} placeholder={tab === 'word' ? 'ability 能力' : 'Give me a minute. | 给我一分钟。'}/></label>
        <p>每行英文 | 中文，自动识别中英文列。{tab === 'word' ? '单词也可用空格分隔或只填英文。' : ''}最多 500 行，每行 {CHUNK_MAX_TEXT} 字符。</p>
        {input.trim() && <>
          <p>请核对英文、中文顺序：{parsed.entries.length} 条有效，重复 {parsed.duplicates} 条，问题 {parsed.errors.length} 条。</p>
          <div className="quickPreview" aria-label="导入预览">
            {!parsed.rows.length && parsed.errors.map(error => <p key={error} className="quickError">{error}</p>)}
            {parsed.rows.map(row => <p key={row.line} className={row.error ? 'quickError' : row.duplicate ? 'quickDuplicate' : ''}>
              <small>{row.line}</small>
              {row.entry ? <><b lang="en">{row.entry.en}</b><span>{row.entry.zh || '缺释义'}</span></> : <span>{row.raw}</span>}
              {row.error && <em>{row.error}</em>}{row.duplicate && <em>重复</em>}
            </p>)}
          </div>
        </>}
        {saved.length > 0 && <div className="quickSelection">
          <label><input type="checkbox" disabled={analyzing} checked={selectedIds.length === saved.length}
            onChange={event => setSelectedIds(event.target.checked ? saved.map(entry => entry.id) : [])}/>全选（{selectedIds.length} / {saved.length}）</label>
          {saved.map(entry => <label key={entry.id}><input type="checkbox" disabled={analyzing} checked={selectedIds.includes(entry.id)}
            onChange={event => setSelectedIds(ids => event.target.checked ? [...ids, entry.id] : ids.filter(id => id !== entry.id))}/>{entry.en} {entry.zh}</label>)}
        </div>}
        <p>{analyzer?.description || '可选本地分析仅离线切词，不生成释义、词性或音标。'}</p>
        <StudyLibraryTransfer onSaved={() => { setLibraryImported(true); onSaved() }}/>
      </div> : <section>
        <h3>确认分析</h3>
        <p>词块每行填写：英文 | 释义 | 词性 | 音标，后三项可留空。</p>
        <label><input type="checkbox" checked={drafts.every(draft => draft.selected)}
          onChange={event => setDrafts(items => items.map(item => ({ ...item, selected: event.target.checked })))}/>全选草稿</label>
        {drafts.map((draft, index) => <div key={draft.id} role="group" aria-label={`第 ${index + 1} 条`} aria-describedby={rowErrors[draft.id] ? `draft-error-${index}` : undefined}>
          <label><input type="checkbox" checked={draft.selected} onChange={event => updateDraft(index, { selected: event.target.checked })}/>接受</label>
          <label>英文<input value={draft.en} lang="en" maxLength={CHUNK_MAX_TEXT} onChange={event => updateDraft(index, { en: event.target.value })}/></label>
          <label>释义<input value={draft.zh} maxLength={CHUNK_MAX_TEXT} onChange={event => updateDraft(index, { zh: event.target.value })}/></label>
          <label>词块<textarea value={draft.chunkText} rows={3} onChange={event => updateDraft(index, { chunkText: event.target.value })}/></label>
          {rowErrors[draft.id] && <p id={`draft-error-${index}`} className="quickError" role="alert">{rowErrors[draft.id]}</p>}
          <Button type="button" variant="ghost" onClick={() => setDrafts(items => items.filter((_, i) => i !== index))}>丢弃</Button>
        </div>)}
      </section>}
    </div>
    <footer>
      {message && <p role="status">{message}</p>}
      <div className="onboardingActions">
        {reviewing ? <Button type="button" variant="secondary" onClick={() => { cancel(); setDrafts([]); setMessage('') }}>返回添加</Button> :
          !saved.length && <Button type="button" disabled={!parsed.entries.length || Boolean(parsed.errors.length) || analyzing} onClick={save}>确认保存</Button>}
        {saved.length > 0 && !reviewing && <Button type="button" variant="secondary" disabled={analyzing || !selectedIds.length} onClick={() => void analyze()}>
          {analyzing ? <><LoaderCircle size={16} aria-hidden/>分析中…</> : '可选本地分析'}
        </Button>}
        {analyzing && <Button type="button" variant="ghost" onClick={cancel}>取消分析</Button>}
        {reviewing && <Button type="button" disabled={!drafts.some(draft => draft.selected)} onClick={importDrafts}>导入已确认分析</Button>}
        {!reviewing && (saved.length > 0 || libraryImported) && <Button type="button" onClick={() => { cancel(); onPractice() }}>去练习</Button>}
      </div>
    </footer>
  </Modal>
}
