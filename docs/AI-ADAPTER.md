# AI adapter boundary

`src/ai/index.ts` 的 `getAi()` 是唯一的分析器注册点；可选 `description` 用于说明来源。
默认 `LocalAnalyzer` 只按空白拆分，不联网，也不编造词性、音标或释义。

适配器实现 `AiPort.analyze(items, signal)` 并返回：
`AnalyzeDraft { text, cue?, chunks: Chunk[] }`。调用方必须传入并遵守 `AbortSignal`。
`Chunk` 的规范字段是 `text`、`kind`、可选 `meaning`、`pos`、`phonetic`。
其中 `kind` 只能是 `word` 或 `phrase`；新增适配器也只能经 `getAi()` 注册并返回此结构。

输入、导入数据和模型输出都不可信；先用 `validateAnalyzeDrafts()` 严格校验，
再预览，且仅在用户手动确认导入后才能保存。未知字段一律拒绝。
`text` 非空且最多 200 字符，`cue` 最多 300；每个 chunk 的 text 最多 200，
meaning/pos/phonetic 等其他字符串字段最多 100；chunks 为 1–50 项。
批次最多处理 500 条；超出或无效项计入 discarded，不静默截断或保存。

联网请求将由 Rust 命令代发（见 ROADMAP-AI.md），不要在前端直接 fetch
