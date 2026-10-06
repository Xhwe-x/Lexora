# Lexora File Manifest — v1.0.0

此清单描述当前公开代码库的主要职责，而非逐文件 API 参考。

## 应用与界面

- `src/App.tsx` — 应用状态、页面路由、localStorage 持久化、Daily/Review 会话与可恢复活动会话。
- `src/pages/Home.tsx` — 打字优先首页、单词/句子入口与练习分组预览。
- `src/pages/LearnSession.tsx` — 单词学习与复习会话。
- `src/pages/TypingSentences.tsx` — 固定目标句打字练习。
- `src/pages/Vocabulary.tsx`、`src/pages/My.tsx` — 单词浏览、学习统计与设置入口。
- `src/components/` — 阅读、复习、导航、测评、反馈、音频与通用界面组件。
- `src/styles/` — 应用主题、页面与响应式样式；`tailwind.css` 只引入 Tailwind 主题与工具层，不启用 Preflight。

## 学习与数据

- `src/data/words.ts` — 内置词汇目录与词条内容。
- `src/features/typing/` — 单词打字分组的纯领域函数。
- `src/features/words/` — 词汇类型、筛选、展示与 SRS 调度。
- `src/features/reader/` — 阅读内容、导入、音频、阅读状态与文章复习包。
- `src/features/sentences/` — 固定句子课程数据。
- `src/features/sync/` — 可选同步状态的客户端与校验。
- `src/learning/` — 每日计划、会话队列、测评、历史、复习与活动会话领域逻辑。
- `src/lib/` — 存储、文本、语音和通用工具。
- `src/components/typing/` — 单词与句子练习共用的输入界面。

## 服务与可复用模块

- `server/` — 可选本地 Node 服务：受限文本/字幕导入与手动同步；使用说明见 `server/README.md`。
- `modules/` — 可独立测试的基础核心、阅读器与句子训练模块。

## 测试与质量

- `src/**/*.test.ts?(x)` — Vitest 组件、页面与特性测试。
- `tests/learning/*.node.ts` — 无 Vite 依赖的学习领域测试。
- `tests/server/*.mjs` — 服务端测试。
- `modules/*/tests/*.test.mjs` — 模块测试。
- `package.json` — 唯一声明的开发、构建、测试和验证命令。

## 文档与许可

- `README.md` — 使用入口、行为边界、开发命令与公开说明。
- `CHANGELOG.md` — 当前发布记录。
- `docs/TYPING_PRIMARY_IMPLEMENTATION.md` — 打字优先改动的实现、验证与限制。
- `docs/` — 架构、设计与历史实施记录。
- `LICENSE`、`LICENSES/`、`SOURCES.md`、`docs/LICENSE-NOTES.md` — 许可与来源边界。
