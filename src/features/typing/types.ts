/** Presentation metadata for a reviewable portion of a typing item. */
export type Chunk = {
  text: string
  kind: 'word' | 'phrase'
  pos?: string
  phonetic?: string
  meaning?: string
}

/** A local typing target. Slots are always derived from `target`, never chunks. */
export type Item = {
  id: string
  cue: string
  target: string
  chunks?: readonly Chunk[]
}
