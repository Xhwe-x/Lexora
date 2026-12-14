import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/ui/button'
import { SpeechButton } from '../components/audio/SpeechButton'
import { WordTypingInput } from '../components/typing/WordTypingInput'
import { PracticeControls } from '../components/typing/PracticeControls'
import { usePracticePreferences } from '../components/typing/usePracticePreferences'
import {
  playTypingSound, prepareTypingSounds, setTypingFeedbackSoundEnabled,
  setTypingSoundEnabled, setTypingSoundVolume, stopTypingSounds, type TypingSound
} from '../components/typing/typingSounds'
import { Modal } from '../components/common/Modal'
import { StudyLibraryTransfer } from '../components/study/StudyLibraryTransfer'
import { useAppPracticeNavigation } from '../components/typing/AppPracticeNavigation'
import { StudyEntryEditor } from '../components/study/StudyEntryEditor'
import { StudyComparison } from '../components/study/StudyComparison'
import { StudyResults } from '../components/study/StudyResults'
import { StudyReading } from '../components/study/StudyReading'
import { gradeStudy, mergeStudyEntries, STUDY_MAX_ANSWER, STUDY_TYPE_LABELS, type StudyRun, type StudySnapshot } from '../features/study/library'
import { saveStudy } from '../features/study/storage'
import { mergeUsedAssists, type AssistKind } from '../learning/practiceEvidence'
import { cancelSpeech, setSpeechRate, speak } from '../lib/speech'
import type { AttemptResult } from '../features/typing/attemptResult'
import type { ImmersiveAttemptMeta } from '../components/typing/SentenceTyper'
import { ImmersivePracticeLayout } from '../components/typing/ImmersivePracticeLayout'
import { useImmersivePracticeController } from '../components/typing/ImmersivePracticeContext'

function StudyFeedbackActions({ onNext, label, focus }: { onNext: () => void; label: string; focus: () => void }) {
  const owner = useImmersivePracticeController()
  const registerStageActions = owner?.registerStageActions
  useEffect(() => registerStageActions?.({ check: onNext, focus, checkLabel: label, revealLabel: '答案已显示' }), [focus, label, onNext, registerStageActions])
  return null
}

type Props = { initial: StudySnapshot; initialIssue?: string; writeBlocked?: boolean; onExit: () => void }
export function Study({ initial, initialIssue = '', writeBlocked = false, onExit }: Props) {
  const menu = useAppPracticeNavigation()?.fallbackMenu
  const [restartOpen, setRestartOpen] = useState(false)
  const cancelRestart = useRef<HTMLButtonElement>(null)
  const pendingDraft = useRef<{ timer: number; persist: () => boolean } | null>(null)
  const [snapshot, setSnapshot] = useState(initial)
  const snapshotRef = useRef(initial)
  const [message, setMessage] = useState(initialIssue)
  const [showRun, setShowRun] = useState(false)
  const [answer, setAnswer] = useState(initial.run?.draft ?? '')
  const answerRef = useRef(answer)
  const [assists, setAssists] = useState<AssistKind[]>(initial.run?.assists ?? [])
  const assistsRef = useRef(assists)
  const readingFinishRef = useRef<HTMLButtonElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const announcedResult = useRef<string | null>(null)
  const immersiveAttemptRef = useRef<ImmersiveAttemptMeta | undefined>(undefined)
  const preferences = usePracticePreferences()
  const run = snapshot.run
  const queue = useMemo(() => run?.entries.map(entry => ({
    id: entry.id, text: entry.en, zh: entry.zh, type: entry.type, sourceWordId: entry.sourceWordId, chunks: entry.chunks
  })) ?? [], [run?.entries])
  const current = run?.entries[run.index]
  const result = run?.results[run.index]
  const recentAttempts = useMemo(() => run ? <section className="studyRecentAttempts"><h3>本次测试作答</h3><ol>{run.results.map((attempt, index) => {
    const entry = run.entries[index]
    return entry ? <li key={attempt.id}><p>第 {index + 1} 题 · {STUDY_TYPE_LABELS[entry.type]}</p><StudyComparison entry={entry} result={attempt}/></li> : null
  })}</ol></section> : undefined, [run])

  const commit = (next: StudySnapshot) => {
    if (writeBlocked) { setMessage(initialIssue || '原始学习记录无法读取，已暂停写入。'); return false }
    const saved = saveStudy(next, undefined, snapshotRef.current)
    if (!saved.ok) {
      setMessage(`保存失败：${saved.message} 当前输入已保留。`)
      return false
    }
    snapshotRef.current = next
    setSnapshot(next)
    setMessage('')
    return true
  }
  const patchRun = (patch: Partial<StudyRun>) => {
    const latest = snapshotRef.current
    return latest.run ? commit({ ...latest, run: { ...latest.run, ...patch } }) : false
  }
  const clearPending = () => {
    if (!pendingDraft.current) return
    window.clearTimeout(pendingDraft.current.timer)
    pendingDraft.current = null
  }
  // Only defer draft writes. Submission, navigation and page loss are flush points.
  const flushDraft = () => {
    const pending = pendingDraft.current
    if (!pending) return true
    clearPending()
    return pending.persist()
  }
  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === 'hidden') flushDraft() }
    window.addEventListener('pagehide', flushDraft)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      window.removeEventListener('pagehide', flushDraft)
      document.removeEventListener('visibilitychange', onHidden)
      flushDraft()
    }
  }, [])
  const updateLocal = (draft: string, used: AssistKind[]) => {
    answerRef.current = draft
    assistsRef.current = used
    setAnswer(draft)
    setAssists(used)
  }
  useEffect(() => {
    const current = snapshotRef.current
    if (current === initial) return
    // Adds made from the surrounding navigation update the editable list, but an
    // in-progress run remains the queue the learner started with.
    const sameRun = JSON.stringify(current.run) === JSON.stringify(initial.run)
    if (current.run && !sameRun) {
      setMessage('测试进度已在其他页面改变，当前输入已保留；请重新打开学习列表。')
      return
    }
    const next = current.run && sameRun ? { ...initial, run: current.run } : initial
    snapshotRef.current = next
    setSnapshot(next)
  }, [initial])
  useEffect(() => {
    setTypingSoundEnabled(preferences.soundEnabled)
    setTypingSoundVolume(preferences.soundVolume)
    setTypingFeedbackSoundEnabled(preferences.feedbackSoundEnabled)
    setSpeechRate(preferences.speechRate)
  }, [preferences.soundEnabled, preferences.soundVolume, preferences.feedbackSoundEnabled, preferences.speechRate])
  useEffect(() => () => { cancelSpeech(); stopTypingSounds() }, [])
  useEffect(() => {
    if (!showRun || !result || run?.stage !== 'test' || !current) return
    nextRef.current?.focus()
    if (announcedResult.current === result.id) return
    announcedResult.current = result.id
    if (preferences.feedbackSoundEnabled) playTypingSound(result.correct ? 'success' : 'error', preferences.soundVolume, preferences.soundStyle)
    if (preferences.autoPronounce && immersiveAttemptRef.current?.answerMode !== 'follow') speak(current.en)
  }, [current, preferences.autoPronounce, preferences.feedbackSoundEnabled, preferences.soundStyle, preferences.soundVolume, result, run?.stage, showRun])

  const start = () => {
    const latest = snapshotRef.current
    if (!latest.entries.length) return
    const frozen = mergeStudyEntries([], latest.entries).entries.map(entry => ({ ...entry }))
    const nextRun: StudyRun = { entries: frozen, index: 0, results: [], draft: '', assists: [], stage: 'test' }
    if (!commit({ ...latest, run: nextRun })) return
    clearPending()
    immersiveAttemptRef.current = undefined
    updateLocal('', [])
    announcedResult.current = null
    setShowRun(true)
  }
  const changeAnswer = (value: string) => {
    updateLocal(value, assistsRef.current)
    clearPending()
    const active = snapshotRef.current.run
    if (!active || active.results[active.index] || value.length > STUDY_MAX_ANSWER) return
    pendingDraft.current = {
      timer: window.setTimeout(flushDraft, 300),
      persist: () => {
        if (snapshotRef.current.run !== active) return true
        return patchRun({ draft: value, assists: assistsRef.current })
      }
    }
  }
  const showAssist = (kind: AssistKind) => {
    const latestRun = snapshotRef.current.run
    if (!latestRun || latestRun.results[latestRun.index]) return
    const used = mergeUsedAssists(assistsRef.current, [kind])
    if (used.length === assistsRef.current.length) return
    const draft = answerRef.current
    if (kind === 'answer') {
      // Persist exposure before the free input displays the target. A reload must not turn it into an independent answer.
      if (!patchRun({ draft: draft.length <= STUDY_MAX_ANSWER ? draft : latestRun.draft, assists: used })) return false
      clearPending()
      updateLocal(draft, used)
    } else {
      updateLocal(draft, used)
      if (draft.length <= STUDY_MAX_ANSWER) {
        clearPending()
        patchRun({ draft, assists: used })
      }
    }
  }
  const submit = (meta: ImmersiveAttemptMeta): AttemptResult => {
    const latestRun = snapshotRef.current.run
    if (!latestRun || latestRun.stage !== 'test') return { kind: 'empty' }
    const existing = latestRun.results[latestRun.index]
    if (existing) return { kind: existing.revealed ? 'revealed' : 'accepted' }
    const entry = latestRun.entries[latestRun.index]
    const finalValue = meta.answer
    if (finalValue.length > STUDY_MAX_ANSWER || answerRef.current.length > STUDY_MAX_ANSWER) {
      updateLocal(finalValue.length > STUDY_MAX_ANSWER ? finalValue : answerRef.current, assistsRef.current)
      return { kind: 'mismatch' }
    }
    const finalAnswer = finalValue.trim()
    const used = mergeUsedAssists(assistsRef.current, meta.assists, meta.revealed ? ['answer'] : [])
    const revealed = used.includes('answer')
    if (!finalAnswer && !revealed) return { kind: 'empty' }
    clearPending()
    updateLocal(finalAnswer, assistsRef.current)
    const nextResult = { id: entry.id, answer: finalAnswer, correct: !revealed && gradeStudy(entry.en, finalAnswer, entry.type), revealed, assists: used }
    immersiveAttemptRef.current = meta
    if (!patchRun({ draft: finalAnswer, assists: used, results: [...latestRun.results, nextResult] })) return { kind: 'storage' }
    updateLocal(finalAnswer, used)
    return { kind: revealed ? 'revealed' : 'accepted' }
  }
  const next = () => {
    const latestRun = snapshotRef.current.run
    if (!latestRun?.results[latestRun.index]) return false
    cancelSpeech()
    if (latestRun.index === latestRun.entries.length - 1) return patchRun({ stage: 'results' })
    if (!patchRun({ index: latestRun.index + 1, draft: '', assists: [] })) return false
    immersiveAttemptRef.current = undefined
    updateLocal('', [])
    return true
  }
  const playInputSound = (sound: TypingSound) => {
    prepareTypingSounds()
    if (preferences.soundEnabled) playTypingSound(sound, preferences.soundVolume, preferences.soundStyle)
  }
  const restoreFocus = () => {
    if (result) nextRef.current?.focus()
    else document.getElementById('study-spelling-input')?.focus()
  }
  const returnToEntry = () => { flushDraft(); cancelSpeech(); setShowRun(false) }
  const localNotice = <p className="studyLocalNotice">学习词单包含在设置中的本地完整备份，不参与远端同步；进行中的自定义练习不导出。</p>
  const status = message && <p role="status" className="studyMessage">{message}</p>

  if (!showRun || !run || !current) return <div className="appShell" data-page-theme="study">{menu}<main className="studyPage mainArea">
    <header><Button type="button" variant="secondary" onClick={onExit}>返回主页</Button><h1>录入学习内容</h1></header>
    {localNotice}{status}
    <section className="studyLaunch" aria-label="测试启动">
      <div><strong>已录入 {snapshot.entries.length} 条</strong><p>单词 {snapshot.entries.filter(entry => entry.type === 'word').length} · 短语 {snapshot.entries.filter(entry => entry.type === 'phrase').length} · 句子 {snapshot.entries.filter(entry => entry.type === 'sentence').length}</p></div>
      <div className="studyActions">
      {run && <Button type="button" variant="secondary" onClick={() => {
        if (run.results.length === run.entries.length && run.stage !== 'results' && !patchRun({ stage: 'results' })) return
        setShowRun(true)
      }}>{run.results.length === run.entries.length ? '查看测试结果' : '继续本次测试'}</Button>}
      <Button type="button" disabled={writeBlocked || !snapshot.entries.length} onClick={() => run ? setRestartOpen(true) : start()}>{run ? '重新开始本列表测试' : '开始测试'}</Button>
      </div>
      {run && <p>重新开始将替换上一次测试；继续测试使用之前冻结的内容。</p>}
    </section>
    <Modal open={restartOpen} onClose={() => setRestartOpen(false)} initialFocusRef={cancelRestart} labelledBy="restart-study" className="confirmationDialog">
      <h2 id="restart-study">重新开始本列表测试？</h2>
      <p>将丢弃本轮作答和结果，按当前学习列表重新开始。已录入的词条不会被删除。</p>
      <div className="confirmationActions">
        <Button ref={cancelRestart} type="button" variant="secondary" onClick={() => setRestartOpen(false)}>取消</Button>
        <Button type="button" variant="destructive" onClick={() => { setRestartOpen(false); start() }}>确认重新开始</Button>
      </div>
    </Modal>
    <StudyLibraryTransfer blocked={writeBlocked} onSaved={next => {
      snapshotRef.current = next
      setSnapshot(next)
      updateLocal(next.run?.draft ?? '', next.run?.assists ?? [])
      setMessage('')
    }}/>
    <StudyEntryEditor entries={snapshot.entries} blocked={writeBlocked} onSave={entries => commit({ ...snapshotRef.current, entries })}/>

  </main></div>

  if (run.stage !== 'test') return <div className="appShell" data-page-theme="study">{menu}<main className="studyPage mainArea">
    <header><Button type="button" variant="secondary" onClick={returnToEntry}>返回录入</Button><h1>{run.stage === 'reading' ? '品读' : '测试结果'}</h1></header>
    {localNotice}{status}
    {run.stage === 'results' ? <><StudyResults run={run}/><Button type="button" onClick={() => patchRun({ stage: 'reading' })}>进入品读</Button></> :
      <><StudyReading entries={run.entries} helpers={{ length: preferences.wordLengthHint, firstLetter: preferences.firstLetterHint, liveColor: preferences.liveColorHint }} onSound={playInputSound} onReadingComplete={() => { readingFinishRef.current?.focus(); readingFinishRef.current?.scrollIntoView?.({ block: 'nearest' }) }}/><div className="studyActions"><Button type="button" variant="secondary" onClick={() => patchRun({ stage: 'results' })}>返回测试结果</Button><Button ref={readingFinishRef} type="button" onKeyDown={event => { if (event.key === 'Enter' && (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault() }} onClick={() => {
        if (commit({ version: 1, entries: snapshotRef.current.entries })) { updateLocal('', []); setShowRun(false) }
      }}>完成</Button></div></>}
  </main></div>

  return <ImmersivePracticeLayout id={current.id} title="学习列表测试" submitted={Boolean(result)} chinese={current.zh} expected={current.en} type={current.type} sourceWordId={current.sourceWordId} chunks={current.chunks} completed={run.index} total={run.entries.length} audioPreferences={preferences} onExit={returnToEntry} onNavigate={direction => { if (direction === 'next') next() }} entries={queue} recentAttempts={recentAttempts} reading={<StudyReading entries={[current]}/>} status={status}><main className="studyPage studyTest">
    <header><Button type="button" variant="secondary" onClick={returnToEntry}>返回录入</Button>
      <span aria-label="测试进度">{run.index + 1} / {run.entries.length}</span>
      <PracticeControls preferences={preferences} wordMode onCloseFocus={restoreFocus} onChange={{
        soundEnabled: preferences.setSoundEnabled, soundVolume: preferences.setSoundVolume, soundStyle: preferences.setSoundStyle,
        feedbackSoundEnabled: preferences.setFeedbackSoundEnabled, autoPronounce: preferences.setAutoPronounce, speechRate: preferences.setSpeechRate,
        wordLengthHint: preferences.setWordLengthHint, firstLetterHint: preferences.setFirstLetterHint, liveColorHint: preferences.setLiveColorHint
      }}/>
    </header>
    {status}<p className="studyType">{STUDY_TYPE_LABELS[current.type]}拼写</p><h1>{current.zh}</h1>
    <p className="studyInstruction">根据中文完成英文拼写，提交后查看参考表达。</p>
    {result ? <section className="studyFeedback" role="status"><StudyFeedbackActions onNext={next} focus={() => nextRef.current?.focus()} label={run.index + 1 === run.entries.length ? '查看测试结果' : '下一题'}/>
      <StudyComparison entry={current} result={result}/><div className="studyActions"><SpeechButton text={current.en} size="small"/>
        <Button ref={nextRef} type="button" onKeyDown={event => { if (event.key === 'Enter' && (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault() }} onClick={next} aria-keyshortcuts="Enter">{run.index + 1 === run.entries.length ? '查看测试结果' : '下一题'} <kbd>Enter</kbd></Button>
      </div></section> :
      <WordTypingInput key={current.id} immersive value={answer} expected={current.en} chunks={current.chunks} displaySentenceInitial={current.type === 'sentence'} punctuationOptional={current.type !== 'word'} helpers={{
        length: preferences.wordLengthHint, firstLetter: preferences.firstLetterHint, liveColor: preferences.liveColorHint
      }} inputError={answer.length > STUDY_MAX_ANSWER ? `输入最多 ${STUDY_MAX_ANSWER} 字符，当前 ${answer.length} 字符。内容已完整保留，请缩短后再检查。` : undefined} submitDisabled={answer.length > STUDY_MAX_ANSWER} targetLabel={current.type === 'sentence' ? '请拼写整句' : current.type === 'phrase' ? '请拼写短语' : '请拼写单词'} usedAssists={assists} onChange={changeAnswer} onAttemptSubmit={submit} onReveal={() => undefined}
        onAssistShown={showAssist} onSound={playInputSound} inputId="study-spelling-input" label={`输入英文${STUDY_TYPE_LABELS[current.type]}`}/>}
    {localNotice}
  </main></ImmersivePracticeLayout>
}


