import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { BookOpen, Check, Minus, Plus, X } from 'lucide-react'
import type { Word, WordProgress } from '../features/words/types'
import { defaultReaderContent, getCurrentReaderSentence, getReaderCompletionProgress, getReaderContent, getReaderDocumentInteractions, getReaderStats, readerContents, type ReaderContent } from '../features/reader/catalog'
import { getContextSentence, makeReaderDocument, normalizeReaderToken, updateReaderProgress, type ReaderCue, type ReaderDocument, type ReaderWordInteraction } from '../features/reader/state'
import { getExamRouteLabel } from '../features/exams/routes'
import { isDesktop } from '../lib/platform'
import { canPlayReaderAudio } from '../features/reader/audioPersistence'
import { findReaderWord } from '../features/reader/dictionary'
import { useReaderScroll } from './reader/useReaderScroll'
import { getActiveCue, positionCuesInText } from '../features/reader/audioSync'
import { getContextSentenceAt, tokenizeWithOffsets } from '../features/reader/textPositions'
import { createArticleReviewPack, isArticleReviewPack, type ArticleReviewPack } from '../features/reader/reviewPack'
import type { ReaderImportResult } from '../features/reader/importers'
import { loadJson, saveJson } from '../lib/storage'
import { STORAGE_KEYS } from '../lib/storageKeys'
import { SpeechButton } from './audio/SpeechButton'
import { ArticleReviewPack as ArticleReviewPackView } from './reader/ArticleReviewPack'
import { ReaderAudioControls } from './reader/ReaderAudioControls'
import { ReaderCompletion } from './reader/ReaderCompletion'
import { ReaderImportDialog } from './reader/ReaderImportDialog'
import { ReaderLibrary } from './reader/ReaderLibrary'
import { ReaderToolbar } from './reader/ReaderToolbar'
import { Modal } from './common/Modal'
import { GlassSelect } from './common/GlassSelect'
import { Button } from './ui/button'
import type { ReviewContextByWordId } from '../learning/sessionQueue'

const READER_DOCUMENT_KEY = STORAGE_KEYS.readerDocument
const READER_REVIEW_PACK_KEY = STORAGE_KEYS.readerReviewPack
function nextFontSize(value: number, delta: number) { return Math.max(18, Math.min(22, value + delta)) }
function widthPx(width: ReaderDocument['settings']['width']) { return width === 'narrow' ? 620 : width === 'wide' ? 760 : 690 }
function lineHeight(value: ReaderDocument['settings']['lineHeight']) { return value === 'compact' ? 1.72 : value === 'relaxed' ? 1.98 : 1.86 }

export function Reader({ allWords, progress, interactions, onInteraction, onSaveWord, onGoReview, onPersistenceFailure }: {
  allWords: Word[]
  progress: Record<string, WordProgress>
  interactions: ReaderWordInteraction[]
  onInteraction: (interaction: ReaderWordInteraction) => void
  onSaveWord: (word: Word, interaction: ReaderWordInteraction) => void
  onGoReview?: (wordIds?: string[], contextByWordId?: ReviewContextByWordId, onStarted?: () => void) => void
  onPersistenceFailure?: (snapshot: { document: ReaderDocument; reviewPack: ArticleReviewPack | null }) => void
}) {
  const [document, setDocument] = useState<ReaderDocument>(() => loadJson(READER_DOCUMENT_KEY, makeReaderDocument(defaultReaderContent.text, defaultReaderContent.title)))
  const documentRef = useRef(document)
  const [view, setView] = useState<'library' | 'reading'>('library')
  const [isCompactReader, setIsCompactReader] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1100px)').matches)
  const [importOpen, setImportOpen] = useState(false)
  const [reviewPack, setReviewPack] = useState<ArticleReviewPack | null>(() => {
    const stored = loadJson<unknown>(READER_REVIEW_PACK_KEY, null)
    if (!isArticleReviewPack(stored)) return null
    return stored.contentId === getReaderContent(document).id ? stored : null
  })
  const [editorOpen, setEditorOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; action: string; confirm: () => void } | null>(null)
  const [draft, setDraft] = useState(document.text)
  const [editorTitle, setEditorTitle] = useState(document.title)
  const [selectedToken, setSelectedToken] = useState('')
  const [selectedContext, setSelectedContext] = useState('')
  const [selectedOccurrenceStart, setSelectedOccurrenceStart] = useState<number | undefined>()
  const [rovingOccurrenceStart, setRovingOccurrenceStart] = useState<number | undefined>()
  const canvasRef = useRef<HTMLDivElement>(null)
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null)
  const wordTriggerRefs = useRef(new Map<number, HTMLButtonElement>())
  const sheetDragStart = useRef<number | null>(null)
  const editorTriggerRef = useRef<HTMLButtonElement>(null)
  const editorInputRef = useRef<HTMLTextAreaElement>(null)
  const importTriggerRef = useRef<HTMLButtonElement>(null)
  const readingStartedAtRef = useRef<number | null>(null)
  const [sheetDrag, setSheetDrag] = useState(0)
  const reviewing = Boolean(reviewPack)
  const [canvasSize, setCanvasSize] = useState({ scrollHeight: 0, clientHeight: 0 })
  const [elapsedSeconds, setElapsedSeconds] = useState<number | undefined>()
  const [activeAudioCue, setActiveAudioCue] = useState<ReaderCue | undefined>()
  const [audioProgress, setAudioProgress] = useState<number | undefined>(() => document.audioProgress)
  const [audioTimeMs, setAudioTimeMs] = useState<number>(() => document.audioTimeMs ?? 0)
  const [storageBlocked, setStorageBlocked] = useState(false)
  const [storageMessage, setStorageMessage] = useState('')

  useEffect(() => { documentRef.current = document }, [document])

  useEffect(() => {
    const media = window.matchMedia?.('(max-width: 1100px)')
    if (!media) return
    const update = () => setIsCompactReader(media.matches)
    update()
    media.addEventListener?.('change', update)
    return () => media.removeEventListener?.('change', update)
  }, [])

  const normalizedSelected = normalizeReaderToken(selectedToken)
  const dictionary = useMemo(() => new Map(allWords.map(word => [word.en.toLowerCase(), word])), [allWords])
  const selectedWord = findReaderWord(dictionary, normalizedSelected)
  const selectedInteraction = [...interactions].reverse().find(item => item.token === normalizedSelected && item.documentId === document.id && item.occurrenceStart === selectedOccurrenceStart)
    ?? (selectedOccurrenceStart === undefined ? [...interactions].reverse().find(item => item.token === normalizedSelected && item.contextSentence === selectedContext) : undefined)
  const isSaved = Boolean(selectedInteraction?.savedToVocabulary || (selectedWord && progress[selectedWord.id] && progress[selectedWord.id].status !== 'new'))
  const currentContent = useMemo(() => getReaderContent(document), [document])
  const completionProgress = getReaderCompletionProgress(canvasSize.scrollHeight, canvasSize.clientHeight, document.scrollProgress)
  const positionedCues = useMemo(() => positionCuesInText(document.text, currentContent.cues ?? []), [currentContent.cues, document.text])
  const audioEnabled = canPlayReaderAudio(currentContent.audioUrl, isDesktop())
  const readerProgress = completionProgress
  const currentSentence = useMemo(() => activeAudioCue?.text || selectedContext || getCurrentReaderSentence(document.text, document.scrollProgress), [activeAudioCue, document.text, document.scrollProgress, selectedContext])
  const fallbackSentence = useMemo(() => selectedContext || getCurrentReaderSentence(document.text, document.scrollProgress), [document.text, document.scrollProgress, selectedContext])
  const readerTokens = useMemo(() => tokenizeWithOffsets(document.text), [document.text])
  const readerStats = useMemo(() => getReaderStats(document, interactions), [document, interactions])
  const currentSavedWordIds = useMemo(() => Array.from(new Set(getReaderDocumentInteractions(document, interactions).filter(item => item.savedToVocabulary && item.wordId && allWords.some(word => word.id === item.wordId)).map(item => item.wordId!))), [allWords, document, interactions])
  const hasNextContent = readerContents.length > 1

  useEffect(() => {
    if (view !== 'reading' || !document.text.trim()) {
      readingStartedAtRef.current = null
      setElapsedSeconds(undefined)
      return
    }
    const startedAt = Date.now()
    readingStartedAtRef.current = startedAt
    setElapsedSeconds(undefined)
    return () => {
      if (readingStartedAtRef.current === startedAt) readingStartedAtRef.current = null
    }
  }, [document.id, document.text, view])

  useEffect(() => {
    if (view !== 'reading' || reviewing || !document.text.trim()) return
    const node = canvasRef.current
    if (!node) return
    const measure = () => setCanvasSize(previous => {
      const next = { scrollHeight: node.scrollHeight, clientHeight: node.clientHeight }
      return previous.scrollHeight === next.scrollHeight && previous.clientHeight === next.clientHeight ? previous : next
    })
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)
    observer?.observe(node)
    window.addEventListener('resize', measure)
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure) }
  }, [document.id, document.text, view, reviewing])

  useEffect(() => {
    setActiveAudioCue(audioEnabled && positionedCues.length ? getActiveCue(positionedCues, audioTimeMs) : undefined)
  }, [audioEnabled, audioTimeMs, positionedCues])

  useEffect(() => {
    setRovingOccurrenceStart(previous => readerTokens.some(token => token.start === previous) ? previous : readerTokens[0]?.start)
  }, [readerTokens])

  const persistDocument = useCallback((next: ReaderDocument) => {
    if (storageBlocked) return false
    documentRef.current = next
    setDocument(next)
    if (saveJson(READER_DOCUMENT_KEY, next)) return true
    setStorageBlocked(true)
    setStorageMessage('浏览器未能保存阅读内容；已暂停继续写入，请先导出或恢复数据。')
    onPersistenceFailure?.({ document: next, reviewPack })
    return false
  }, [onPersistenceFailure, reviewPack, storageBlocked])

  const clearReviewPack = useCallback(() => {
    if (storageBlocked) return false
    try {
      localStorage.removeItem(READER_REVIEW_PACK_KEY)
      setReviewPack(null)
      return true
    } catch {
      setStorageBlocked(true)
      setStorageMessage('浏览器未能清除阅读复习包；已暂停继续写入，请先导出或恢复数据。')
      onPersistenceFailure?.({ document: documentRef.current, reviewPack })
      return false
    }
  }, [onPersistenceFailure, reviewPack, storageBlocked])

  const updateAudioState = useCallback((progress: number, timeMs: number) => {
    setAudioProgress(progress)
    setAudioTimeMs(timeMs)
  }, [])

  const persistAudioState = useCallback((progress: number, timeMs: number) => {
    if (documentRef.current.id !== document.id || documentRef.current.audioUrl !== document.audioUrl) return
    updateAudioState(progress, timeMs)
    persistDocument({ ...documentRef.current, audioProgress: progress, audioTimeMs: timeMs })
  }, [document.id, document.audioUrl, persistDocument, updateAudioState])

  const openWord = (event: MouseEvent<HTMLButtonElement>, token: string, occurrenceStart: number) => {
    const normalized = normalizeReaderToken(token)
    const contextSentence = getContextSentenceAt(document.text, occurrenceStart) || getContextSentence(document.text, token)
    const localWord = findReaderWord(dictionary, normalized)
    const existing = [...interactions].reverse().find(item => item.token === normalized && item.documentId === document.id && item.occurrenceStart === occurrenceStart)
      ?? [...interactions].reverse().find(item => item.documentId === undefined && item.occurrenceStart === undefined && item.token === normalized && item.contextSentence === contextSentence)
    const interaction: ReaderWordInteraction = {
      token: normalized,
      wordId: localWord?.id,
      documentId: document.id,
      occurrenceStart,
      contextSentence,
      lookedUpAt: new Date().toISOString(),
      savedToVocabulary: existing?.savedToVocabulary ?? false
    }
    lastTriggerRef.current = event.currentTarget
    setSelectedToken(token)
    setSelectedContext(contextSentence)
    setSelectedOccurrenceStart(occurrenceStart)
    setRovingOccurrenceStart(occurrenceStart)
    onInteraction(interaction)
  }

  const resetInspector = useCallback(() => {
    sheetDragStart.current = null
    setSheetDrag(0)
    setSelectedToken('')
    setSelectedContext('')
    setSelectedOccurrenceStart(undefined)
  }, [])
  const closeInspector = useCallback(() => {
    resetInspector()
    window.setTimeout(() => lastTriggerRef.current?.focus(), 0)
  }, [resetInspector])

  // Modal sheets and popovers consume Escape on the shared document stack first.
  useEffect(() => {
    if (!selectedToken || isCompactReader || view !== 'reading' || reviewPack) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing && event.keyCode !== 229) closeInspector()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedToken, isCompactReader, view, reviewPack, closeInspector])

  const finishReading = () => {
    if (elapsedSeconds !== undefined || readingStartedAtRef.current === null) return
    setElapsedSeconds(Math.max(0, Math.round((Date.now() - readingStartedAtRef.current) / 1000)))
  }

  useReaderScroll(canvasRef, document.id, view === 'reading' && !reviewPack, document.scrollProgress, value => {
    const current = documentRef.current
    if (current.id !== document.id || current.scrollProgress === value) return
    persistDocument(updateReaderProgress(current, value))
    if (value >= 100) finishReading()
  })

  const completeReading = () => {
    if (!document.text.trim() || completionProgress >= 100) return
    persistDocument(updateReaderProgress(documentRef.current, 100))
    finishReading()
  }

  const saveSelectedWord = () => {
    if (!selectedWord) return
    const interaction: ReaderWordInteraction = {
      token: normalizedSelected,
      wordId: selectedWord.id,
      documentId: document.id,
      occurrenceStart: selectedOccurrenceStart,
      contextSentence: selectedContext,
      lookedUpAt: new Date().toISOString(),
      savedToVocabulary: true
    }
    onSaveWord(selectedWord, interaction)
  }

  const initialTitle = document.title
  const openEditor = () => {
    closeSettings()
    setDraft(document.text)
    setEditorTitle(initialTitle)
    setEditorOpen(true)
  }
  const closeEditor = () => {
    if (draft === document.text && editorTitle === initialTitle) {
      setEditorOpen(false)
      return
    }
    setConfirmation({
      title: '放弃未保存的修改？',
      message: '关闭后，这次修改的标题和正文不会保留。',
      action: '放弃修改',
      confirm: () => setEditorOpen(false)
    })
  }

  const startReading = (next: ReaderDocument) => {
    if (!persistDocument(next)) return
    clearReviewPack()
    setEditorOpen(false)
    setImportOpen(false)
    closeSettings()
    setActiveAudioCue(undefined)
    setAudioProgress(next.audioProgress)
    setAudioTimeMs(next.audioTimeMs ?? 0)
    setCanvasSize({ scrollHeight: 0, clientHeight: 0 })
    setSelectedToken('')
    setSelectedContext('')
    setSelectedOccurrenceStart(undefined)
    setView('reading')
  }

  const saveEditor = () => {
    if (!draft.trim()) return
    const text = draft.trim()
    const title = editorTitle.trim() || '我的阅读'
    if (text === document.text.trim()) {
      if (editorTitle !== initialTitle && !persistDocument({ ...documentRef.current, title, source: 'custom' })) return
      setEditorOpen(false)
      setView('reading')
      return
    }
    startReading({ ...makeReaderDocument(text, title), source: 'custom', settings: document.settings })
  }

  const switchArticle = (next: ReaderDocument) => {
    if (currentContent.source !== 'custom' || !document.text.trim() || next.text === document.text) {
      startReading(next)
      return
    }
    setConfirmation({
      title: '替换当前自定义文章？',
      message: '当前只保留一篇自定义文章。切换后，原文和阅读进度会被覆盖，请先备份需要的内容。',
      action: '替换并阅读',
      confirm: () => startReading(next)
    })
  }

  const openContent = (content: ReaderContent) => {
    if (currentContent.id === content.id) {
      setView('reading')
      return
    }
    switchArticle({ ...makeReaderDocument(content.text, content.title), settings: document.settings })
  }

  const openImportedContent = (result: ReaderImportResult) => {
    switchArticle({ ...makeReaderDocument(result.text, result.title), settings: document.settings, source: 'imported', format: result.format, cues: result.cues, audioUrl: result.audioUrl })
  }

  const openArticleReview = () => {
    if (!currentSavedWordIds.length) {
      onGoReview?.()
      return
    }
    const pack = createArticleReviewPack({
      contentId: currentContent.id,
      title: currentContent.title,
      savedWordIds: currentSavedWordIds,
      completedAt: new Date().toISOString(),
      elapsedSeconds,
      progress: readerProgress,
      text: document.text,
      interactions: documentInteractions,
      words: allWords
    })
    if (storageBlocked) return
    resetInspector()
    setReviewPack(pack)
    if (saveJson(READER_REVIEW_PACK_KEY, pack)) return
    setStorageBlocked(true)
    setStorageMessage('浏览器未能保存阅读复习包；已暂停继续写入，请先导出或恢复数据。')
    onPersistenceFailure?.({ document: documentRef.current, reviewPack: pack })
  }

  const handoffArticleReview = (contextByWordId?: ReviewContextByWordId) => {
    if (!reviewPack || !onGoReview) return
    const savedWordIds = reviewPack.savedWordIds.filter(wordId => allWords.some(word => word.id === wordId))
    if (!savedWordIds.length) return
    // An existing SRS session may prompt for confirmation. Only an actual start consumes this pack.
    onGoReview(savedWordIds, contextByWordId, clearReviewPack)
  }

  const openNextContent = () => {
    const currentIndex = readerContents.findIndex(content => content.id === currentContent.id)
    const next = readerContents[(currentIndex + 1 + readerContents.length) % readerContents.length]
    openContent(next)
  }

  const updateSettings = (patch: Partial<ReaderDocument['settings']>) => persistDocument({ ...document, settings: { ...document.settings, ...patch }, updatedAt: new Date().toISOString() })
  const readingStyle = { '--reader-font-size': `${document.settings.fontSize}px`, '--reader-line-height': lineHeight(document.settings.lineHeight), '--reader-width': `${widthPx(document.settings.width)}px` } as CSSProperties
  const documentInteractions = useMemo(() => getReaderDocumentInteractions(document, interactions), [document, interactions])
  const savedOccurrences = useMemo(() => new Set(documentInteractions.filter(item => item.savedToVocabulary && item.occurrenceStart !== undefined && (!item.wordId || progress[item.wordId]?.status !== 'known')).map(item => item.occurrenceStart!)), [documentInteractions, progress])
  const queriedOccurrences = useMemo(() => new Set(documentInteractions.filter(item => item.occurrenceStart !== undefined).map(item => item.occurrenceStart!)), [documentInteractions])
  const savedLegacyTokens = useMemo(() => new Set(documentInteractions.filter(item => item.savedToVocabulary && item.occurrenceStart === undefined && (!item.wordId || progress[item.wordId]?.status !== 'known')).map(item => item.token)), [documentInteractions, progress])
  const queriedLegacyTokens = useMemo(() => new Set(documentInteractions.filter(item => item.occurrenceStart === undefined).map(item => item.token)), [documentInteractions])
  const beginSheetDrag = (event: PointerEvent<HTMLDivElement>) => { sheetDragStart.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId) }
  const moveSheetDrag = (event: PointerEvent<HTMLDivElement>) => { if (sheetDragStart.current == null) return; setSheetDrag(Math.max(0, event.clientY - sheetDragStart.current)) }
  const endSheetDrag = (event: PointerEvent<HTMLDivElement>) => { if (sheetDragStart.current == null) return; const distance = Math.max(0, event.clientY - sheetDragStart.current); sheetDragStart.current = null; if (distance > 100) closeInspector(); else setSheetDrag(0) }

  const settingsPanel = <div className="readerSettingsPopover" role="dialog" aria-label="阅读设置">
    <div className="readerSettingRow"><span>字号</span><div><button type="button" aria-label="减小字号" disabled={document.settings.fontSize <= 18} onClick={() => updateSettings({ fontSize: nextFontSize(document.settings.fontSize, -1) })}><Minus size={15}/></button><b>{document.settings.fontSize}</b><button type="button" aria-label="增大字号" disabled={document.settings.fontSize >= 22} onClick={() => updateSettings({ fontSize: nextFontSize(document.settings.fontSize, 1) })}><Plus size={15}/></button></div></div>
    <div className="readerSettingSelect"><span>行距</span><GlassSelect id="reader-setting-line-height" label="行距" value={document.settings.lineHeight} onChange={value => updateSettings({ lineHeight: value as ReaderDocument['settings']['lineHeight'] })} options={[{ value: 'compact', label: '紧凑' }, { value: 'comfortable', label: '舒适' }, { value: 'relaxed', label: '宽松' }]}/></div>
    <div className="readerSettingSelect"><span>正文宽度</span><GlassSelect id="reader-setting-width" label="正文宽度" value={document.settings.width} onChange={value => updateSettings({ width: value as ReaderDocument['settings']['width'] })} options={[{ value: 'narrow', label: '窄' }, { value: 'standard', label: '标准' }, { value: 'wide', label: '宽' }]}/></div>
    <div className="readerSettingSelect"><span>字体</span><GlassSelect id="reader-setting-font" label="字体" value={document.settings.font} onChange={value => updateSettings({ font: value as ReaderDocument['settings']['font'] })} options={[{ value: 'serif', label: 'Serif' }, { value: 'sans', label: 'Sans' }]}/></div>
  </div>

  const audioControls = <ReaderAudioControls key={document.id} audioUrl={currentContent.audioUrl} cues={positionedCues} fallbackText={fallbackSentence} initialTimeMs={audioTimeMs} initialProgress={audioProgress} onCueChange={setActiveAudioCue} onProgress={updateAudioState} onPersist={persistAudioState}/>
  const focusReaderToken = (occurrenceStart: number) => {
    setRovingOccurrenceStart(occurrenceStart)
    window.setTimeout(() => wordTriggerRefs.current.get(occurrenceStart)?.focus(), 0)
  }
  const renderReaderWords = (start: number, end: number, keyPrefix: string) => {
    const nodes: ReactNode[] = []
    let cursor = start
    const activeStart = activeAudioCue?.textStart
    const activeEnd = activeAudioCue?.textEnd
    for (const token of readerTokens.filter(item => item.start >= start && item.end <= end)) {
      if (cursor < token.start) nodes.push(<span key={`${keyPrefix}-text-${cursor}`}>{document.text.slice(cursor, token.start)}</span>)
      const selected = selectedOccurrenceStart === token.start
      const saved = savedOccurrences.has(token.start) || savedLegacyTokens.has(token.normalized)
      const queried = queriedOccurrences.has(token.start) || queriedLegacyTokens.has(token.normalized)
      const highlighted = activeStart !== undefined && activeEnd !== undefined && token.start < activeEnd && token.end > activeStart
      const wordButton = <button key={`${keyPrefix}-word-${token.start}`} ref={node => { if (node) wordTriggerRefs.current.set(token.start, node); else wordTriggerRefs.current.delete(token.start) }} type="button" tabIndex={rovingOccurrenceStart === token.start ? 0 : -1} className={`readerWord ${selected ? 'selected' : ''} ${saved ? 'saved' : ''} ${queried && !saved ? 'queried' : ''}`} onFocus={() => setRovingOccurrenceStart(token.start)} onKeyDown={event => { const currentIndex = readerTokens.findIndex(item => item.start === token.start); const targetIndex = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? currentIndex + 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? currentIndex - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? readerTokens.length - 1 : -1; if (targetIndex >= 0 && readerTokens[targetIndex]) { event.preventDefault(); focusReaderToken(readerTokens[targetIndex].start) } }} onClick={event => openWord(event, token.token, token.start)}>{token.token}</button>
      nodes.push(highlighted ? <span key={`${keyPrefix}-cue-${token.start}`} className="readerSentenceActive">{wordButton}</span> : wordButton)
      cursor = token.end
    }
    if (cursor < end) nodes.push(<span key={`${keyPrefix}-text-${cursor}`}>{document.text.slice(cursor, end)}</span>)
    return nodes
  }
  const renderedReaderText = renderReaderWords(0, document.text.length, 'reader')

  const readingView = <>
    <ReaderToolbar content={currentContent} progress={readerProgress} audioProgress={audioEnabled ? audioProgress : undefined} currentSentence={currentSentence} audioControls={audioControls} examRouteLabel={currentContent.examId ? getExamRouteLabel(currentContent.examId) : undefined} settingsOpen={settingsOpen} onCloseSettings={closeSettings} onToggleSettings={() => setSettingsOpen(value => !value)} onEdit={openEditor} onLibrary={() => { setSettingsOpen(false); setSelectedToken(''); setSelectedOccurrenceStart(undefined); clearReviewPack(); setView('library') }} editorTriggerRef={editorTriggerRef} settingsPanel={settingsPanel}/>
    {!document.text.trim() ? <section className="readerEmpty"><div className="readerEmptyIcon"><BookOpen size={28}/></div><h2>开始一段英语阅读</h2><p>粘贴一篇你真正想读的英文。Lexora 会在需要时帮助处理生词，但不会打断阅读。</p><Button type="button" onClick={openEditor}>粘贴 / 编辑文本</Button><Button variant="ghost" type="button" onClick={() => openContent(defaultReaderContent)}>使用示例文章：A Small Habit</Button></section> : <div className="readerWorkspace">
      <section className="readerCanvasPanel">
        <div ref={canvasRef} className={`readingCanvas ${document.settings.font}`} style={readingStyle}>
          <div className="readingText" lang="en">{renderedReaderText}</div>
        </div>
        <div className="readerProgressBar" aria-label={`阅读进度 ${readerProgress}%`}><span style={{ width: `${readerProgress}%` }}/></div>
        <div className="readerProgressMeta"><span>开头</span><strong>{readerProgress}%</strong><span>结尾</span></div>
      </section>
      <aside className={`readerInspector desktopInspector ${selectedToken ? 'visible' : ''}`} aria-live="polite">{selectedToken ? <WordInspector word={selectedWord} token={normalizedSelected} context={selectedContext} saved={isSaved} progress={selectedWord ? progress[selectedWord.id] : undefined} onSave={saveSelectedWord} onClose={closeInspector}/> : <div className="inspectorPlaceholder"><h2>点一个词，继续阅读。</h2><p>查词、发音与加入学习都放在这里，不占用正文空间。</p></div>}</aside>
    </div>}
    {document.text.trim() && completionProgress < 100 && canvasSize.scrollHeight > 0 && canvasSize.clientHeight > 0 && canvasSize.scrollHeight <= canvasSize.clientHeight && <section className="readerCompletionPrompt" aria-label="完成阅读操作"><div><p>这篇内容已经完整显示，可以在读完后手动标记完成。</p></div><Button type="button" onClick={completeReading}>完成阅读</Button></section>}
    {document.text.trim() && completionProgress >= 100 && <ReaderCompletion content={currentContent} progress={completionProgress} elapsedSeconds={elapsedSeconds} encounteredCount={readerStats.encounteredCount} savedCount={readerStats.savedCount} reviewWordCount={currentSavedWordIds.length} onReview={onGoReview ? openArticleReview : undefined} onContinue={openNextContent} hasNext={hasNextContent}/>}
  </>

  return <div className="readerPage pageEnter">
    {storageMessage && <p role="alert" className="readerStorageAlert">{storageMessage}</p>}
    {reviewPack ? <ArticleReviewPackView pack={reviewPack} savedWords={allWords.filter(word => reviewPack.savedWordIds.includes(word.id))} onBack={() => setReviewPack(null)} onOpenReview={handoffArticleReview}/> : view === 'library' ? <ReaderLibrary contents={readerContents} currentContent={currentContent} document={document} onContinue={() => setView('reading')} onSelectContent={openContent} onOpenEditor={openEditor} onOpenImport={() => setImportOpen(true)} importTriggerRef={importTriggerRef} onUseExample={() => openContent(defaultReaderContent)}/> : readingView}
    {selectedToken && view === 'reading' && isCompactReader && !reviewPack && <Modal open onClose={closeInspector} style={{ transform: `translateY(${sheetDrag}px)` }} className="readerSheet" backdropClassName="modalBackdrop readerSheetBackdrop" ariaLabel={`${normalizedSelected} 词汇信息`}><div className="sheetHandle" onPointerDown={beginSheetDrag} onPointerMove={moveSheetDrag} onPointerUp={endSheetDrag} onPointerCancel={() => { sheetDragStart.current = null; setSheetDrag(0) }}/><WordInspector word={selectedWord} token={normalizedSelected} context={selectedContext} saved={isSaved} progress={selectedWord ? progress[selectedWord.id] : undefined} onSave={saveSelectedWord} onClose={closeInspector}/></Modal>}
    {editorOpen && <Modal open onClose={closeEditor} triggerRef={editorTriggerRef} initialFocusRef={editorInputRef} className="readerEditor" backdropClassName="modalBackdrop editorBackdrop" ariaLabel="编辑阅读文本"><header><div><h2>编辑阅读文本</h2></div><button className="iconOnly" type="button" onClick={closeEditor} aria-label="关闭编辑器"><X size={20}/></button></header><label className="readerEditorTitle">标题<input value={editorTitle} onChange={event => setEditorTitle(event.target.value)} placeholder="我的阅读" /></label><textarea ref={editorInputRef} value={draft} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => setDraft(event.target.value)} placeholder="粘贴你想阅读的英文文本…"/><footer><span>{draft.trim().split(/\s+/).filter(Boolean).length} 词</span><Button type="button" disabled={!draft.trim()} onClick={saveEditor}>保存并阅读</Button></footer></Modal>}
    <ReaderImportDialog open={importOpen} triggerRef={importTriggerRef} onClose={() => setImportOpen(false)} onImported={openImportedContent}/>
    {confirmation && <Modal open onClose={() => setConfirmation(null)} ariaLabel={confirmation.title} className="readerConfirm">
      <h2>{confirmation.title}</h2>
      <p>{confirmation.message}</p>
      <footer>
        <Button variant="secondary" type="button" onClick={() => setConfirmation(null)}>取消</Button>
        <Button variant="destructive" type="button" onClick={() => { setConfirmation(null); confirmation.confirm() }}>{confirmation.action}</Button>
      </footer>
    </Modal>}
  </div>
}

function WordInspector({ word, token, context, saved, progress, onSave, onClose }: { word?: Word; token: string; context: string; saved: boolean; progress?: WordProgress; onSave: () => void; onClose: () => void }) {
  const state = progress?.status === 'known' ? '较稳定' : progress?.status === 'learning' || saved ? '学习中' : '未加入'
  return <div className="wordInspectorContent">
    <div className="inspectorTop"><span>词汇</span><button className="iconOnly inspectorClose" type="button" onClick={onClose} aria-label="关闭词卡"><X size={18}/></button></div>
    <div className="inspectorWordRow"><div><h2 lang="en">{token}</h2>{word && word.en.toLowerCase() !== token && <p>原型词：<span lang="en">{word.en}</span></p>}{word && <span>{word.level} · {word.category}{word.meanings?.[0]?.partOfSpeech ? ` · ${word.meanings[0].partOfSpeech}` : ''}</span>}</div><SpeechButton localOnly text={token}/></div>
    {word ? <><div className="inspectorMeaningBlock"><p className="inspectorMeaning">{word.zh}</p>{word.meanings?.[0]?.usageNote && <span>{word.meanings[0].usageNote}</span>}</div>{word.meanings && word.meanings.length > 1 && <details className="inspectorMoreMeanings"><summary>更多释义</summary><ol>{word.meanings.slice(1).map(meaning => <li key={meaning.text}><strong>{meaning.text}</strong>{meaning.partOfSpeech && <span>{meaning.partOfSpeech}</span>}{meaning.usageNote && <small>{meaning.usageNote}</small>}</li>)}</ol></details>}{word.collocations?.length ? <p className="inspectorCollocations"><span>常见搭配</span>{word.collocations.slice(0, 2).join(' · ')}</p> : null}<div className="contextBlock"><span>当前语境</span><p lang="en">{context || word.example}</p>{word.exampleZh && (!context || context === word.example) && <small>{word.exampleZh}</small>}</div>{word.examExample && <details className="inspectorMoreContext"><summary>更多考试语境</summary><p lang="en">{word.examExample}</p><small>{word.examExampleZh}</small></details>}{!saved && (!progress || progress.status === 'new') ? <Button className="inspectorSave" onClick={onSave}><Plus size={17}/> 加入学习</Button> : <div className="savedLearningState"><Check size={17}/><span>{state}</span></div>}<div className="inspectorStatus"><span>学习状态</span><strong>{state}</strong></div></> : <div className="dictionaryUnavailable"><p>当前本地词库尚未收录这个词。</p><span>当前本地词库尚未收录完整释义；你仍然可以继续阅读和播放发音。</span></div>}
  </div>
}
