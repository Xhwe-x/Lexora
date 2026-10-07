import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, CircleHelp, Target, X } from 'lucide-react'
import { Button } from './ui/button'
import {
  getPlacementBand,
  getPlacementQuestions,
  getSkillLabel,
  getWeakestSkill,
  scorePlacement,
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

export function PlacementOnboarding({ questions = getPlacementQuestions(), onComplete, onExit }: {
  questions?: PlacementQuestion[]
  onComplete: (profile: PlacementProfile) => void
  onExit?: () => void
}) {
  const [stage, setStage] = useState<'goal' | 'assessment' | 'result'>('goal')
  const [goal, setGoal] = useState<PlacementGoal>('both')
  const [questionIndex, setQuestionIndex] = useState(0)
  const [draftAnswer, setDraftAnswer] = useState('')
  const [answers, setAnswers] = useState<Record<string, PlacementAnswer>>({})
  const [profile, setProfile] = useState<PlacementProfile | null>(null)
  const questionStartedAt = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const firstChoiceRef = useRef<HTMLButtonElement>(null)
  const continueButtonRef = useRef<HTMLButtonElement>(null)
  const composingRef = useRef(false)

  const currentQuestion = questions[questionIndex]
  const submittedAnswer = currentQuestion ? answers[currentQuestion.id] : undefined
  const progress = questions.length ? ((questionIndex + 1) / questions.length) * 100 : 0

  useEffect(() => {
    if (stage === 'result') {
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

  const startAssessment = () => {
    setAnswers({})
    setQuestionIndex(0)
    setDraftAnswer('')
    questionStartedAt.current = Date.now()
    setStage('assessment')
  }

  const submitAnswer = () => {
    if (!currentQuestion || submittedAnswer || !draftAnswer.trim()) return
    const answer: PlacementAnswer = {
      questionId: currentQuestion.id,
      answer: draftAnswer.trim(),
      correct: isCorrectAnswer(currentQuestion, draftAnswer),
      elapsedMs: Math.max(0, Date.now() - questionStartedAt.current)
    }
    setAnswers(previous => ({ ...previous, [currentQuestion.id]: answer }))
  }

  const goToPreviousQuestion = () => {
    if (submittedAnswer || questionIndex === 0) return
    const previousIndex = questionIndex - 1
    const previousQuestion = questions[previousIndex]
    setQuestionIndex(previousIndex)
    setDraftAnswer(answers[previousQuestion.id]?.answer ?? '')
    questionStartedAt.current = Date.now()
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

  if (stage === 'result' && profile) {
    const weakestSkill = getWeakestSkill(profile.skillScores)
    return <main className="placementShell">
      <div className="placementFrame placementResultFrame">
        <div className="placementTopBar"><div className="placementBrand"><span className="placementBrandMark">L</span><span>Lexora</span></div>{onExit && <button className="placementExitButton" type="button" onClick={onExit} aria-label="退出起点测评"><X size={18}/><span>退出测评</span></button>}</div>
        <section className="placementCard placementResultCard" aria-labelledby="placement-result-title">
          <div className="placementResultIcon"><CheckCircle2 size={25}/></div>
          <h1 id="placement-result-title">{profile.level === 'B1' ? '以 A2 主线开始' : `从 ${profile.level} 开始`}</h1>
          <p className="placementBand">{getPlacementBand(profile.overallScore)}</p>
          <p className="placementRecommendation">{profile.recommendation}</p>
          <div className="placementResultStats">
             <div><span>实际起点</span><strong>{profile.level === 'B1' ? 'A2 主线 · B1 挑战' : profile.level}</strong></div>
            <div><span>目标</span><strong>{goalLabel(profile.goal)}</strong></div>
            <div><span>学习比例</span><strong>日常 {profile.dailyRatio}% · 考试 {profile.examRatio}%</strong></div>
            <div><span>最需要巩固</span><strong>{getSkillLabel(weakestSkill)}</strong></div>
          </div>
          <Button ref={continueButtonRef} className="placementStartButton" type="button" aria-keyshortcuts="Enter" onClick={() => onComplete(profile)}>继续今日学习 · Enter <ArrowRight size={18}/></Button>
          <p className="placementFinePrint">这是根据本次短测给出的起始推荐，之后可以再调整学习比例，不代表 CEFR 认证。</p>
        </section>
      </div>
    </main>
  }

  if (stage === 'assessment' && currentQuestion) {
    return <main className="placementShell">
      <div className="placementFrame placementAssessmentFrame">
        <header className="placementAssessmentHeader">
          <div className="placementAssessmentBrand"><div className="placementBrand"><span className="placementBrandMark">L</span><span>Lexora</span></div>{onExit && <button className="placementExitButton" type="button" onClick={onExit} aria-label="退出起点测评"><X size={18}/><span>退出测评</span></button>}</div>
          <div className="placementProgressInfo">
            <div><span>A2 起点测评</span><strong>{questionIndex + 1} / {questions.length}</strong></div>
            <div className="placementProgress" aria-hidden="true"><span style={{ width: `${progress}%` }}/></div>
          </div>
        </header>
        <section className="placementCard placementQuestionCard" aria-labelledby="placement-question-title">
          <div className="placementQuestionMeta"><span className="placementSkillPill"><CircleHelp size={14}/>{getSkillLabel(currentQuestion.skill)}</span><span>{currentQuestion.level} · {currentQuestion.track === 'shared' ? '共同能力' : currentQuestion.track === 'daily' ? '日常场景' : '考试场景'}</span></div>
          {currentQuestion.skill === 'context' ? <div className="placementContextQuestion"><p className="placementQuestionInstruction">选择最适合当前句子的表达</p><h1 id="placement-question-title">{currentQuestion.prompt}</h1>{currentQuestion.contextHint && <p className="placementContextHint">语境提示：{currentQuestion.contextHint}</p>}</div> : <h1 id="placement-question-title">{currentQuestion.prompt}</h1>}
          <form onSubmit={event => { event.preventDefault(); if (!composingRef.current) submitAnswer() }}>
            {currentQuestion.options.length ? <div className="placementChoiceGrid" role="group" aria-label="测评选项">
              {currentQuestion.options.map((option, index) => <button key={option} ref={index === 0 ? firstChoiceRef : undefined} className={`placementChoice ${draftAnswer === option ? 'selected' : ''}`} type="button" aria-pressed={draftAnswer === option} disabled={Boolean(submittedAnswer)} onClick={() => setDraftAnswer(option)} onKeyDown={event => { if (event.key === 'Enter' && draftAnswer === option && !submittedAnswer) { event.preventDefault(); submitAnswer() } }}><span>{String.fromCharCode(65 + index)}</span>{option}</button>)}
            </div> : <label className="placementInputLabel" htmlFor="placement-answer"><span>请输入英文答案</span><input ref={inputRef} id="placement-answer" className="placementInput" value={draftAnswer} disabled={Boolean(submittedAnswer)} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} lang="en" onCompositionStart={() => { composingRef.current = true }} onCompositionEnd={() => { composingRef.current = false }} onChange={event => setDraftAnswer(event.target.value)} onKeyDown={event => { if (event.key !== 'Enter') return; event.preventDefault(); if (!event.nativeEvent.isComposing && !composingRef.current && draftAnswer.trim() && !submittedAnswer) submitAnswer() }} /></label>}
            {submittedAnswer && <p className="placementRecorded" role="status" aria-live="polite"><CheckCircle2 size={17}/> 答案已记录</p>}
            <div className="placementQuestionActions">
              {!submittedAnswer && <button className="ghostButton" type="button" disabled={questionIndex === 0} onClick={goToPreviousQuestion}>上一题</button>}
              {!submittedAnswer ? <Button type="submit" aria-keyshortcuts="Enter" disabled={!draftAnswer.trim()}>确认答案 · Enter <ArrowRight size={17}/></Button> : <Button ref={continueButtonRef} type="button" aria-keyshortcuts="Enter" onClick={goToNextQuestion}>{questionIndex === questions.length - 1 ? '查看结果' : '下一题'} · Enter <ArrowRight size={17}/></Button>}
            </div>
          </form>
        </section>
        <p className="placementAssessmentNote"><Target size={15}/> 不追求一次答对，结果只用于安排更合适的起点。</p>
      </div>
    </main>
  }

  return <main className="placementShell">
    <div className="placementFrame placementGoalFrame">
      <div className="placementTopBar"><div className="placementBrand"><span className="placementBrandMark">L</span><span>Lexora</span></div>{onExit && <button className="placementExitButton" type="button" onClick={onExit} aria-label="退出起点测评"><X size={18}/><span>退出测评</span></button>}</div>
      <section className="placementCard placementGoalCard" aria-labelledby="placement-goal-title">
        <h1 id="placement-goal-title">先选一个想去的方向。</h1>
        <p className="placementIntro">我们会用一组 24 题的 A2 起点测评，帮你决定今天先学什么、哪些能力值得多练一点。</p>
        <div className="placementGoalGrid" role="group" aria-label="选择学习目标">
          {goalOptions.map(option => <button key={option.id} className={`placementGoalChoice ${goal === option.id ? 'selected' : ''}`} type="button" aria-pressed={goal === option.id} onClick={() => setGoal(option.id)}><span className="placementGoalChoiceTop"><strong>{option.label}</strong>{goal === option.id && <CheckCircle2 size={18}/>}</span><span>{option.description}</span></button>)}
        </div>
        <Button className="placementStartButton" type="button" onClick={startAssessment}>开始 A2 起点测评 <ArrowRight size={18}/></Button>
        <p className="placementFinePrint">大约 6–10 分钟完成。测评是学习建议，不是英语等级认证。</p>
      </section>
    </div>
  </main>
}
