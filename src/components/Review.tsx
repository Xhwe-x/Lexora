import { ArrowRight, BookOpen, Brain, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react'
import type { Word, WordProgress } from '../features/words/types'
import type { ReaderWordInteraction } from '../features/reader/state'
import { buildReviewInsights } from '../learning/reviewInsights'
import { isEffectiveReview, type ReviewEvent } from '../learning/reviewHistory'
import type { SessionReviewReason } from '../learning/types'
import type { ActiveSessionSnapshot } from '../learning/activeSession'
import { buildSkillInsights } from '../learning/skillInsights'
import { SkillInsights } from './common/SkillInsights'
import { makeContextExercise } from '../learning/contextExercises'
import type { ReviewContextByWordId } from '../learning/sessionQueue'
import { Button } from './ui/button'
import { todayKey } from '../lib/calendar'

export type ReviewReason = SessionReviewReason

function dateLabel(date: string) {
  const today = new Date(); const key = todayKey(today)
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1)
  const yesterdayKey = todayKey(yesterday)
  if (date === key) return '今天'
  if (date === yesterdayKey) return '昨天'
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' }).format(new Date(`${date}T12:00:00`))
}

export function Review({ allWords, progress, history, dueWords, readerInteractions, onStart, activeSession, onResume, onDiscard, onGoReader, onGoWords }: {
  allWords: Word[]
  progress: Record<string, WordProgress>
  history: ReviewEvent[]
  dueWords: Word[]
  readerInteractions: ReaderWordInteraction[]
  onStart: (wordIds?: string[], reason?: ReviewReason, contextByWordId?: ReviewContextByWordId) => void
  activeSession?: ActiveSessionSnapshot | null
  onResume?: () => void
  onDiscard?: () => void
  onGoReader: () => void
  onGoWords: () => void
}) {
  const insights = buildReviewInsights(allWords, progress, history)
  const recentErrorWords = insights.weak
  const readerWordIds = [...new Set(readerInteractions.filter(item => item.savedToVocabulary && item.wordId && allWords.some(word => word.id === item.wordId)).map(item => item.wordId!))]
  const readerContextByWordId = readerInteractions.reduce<ReviewContextByWordId>((contexts, interaction) => {
    if (!interaction.savedToVocabulary || !interaction.wordId || contexts[interaction.wordId]) return contexts
    const word = allWords.find(candidate => candidate.id === interaction.wordId)
    if (!word) return contexts
    const context = makeContextExercise(interaction.contextSentence, word.en, 'context-choice')
    if (context) contexts[word.id] = context
    return contexts
  }, {})
  const maxBucket = Math.max(1, insights.weak.length, insights.learning.length, insights.stable.length)
  const suggestedWords = dueWords.length ? dueWords : recentErrorWords
  const suggestedReason: ReviewReason = dueWords.length ? 'scheduled' : 'mistake'
  const activeReview = activeSession?.mode === 'review' && activeSession.reviewReason !== 'manual' ? activeSession : undefined
  const estimate = Math.max(2, Math.ceil(suggestedWords.length * .45))
  const activity = history.filter(isEffectiveReview).reduce<Record<string, number>>((acc, event) => { const date = new Date(event.at); const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; acc[key] = (acc[key] ?? 0) + 1; return acc }, {})
  const recentActivity = Object.entries(activity).sort(([a], [b]) => b.localeCompare(a)).slice(0, 4)
  const skillInsights = buildSkillInsights(history)

  return <div className="reviewCenter pageEnter">
    <div className="pageHeading compactHeading reviewHeading"><div><span className="reviewEyebrow">复习 · 回顾与巩固</span><h1>让所学的知识，留在记忆里</h1><p>Lexora 会优先处理到期内容和最近真正出错的词，让每一次复习都有清楚的理由。</p></div></div>

    {activeSession?.mode === 'daily' && <div role="status" className="reviewSection">今日学习进行中（{activeSession.completedCore}/{activeSession.coreTotal}）。可以继续浏览，开始另一项复习前会先询问你。</div>}
    {activeReview ? <section className="reviewHero">
      <div className="reviewHeroIcon"><Brain size={25}/></div>
      <div className="reviewHeroCopy"><h2>上次复习还没有结束</h2><p>已完成 {activeReview.completedCore} / {activeReview.coreTotal} 个核心步骤</p></div>
      <div className="reviewHeroActions" role="group" aria-label="复习操作">
        {onDiscard && <Button type="button" variant="ghost" onClick={onDiscard}>放弃上次进度</Button>}
        <Button className="reviewPrimary reviewAction" onClick={onResume ?? (() => undefined)}>继续复习 <ArrowRight size={18}/></Button>
      </div>
    </section> : suggestedWords.length > 0 ? <section className="reviewHero">
      <div className="reviewHeroIcon"><Brain size={25}/></div>
      <div className="reviewHeroCopy"><h2>{suggestedWords.length} 个词现在值得复习</h2><p>约 {estimate} 分钟 · {suggestedWords.length} 个{dueWords.length ? '到期' : '最近易错'}</p></div>
      <div className="reviewHeroActions" role="group" aria-label="复习操作">
        <Button className="reviewPrimary reviewAction" onClick={() => onStart(suggestedWords.map(word => word.id), suggestedReason)}>开始复习 <ArrowRight size={18}/></Button>
      </div>
    </section> : <section className="reviewEmpty">
      <div className="emptyIcon"><CheckCircle2 size={23}/></div><h2>今天没有到期复习</h2><p>说明你的复习队列现在很干净。不需要为了完成数字继续刷旧词。</p>
      <div className="reviewEmptyActions" role="group" aria-label="其他学习方式">
        <Button className="reviewEmptyAction" onClick={onGoReader}><BookOpen size={17}/> 去阅读一会儿</Button>
        <Button variant="ghost" onClick={onGoWords}>看看最近学过的词 <ArrowRight size={15}/></Button>
      </div>
    </section>}

    <section className="reviewSection"><div className="sectionHeading"><div><h2>记忆状态</h2></div><span>只展示可解释的分组，不给出伪精确百分比。</span></div>
      <div className="memoryRows">
        <MemoryRow label="需加强" count={insights.weak.length} width={insights.weak.length / maxBucket * 100} tone="weak"/>
        <MemoryRow label="学习中" count={insights.learning.length} width={insights.learning.length / maxBucket * 100} tone="learning"/>
        <MemoryRow label="较稳定" count={insights.stable.length} width={insights.stable.length / maxBucket * 100} tone="stable"/>
      </div>
    </section>

    <section className="reviewSection"><div className="sectionHeading"><div><h2>近期练习信号</h2></div><span>样本不足时不会作出能力判断。</span></div><SkillInsights insights={skillInsights}/></section>

    {(recentErrorWords.length > 0 || readerWordIds.length > 0) && <section className="reviewSection"><div className="sectionHeading"><div><h2>专项复习</h2></div><span>只出现真正有数据的入口。</span></div><div className="reviewFocusGrid">
      {recentErrorWords.length > 0 && <button className="focusCard focusCardMistakes" onClick={() => onStart(recentErrorWords.map(word => word.id), 'mistake')}><span className="focusIcon"><RotateCcw size={19}/></span><div><strong>最近错词</strong><small>{recentErrorWords.length} 个 · 重新主动回忆</small></div><ArrowRight size={17}/></button>}
      {readerWordIds.length > 0 && <button className="focusCard focusCardReader" onClick={() => onStart(readerWordIds, 'reader', readerContextByWordId)}><span className="focusIcon warm"><BookOpen size={19}/></span><div><strong>阅读生词</strong><small>{readerWordIds.length} 个待巩固</small></div><ArrowRight size={17}/></button>}
    </div></section>}

    {recentActivity.length > 0 && <section className="reviewSection"><div className="sectionHeading"><div><h2>最近复习</h2></div></div><div className="recentReviewList">{recentActivity.map(([date, count]) => <div className="recentReviewRow" key={date}><span>{dateLabel(date)}</span><strong>{count} 次</strong><Sparkles size={16}/></div>)}</div></section>}
  </div>
}

function MemoryRow({ label, count, width, tone }: { label: string; count: number; width: number; tone: string }) {
  return <div className="memoryRow"><div><strong>{label}</strong><span>{count} 个</span></div><div className="memoryTrack"><span className={tone} style={{ width: `${count === 0 ? 0 : Math.max(8, width)}%` }}/></div></div>
}
