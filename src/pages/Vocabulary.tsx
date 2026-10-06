import { useEffect, useMemo, useState } from 'react'
import '../styles/vocabulary.css'
import { WordCard } from '../components/WordCard'
import { VocabularyToolbar } from '../components/words/VocabularyToolbar'
import { filterVocabulary, type VocabularyFilters } from '../features/words/filter'
import { getWordStatusLabel } from '../features/words/presentation'
import type { Word, WordProgress } from '../features/words/types'
import type { ReviewEvent } from '../learning/reviewHistory'

const initialFilters: VocabularyFilters = { query: '', status: 'all', level: 'all', track: 'all', sort: 'recent' }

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

export function Vocabulary({ allWords, progress, history = [], initialFilters: providedFilters, onFiltersChange }: {
  allWords: Word[]
  progress: Record<string, WordProgress>
  history?: ReviewEvent[]
  initialFilters?: VocabularyFilters
  onFiltersChange?: (filters: VocabularyFilters) => void
}) {
  const [filters, setFilters] = useState<VocabularyFilters>({ ...initialFilters, ...providedFilters })
  const compactList = useCompactVocabularyList()
  const words = useMemo(() => filterVocabulary({ words: allWords, progress, history, filters }), [allWords, filters, history, progress])
  const changeFilters = (next: VocabularyFilters) => { setFilters(next); onFiltersChange?.(next) }
  const clearFilters = () => changeFilters(initialFilters)

  return <div className="pageStack pageEnter vocabularyPage">
    <div className="pageHeading vocabularyHeading"><div><span className="eyebrow">VOCABULARY</span><h1>单词库</h1><p>按学习状态、路径或最近记录浏览词汇。</p></div></div>
    <VocabularyToolbar filters={filters} onChange={changeFilters} resultCount={words.length}/>
    {words.length ? compactList ? <div className="vocabularyCompactList" aria-label="单词列表">{words.map(word => <article className="vocabularyCompactRow glassDense" key={word.id}><div><strong>{word.en}</strong><span>{word.zh}</span></div><span>{getWordStatusLabel(progress[word.id])}</span></article>)}</div> : <div className="wordGrid vocabularyDesktopGrid" aria-label="单词列表">{words.map(word => <WordCard key={word.id} word={word} progress={progress[word.id]}/>)}</div> : <section className="reviewEmpty vocabularyEmpty glassSurface"><h2>没有匹配的单词</h2><p>可以清除筛选，回到完整词库。</p><button className="secondaryButton" type="button" onClick={clearFilters}>清除筛选</button></section>}
  </div>
}
