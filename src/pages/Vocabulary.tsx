import { useEffect, useMemo, useState } from 'react'
import '../styles/vocabulary.css'
import { STORAGE_KEYS } from '../lib/storageKeys'
import { SpeechButton } from '../components/audio/SpeechButton'
import { WordCard } from '../components/WordCard'
import { VocabularyToolbar } from '../components/words/VocabularyToolbar'
import { Button } from '../components/ui/button'
import { defaultVocabularyFilters as initialFilters, filterVocabulary, type VocabularyFilters } from '../features/words/filter'
import { getWordStatusLabel } from '../features/words/presentation'
import type { Word, WordProgress } from '../features/words/types'
import type { ReviewEvent } from '../learning/reviewHistory'

function useCompactVocabularyList() {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 620px)').matches)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 620px)')
    const update = () => setCompact(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return compact
}

const vocabularyFilterKey = STORAGE_KEYS.vocabularyFilters
function readVocabularyFilters(): VocabularyFilters {
  try {
    const data = JSON.parse(localStorage.getItem(vocabularyFilterKey) ?? 'null') as VocabularyFilters | null
    if (!data) return initialFilters
    return { query: typeof data.query === 'string' ? data.query.slice(0, 300) : '',
      status: ['new', 'learning', 'known'].includes(data.status ?? '') ? data.status : 'all',
      level: ['A1', 'A2', 'B1'].includes(data.level ?? '') ? data.level : 'all',
      track: ['daily', 'exam', 'shared'].includes(data.track ?? '') ? data.track : 'all',
      sort: ['due', 'alpha'].includes(data.sort ?? '') ? data.sort : 'recent' }
  } catch { return initialFilters }
}

export function Vocabulary({ allWords, progress, history = [], initialFilters: providedFilters, onFiltersChange, onPractice }: {
  allWords: Word[]
  progress: Record<string, WordProgress>
  history?: ReviewEvent[]
  initialFilters?: VocabularyFilters
  onFiltersChange?: (filters: VocabularyFilters) => void
  onPractice?: (ids: string[]) => void
}) {
  const [filters, setFilters] = useState<VocabularyFilters>(() => ({ ...readVocabularyFilters(), ...providedFilters }))
  const compactList = useCompactVocabularyList()
  const words = useMemo(() => filterVocabulary({ words: allWords, progress, history, filters }), [allWords, filters, history, progress])
  const changeFilters = (next: VocabularyFilters) => {
    setFilters(next); onFiltersChange?.(next)
    try { localStorage.setItem(vocabularyFilterKey, JSON.stringify(next)) } catch { /* Session filters still apply. */ }
  }
  const hasFilters = Boolean(filters.query?.trim()) || (['status', 'level', 'track', 'sort'] as const)
    .some(key => (filters[key] ?? initialFilters[key]) !== initialFilters[key])
  const clearButton = hasFilters && <Button variant="secondary" type="button" onClick={() => changeFilters(initialFilters)}>清除筛选</Button>

  return <div className="pageStack pageEnter vocabularyPage">
    <div className="pageHeading vocabularyHeading"><div><h1>单词库</h1><p>按学习状态、路径或最近记录浏览词汇。</p></div></div>
    <VocabularyToolbar filters={filters} onChange={changeFilters} resultCount={words.length}/>
    {words.length > 0 && (hasFilters || onPractice) && <div className="vocabularyActions">
      {clearButton}
      {onPractice && <Button type="button" onClick={() => onPractice(words.map(word => word.id))}>练习当前筛选的 {words.length} 个词</Button>}
    </div>}
    {words.length ? compactList ? <div className="vocabularyCompactList" aria-label="单词列表">{words.map(word => <details className="vocabularyCompactRow" key={word.id}><summary><strong lang="en">{word.en}</strong><span>{word.zh} · {getWordStatusLabel(progress[word.id])}</span></summary><div className="vocabularyCompactDetails"><p lang="en">{word.dailyExample ?? word.example}</p><p>{word.dailyExampleZh ?? word.exampleZh}</p><SpeechButton text={word.en} size="small"/></div></details>)}</div> : <div className="wordGrid vocabularyDesktopGrid" aria-label="单词列表">{words.map(word => <WordCard key={word.id} word={word} progress={progress[word.id]}/>)}</div> : <section className="reviewEmpty vocabularyEmpty">
      <h2>没有匹配的单词</h2>
      {hasFilters && <p>可以清除筛选，回到完整词库。</p>}
      {clearButton}
    </section>}
  </div>
}
