import type { AiPort } from './AiPort'
import LocalAnalyzer from './LocalAnalyzer'

let local: AiPort | undefined

/** The sole analyzer registration point; remote adapters must be explicitly registered here. */
export function getAi(): AiPort {
  local ??= new LocalAnalyzer()
  return local
}
