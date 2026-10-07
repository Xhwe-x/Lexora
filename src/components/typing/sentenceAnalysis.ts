export type SentenceAnalysisPart = Readonly<{ text: string; role: string; meaning: string }>

const analyses = new Map<string, readonly SentenceAnalysisPart[]>([
  ['I study English every day.', [{ text: 'I', role: '主语', meaning: '我' }, { text: 'study', role: '谓语', meaning: '学习' }, { text: 'English', role: '宾语', meaning: '英语' }, { text: 'every day', role: '状语', meaning: '每天' }]],
  ['She likes reading at night.', [{ text: 'She', role: '主语', meaning: '她' }, { text: 'likes', role: '谓语', meaning: '喜欢' }, { text: 'reading', role: '宾语/动名词', meaning: '阅读' }, { text: 'at night', role: '状语', meaning: '在晚上' }]],
  ['Can you say that again?', [{ text: 'Can', role: '助动词', meaning: '能/可以' }, { text: 'you', role: '主语', meaning: '你' }, { text: 'say', role: '谓语', meaning: '说' }, { text: 'that', role: '宾语', meaning: '那句话' }, { text: 'again', role: '状语', meaning: '再一次' }]],
  ['I do not know what this word means.', [{ text: 'I', role: '主语', meaning: '我' }, { text: 'do not know', role: '否定谓语', meaning: '不知道' }, { text: 'what this word means', role: '宾语从句', meaning: '这个词是什么意思' }]],
  ['If you practice every day, you will improve.', [{ text: 'If you practice every day', role: '条件从句', meaning: '如果你每天练习' }, { text: 'you will improve', role: '主句', meaning: '你会进步' }]],
  ['Do not be afraid of making mistakes.', [{ text: 'Do not be afraid of', role: '祈使结构', meaning: '别害怕' }, { text: 'making mistakes', role: '动名词短语', meaning: '犯错误' }]]
])

export function getSentenceAnalysis(sentence: string): readonly SentenceAnalysisPart[] | undefined { return analyses.get(sentence) }
