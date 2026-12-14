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
import { Button } from '../ui/button'
import { isDesktop } from '../../lib/platform'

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
  const resultsRef = useRef<HTMLDivElement>(null)
  const activeRoute = examRoutes.find(route => route.id === selectedExamRoute)
  const toggleRoute = (id: ExamRouteId) => {
    const deselect = selectedExamRoute === id
    setSelectedExamRoute(deselect ? 'all' : id)
    setFilters({ ...defaultReaderFilters, track: deselect ? 'all' : 'exam' })
    setQuery('')
    resultsRef.current?.focus({ preventScroll: true })
    resultsRef.current?.scrollIntoView?.({ block: 'start' })
  }
  const filteredContents = filterReaderContents(contents, filters)
  const displayedContents = (selectedExamRoute === 'all' ? filteredContents : filteredContents.filter(content => content.examId === selectedExamRoute)).filter(content => `${content.title} ${content.description} ${content.topic} ${content.text}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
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
    <header className="readerLibraryHeader"><div><h1>阅读</h1><p>选择一篇内容，在语境里继续阅读和保存生词。</p></div><span className="readerLibraryLocal"><BookOpen size={16}/> 本地内容</span></header>
    {document.text.trim() && <section className="readerContinueCard" aria-labelledby="reader-continue-title"><div className="readerContinueCopy"><h2 id="reader-continue-title" lang="en">{currentContent.title}</h2><p><span className={`readerMetaBadge ${currentContent.track}`}>{readerLevelLabel(currentContent.level)}</span><span className={`readerMetaBadge ${currentContent.track}`}>{readerTrackLabel(currentContent.track)}</span><span>{currentContent.topic} · {document.scrollProgress >= 100 ? '已读完' : `还剩 ${100 - document.scrollProgress}%`}</span></p></div><Button onClick={onContinue}>继续阅读 <RotateCcw size={16}/></Button></section>}
    <section className="readerBrowsePanel" aria-labelledby="reader-recommendations-title">
      <div className="readerBrowseTop"><div className="readerSearch"><Search size={18} aria-hidden="true"/><input value={query} onChange={event => setQuery(event.target.value)} type="search" placeholder="搜索文章、英文内容或主题…" aria-label="搜索文章、英文内容或主题" /></div><Button ref={filterTriggerRef} className="readerMobileFilter" variant="secondary" type="button" onClick={() => setFiltersOpen(true)}><SlidersHorizontal size={16} aria-hidden="true"/> 筛选</Button></div>
      <div className="readerBrowseControls"><SegmentedControl className="readerSegmentedControl" ariaLabel="阅读方向" value={filters.track === 'daily' || filters.track === 'exam' ? filters.track : 'all'} onChange={track => { setFilters(previous => ({ ...previous, track })); setSelectedExamRoute('all') }} items={[{ value: 'all', label: '全部' }, { value: 'daily', label: '日常' }, { value: 'exam', label: '考试' }]} /><div className="readerDesktopFilters">{filterControls('reader-desktop-filter')}</div></div>
      <div ref={resultsRef} tabIndex={-1} className="sectionHeading readerResultsHeading"><div><h2 id="reader-recommendations-title">推荐阅读</h2>{activeRoute && <button type="button" className="readerRouteTag" aria-label={`取消筛选：${activeRoute.label}`} onClick={() => toggleRoute(activeRoute.id)}>{activeRoute.label}<X size={14} aria-hidden="true"/></button>}</div><span>{displayedContents.length} 篇内容</span></div><div className="readerContentGrid">{displayedContents.map(content => <ReaderContentCard key={content.id} content={content} active={content.id === currentContent.id} onOpen={() => content.id === currentContent.id ? onContinue() : onSelectContent(content)}/>)}</div>{!displayedContents.length && <div className="readerFilterEmpty"><Filter size={20}/><p>没有符合当前筛选的内容。</p><Button variant="ghost" type="button" onClick={resetFilters}>清除筛选</Button></div>}
    </section>
    <section className="readerExamRoutes" aria-labelledby="reader-exam-title"><div className="sectionHeading"><div><h2 id="reader-exam-title">选择考试路线</h2></div><span>本地 A2 / B1 起始内容</span></div><div className="readerExamRouteGrid">{examRoutes.map(route => <button key={route.id} className={`readerExamRoute ${selectedExamRoute === route.id ? 'active' : ''}`} type="button" aria-pressed={selectedExamRoute === route.id} onClick={() => toggleRoute(route.id)}><span><strong>{route.label}</strong><small>{route.starterLevel} 起点</small></span><p>{route.description}</p></button>)}</div></section>
    <section className="readerCustomEntry" aria-labelledby="reader-custom-title"><div><h2 id="reader-custom-title">想读自己的内容？</h2><p>粘贴一篇英文，Lexora 会保留阅读进度和查词记录。</p></div><div className="readerCustomActions"><Button variant="secondary" type="button" onClick={onOpenEditor}><Pencil size={16}/> 粘贴英文</Button><Button ref={importTriggerRef} variant="secondary" type="button" onClick={onOpenImport}>{isDesktop() ? '导入文本 / 字幕' : '导入 URL / 字幕'}</Button><Button variant="ghost" type="button" onClick={onUseExample}>使用示例文章</Button></div></section>
    <Modal open={filtersOpen} onClose={() => setFiltersOpen(false)} triggerRef={filterTriggerRef} ariaLabel="筛选阅读内容" className="readerFilterModal"><div className="readerFilterModalHead"><div><h2>筛选阅读内容</h2></div><button className="iconButton" type="button" aria-label="关闭筛选" onClick={() => setFiltersOpen(false)}><X size={18}/></button></div>{filterControls('reader-mobile-filter')}<Button variant="secondary" type="button" onClick={resetFilters}>清除全部筛选</Button><Button type="button" onClick={() => setFiltersOpen(false)}>查看 {displayedContents.length} 篇内容</Button></Modal>
  </div>
}
