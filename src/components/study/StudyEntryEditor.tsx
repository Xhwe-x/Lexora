import { useMemo, useRef, useState } from 'react'
import { Modal } from '../common/Modal'
import { Button } from '../ui/button'
import { words } from '../../data/words'
import {
  isStudyType, makeStudyId, mergeStudyEntries, parseStudyEntry, studyKey,
  STUDY_MAX_ENTRIES, STUDY_TYPE_LABELS, type StudyEntry, type StudyType
} from '../../features/study/library'
import { parseStudyImport } from '../../features/study/import'

const emptyForm = { type: 'word' as StudyType, en: '', zh: '', context: '', sourceWordId: '' }
type Props = {
  entries: StudyEntry[]
  onSave: (entries: StudyEntry[]) => boolean
  blocked: boolean
}
export function StudyEntryEditor({ entries, onSave, blocked }: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  const composing = useRef(false)
  const cancelDelete = useRef<HTMLButtonElement>(null)
  const [deleting, setDeleting] = useState<StudyEntry | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [bulk, setBulk] = useState('')
  const [message, setMessage] = useState('')
  const parsed = useMemo(() => parseStudyImport(bulk, form.type), [bulk, form.type])
  const prior = editingId ? entries.find(item => item.id === editingId) : undefined
  const clearsChunks = Boolean(prior?.chunks?.length && (prior.en !== form.en.trim() || prior.type !== form.type))
  const needle = query.trim().toLowerCase()
  const filtered = entries.filter(entry => (filter === 'all' || filter === entry.type) &&
    (!needle || [entry.en, entry.zh, entry.context].some(value => value?.toLowerCase().includes(needle))))
  const enteredWords = entries.filter(entry => entry.type === 'word' && entry.id !== editingId)
  const sourceLabel = (id: string) => {
    const entry = entries.find(entry => entry.type === 'word' && entry.id === id)
    const canonical = words.find(word => word.id === id)
    return entry ? `已录入单词：${entry.en}` : canonical ? `内置单词：${canonical.en}` : `关联单词已删除（${id}）`
  }
  const clearForm = () => { setForm(emptyForm); setEditingId(null) }
  const save = () => {
    if (blocked) return
    if (editingId && !prior) { setMessage('该条目已删除，请重新录入。'); return }
    const entry = parseStudyEntry({
      id: editingId ?? makeStudyId(), type: form.type, en: form.en.trim(), zh: form.zh.trim(),
      ...(form.context.trim() ? { context: form.context.trim() } : {}),
      ...(form.sourceWordId ? { sourceWordId: form.sourceWordId } : {}),
      ...(prior && prior.en === form.en.trim() && prior.type === form.type && prior.chunks ? { chunks: prior.chunks } : {})
    })
    if (!entry) { setMessage('请填写英文；单词中文可留空，其他类型中文必填。'); return }
    if (entries.some(item => item.id !== editingId && studyKey(item) === studyKey(entry))) {
      setMessage('相同类型、英文和关联词的内容已存在，保留首次录入的翻译。'); return
    }
    if (!editingId && entries.length >= STUDY_MAX_ENTRIES) { setMessage(`学习列表最多保存 ${STUDY_MAX_ENTRIES} 条。`); return }
    const next = editingId ? entries.map(item => item.id === editingId ? entry : item) : [...entries, entry]
    if (!onSave(next)) { setMessage('保存失败，表单内容已保留。'); return }
    clearForm()
    setMessage(editingId ? '已保存修改。' : '已加入学习列表。')
  }
  const importBulk = () => {
    const merged = mergeStudyEntries(entries, parsed.entries)
    if (merged.added && !onSave(merged.entries)) {
      setMessage('保存失败，未导入任何条目；批量文本已保留。'); return
    }
    setMessage([
      `已保存 ${merged.added} 条，跳过重复 ${merged.duplicates} 条。`,
      ...(merged.overflow ? [`超过 ${STUDY_MAX_ENTRIES} 条上限，未导入 ${merged.overflow} 条。`] : []),
      ...parsed.errors
    ].join('\n'))
    if (merged.added && !parsed.errors.length && !merged.overflow) setBulk('')
  }
  const deduplicate = () => {
    const merged = mergeStudyEntries([], entries)
    if (!merged.duplicates) { setMessage('列表中没有重复内容。'); return }
    if (onSave(merged.entries)) setMessage(`已移除 ${merged.duplicates} 条重复内容，保留首次录入的翻译。`)
  }
  return <>
    <form ref={formRef} className="studyEntryForm" aria-labelledby="study-entry-heading"
      onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
      onKeyDown={event => {
        if (event.key === 'Enter' && (event.repeat || event.nativeEvent.isComposing || composing.current || event.keyCode === 229)) event.preventDefault()
      }}
      onSubmit={event => { event.preventDefault(); if (!composing.current) save() }}>
      <h2 id="study-entry-heading">{editingId ? '编辑学习内容' : '录入学习内容'}</h2>
      <label>类型<select value={form.type} onChange={event => {
        if (isStudyType(event.target.value)) setForm({ ...form, type: event.target.value })
      }}>{Object.entries(STUDY_TYPE_LABELS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
      <label>英文<input value={form.en} maxLength={800} lang="en" onChange={event => setForm({ ...form, en: event.target.value })}/></label>
      <label>中文<input value={form.zh} maxLength={800} onChange={event => setForm({ ...form, zh: event.target.value })}/></label>
      <label>语境（可选）<textarea value={form.context} maxLength={2000} rows={2} onChange={event => setForm({ ...form, context: event.target.value })}/></label>
      <label>关联单词（可选）<select value={form.sourceWordId} onChange={event => setForm({ ...form, sourceWordId: event.target.value })}>
        <option value="">不关联</option>
        <optgroup label="已录入单词">{enteredWords.map(entry => <option key={entry.id} value={entry.id}>{entry.en} · {entry.zh}</option>)}</optgroup>
        <optgroup label="内置单词">{words.map(word => <option key={word.id} value={word.id}>{word.en} · {word.zh}</option>)}</optgroup>
        {form.sourceWordId && !enteredWords.some(entry => entry.id === form.sourceWordId) && !words.some(word => word.id === form.sourceWordId) &&
          <option value={form.sourceWordId}>{sourceLabel(form.sourceWordId)}</option>}
      </select></label>
      {clearsChunks && <p role="alert" id="study-chunk-warning">英文或类型已变更，保存将清除原有词块。取消编辑可保留词块。</p>}
      <div className="studyActions"><Button type="submit" disabled={blocked} aria-describedby={clearsChunks ? 'study-chunk-warning' : undefined}>{editingId ? '保存修改' : '加入学习列表'}</Button>
        {editingId && <Button type="button" variant="secondary" onClick={clearForm}>取消编辑</Button>}</div>
    </form>
    <details className="studyBulk"><summary>批量导入</summary>
      <p>每行一条：英文 | 中文 | 可选语境。自动识别中英文列，请核对预览。使用 TAB、竖线 | 或 CSV 逗号分隔；CSV 中的逗号需包在双引号内，双引号写成两个双引号。默认类型为当前选择的类型；可在英文前添加 word:、phrase:、sentence: 混合导入。批量内容默认不关联单词，可在导入后编辑关联。单次最多处理 300 个非空行、120 万字符。</p>
      <label>批量文本<textarea value={bulk} onChange={event => setBulk(event.target.value)} rows={6}/></label>
      {!!bulk.trim() && <div className="quickPreview" aria-label="导入预览">
        {parsed.entries.map(entry => <p key={entry.id}><small>{STUDY_TYPE_LABELS[entry.type]}</small><b lang="en">{entry.en}</b><span>{entry.zh || '缺释义'}</span></p>)}
        {parsed.errors.map(error => <p className="quickError" key={error}>{error}</p>)}
      </div>}
      <Button type="button" disabled={blocked || !bulk.trim()} onClick={importBulk}>导入文本</Button>
    </details>
    {message && <p role="status" className="studyMessage">{message}</p>}
    <div className="studyListHeading"><h2>学习列表（{entries.length} / {STUDY_MAX_ENTRIES}）</h2><Button type="button" variant="secondary" disabled={blocked} onClick={deduplicate}>列表去重</Button></div>
    <div className="studyFilters">
      <label>搜索学习列表<input type="search" placeholder="英文、中文或语境" value={query} onChange={event => setQuery(event.target.value)}/></label>
      <label>筛选类型<select value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">全部类型</option>
        {Object.entries(STUDY_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {(needle || filter !== 'all') && <Button type="button" variant="ghost" onClick={() => { setQuery(''); setFilter('all') }}>清除筛选</Button>}
    </div>
    {(needle || filter !== 'all') && <p aria-live="polite">找到 {filtered.length} 条。筛选只影响列表显示，不改变测试范围。</p>}
    {!entries.length && <p>请先录入学习内容。</p>}
    <ul className="studyEntries">{filtered.map(entry => <li key={entry.id}>
      <div><small>{STUDY_TYPE_LABELS[entry.type]}</small><strong lang="en">{entry.en}</strong><p>{entry.zh || '未填写释义'}</p>
        {entry.context && <p className="studyContext">语境：{entry.context}</p>}
        {entry.sourceWordId && <p className="studyContext">{sourceLabel(entry.sourceWordId)}</p>}</div>
      <div className="studyActions"><Button type="button" variant="secondary" onClick={() => {
        setEditingId(entry.id); setForm({ type: entry.type, en: entry.en, zh: entry.zh, context: entry.context ?? '', sourceWordId: entry.sourceWordId ?? '' }); window.setTimeout(() => { formRef.current?.scrollIntoView?.({ block: 'start' }); formRef.current?.querySelector<HTMLInputElement>('input')?.focus() })
      }}>编辑</Button><Button type="button" variant="secondary" disabled={blocked} onClick={() => setDeleting(entry)}>删除</Button></div>
    </li>)}</ul>
    <Modal open={Boolean(deleting)} onClose={() => setDeleting(null)} initialFocusRef={cancelDelete} labelledBy="delete-study" className="confirmationDialog">
      <h2 id="delete-study">删除学习条目？</h2>
      <p className="studyDeletePrompt">将从学习列表中删除「{deleting?.en}」，不会改变已开始的测试。</p>
      <div className="confirmationActions">
        <Button ref={cancelDelete} type="button" variant="secondary" onClick={() => setDeleting(null)}>取消</Button>
        <Button type="button" variant="destructive" disabled={blocked} onClick={() => {
          if (!deleting) return
          setDeleting(null)
          if (!onSave(entries.filter(item => item.id !== deleting.id))) return
          if (editingId === deleting.id) clearForm()
          setMessage('已删除学习条目。')
        }}>确认删除</Button>
      </div>
    </Modal>
  </>
}
