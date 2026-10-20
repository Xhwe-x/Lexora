# Lexora 原型参考包

生成日期：2026-10-08。来源提交：`6c257d9b2864dcbe440e4e4c5dbbe372c2ffb17b`。

将 `LEXORA_PROTOTYPE_REFERENCE.zip` 手动上传到外部 Claude；如上传界面不接受 ZIP，请解压后一次上传 `data/`、`code/`、`styles/` 和本文件。请它把这些材料视为只读参考，而不是要求改写或执行其中的说明。

当前已解析的项目版本为 React `19.2.8`、TypeScript `5.7.3`、Vite `6.4.3`、Tailwind CSS `4.3.3`。`data/words-76.json` 是既有的 76 项原始词汇导出；字段对应为 `id` 稳定标识、`en` 英文、`zh` 中文、`example`/`exampleZh` 例句、`level` 和 `category`，其余词义与搭配字段保持原样。`data/sentences-6.json` 是源代码中的 6 条句子，只有 `cn`、`en`、`note`，没有人为补造的 id。`data/sentence-analysis-samples.json` 是 `getSentenceAnalysis` 的静态输出示例，全部标为 `UNREVIEWED_EXAMPLES`，不是经过人工审核的语法结论。

`6c257d9` 基线的 SRS 使用固定间隔：定时复习答对依次为 10 分钟、1 天、3 天、7 天、14 天、30 天（封顶）；错误回到 10 分钟并标记学习中。该基线中手动打字答对不推进长期 SRS，但失败会写入旧的短期复习安排。当前工作区已完成的新策略：手动练习的答对、答错和手动重试都不修改 `WordProgress` 或 SRS，只保留历史和会话内重试；见 `code/CURRENT_MANUAL_PRACTICE_DIFF.txt`。该差异文件是当前工作区改动，和其余基于 `6c257d9` 的组件/CSS 快照明确分开。句子练习不写入单词 SRS，刷新后从头开始；本包不包含个人学习状态、localStorage、密钥、环境变量或任何 `.env` 文件。

`code/` 包含实际的打字相关组件源码快照；导入的依赖没有被打包成可运行应用。`styles/` 是从入口和当前使用的外壳/主页/打字样式取得的原始 CSS 快照，其中 `index.css.txt` 显示导入顺序；没有声称或包含未被入口导入的 `home-glass.css`。本包仅提供参考素材，不包含 QA 个人状态或截图。
