import type { SkillInsight } from '../../learning/skillInsights'

const labels = { meaning: '词义', context: '语境', recall: '主动回忆', spelling: '拼写' }
const states = { insufficient: '样本不足', 'needs-work': '需要练习', developing: '正在发展', stable: '较稳定' }

export function SkillInsights({ insights }: { insights: SkillInsight[] }) {
  return <div className="skillInsights" aria-label="近期练习信号">{insights.map(insight => <div className="skillInsight" key={insight.skill}><span>{labels[insight.skill]}</span><strong>{states[insight.state]}</strong>{insight.state === 'insufficient' && insight.initialHint ? <small>来自起点测评的参考</small> : <small>{insight.evidenceCount} 次可观察练习</small>}</div>)}</div>
}
