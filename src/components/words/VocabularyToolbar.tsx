import { Search } from 'lucide-react'
import { GlassSelect } from '../common/GlassSelect'
import type { VocabularyFilters, VocabularyLevel, VocabularySort, VocabularyStatus, VocabularyTrack } from '../../features/words/filter'

const statuses: Array<{ value: VocabularyStatus; label: string }> = [
  { value: 'all', label: '全部状态' },
  { value: 'new', label: '未学习' },
  { value: 'learning', label: '学习中' },
  { value: 'known', label: '较稳定' }
]
const levels: Array<{ value: VocabularyLevel; label: string }> = [{ value: 'all', label: '全部级别' }, { value: 'A1', label: 'A1' }, { value: 'A2', label: 'A2' }, { value: 'B1', label: 'B1' }]
const tracks: Array<{ value: VocabularyTrack; label: string }> = [{ value: 'all', label: '全部路径' }, { value: 'daily', label: '日常' }, { value: 'exam', label: '考试' }, { value: 'shared', label: '共享' }]
const sorts: Array<{ value: VocabularySort; label: string }> = [{ value: 'recent', label: '最近学习' }, { value: 'due', label: '优先到期' }, { value: 'alpha', label: '字母顺序' }]

export function VocabularyToolbar({ filters, onChange, resultCount }: { filters: VocabularyFilters; onChange: (filters: VocabularyFilters) => void; resultCount: number }) {
  const update = <Key extends keyof VocabularyFilters>(key: Key, value: VocabularyFilters[Key]) => onChange({ ...filters, [key]: value })
  const select = <Key extends keyof VocabularyFilters>(label: string, value: VocabularyFilters[Key], options: Array<{ value: VocabularyFilters[Key]; label: string }>, onValue: (next: VocabularyFilters[Key]) => void) => (
    <GlassSelect
      className="vocabularySelect"
      label={label}
      value={String(value)}
      options={options.map(option => ({ value: String(option.value), label: option.label }))}
      onChange={next => onValue(next as VocabularyFilters[Key])}
    />
  )
  return <section className="vocabularyToolbar glassPanel" aria-label="单词筛选">
    <label className="vocabularySearch"><span className="srOnly">搜索单词</span><Search aria-hidden="true" size={19}/><input type="search" name="vocabulary-query" value={filters.query ?? ''} onChange={event => update('query', event.target.value)} placeholder="搜索英文或中文" /></label>
    {select('学习状态', filters.status ?? 'all', statuses, value => update('status', value as VocabularyStatus))}
    {select('级别', filters.level ?? 'all', levels, value => update('level', value as VocabularyLevel))}
    {select('学习路径', filters.track ?? 'all', tracks, value => update('track', value as VocabularyTrack))}
    {select('排序方式', filters.sort ?? 'recent', sorts, value => update('sort', value as VocabularySort))}
    <span className="vocabularyResultCount" role="status" aria-live="polite">{resultCount} 个词</span>
  </section>
}
