import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Modal } from './common/Modal'
import { SESSION_STORAGE_KEYS } from '../lib/storageKeys'
import { ArrowRight, CheckCircle2, CircleHelp, Target, X } from 'lucide-react'
import { Button } from './ui/button'
import {
  getPlacementBand,
  getPlacementQuestions,
  getSkillLabel,
  getWeakestSkill,
  placementSkills,
  scorePlacement,
  type PlacementBand,
  type PlacementAnswer,
  type PlacementGoal,
  type PlacementProfile,
  type PlacementQuestion
} from '../learning/placement'

const goalOptions: Array<{ id: PlacementGoal; label: string; description: string }> = [
  { id: 'daily', label: '日常英语', description: '旅行、工作和真实对话，先把表达用起来。' },
  { id: 'exam', label: '考试英语', description: '高频词、阅读和听写，稳步准备通用考试场景。' },
  { id: 'both', label: '两者都要', description: '日常表达与考试能力一起推进，默认日常 60% · 考试 40%。' }
]

function normalizeAnswer(value: string) {
  return value.trim().toLocaleLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ')
}

function isCorrectAnswer(question: PlacementQuestion, answer: string) {
  return normalizeAnswer(answer) === normalizeAnswer(question.answer)
}

function goalLabel(goal: PlacementGoal) {
  return goalOptions.find(option => option.id === goal)?.label ?? '两者都要'
}

const initialQuestions = getPlacementQuestions()
const draftKey = SESSION_STORAGE_KEYS.placementDraft
const bandLabels: Record<PlacementBand, string> = {
  'A1 reinforcement': 'A1 基础巩固', 'A2 core': 'A2 主线',
  'A2 core + B1 challenge': 'A2 主线＋B1 挑战', 'B1 challenge with A2 review': 'B1 挑战＋A2 复习'
}
type Draft = { key: string; goal: PlacementGoal; index: number; draft: string; answers: Record<string, PlacementAnswer> }
function loadDraft(questions: PlacementQuestion[], key: string): Draft | null {
  try {
    const data = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null') as Draft | null
    if (!data || data.key !== key || !['daily', 'exam', 'both'].includes(data.goal) ||
      !Number.isInteger(data.index) || data.index < 0 || data.index >= questions.length ||
      typeof data.draft !== 'string' || data.draft.length > 300 || !data.answers) return null
    const answers: Record<string, PlacementAnswer> = {}
    for (const question of questions.slice(0, data.index + 1)) {
      const entry = data.answers[question.id]
      if (entry?.questionId === question.id && typeof entry.answer === 'string' &&
        entry.answer.trim().length > 0 && entry.answer.length <= 300 &&
        Number.isFinite(entry.elapsedMs) && entry.elapsedMs >= 0) {
        answers[question.id] = { ...entry, correct: isCorrectAnswer(question, entry.answer) }
      }
    }
    if (questions.slice(0, data.index).some(question => !answers[question.id])) return null
    return { ...data, answers }
  } catch { return null }
}
function clearDraft() { try { sessionStorage.removeItem(draftKey) } catch { /* Browser storage may be disabled. */ } }

export function PlacementOnboarding({ questions = initialQuestions, onComplete, onExit }: {
  questions?: PlacementQuestion[]
  onComplete: (profile: PlacementProfile) => void
  onExit?: () => void
}) {
  const key = questions.map(question => question.id).join(',')
  const [saved] = useState(() => loadDraft(questions, key))
  const [stage, setStage] = useState<'resume' | 'goal' | 'assessment' | 'result'>(saved ? 'resume' : 'goal')
  const [goal, setGoal] = useState<PlacementGoal>(saved?.goal ?? 'both')
  const [questionIndex, setQuestionIndex] = useState(saved?.index ?? 0)
  const [draftAnswer, setDraftAnswer] = useState(saved?.draft ?? '')
  const [answers, setAnswers] = useState<Record<string, PlacementAnswer>>(saved?.answers ?? {})
  const [exitOpen, setExitOpen] = useState(false)
  const stayButton = useRef<HTMLButtonElement>(null)
  const [profile, setProfile] = useState<PlacementProfile | null>(null)
  const questionStartedAt = useRef(Date.now())
  const inputRef = useRef<HTMLInputElement>(null)
  const firstChoiceRef = useRef<HTMLButtonElement>(null)
  const continueButtonRef = useRef<HTMLButtonElement>(null)
  const composingRef = useRef(false)

  const currentQuestion = questions[questionIndex]
  const submittedAnswer = currentQuestion ? answers[currentQuestion.id] : undefined
  const progress = questions.length ? ((questionIndex + 1) / questions.length) * 100 : 0

  useEffect(() => {
    if (stage === 'result' || stage === 'resume') {
      continueButtonRef.current?.focus()
      return
    }
    if (stage !== 'assessment' || !currentQuestion) return
    if (submittedAnswer) {
      continueButtonRef.current?.focus()
      return
    }
    if (currentQuestion.options.length) {
      firstChoiceRef.current?.focus()
      return
    }
    if (window.matchMedia('(min-width: 621px)').matches) inputRef.current?.focus()
  }, [currentQuestion, stage, submittedAnswer, questionIndex])

  useEffect(() => {
    if (stage !== 'assessment') return
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ key, goal, index: questionIndex, draft: draftAnswer, answers } satisfies Draft))
    } catch { /* Keep current answers available even when session storage is unavailable. */ }
  }, [answers, draftAnswer, goal, key, questionIndex, stage])

  const startAssessment = () => {
    setAnswers({})
    setQuestionIndex(0)
    setDraftAnswer('')
    questionStartedAt.current = Date.now()
    setStage('assessment')
  }

  const submitAnswer = () => {
    if (!currentQuestion || submittedAnswer || !draftAnswer.trim() ||
      (!currentQuestion.answer.includes(' ') && /\s/.test(draftAnswer.trim()) && !currentQuestion.options.length)) return
    const answer: PlacementAnswer = {
      questionId: currentQuestion.id,
      answer: draftAnswer.trim(),
      correct: isCorrectAnswer(currentQuestion, draftAnswer),
      elapsedMs: Math.max(0, Date.now() - questionStartedAt.current)
    }
    setAnswers(previous => ({ ...previous, [currentQuestion.id]: answer }))
  }

  const goToNextQuestion = () => {
    if (!currentQuestion || !submittedAnswer) return
    if (questionIndex === questions.length - 1) {
      const result = scorePlacement(questions, Object.values(answers), goal, new Date().toISOString())
      setProfile(result)
      setStage('result')
      return
    }
    const nextIndex = questionIndex + 1
    const nextQuestion = questions[nextIndex]
    setQuestionIndex(nextIndex)
    setDraftAnswer(answers[nextQuestion.id]?.answer ?? '')
    questionStartedAt.current = Date.now()
  }

  const resumeAssessment = () => {
    questionStartedAt.current = Date.now()
    setStage('assessment')
  }
  const chooseNewGoal = () => {
    clearDraft()
    setGoal('both')
    setStage('goal')
  }
  const exit = () => (stage === 'goal' || stage === 'resume' ? onExit?.() : setExitOpen(true))
  const finish = (result: PlacementProfile) => { clearDraft(); onComplete(result) }
  const guardContinuationEnter = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter' && (event.repeat || composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229)) {
      event.preventDefault()
    }
  }
  const handleChoiceEnter = (event: KeyboardEvent<HTMLButtonElement>, option: string) => {
    if (event.key !== 'Enter') return
    const unsafe = event.repeat || event.nativeEvent.isComposing || event.keyCode === 229
    if (unsafe || draftAnswer === option) event.preventDefault()
    if (!unsafe && draftAnswer === option && !submittedAnswer) submitAnswer()
  }
  const handleEnter = (event: KeyboardEvent<HTMLElement>) => {
    if (exitOpen || event.key !== 'Enter' || event.defaultPrevented || event.repeat ||
      composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.target instanceof Element && event.target.closest('button, input, select, textarea, a, [contenteditable]')) return
    event.preventDefault()
    if (profile && stage === 'result') finish(profile)
    else if (submittedAnswer) goToNextQuestion()
    else submitAnswer()
  }
  const exitDialog = <Modal open={exitOpen} onClose={() => setExitOpen(false)} ariaLabel="退出起点测评？" initialFocusRef={stayButton}>
    <h2>退出起点测评？</h2><p>{stage === 'result' ? '本次测评结果尚未保存。退出会丢弃本次结果，不影响已有学习记录。' : '退出会丢弃本次未完成的答题，不影响已有学习记录。'}</p>
    <div className="placementQuestionActions">
      <Button type="button" ref={stayButton} onClick={() => setExitOpen(false)}>继续测评</Button>
      <Button type="button" variant="destructive" onClick={() => { clearDraft(); onExit?.() }}>{stage === 'result' ? '退出并丢弃' : '退出并清除答卷'}</Button>
    </div>
  </Modal>

  if (stage === 'result' && profile) {
    const weakestSkill = getWeakestSkill(profile.skillScores)
    return <main className="placementShell" onKeyDown={handleEnter} tabIndex={-1}>
      <div className="placementFrame placementResultFrame">
        <div className="placementTopBar"><div className="placementBrand"><span className="placementBrandMark">L</span><span>Lexora</span></div>{onExit && <button className="placementExitButton" type="button" onClick={exit} aria-label="退出起点测评"><X size={18}/><span>退出测评</span></button>}</div>
        <section className="placementCard placementResultCard" aria-labelledby="placement-result-title">
          <div className="placementResultIcon"><CheckCircle2 size={25}/></div>
          <h1 id="placement-result-title">{profile.level === 'B1' ? '以 A2 主线开始' : `从 ${profile.level} 开始`}</h1>
          <p className="placementBand">{bandLabels[getPlacementBand(profile.overallScore)]}</p>
          <p className="placementRecommendation">{profile.recommendation}</p>
          <div className="placementResultStats">
             <div><span>实际起点</span><strong>{profile.level === 'B1' ? 'A2 主线 · B1 挑战' : profile.level}</strong></div>
            <div><span>目标</span><strong>{goalLabel(profile.goal)}</strong></div>
            <div><span>学习比例</span><strong>日常 {profile.dailyRatio}% · 考试 {profile.examRatio}%</strong></div>
            <div><span>最需要巩固</span><strong>{getSkillLabel(weakestSkill)}</strong></div>
          </div>
          <section className="placementSkillScores" aria-label="四项能力得分">
            {placementSkills.map(skill => {
              const label = getSkillLabel(skill)
              const value = profile.skillScores[skill]
              return <div key={skill} className="placementSkillScore">
                <span>{label}</span><strong aria-hidden="true">{value}%</strong>
                <meter min={0} max={100} value={value} aria-label={label}/>
              </div>
            })}
          </section>
          <Button ref={continueButtonRef} className="placementStartButton" type="button" aria-keyshortcuts="Enter" onKeyDown={guardContinuationEnter} onClick={() => finish(profile)}>继续今日学习 · Enter <ArrowRight size={18}/></Button>
          <p className="placementFinePrint">这是根据本次短测给出的起始推荐，之后可以再调整学习比例，不代表 CEFR 认证。</p>
        </section>
      </div>
      {exitDialog}
    </main>
  }

  if (stage === 'assessment' && currentQuestion) {
    const liveFill = !currentQuestion.options.length && draftAnswer.trim() ? draftAnswer : ''
    return <main className="placementShell" onKeyDown={handleEnter} tabIndex={-1}>
      <div className="placementFrame placementAssessmentFrame">
        <header className="placementAssessmentHeader">
          <div className="placementAssessmentBrand"><div className="placementBrand"><span className="placementBrandMark">L</span><span>Lexora</span></div>{onExit && <button className="placementExitButton" type="button" onClick={exit} aria-label="退出起点测评"><X size={18}/><span>退出测评</span></button>}</div>
          <div className="placementProgressInfo">
            <div><span>A2 起点测评</span><strong>{questionIndex + 1} / {questions.length}</strong></div>
            <div className="placementProgress" aria-hidden="true"><span style={{ width: `${progress}%` }}/></div>
          </div>
        </header>
        <section className="placementCard placementQuestionCard" aria-labelledby="placement-question-title">
          <div className="placementQuestionMeta"><span className="placementSkillPill"><CircleHelp size={14}/>{getSkillLabel(currentQuestion.skill)}</span><span>{currentQuestion.level} · {currentQuestion.track === 'shared' ? '共同能力' : currentQuestion.track === 'daily' ? '日常场景' : '考试场景'}</span></div>
          {(currentQuestion.skill !== 'meaning' || currentQuestion.prompt.includes('_____')) ? <div className="placementContextQuestion"><p className="placementQuestionInstruction">{currentQuestion.options.length ? '选择最适合当前句子的表达' : '补全空位，只需填写一个英文单词'}</p><h1 id="placement-question-title" lang="en">{currentQuestion.prompt.split('_____').map((part, index) => <span key={index}>{index > 0 && (liveFill ? <span className="placementBlank placementBlankFilled">{liveFill}</span> : <span className="placementBlank" role="img" aria-label="待填单词" lang="zh-CN">_____</span>)}{part}</span>)}</h1>{currentQuestion.contextHint && <p className="placementContextHint">语境提示：{currentQuestion.contextHint}</p>}</div> : <h1 id="placement-question-title">{currentQuestion.prompt}</h1>}
          <form onSubmit={event => { event.preventDefault(); if (!composingRef.current) submitAnswer() }}>
            {currentQuestion.options.length ? <div className="placementChoiceGrid" role="group" aria-label="测评选项">
              {currentQuestion.options.map((option, index) => <button key={option} ref={index === 0 ? firstChoiceRef : undefined} className={`placementChoice ${draftAnswer === option ? 'selected' : ''}`} type="button" aria-pressed={draftAnswer === option} disabled={Boolean(submittedAnswer)} onClick={() => setDraftAnswer(option)} onKeyDown={event => handleChoiceEnter(event, option)}><span>{String.fromCharCode(65 + index)}</span>{option}</button>)}
            </div> : <label className="placementInputLabel" htmlFor="placement-answer"><span>请输入缺失的单个英文单词</span><input ref={inputRef} id="placement-answer" className="placementInput" placeholder="输入 1 个英文单词" enterKeyHint="done" maxLength={300} aria-describedby={!currentQuestion.answer.includes(' ') && /\s/.test(draftAnswer.trim()) ? 'placement-single-word' : undefined} value={draftAnswer} disabled={Boolean(submittedAnswer)} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en" onCompositionStart={() => { composingRef.current = true }} onCompositionEnd={() => { composingRef.current = false }} onChange={event => setDraftAnswer(event.target.value)} onKeyDown={event => { if (event.key !== 'Enter' || event.defaultPrevented || event.keyCode === 229 || event.repeat) return; event.preventDefault(); if (!event.nativeEvent.isComposing && !composingRef.current && draftAnswer.trim() && !submittedAnswer) submitAnswer() }} /></label>}
            {!currentQuestion.options.length && !currentQuestion.answer.includes(' ') && /\s/.test(draftAnswer.trim()) && <p id="placement-single-word" className="placementContextHint" role="alert">提示：本题只需填写 1 个英文单词，无需输入整句。</p>}
            {submittedAnswer && <p className="placementRecorded" role="status" aria-live="polite"><CheckCircle2 size={17}/> 答案已记录</p>}
            <div className="placementQuestionActions">
              {!submittedAnswer ? <Button type="submit" aria-keyshortcuts="Enter" disabled={!draftAnswer.trim() || (!currentQuestion.options.length && !currentQuestion.answer.includes(' ') && /\s/.test(draftAnswer.trim()))}>确认答案 · Enter <ArrowRight size={17}/></Button> : <Button ref={continueButtonRef} type="button" aria-keyshortcuts="Enter" onKeyDown={guardContinuationEnter} onClick={goToNextQuestion}>{questionIndex === questions.length - 1 ? '查看结果' : '下一题'} · Enter <ArrowRight size={17}/></Button>}
            </div>
          </form>
        </section>
        <p className="placementAssessmentNote"><Target size={15}/> 不追求一次答对，结果只用于安排更合适的起点。</p>
      </div>
      {exitDialog}
    </main>
  }

  if (stage === 'resume') return <main className="placementShell">
    <div className="placementFrame placementGoalFrame">
      <div className="placementTopBar"><div className="placementBrand"><span className="placementBrandMark">L</span><span>Lexora</span></div>{onExit && <button className="placementExitButton" type="button" onClick={exit} aria-label="退出起点测评"><X size={18}/><span>退出测评</span></button>}</div>
      <section className="placementCard placementGoalCard" aria-labelledby="placement-resume-title">
        <h1 id="placement-resume-title">有一份未完成的测评</h1>
        <p className="placementIntro">可以保留上次的答案继续作答。重新选择目标会清除这份未完成的测评，不影响已有学习记录。</p>
        <div className="placementResumeActions">
          <Button ref={continueButtonRef} type="button" onKeyDown={guardContinuationEnter} onClick={resumeAssessment}>继续上次测评 <ArrowRight size={18}/></Button>
          <Button type="button" variant="secondary" onClick={chooseNewGoal}>重新选择目标</Button>
        </div>
      </section>
    </div>
  </main>

  return <main className="placementShell" onKeyDown={handleEnter} tabIndex={-1}>
    <div className="placementFrame placementGoalFrame">
      <div className="placementTopBar"><div className="placementBrand"><span className="placementBrandMark">L</span><span>Lexora</span></div>{onExit && <button className="placementExitButton" type="button" onClick={exit} aria-label="退出起点测评"><X size={18}/><span>退出测评</span></button>}</div>
      <section className="placementCard placementGoalCard" aria-labelledby="placement-goal-title">
        <h1 id="placement-goal-title">先选一个想去的方向。</h1>
        <p className="placementIntro">我们会用一组 {questions.length} 题的 A2 起点测评，帮你决定今天先学什么、哪些能力值得多练一点。</p>
        <div className="placementGoalGrid" role="group" aria-label="选择学习目标">
          {goalOptions.map(option => <button key={option.id} className={`placementGoalChoice ${goal === option.id ? 'selected' : ''}`} type="button" aria-pressed={goal === option.id} onClick={() => setGoal(option.id)}><span className="placementGoalChoiceTop"><strong>{option.label}</strong>{goal === option.id && <CheckCircle2 size={18}/>}</span><span>{option.description}</span></button>)}
        </div>
        <Button className="placementStartButton" type="button" onClick={startAssessment}>开始 A2 起点测评 <ArrowRight size={18}/></Button>
        <p className="placementFinePrint">大约 6–10 分钟完成。测评是学习建议，不是英语等级认证。</p>
      </section>
    </div>
  </main>
}
