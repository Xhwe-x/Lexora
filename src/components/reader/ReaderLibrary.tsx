import { BookOpen, Filter, Pencil, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import { useRef, useState, type RefObject } from 'react'
import type { ReaderContent, ReaderFilters } from '../../features/reader/catalog'
import { defaultReaderFilters, filterReaderContents, readerLevelLabel, readerTrackLabel } from '../../features/reader/catalog'
import type { ReaderDocument } from '../../features/reader/state'
import { examRoutes, type ExamRouteId } from '../../features/exams/routes'
import { ReaderContentCard } from './ReaderContentCard'
import { Modal } from '../common/Modal'
import { SegmentedControl } from '../common/SegmentedControl'
import { GlassSelect } from '../common/GlassSelect'

export function ReaderLibrary({ contents, currentContent, document, onContinue, onSelectContent, onOpenEditor, onOpenImport, importTriggerRef, onUseExample }: {
  contents: ReaderContent[]
  currentContent: ReaderContent
  document: ReaderDocument
  onContinue: () => void
  onSelectContent: (content: ReaderContent) => void
  onOpenEditor: () => void
  onOpenImport: () => void
  importTriggerRef?: RefObject<HTMLButtonElement | null>
  onUseExample: () => void
}) {
  const [filters, setFilters] = useState<ReaderFilters>(defaultReaderFilters)
  const [selectedExamRoute, setSelectedExamRoute] = useState<ExamRouteId | 'all'>('all')
  const [query, setQuery] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filterTriggerRef = useRef<HTMLButtonElement>(null)
  const filteredContents = filterReaderContents(contents, filters)
  const displayedContents = (selectedExamRoute === 'all' ? filteredContents : filteredContents.filter(content => content.examId === selectedExamRoute)).filter(content => `${content.title} ${content.description} ${content.topic}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const updateFilter = <K extends keyof ReaderFilters>(key: K, value: ReaderFilters[K]) => {
    setFilters(previous => ({ ...previous, [key]: value }))
    if (key === 'track') setSelectedExamRoute('all')
  }

  const resetFilters = () => { setFilters(defaultReaderFilters); setSelectedExamRoute('all'); setQuery('') }
  const filterControls = (prefix: string) => <div className="readerFilterBar">
    <div className="readerFilterField"><span>难度</span><GlassSelect id={`${prefix}-level`} label="难度" value={filters.level} onChange={value => updateFilter('level', value as ReaderFilters['level'])} options={[{ value: 'all', label: '全部难度' }, { value: 'A1', label: 'A1' }, { value: 'A2', label: 'A2' }, { value: 'B1', label: 'B1' }]}/></div>
    <div className="readerFilterField"><span>主题</span><GlassSelect id={`${prefix}-topic`} label="主题" value={filters.topic} onChange={value => updateFilter('topic', value as ReaderFilters['topic'])} options={[{ value: 'all', label: '全部主题' }, { value: '生活', label: '生活' }, { value: '工作', label: '工作' }, { value: '旅行', label: '旅行' }, { value: '学习', label: '学习' }, { value: '观点', label: '观点' }]}/></div>
    <div className="readerFilterField"><span>类型</span><GlassSelect id={`${prefix}-kind`} label="类型" value={filters.kind} onChange={value => updateFilter('kind', value as ReaderFilters['kind'])} options={[{ value: 'all', label: '全部类型' }, { value: 'article', label: '短文' }, { value: 'dialogue', label: '对话' }, { value: 'email', label: '邮件' }, { value: 'story', label: '故事' }, { value: 'news', label: '新闻' }, { value: 'audio-transcript', label: '音频文本' }]}/></div>
    <div className="readerFilterField"><span>时长</span><GlassSelect id={`${prefix}-minutes`} label="时长" value={filters.minutes} onChange={value => updateFilter('minutes', value as ReaderFilters['minutes'])} options={[{ value: 'all', label: '全部时长' }, { value: 'short', label: '1–5 分钟' }, { value: 'medium', label: '6–10 分钟' }, { value: 'long', label: '11 分钟以上' }]}/></div>
  </div>

  return <div className="readerLibrary pageEnter">
    <header className="readerLibraryHeader"><div><span className="eyebrow">READER</span><h1>阅读</h1><p>Find something worth reading, then keep the useful words in context.</p></div><span className="readerLibraryLocal"><BookOpen size={16}/> 本地内容</span></header>
    {document.text.trim() && <section className="readerContinueCard glassPanel" aria-labelledby="reader-continue-title"><div className="readerContinueIcon"><BookOpen size={22}/></div><div className="readerContinueCopy"><span className="eyebrow">继续阅读</span><h2 id="reader-continue-title">{currentContent.title}</h2><p><span className={`readerMetaBadge ${currentContent.track}`}>{readerLevelLabel(currentContent.level)}</span><span className={`readerMetaBadge ${currentContent.track}`}>{readerTrackLabel(currentContent.track)}</span><span>{currentContent.topic} · 还剩 {Math.max(0, 100 - document.scrollProgress)}%</span></p></div><button className="primaryButton" type="button" onClick={onContinue}>继续阅读 <RotateCcw size={16}/></button></section>}
    <section className="readerBrowsePanel glassPanel" aria-labelledby="reader-recommendations-title">
      <div className="readerBrowseTop"><div className="readerSearch"><Search size={18} aria-hidden="true"/><input value={query} onChange={event => setQuery(event.target.value)} type="search" placeholder="搜索文章、英文内容或主题…" aria-label="搜索文章、英文内容或主题" /></div><button ref={filterTriggerRef} className="readerMobileFilter secondaryButton" type="button" onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={16} aria-hidden="true"/> 筛选</button></div>
      <div className="readerBrowseControls"><SegmentedControl className="readerSegmentedControl" ariaLabel="阅读方向" value={filters.track === 'daily' || filters.track === 'exam' ? filters.track : 'all'} onChange={track => { setFilters(previous => ({ ...previous, track })); setSelectedExamRoute('all') }} items={[{ value: 'all', label: '全部' }, { value: 'daily', label: '日常' }, { value: 'exam', label: '考试' }]} /><div className="readerDesktopFilters">{filterControls('reader-desktop-filter')}</div></div>
      <div className="sectionHeading readerResultsHeading"><div><span className="eyebrow">LIBRARY</span><h2 id="reader-recommendations-title">推荐阅读</h2></div><span>{displayedContents.length} 篇内容</span></div><div className="readerContentGrid">{displayedContents.map(content => <ReaderContentCard key={content.id} content={content} active={content.id === currentContent.id} onOpen={() => content.id === currentContent.id ? onContinue() : onSelectContent(content)}/>)}</div>{!displayedContents.length && <div className="readerFilterEmpty"><Filter size={20}/><p>没有符合当前筛选的内容。</p><button className="textButton" type="button" onClick={resetFilters}>清除筛选</button></div>}
    </section>
    <section className="readerExamRoutes" aria-labelledby="reader-exam-title"><div className="sectionHeading"><div><span className="eyebrow">EXAM STARTERS</span><h2 id="reader-exam-title">选择考试路线</h2></div><span>本地 A2 / B1 起始内容</span></div><div className="readerExamRouteGrid">{examRoutes.map(route => <button key={route.id} className={`readerExamRoute ${selectedExamRoute === route.id ? 'active' : ''}`} type="button" onClick={() => { setSelectedExamRoute(route.id); setFilters({ ...defaultReaderFilters, track: 'exam' }) }}><span><strong>{route.label}</strong><small>{route.starterLevel} 起点</small></span><p>{route.description}</p></button>)}</div></section>
    <section className="readerCustomEntry" aria-labelledby="reader-custom-title"><div><span className="eyebrow">YOUR TEXT</span><h2 id="reader-custom-title">找不到想读的内容？</h2><p>粘贴一篇自己的英文，Lexora 会继续保存同一份阅读进度和查词记录。</p></div><div className="readerCustomActions"><button className="secondaryButton" type="button" onClick={onOpenEditor}><Pencil size={16}/> 粘贴自己的英文</button><button ref={importTriggerRef} className="secondaryButton" type="button" onClick={onOpenImport}>导入 URL / 字幕</button><button className="textButton" type="button" onClick={onUseExample}>使用示例文章</button></div></section>
    <Modal open={filtersOpen} onClose={() => setFiltersOpen(false)} triggerRef={filterTriggerRef} ariaLabel="筛选阅读内容" className="readerFilterModal"><div className="readerFilterModalHead"><div><span className="eyebrow">FILTERS</span><h2>筛选阅读内容</h2></div><button className="iconButton" type="button" aria-label="关闭筛选" onClick={() => setFiltersOpen(false)}><X size={18}/></button></div>{filterControls('reader-mobile-filter')}<button className="secondaryButton" type="button" onClick={resetFilters}>清除全部筛选</button><button className="primaryButton" type="button" onClick={() => setFiltersOpen(false)}>查看 {displayedContents.length} 篇内容</button></Modal>
  </div>
}
