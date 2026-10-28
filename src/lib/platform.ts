import { isTauri } from '@tauri-apps/api/core'

export function isDesktop() {
  return isTauri()
}
