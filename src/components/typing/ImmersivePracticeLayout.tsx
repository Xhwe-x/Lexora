import { AlarmClock, ArrowLeft, ArrowRight, LockKeyhole, Menu, MoreHorizontal, Repeat2, Settings2, Volume2 } from 'lucide-react'
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { setSpeechRate, speakWithRequest } from '../../lib/speech'
import { isDesktop } from '../../lib/platform'
import { useImmersivePreferences } from '../../features/typing/immersivePreferences'
import { ImmersivePracticePanels, type AudioPreferences, type ImmersivePanel } from './ImmersivePracticePanels'
import { useImmersivePractice, type PracticeEntry } from './useImmersivePractice'
import type { Chunk } from '../../features/typing/types'
import { usePracticePreferences } from './usePracticePreferences'
import { ImmersivePracticeContext, useImmersivePracticeController, type ImmersivePracticeController, type ImmersiveProgress, type ImmersiveStageActions } from './ImmersivePracticeContext'
import { typingShortcutAction, typingShortcutLabels } from './typingShortcutBindings'
import { WordTypingInput } from './WordTypingInput'
import type { ImmersiveAttemptMeta, ImmersiveTyperActions } from './SentenceTyper'
import { SentenceReadingPanel } from './SentenceReadingPanel'
import { getExampleAnalysis } from '../../features/sentences/exampleAnalysis'

type Props = { id: string; title: string; chinese: string; expected: string; type?: PracticeEntry['type']; sourceWordId?: string; chunks?: readonly Chunk[]; completed?: number; total?: number; children: ReactNode; onPlay?: () => void; onNavigate?: (direction: 'previous' | 'next') => void; onExit?: () => void; reading?: ReactNode; entries?: readonly PracticeEntry[]; audioPreferences?: AudioPreferences; status?: ReactNode; paused?: boolean; submitted?: boolean; previousAnswer?: string; recentAttempts?: ReactNode }
type PracticeAction = 'play' | 'mastered' | 'new' | 'reveal' | 'check' | 'repeat' | 'shuffle' | 'fullscreen' | 'return'
export function ImmersivePracticeLayout(props: Props) {
  const owner = useImmersivePracticeController()
  if (owner) return <>{props.children}</>
  return props.audioPreferences ? <PracticeLayout {...props} audio={props.audioPreferences}/> : <DefaultAudioLayout {...props}/>
}
function DefaultAudioLayout(props: Props) { const audio = usePracticePreferences(); return <PracticeLayout {...props} audio={audio}/> }
function TemporaryPractice({ entry, nonce, onAutoAdvance }: { entry: PracticeEntry; nonce: number; onAutoAdvance: () => void }) {
  const [answer, setAnswer] = useState('')
  return <WordTypingInput key={`${entry.id}:${nonce}`} immersive localPractice value={answer} expected={entry.text} displaySentenceInitial={entry.type === 'sentence'} reviewChinese={entry.zh} sourceWordId={entry.sourceWordId} chunks={entry.chunks} itemKey={`${entry.id}:${nonce}`} punctuationOptional={entry.type !== 'word'} label={`输入英文${entry.type === 'word' ? '单词' : '句子'}`} usedAssists={[]} helpers={{ length: false, firstLetter: false, liveColor: false }} onChange={setAnswer} onSubmit={() => true} onAutoAdvance={onAutoAdvance} onReveal={() => undefined} onAssistShown={() => undefined}/>
}
function PracticeLayout({ id, title, chinese, expected, type = 'word', sourceWordId, chunks, completed = 0, total = 1, children, onPlay, onNavigate, onExit, reading, entries: suppliedEntries, audio, status, paused = false, submitted = false, previousAnswer, recentAttempts }: Props & { audio: AudioPreferences }) {
  const stored = useImmersivePreferences()
  const practice = useImmersivePractice()
  const actionsRef = useRef<ImmersiveTyperActions | null>(null)
  const composingRef = useRef(false)
  const pendingMeta = useRef<ImmersiveAttemptMeta | undefined>(undefined)
  const inputSerial = useRef(0)
  const committed = useRef(submitted)
  const [panel, setPanel] = useState<ImmersivePanel>(null)
  const [temporary, setTemporary] = useState<number | null>(null)
  const [repeat, setRepeat] = useState(0)
  const [order, setOrder] = useState<number[] | null>(null)
  const [draft, setDraft] = useState('')
  const [progress, setProgress] = useState<Record<string, ImmersiveProgress>>({})
  const [elapsed, setElapsed] = useState(0)
  const elapsedStartedAt = useRef(Date.now())
  const elapsedCarry = useRef(0)
  const [notice, setNotice] = useState('')
  const [completedReview, setCompletedReview] = useState(false)
  const [activeInput, setActiveInput] = useState<{ text: string; zh?: string; sourceWordId?: string } | undefined>(undefined)
  const [stageActions, setStageActions] = useState<ImmersiveStageActions | undefined>(undefined)
  const activeInputLease = useRef(0)
  const stageActionsLease = useRef(0)
  const stageActionsRef = useRef<ImmersiveStageActions | undefined>(undefined)
  const activeInputRef = useRef<{ text: string; zh?: string; sourceWordId?: string } | undefined>(undefined)
  const root = useRef<HTMLElement>(null)
  const [portal] = useState(() => document.createElement('div'))
  const keyOwner = useRef<(event: globalThis.KeyboardEvent) => void>(() => undefined)
  const formalEntry: PracticeEntry = { id, text: expected, zh: chinese, type, ...(sourceWordId ? { sourceWordId } : {}), ...(chunks?.length ? { chunks } : {}) }
  const entries = suppliedEntries?.length ? suppliedEntries : [formalEntry]
  const selected = temporary !== null ? entries[temporary] ?? formalEntry : formalEntry
  const promptEntry = activeInput ?? selected
  const practiceKey = `${selected.id}:${temporary === null ? 'formal' : `temporary-${repeat}`}`
  const typedCount = Object.values(progress).reduce((sum, value) => sum + value.typedCount, 0)
  const errors = Object.values(progress).reduce((sum, value) => sum + value.errors, 0)
  const cpm = elapsed > 0 ? Math.round(typedCount * 60 / elapsed) : 0
  const formalIndex = Math.max(0, entries.findIndex(entry => entry.id === id))
  const selectedIndex = temporary ?? formalIndex
  const actualTotal = Math.max(0, temporary !== null ? entries.length : total)
  const actualOrdinal = Math.min(actualTotal, Math.max(0, temporary !== null ? selectedIndex + 1 : completed + 1))

  useLayoutEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const priorOverflow = document.body.style.overflow
    document.body.appendChild(portal)
    const backgrounds = Array.from(document.body.children).filter((element): element is HTMLElement => element instanceof HTMLElement && element !== portal && !element.matches('.contentFlowBackdrop')).map(element => ({ element, inert: element.inert }))
    for (const { element } of backgrounds) element.inert = true
    document.body.style.overflow = 'hidden'
    return () => {
      for (const { element, inert } of backgrounds) element.inert = inert
      document.body.style.overflow = priorOverflow
      portal.remove()
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
    }
  }, [portal])
  useEffect(() => {
    if (panel) { elapsedCarry.current += Math.max(0, Math.floor((Date.now() - elapsedStartedAt.current) / 1000)); setElapsed(elapsedCarry.current); return }
    elapsedStartedAt.current = Date.now()
    const update = () => setElapsed(elapsedCarry.current + Math.max(0, Math.floor((Date.now() - elapsedStartedAt.current) / 1000)))
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [panel])
  keyOwner.current = event => {
    if (document.querySelector('[aria-modal="true"]:not(.immersivePanel)')) return
    if (event.defaultPrevented || panel || paused || composingRef.current || event.isComposing || event.keyCode === 229 || event.repeat) return
    actionsRef.current?.keyDown(event)
    if (event.defaultPrevented) return
    const editable = event.target instanceof HTMLElement && Boolean(event.target.closest('input, textarea, select, [contenteditable="true"], [data-reading-edit-control]'))
    if (editable && !event.ctrlKey && !event.metaKey && !event.altKey) return
    const shortcut = typingShortcutAction(event)
    // Reading and non-typing stages retain their native Enter button handlers.
    if (shortcut === 'check' && !stageActionsRef.current && !completedReview && !actionsRef.current) return
    if (shortcut && !(shortcut === 'check' && editable && !stageActionsRef.current)) { event.preventDefault(); action(shortcut); return }
    if (event.ctrlKey || event.metaKey || event.altKey || editable) return
    if (event.key === 'ArrowLeft') { event.preventDefault(); navigate('previous') }
    else if (event.key === 'ArrowRight') { event.preventDefault(); if (stageActionsRef.current) action('check'); else nextAction() }

  }
  useEffect(() => { const onKeyDown = (event: globalThis.KeyboardEvent) => keyOwner.current(event); document.addEventListener('keydown', onKeyDown, true); return () => document.removeEventListener('keydown', onKeyDown, true) }, [])
  useEffect(() => {
    committed.current = temporary === null && submitted
    pendingMeta.current = undefined
    setDraft('')
    composingRef.current = false
    setCompletedReview(false)
  }, [id, temporary, repeat])
  useEffect(() => { if (submitted && temporary === null) committed.current = true }, [submitted])
  useEffect(() => { setSpeechRate(audio.speechRate) }, [audio.speechRate])
  function refocus() { window.setTimeout(() => { if (stageActionsRef.current) stageActionsRef.current.focus?.(); else actionsRef.current?.focus() }, 0) }
  function close() { setPanel(null); refocus() }
  function play() { if (temporary === null && promptEntry.text === formalEntry.text && onPlay) onPlay(); else speakWithRequest(promptEntry.text) }
  const registerActiveInput = useCallback((target: { text: string; zh?: string; sourceWordId?: string }) => {
    const prior = activeInputRef.current
    const lease = ++activeInputLease.current
    activeInputRef.current = target
    setActiveInput(target)
    return () => { if (activeInputLease.current === lease) { activeInputRef.current = prior; setActiveInput(prior) } }
  }, [])
  const registerStageActions = useCallback((actions: ImmersiveStageActions) => {
    const lease = ++stageActionsLease.current
    stageActionsRef.current = actions
    setStageActions(actions)
    return () => { if (stageActionsLease.current === lease) { stageActionsRef.current = undefined; setStageActions(undefined) } }
  }, [])
  function select(index: number) { setTemporary(index); setRepeat(value => value + 1); setNotice(''); close() }
  function temporaryNext(direction: 'previous' | 'next') {
    const sequence = order ?? entries.map((_, index) => index)
    const currentIndex = sequence.indexOf(selectedIndex)
    const target = sequence[Math.max(0, Math.min(sequence.length - 1, currentIndex + (direction === 'next' ? 1 : -1)))]
    select(target)
  }
  function navigate(direction: 'previous' | 'next') {
    if (temporary !== null || direction === 'previous') { temporaryNext(direction); return }
    if (committed.current) onNavigate?.('next')
    else if (actionsRef.current?.status() !== 'save-failed') temporaryNext('next')
  }
  function mark(kind: 'mastered' | 'new') {
    practice.mark({ ...selected, kind })
    setNotice(kind === 'new' ? '已添加本地练习生词标记。' : '已添加本地练习掌握标记。')
    if (kind === 'mastered') navigate('next')
    else refocus()
    return true
  }
  function nextAction() {
    if (!committed.current && actionsRef.current?.status() === 'incomplete') { temporaryNext('next'); return }
    if (temporary !== null) {
      const status = actionsRef.current?.status()
      if (status === 'submitted' || (status !== 'save-failed' && actionsRef.current?.check())) temporaryNext('next')
      return
    }
    if (committed.current || actionsRef.current?.check()) onNavigate?.('next')
  }
  function open(next: ImmersivePanel) {
    if (composingRef.current) { setNotice('请先完成输入法组合，再打开面板。'); return }
    setPanel(next)
  }
  async function fullscreen() {
    if (isDesktop()) {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window')
        const appWindow = getCurrentWindow()
        await appWindow.setFullscreen(!(await appWindow.isFullscreen()))
      } catch { setNotice('无法切换窗口全屏，请检查应用权限。') }
      refocus()
      return
    }
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (root.current?.requestFullscreen) await root.current.requestFullscreen()
      else setNotice('当前浏览器不支持全屏；沉浸式布局已铺满页面。')
    } catch { setNotice('浏览器未允许全屏，请通过浏览器菜单切换。') }
    refocus()
  }
  function action(action: PracticeAction) {
    if (panel) { close(); window.setTimeout(() => dispatchAction(action), 0) }
    else dispatchAction(action)
  }
  function dispatchAction(action: PracticeAction) {
    if (action === 'play') play()
    else if (action === 'mastered' || action === 'new') mark(action)
    else if (action === 'reveal') {
      if (stageActionsRef.current) stageActionsRef.current.reveal?.()
      else if (completedReview) actionsRef.current?.reset()
      else actionsRef.current?.reveal()
    } else if (action === 'check') {
      if (stageActionsRef.current) stageActionsRef.current.check()
      else if (completedReview) nextAction()
      else actionsRef.current?.check()
    }
    else if (action === 'repeat') select(selectedIndex)
    else if (action === 'return') { setTemporary(null); setOrder(null); setNotice('已返回当前正式题。'); refocus() }
    else if (action === 'fullscreen') void fullscreen()
    else {
      const shuffled = entries.map((_, index) => index)
      for (let index = shuffled.length - 1; index > 0; index -= 1) { const other = Math.floor(Math.random() * (index + 1)); [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]] }
      setOrder(shuffled)
      select(shuffled[0])
    }
    if (action === 'play' || action === 'reveal' || action === 'check') refocus()
  }
  const controller: ImmersivePracticeController = {
    preferences: stored.preferences, reviewEntry: selected, actionsRef, paused: Boolean(panel) || paused,
    onProgress: value => { const progressKey = `${practiceKey}:${inputSerial.current}`; setProgress(previous => ({ ...previous, [progressKey]: value })) }, onDraft: setDraft,
    onAttemptComplete: (meta, localPractice) => { if (!localPractice) pendingMeta.current = meta },
    onInputReady: localPractice => { inputSerial.current += 1; if (!localPractice) { committed.current = false; pendingMeta.current = undefined } },
    onCommitted: localPractice => {
      if (localPractice) return
      committed.current = true
      const meta = pendingMeta.current
      if (!meta) return
      practice.record({ ...selected, mode: stored.preferences.mode, elapsedMs: meta.elapsedMs, errors: meta.errors, typedCount: meta.typedCount, revealed: meta.revealed })
      pendingMeta.current = undefined
    },
    onNavigate: direction => { if (direction === 'next') { if (stageActionsRef.current) action('check'); else nextAction() } else navigate('previous') },
    onAutoAdvance: () => { if (temporary !== null) temporaryNext('next'); else if (committed.current) onNavigate?.('next') },
    onMark: mark, onPlay: play, onCompletionPlay: () => { if (audio.autoPronounce) play() }, onComposingChange: value => { composingRef.current = value }, onCompleteStateChange: setCompletedReview, registerActiveInput, registerStageActions
  }
  const actionState = {
    checkLabel: stageActions?.checkLabel ?? (completedReview ? '下一题' : '提交'),
    revealLabel: stageActions?.revealLabel ?? (completedReview ? '再来一次' : '显示答案'),
    canReveal: stageActions ? Boolean(stageActions.reveal ?? stageActions.reset) : true
  }
  const fallbackReading = selected.type === 'word' ? <div className="immersiveWordReading"><h3 lang="en">{selected.text}</h3><p>{selected.zh}</p></div> : <SentenceReadingPanel key={selected.id} sentence={selected.text} chinese={selected.zh} analysis={getExampleAnalysis(selected.text)} displaySentenceInitial={selected.type === 'sentence'}/>
  return createPortal(<ImmersivePracticeContext.Provider value={controller}><section ref={root} className="immersivePractice" aria-label={`${title} 沉浸式拼写`}>
    <div className="immersiveChrome" inert={Boolean(panel)}>
      <header className="immersiveTopbar"><div className="immersiveCourse"><button type="button" title="课程菜单" aria-label="课程菜单" onClick={() => open('menu')}><Menu size={20}/></button><span>{title}</span><small>（{actualOrdinal} / {actualTotal}）</small></div><div className="immersiveTools"><button type="button" title="练习设置" aria-label="练习设置" onClick={() => open('settings')}><Settings2 size={20}/></button><button className="immersiveMore" type="button" title="更多操作" aria-label="更多操作" onClick={() => open('more')}><MoreHorizontal size={20}/></button></div><div className="immersiveProgress" role="progressbar" aria-label={`当前题序 ${actualOrdinal} / ${actualTotal}`} aria-valuemin={0} aria-valuemax={actualTotal} aria-valuenow={actualOrdinal}><i style={{ transform: `scaleX(${actualOrdinal / Math.max(1, actualTotal)})` }}/></div></header>
      <div className="immersiveMetrics"><div className="immersiveMetricsLeft"><AlarmClock size={18}/><time>{String(Math.floor(elapsed / 3600)).padStart(2, '0')}:{String(Math.floor(elapsed / 60) % 60).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}</time><strong>{typedCount}</strong><span>键入</span><span>{errors} 错误</span><span title="每分钟正确键入字符">{cpm} CPM</span></div><div className="immersiveModeTools"><button type="button" title="切换练习模式" onClick={() => { stored.setMode(stored.preferences.mode === 'easy' ? 'normal' : stored.preferences.mode === 'normal' ? 'hard' : 'easy'); refocus() }}><LockKeyhole size={18}/>{stored.preferences.mode === 'easy' ? '简单' : stored.preferences.mode === 'normal' ? '普通' : '困难'}</button><button type="button" title="重练当前句" aria-label="重练当前句" onClick={() => action('repeat')}><Repeat2 size={18}/></button><button type="button" title="完成后自动朗读开关" aria-label="完成后自动朗读开关" aria-pressed={audio.autoPronounce} onClick={() => { audio.setAutoPronounce(!audio.autoPronounce); refocus() }}><Volume2 size={18}/></button></div></div>
      <main className="immersiveMain"><div className="immersivePracticeNotice">{temporary !== null && <><span>{notice || '临时练习 · 不改变正式测试结果'}</span><button type="button" onClick={() => action('return')}>返回正式进度</button></>}{notice && temporary === null && <span role="status">{notice}</span>}{status}</div><div className="immersivePromptGroup"><p className="immersiveChinese">{promptEntry.zh || selected.zh}</p>{temporary !== null ? <TemporaryPractice key={practiceKey} entry={selected} nonce={repeat} onAutoAdvance={() => temporaryNext('next')}/> : <Fragment>{children}</Fragment>}<p className={`immersivePreviousAnswer${previousAnswer === undefined ? ' is-empty' : ''}${temporary !== null ? ' is-temporary' : ''}`}><span>刚才的答案</span><span lang="en">{previousAnswer || '（未输入）'}</span></p></div></main>
      <footer className="immersiveFooter"><button type="button" title="上一句临时练习" aria-label="上一句临时练习" onClick={() => navigate('previous')}><ArrowLeft size={24}/></button><div className="immersiveFooterKeys"><button type="button" onClick={() => action('play')}><kbd>{typingShortcutLabels.play}</kbd><span>发音</span></button><button type="button" onClick={() => action('mastered')}><kbd>{typingShortcutLabels.mastered}</kbd><span>练习掌握</span></button><button type="button" onClick={() => action('new')}><kbd>{typingShortcutLabels.new}</kbd><span>练习生词</span></button><button type="button" onClick={() => action('check')}><kbd>{typingShortcutLabels.check}</kbd><span>{actionState.checkLabel}</span></button><button type="button" disabled={!actionState.canReveal} onClick={() => action('reveal')}><kbd>{typingShortcutLabels.reveal}</kbd><span>{actionState.revealLabel}</span></button></div><button type="button" title="确认并前进" aria-label="确认并前进" onClick={() => stageActionsRef.current ? action('check') : nextAction()}><ArrowRight size={24}/></button></footer>
    </div>
    <ImmersivePracticePanels panel={panel} onClose={close} marks={practice.marks} entries={entries} onSelect={select} recentAttempts={recentAttempts} reading={temporary === null ? reading ?? fallbackReading : fallbackReading} expected={selected.text} draft={draft} preferences={stored.preferences} setAutoNext={stored.setAutoNext} setShowHints={stored.setShowHints} setAnswerMode={stored.setAnswerMode} audio={audio} actionState={actionState} onAction={action} onExit={onExit} onPanel={target => { close(); window.setTimeout(() => open(target), 0) }}/>
  </section></ImmersivePracticeContext.Provider>, portal)
}




