import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getAi } from '../../ai'
import { validateAnalyzeDrafts } from '../../ai/validation'
import { parseChunks } from '../../features/typing/chunks'
import { parseQuickStudyImport } from '../../features/study/import'
import { makeStudyId, mergeStudyEntries, normalizeStudy, parseStudyEntry, studyKey, type StudyEntry } from '../../features/study/library'
import { loadStudy, saveStudy } from '../../features/study/storage'
import { Modal } from '../common/Modal'
import { Button } from '../ui/button'

type Props = { open: boolean; initialType: 'word' | 'sentence'; onClose: () => void; onSaved: () => void; onPractice: () => void }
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
  const [input, setInput] = useState('')
  const [saved, setSaved] = useState<StudyEntry[]>([])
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
  useEffect(() => { if (open) { setTab(initialType); setInput(''); setSaved([]); setSelectedIds([]); setDrafts([]); setMessage('') } }, [initialType, open])
  if (!open) return null
  const resetForInput = (value: string) => { cancel(); setInput(value); setSaved([]); setSelectedIds([]); setDrafts([]); setMessage('') }
  const save = () => {
    if (!parsed.entries.length || parsed.errors.length || analyzing) return
    const loaded = loadStudy()
    if (loaded.writeBlocked) { setMessage(loaded.issue ?? '学习列表无法读取，未保存。'); return }
    const merged = mergeStudyEntries(loaded.snapshot.entries, parsed.entries)
    if (merged.overflow) { setMessage(`学习列表容量不足；本次需要 ${parsed.entries.length} 条，未保存任何内容。`); return }
    if (!saveStudy({ ...loaded.snapshot, entries: merged.entries }, undefined, loaded.snapshot)) { setMessage('保存失败：学习列表可能已在其他页面改变。'); return }
    const actual = parsed.entries.map(entry => merged.entries.find(item => studyKey(item) === studyKey(entry)) ?? entry)
    setSaved(actual); setSelectedIds(actual.map(entry => entry.id)); setMessage(`已添加 ${merged.added} 条，跳过重复 ${merged.duplicates} 条。`); onSaved()
  }
  const analyze = async () => {
    const selected = saved.filter(entry => selectedIds.includes(entry.id)); if (!selected.length || analyzing) return
    cancel(); const active = new AbortController(); const revision = ++generation.current; controller.current = active; setAnalyzing(true)
    try {
      const result = validateAnalyzeDrafts(await getAi().analyze(selected.map(entry => ({ id: entry.id, target: entry.en, cue: entry.zh })), active.signal))
      if (active.signal.aborted || revision !== generation.current) return
      setDrafts(result.drafts.map(draft => {
        const matches = selected.filter(entry => normalizeStudy(entry.en) === normalizeStudy(draft.text))
        const source = matches.length === 1 ? matches[0] : undefined
        const base = source ?? { id: makeStudyId(), type: tab, en: draft.text, zh: draft.cue ?? '' }
        return { ...base, en: draft.text, zh: draft.cue ?? base.zh, chunks: draft.chunks, selected: true, chunkText: toChunkText({ ...base, chunks: draft.chunks }), ...(source ? { originId: source.id, originKey: studyKey(source) } : {}) }
      }))
      setMessage(`${getAi().description ?? '本地分析'}；已丢弃 ${result.discarded} 条无效结果。`)
    } catch { if (!active.signal.aborted && revision === generation.current) setMessage('分析未完成，请重试。') } finally { if (revision === generation.current) setAnalyzing(false) }
  }
  const importDrafts = () => {
    const entries: StudyEntry[] = []
    for (const draft of drafts.filter(item => item.selected)) {
      const chunks = readChunks(draft.chunkText)
      const original = draft.originId ? saved.find(item => item.id === draft.originId) : undefined
      const id = original && studyKey({ ...original, en: draft.en.trim() }) !== draft.originKey ? makeStudyId() : original?.id ?? draft.id
      const entry = chunks && parseStudyEntry({ id, type: draft.type, en: draft.en.trim(), zh: draft.zh.trim(), ...(original?.context ? { context: original.context } : {}), ...(original?.sourceWordId ? { sourceWordId: original.sourceWordId } : {}), chunks })
      if (!entry || !validateAnalyzeDrafts([{ text: entry.en, cue: entry.zh, chunks: entry.chunks }]).drafts.length) { setMessage('请修正内容和词块：英文 | 释义 | 词性 | 音标。'); return }
      entries.push(entry)
    }
    if (!entries.length) return
    const loaded = loadStudy(); if (loaded.writeBlocked) { setMessage(loaded.issue ?? '学习列表无法读取。'); return }
    const existingByKey = new Map(loaded.snapshot.entries.map(entry => [studyKey(entry), entry]))
    const seen = new Set<string>()
    for (const [index, entry] of entries.entries()) {
      const draft = drafts.filter(item => item.selected)[index]
      const key = studyKey(entry)
      const original = draft?.originId ? saved.find(item => item.id === draft.originId) : undefined
      if (seen.has(key) || (existingByKey.get(key) && existingByKey.get(key)?.id !== original?.id)) { setMessage('导入内容与已有学习项重复，原内容未改变。'); return }
      seen.add(key)
    }
    const merged = mergeStudyEntries(loaded.snapshot.entries, entries, { updateExisting: true })
    if (merged.overflow || !saveStudy({ ...loaded.snapshot, entries: merged.entries }, undefined, loaded.snapshot)) { setMessage('无法导入分析结果，原内容未改变。'); return }
    onSaved(); setMessage(`已更新/导入 ${entries.length} 条分析内容。`)
  }
  const changeTab = (next: 'word' | 'sentence') => { cancel(); setTab(next); setSaved([]); setSelectedIds([]); setDrafts([]); setMessage('') }
  return createPortal(<Modal open onClose={() => { cancel(); onClose() }} ariaLabel="添加学习内容" className="quickStudyModal" backdropClassName="modalBackdrop contentFlowBackdrop"><h2>添加学习内容</h2><div className="quickEntryFields" hidden={drafts.length > 0}><div className="quickTabs"><Button type="button" variant={tab === 'word' ? 'default' : 'secondary'} aria-pressed={tab === 'word'} onClick={() => changeTab('word')}>单词</Button><Button type="button" variant={tab === 'sentence' ? 'default' : 'secondary'} aria-pressed={tab === 'sentence'} onClick={() => changeTab('sentence')}>句子</Button></div><label>输入内容<textarea value={input} onChange={event => resetForInput(event.target.value)} rows={6} placeholder={tab === 'word' ? 'ability 能力' : '给我一分钟。 | Give me a minute.'}/></label><div className="quickPreview">{parsed.rows.map(row => <p key={row.line} className={row.error ? 'quickError' : row.duplicate ? 'quickDuplicate' : ''}><small>{row.line}</small>{row.entry ? <><b lang="en">{row.entry.en}</b><span>{row.entry.zh || '缺释义'}</span></> : <span>{row.raw}</span>}{row.error && <em>{row.error}</em>}{row.duplicate && <em>重复</em>}</p>)}</div><p>{parsed.entries.length} 条有效，重复 {parsed.duplicates} 条，问题 {parsed.errors.length} 条；最多 500 个非空行，每行 300 字符。</p>{saved.length > 0 && <div>{saved.map(entry => <label key={entry.id}><input type="checkbox" checked={selectedIds.includes(entry.id)} onChange={event => setSelectedIds(ids => event.target.checked ? [...ids, entry.id] : ids.filter(id => id !== entry.id))}/>{entry.en} {entry.zh}</label>)}</div>}</div><div className="onboardingActions">{drafts.length ? <Button type="button" variant="secondary" onClick={() => { cancel(); setDrafts([]) }}>返回添加</Button> : <Button type="button" variant="secondary" disabled={!parsed.entries.length || Boolean(parsed.errors.length) || analyzing} onClick={save}>确认保存</Button>}{saved.length > 0 && <Button type="button" onClick={() => { cancel(); onPractice() }}>去练习</Button>}{saved.length > 0 && <Button type="button" disabled={analyzing || !selectedIds.length} onClick={() => void analyze()}>可选本地分析</Button>}{analyzing && <Button type="button" variant="ghost" onClick={cancel}>取消分析</Button>}</div>{drafts.length > 0 && <section><h3>确认分析</h3><p>词块每行填写：英文 | 释义 | 词性 | 音标，后三项可留空。</p>{drafts.map((draft, index) => <div key={draft.id}><label><input type="checkbox" checked={draft.selected} onChange={event => setDrafts(items => items.map((item, i) => i === index ? { ...item, selected: event.target.checked } : item))}/>接受</label><label>英文<input value={draft.en} lang="en" onChange={event => setDrafts(items => items.map((item, i) => i === index ? { ...item, en: event.target.value } : item))}/></label><label>释义<input value={draft.zh} onChange={event => setDrafts(items => items.map((item, i) => i === index ? { ...item, zh: event.target.value } : item))}/></label><label>词块<textarea value={draft.chunkText} rows={3} onChange={event => setDrafts(items => items.map((item, i) => i === index ? { ...item, chunkText: event.target.value } : item))}/></label><Button type="button" variant="ghost" onClick={() => setDrafts(items => items.filter((_, i) => i !== index))}>丢弃</Button></div>)}<Button type="button" disabled={!drafts.some(draft => draft.selected)} onClick={importDrafts}>导入已确认分析</Button></section>}{message && <p role="status">{message}</p>}<Button type="button" variant="ghost" onClick={() => { cancel(); onClose() }}>关闭</Button></Modal>, document.fullscreenElement ?? document.body)
}
