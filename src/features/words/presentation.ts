import type { WordProgress } from './types'

export function getWordStatusLabel(progress?: WordProgress) {
  if (progress?.status === 'known') return '较稳定'
  if (progress?.status === 'learning') return '学习中'
  return '未学习'
}
