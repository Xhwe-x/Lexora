import { useRef, useState } from 'react'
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
  const formRef = useRef<HTMLElement>(null)
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [bulk, setBulk] = useState('')
  const [message, setMessage] = useState('')
  const enteredWords = entries.filter(entry => entry.type === 'word' && entry.id !== editingId)
  const sourceLabel = (id: string) => {
    const entry = entries.find(entry => entry.type === 'word' && entry.id === id)
    const canonical = words.find(word => word.id === id)
    return entry ? `已录入单词：${entry.en}` : canonical ? `内置单词：${canonical.en}` : `关联单词已删除（${id}）`
  }
  const clearForm = () => { setForm(emptyForm); setEditingId(null) }
  const save = () => {
    const prior = editingId ? entries.find(item => item.id === editingId) : undefined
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
    const parsed = parseStudyImport(bulk, form.type)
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
    <section ref={formRef} className="studyEntryForm" aria-labelledby="study-entry-heading">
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
      <div className="studyActions"><Button type="button" disabled={blocked} onClick={save}>{editingId ? '保存修改' : '加入学习列表'}</Button>
        {editingId && <Button type="button" variant="secondary" onClick={clearForm}>取消编辑</Button>}</div>
    </section>
    <details className="studyBulk"><summary>批量导入</summary>
      <p>每行一条：英文、中文、可选语境。使用 TAB、竖线 | 或 CSV 逗号分隔；CSV 中的逗号需包在双引号内，双引号写成两个双引号。默认类型为当前选择的类型；可在英文前添加 word:、phrase:、sentence: 混合导入。批量内容默认不关联单词，可在导入后编辑关联。单次最多处理 300 个非空行、120 万字符。</p>
      <label>批量文本<textarea value={bulk} onChange={event => setBulk(event.target.value)} rows={6}/></label>
      <Button type="button" disabled={blocked || !bulk.trim()} onClick={importBulk}>导入文本</Button>
    </details>
    {message && <p role="status" className="studyMessage">{message}</p>}
    <div className="studyListHeading"><h2>学习列表（{entries.length} / {STUDY_MAX_ENTRIES}）</h2><Button type="button" variant="secondary" disabled={blocked} onClick={deduplicate}>列表去重</Button></div>
    {!entries.length && <p>请先录入学习内容。</p>}
    <ul className="studyEntries">{entries.map(entry => <li key={entry.id}>
      <div><small>{STUDY_TYPE_LABELS[entry.type]}</small><strong lang="en">{entry.en}</strong><p>{entry.zh || '未填写释义'}</p>
        {entry.context && <p className="studyContext">语境：{entry.context}</p>}
        {entry.sourceWordId && <p className="studyContext">{sourceLabel(entry.sourceWordId)}</p>}</div>
      <div className="studyActions"><Button type="button" variant="secondary" onClick={() => {
        setEditingId(entry.id); setForm({ type: entry.type, en: entry.en, zh: entry.zh, context: entry.context ?? '', sourceWordId: entry.sourceWordId ?? '' }); window.setTimeout(() => { formRef.current?.scrollIntoView?.({ block: 'start' }); formRef.current?.querySelector<HTMLInputElement>('input')?.focus() })
      }}>编辑</Button><Button type="button" variant="secondary" disabled={blocked} onClick={() => {
        if (onSave(entries.filter(item => item.id !== entry.id)) && editingId === entry.id) clearForm()
      }}>删除</Button></div>
    </li>)}</ul>
  </>
}
