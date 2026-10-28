# 格子输入与「录入 → 测试 → 品读」验收记录

日期：2026-10-13。范围：本次两项指令涉及的输入组件、学习列表与入口接入。

代码实现和自动化验证已通过；真实设备验收未确认。本记录不替换此前第一阶段、第二阶段及 UI 交接记录，也不把旧截图作为本次修改的证据。

## 已实现的行为

- 拼写作答统一使用隐藏的真实 input 与展示格子。输入超长、失焦、选择、粘贴、提交均不切换通栏输入。
- 格子左对齐、自动换行；字母居中，当前格显示蓝色下划线与光标，聚焦时卡片外圈描边。长度辅助开启显示目标长度的空格子，关闭时按实际输入增长。
- 真实 input 保留原始输入、原生选择和 UTF-16 光标位置；提交以最终内容去首尾空格后交给原有判分路径。
- 保留退格、方向键、Enter、Ctrl+;、输入法组合期间的防误提交及音效。恢复了旧手动练习空答案提示、placeholder 和错误说明的无障碍关联。
- 短语和句子按词分组，标点可省略；即时判色遵循该规则，普通单词的判分与辅助规则保持原样。
- 必须先进入录入阶段，再确认开始测试。单词、短语、句子共享添加、编辑、删除与去重界面，英文和中文必填，语境及关联单词可选。
- 支持 TAB、竖线及 CSV 批量导入；CSV 支持引号内逗号及双引号转义，逐行报告格式错误。界面标明格式与容量限制。
- 开始测试冻结条目内容和顺序；以后修改或删除整个录入列表，仍可继续原题单。测试与品读只使用被冻结、已经录入的内容。
- 结果保留「你的答案 / 参考表达」差异展示，并按明确的 sourceWordId 关联展示短语与例句拼写区块。没有关联内容时明确显示未录入。
- 所有题目完成后才出现「进入品读」。句子成分分析继续遵守现有审核门槛；本次没有新增虚构语法、音标或 reviewed 元数据。
- 原有 activeSession、每日学习、SRS、阅读计时、测评计时与发音路径保留。

## 验收清单

| 项目 | 当前结论与证据范围 |
| --- | --- |
| 任意长度及超出答案长度仍显示格子 | 自动化组件检查通过；真实视口中的换行与横向溢出未实测 |
| 当前格蓝色下划线、光标与参考尺寸 | 代码与 CSS 审查通过；截图像素对照未验收 |
| 中文输入法、粘贴、退格、Enter、Ctrl+; | 合成事件与键盘回归通过；物理输入法候选框位置未验收 |
| 未录入内容无法开始测试 | 空列表、必填校验、按钮禁用测试通过 |
| 三种内容录入、编辑、删除、分别拼写 | 类型模型、录入组件、批量导入及三类型测试流程通过 |
| 录入 → 测试 → 品读 | 冻结题单、全删除后继续、完成后结果及品读测试通过 |
| 原有计时、进度、发音、快捷键 | 相关回归通过；实际声音、硬件键盘与设备计时体验未实测 |

jsdom 的零宽度布局不作为真实溢出或设备比例通过的证据。

## 本次生产文件及改动摘要

以下清单只列本次指令涉及的文件；工作树中其他历史修改均予以保留。

| 文件 | 改动摘要 |
| --- | --- |
| [src/components/typing/WordTypingInput.tsx](../src/components/typing/WordTypingInput.tsx) | 唯一格子输入、分词和溢出、光标与选择、IME 防误提交、最终原生值、辅助提示与错误说明；短语标点的判色适配 |
| [src/components/typing/TypingSurface.tsx](../src/components/typing/TypingSurface.tsx) | 所有拼写模式接入同一格子组件，透传 placeholder 和最终值，保留禁用与空值合同 |
| [src/components/typing/PracticeControls.tsx](../src/components/typing/PracticeControls.tsx) | 移除可切换输入形态的界面选项，保留声音、发音、辅助偏好与原存储字段 |
| [src/styles/typing.css](../src/styles/typing.css) | 可换行格子尺寸、词间距、当前格光标、卡片焦点描边；移除旧输入栏和强制颜色通栏回退样式 |
| [src/components/exercise/TypingExercise.tsx](../src/components/exercise/TypingExercise.tsx) | 提交契约接入最终字符串，并保留手动练习提示与辅助路径 |
| [src/pages/LearnSession.tsx](../src/pages/LearnSession.tsx) | 判分和反馈保存真实最终答案，保留原空答案提示、进度和 SRS 边界 |
| [src/pages/TypingSentences.tsx](../src/pages/TypingSentences.tsx) | 句子判分使用最终字符串，保留原重试、发音及下一题行为 |
| [src/components/typing/WordSpellingFollowup.tsx](../src/components/typing/WordSpellingFollowup.tsx) | 既有短语与例句跟练使用格子及最终值，保留跟练阶段 |
| [src/features/study/library.ts](../src/features/study/library.ts) | 三类型实体、sourceWordId、冻结题单、结果与辅助记录、去重、严格快照验证及标点适配判分 |
| [src/features/study/storage.ts](../src/features/study/storage.ts) | 本浏览器存储、坏记录保留、读写失败保护及普通过期页面写入检测 |
| [src/features/study/import.ts](../src/features/study/import.ts) | 有界的逐行 TAB / 竖线 / CSV 解析、混合类型前缀与行号错误 |
| [src/pages/Study.tsx](../src/pages/Study.tsx) | 录入、冻结测试、结果、品读及继续流程；保存失败保留输入且不推进 |
| [src/components/study/StudyEntryEditor.tsx](../src/components/study/StudyEntryEditor.tsx) | 单条及批量录入、稳定 ID 编辑、显式来源关联、删除和去重 |
| [src/components/study/StudyComparison.tsx](../src/components/study/StudyComparison.tsx) | 使用现有差异工具显示用户答案、参考表达和辅助记录 |
| [src/components/study/StudyResults.tsx](../src/components/study/StudyResults.tsx) | 汇总本次冻结结果，按来源关联展示单词、短语和例句拼写区块 |
| [src/components/study/StudyReading.tsx](../src/components/study/StudyReading.tsx) | 只品读冻结条目，复用审核过的分析入口与发音组件 |
| [src/styles/study.css](../src/styles/study.css) | 录入列表、表单、测试、结果和品读的响应式样式 |
| [src/App.tsx](../src/App.tsx) | 接入独立学习列表；内置内容先加入录入阶段，原保留练习继续入口不被覆盖 |
| [src/pages/Home.tsx](../src/pages/Home.tsx) | 增加录入入口，保留原配置选项与继续入口 |
| [src/lib/storageKeys.ts](../src/lib/storageKeys.ts) | 增加 studyLibrary 本地键，纳入现有清空学习记录操作 |
| [src/styles/index.css](../src/styles/index.css) | 引入学习列表样式 |

## 本次测试文件及改动摘要

| 文件 | 验证范围 |
| --- | --- |
| [src/features/study/library.test.ts](../src/features/study/library.test.ts) | 类型、去重、标点判分、冻结内容、顺序与结果一致性及无效快照 |
| [src/features/study/import.test.ts](../src/features/study/import.test.ts) | CSV 逗号与转义、TAB、竖线、类型前缀、行号错误与容量边界 |
| [src/features/study/storage.test.ts](../src/features/study/storage.test.ts) | 有效往返、坏 JSON / schema 保留、读取与 quota 失败、过期快照拒绝 |
| [src/pages/Study.test.tsx](../src/pages/Study.test.tsx) | 必填和空列表、CRUD、来源、批量导入、三类型拼写、冻结后修改或全删除、结果品读、保存失败与显式继续 |
| [src/App.study.test.tsx](../src/App.study.test.tsx) | 首页强制先录入、原 activeSession 与 SRS 隔离、本地数据边界及重置覆盖 |
| [src/components/typing/WordTypingInput.test.tsx](../src/components/typing/WordTypingInput.test.tsx) | 格子不切换、超长输入、辅助、组合输入及立即提交、错误无障碍和可省略标点判色 |
| [src/components/typing/TypingSurface.test.tsx](../src/components/typing/TypingSurface.test.tsx) | 共享输入、placeholder、空值和禁用、组合输入、音效与提交防重 |
| [src/components/typing/GuidedSentenceInput.test.tsx](../src/components/typing/GuidedSentenceInput.test.tsx) | 更新共享组件的旧模式断言；保留四项独立 legacy 组件测试及输入、IME、焦点、音效语义 |
| [src/components/typing/PracticeControls.test.tsx](../src/components/typing/PracticeControls.test.tsx) | 输入切换选项不再出现，原发音、偏好、焦点与音效控制保留 |
| [src/components/typing/WordSpellingFollowup.test.tsx](../src/components/typing/WordSpellingFollowup.test.tsx) | 适配统一格子，验证原跟练阶段和判分 |
| [src/pages/Home.test.tsx](../src/pages/Home.test.tsx) | 首页录入入口和已有练习配置、继续行为 |
| [src/pages/TypingSentences.test.tsx](../src/pages/TypingSentences.test.tsx) | 统一输入后的重试、进度、发音和偏好关闭焦点恢复 |

本文件另行记录本次文件清单、检查结果、分工和未验证项目。

## 最终验证证据

最终相关聚焦：5 个文件，61 项测试通过。

完整 `npm run verify`：

- lint 通过。
- domain：157 通过。
- server：9 通过。
- modules：12 通过。
- Vitest：52 个文件，304 项通过。
- 合计：482 项通过，0 项失败。
- TypeScript 与 Vite 生产构建通过。
- `git diff --check` 无错误；仍有既有 LF / CRLF 转换提示。

主线程复核了测试日志和构建末尾；审查代理结论为代码与自动化验证 ACCEPT。

- 聚焦日志（本机文件：`<TEMP>/Lexora_focused_green_20261013_092248_737/focused-green.log`）
- 完整日志（本机文件：`<TEMP>/Lexora_verify_final_20261013_092302_403/verify.log`）

非失败提示：jsdom 导航能力的既有提示；Vite 单个压缩 JS chunk 超过 500 kB 的建议。没有为消除提示而重构或关闭检查。

## 工作树保护

基线目录：`<TEMP>/Lexora_entry_test_baseline_20261013_084359_299_eae6ed30f4784465b7dc465419f3d04b`。

基线保存的 162 个文件缺失 0 个；15 个哈希变化全部属于获准修改的生产或测试路径，其余基线文件保持原样。历史交接、截图及无关未提交修改保留。

分支仍为 codex/apple-liquid-glass；HEAD 仍为 6c257d9b2864dcbe440e4e4c5dbbe372c2ffb17b。没有 reset、clean、stash、commit、push 或 GitHub 上传。

## 数据与设备边界

学习列表默认保存在本浏览器。现有备份与远程同步尚不包含 studyLibrary；界面明确显示此限制。本次未扩展旧备份或同步 schema。过期页面检测是普通同步 localStorage 比较，不是原子多页面锁。

现有句子分析资料尚未通过人工审核时，仍显示待审核的中性内容，不伪造句子成分。

最后 HTTP 健康检查：4173 与 4197 均 connection refused。浏览器预览访问被工具安全策略拒绝；后台启动 4173 预览服务也被自动安全审核拒绝，返回 blocked by policy，未提供更具体原因。没有换端口、浏览器或底层通道绕过限制。

以下不能确认：真实 Chrome / Edge 的 100% 缩放比例、窄屏横向溢出、物理 IME 候选框及光标位置、实际发音和键盘声音。不能把本次自动化通过称为真实设备验收通过。

## 代理分工

| 代理 | 完成内容 |
| --- | --- |
| phase2_completion | 完成生产实现及三轮针对真实回归的修复；源代码写入与测试写入串行；提高投入重派后完成 |
| phase1_baseline_check | 保存并检查基线，编写与适配测试，复现缺陷，完成聚焦与全量验证 |
| phase2_review | 只读审查实现与测试，指出并复核 placeholder、组合提交、空答案及标点判色缺陷，最终接受代码与自动化证据 |
| grid_input_audit | 完整只读核对输入、共享组件和样式路径 |
| phase1_device_paths | 完整只读核对应用页面、原学习队列、SRS 与旧快照合同 |
| phase2_annotation_research | 完整只读核对数据、持久化、分析审核与交接资料，提供验收记录边界 |
| remaining_source_audit | 完整只读核对阅读、设置、侧栏、备份及配置 |
| phase2_frontend | 初始 UI / 输入修改与不完整实现尝试；主线程未接受半成品，后由 completion 代理完成 |

主线程负责需求、串行授权、集成复核及本记录。没有子代理继续委派，也没有需要用户批准才能保留的代码修改。实际设备验收的缺口如上。
