# Lexora 拼写与品读流程验收记录

日期：2026-10-13。范围：本轮句子成分卡片、共享格子输入、答错后流程，以及视频中确认的相关入口问题。代码修改和自动验证已完成；真实浏览器的像素布局、实体输入法和声音尚未完成验收。

**原“成分待审核”的原因**

原有 12 份标注（6 条句子练习、6 条例句标注）均为 reviewed:false。旧展示函数还要求审核标记、审核者、日期、原文及有效跨度全部符合条件，因此这些草稿不会显示成分卡片。当时没有通用生成器或分析 API，页面不能自行完成审核。

本轮另加参考成分模型 sentenceParts，每个成分含 role 和 words，每个词含 text、ipa、zh、pos。保留旧审核数据和第 5 级提示的人工审核门槛，没有把参考数据伪装成已人工审核。82 条内置句子（76 条单词例句、6 条句子练习）均有预置成分，按原文完整、有序的词元验证。

**最终行为**

- 普通拼写、句子拼写、搭配/例句跟练和品读重练共用 WordTypingInput。只有一个真实输入接收编辑；格子是展示节点，卡片统一处理点击光标定位。超长输入保留全部字符并追加格子，不切换为通栏输入。
- 长度辅助开启时显示目标词长；关闭时动态增加格子。短语和句子按词分组，组内间距约 12px，词间约 1.5 格宽；长组换行，格子区域内部纵向滚动，横向溢出受约束。
- 手动答错后先显示答案对比和继续；继续后立即在同一阶段位置显示格子跟练，再进入品读，最后进入下一题。显示真正提交的“刚才的答案”。无中文的搭配保留可展开参考预览，输入仍可直接使用。
- 两个拼写操作固定保留：不会，看答案 Ctrl+;、检查答案 Enter。查看答案保留当前搭配/例句的参考表达及发音；本地跟练不重复核心评分。
- 品读显示固定角色配色的卡片组。同一成分的多个词保留各自字段；整句译文可编辑并保存。原“为什么？”用法、释义、更多义项、分类/级别、搭配详情迁至品读阶段。
- 未知新句显示“生成成分分析”。本地生成器支持部分已知简单句型，成功后保存，不能分析时明确显示“暂时无法分析”。缓存损坏或保存失败不报告成功，也不覆盖损坏原文。
- 品读保留 Enter 下一题、Ctrl+; 再来一次。Study 的每条冻结内容都有本地重练/下一条，末条聚焦原完成入口；原测试结果、题目冻结结构和学习进度不由重练改写。
- 首页录入入口改为紧凑按钮，保留旧会话继续入口；录入页的开始测试/数量摘要移至上方并保持可见，编辑条目可回到录入表单。
- Study 输入超过原有 8000 字符上限时，本地缓冲完整保留、明确显示当前长度并阻止提交/非法保存；缩短后可继续。不新增 maxlength，不截断输入或格子。

**验收结果**

| 验收项 | 证据与结果 |
| --- | --- |
| 品读成分卡片及无旧待审核占位 | 预置覆盖、角色/词元校验及组件测试通过；卡片渲染路径已审查 |
| 新句生成、失败提示、译文保存 | 支持句型、未知句、坏缓存、配额失败、保存/重新加载测试通过 |
| 全站实际拼写页面共用格子及双按钮 | 单原生输入、立即进入跟练、模式兼容、显示目标类型和 reveal 测试通过 |
| 分词、溢出、原生编辑 | 分词/动态格子、完整输入、UTF-16 点击位置、选区、粘贴、退格、最终值测试通过 |
| 输入法与快捷键 | 模拟组合输入、提交保护、重复按键、卸载/换题清理及最新回调测试通过；实体输入法未实测 |
| 答错两步和评分/队列 | 对比→跟练→品读→下一题测试通过；手动练习不写入 SRS，非手动原有评分语义保留 |
| 标题与滚动稳定 | 源码采用同一 600px 阶段容器、预留上一答案行、内部滚动和稳定 gutter；旧宽度规则排除 manualFlow。真实浏览器无跳动/滚动条闪现尚未测量 |
| 计时、进度、发音 | 相关原有自动回归保留并通过；实际音频输出和真实设备视觉未验证 |

最终相关验证：20 个测试文件，153/153 通过。最终全量 npm.cmd run verify：lint 通过；领域 157/157、服务 9/9、模块 12/12、Vitest 58 个文件 335/335；TypeScript/Vite 构建通过。相关验证是全量测试的子集，不重复累计。

8,001 字符用例使用一次内容更新，验证完整缓冲、上限提示、禁止提交及缩短后恢复。源代码将每格独立隐藏按钮改为展示节点和事件委托后，该用例在最终相关运行中为 979ms。这个数字属于测试环境，不能作为真实浏览器性能测量。

构建保留超过 500kB 的包大小提示（约 560kB），不是构建失败；本轮未扩大范围进行打包拆分。

日志：最终相关验证（本机文件：`%TEMP%/Lexora_regression_20261013_01/focused-all-allowed-20261013.log`）、最终全量验证（本机文件：`%TEMP%/Lexora_regression_20261013_01/verify-final-20261013.log`）。

**修改文件：25 个生产文件**

| 文件 | 改动摘要 |
| --- | --- |
| [src/features/sentences/parts.ts](../src/features/sentences/parts.ts) | 新增 8 类角色、词字段、82 条预置、完整词元验证和有限本地生成器 |
| [src/features/sentences/reading.ts](../src/features/sentences/reading.ts) | 新增按完整原文保存的成分/译文缓存，阻断坏数据及保存失败 |
| [src/lib/storageKeys.ts](../src/lib/storageKeys.ts) | 新增独立句子品读缓存键，保留原存储键 |
| [src/components/typing/SentenceReadingPanel.tsx](../src/components/typing/SentenceReadingPanel.tsx) | 新增统一品读、生成入口、译文编辑保存、失败状态及编辑键盘隔离 |
| [src/components/typing/SentenceAnswerCards.tsx](../src/components/typing/SentenceAnswerCards.tsx) | 渲染按角色分组、多词同卡的音标/英文/下划线/中文/词性 |
| [src/components/typing/SentenceRoleAnalysis.tsx](../src/components/typing/SentenceRoleAnalysis.tsx) | 接入参考成分卡，保留旧审核数据兼容路径 |
| [src/components/typing/WordTypingInput.tsx](../src/components/typing/WordTypingInput.tsx) | 唯一格子输入，单原生缓冲、分词/溢出、双按钮、IME 清理、最终值及展示节点事件委托 |
| [src/components/typing/TypingSurface.tsx](../src/components/typing/TypingSurface.tsx) | 各拼写类型统一委托格子组件，传入目标提示、辅助、错误和 reveal |
| [src/components/typing/GuidedSentenceInput.tsx](../src/components/typing/GuidedSentenceInput.tsx) | 移除重复输入实现，保留兼容接口并转发原生最终值/组合状态 |
| [src/features/typing/spellingDifference.ts](../src/features/typing/spellingDifference.ts) | 新增缺少/多出单词数量及具体单词位置的差异提示 |
| [src/components/exercise/TypingExercise.tsx](../src/components/exercise/TypingExercise.tsx) | 接入统一阶段外壳、辅助和普通拼写 reveal |
| [src/components/feedback/ExerciseFeedback.tsx](../src/components/feedback/ExerciseFeedback.tsx) | 分离对比与立即拼写的跟练，显示实际提交值，移除错误卡嵌套 |
| [src/components/typing/WordSpellingFollowup.tsx](../src/components/typing/WordSpellingFollowup.tsx) | 共享格子跟练、明确目标、具体错误、保留当前 reveal、品读/本地再练快捷键 |
| [src/components/typing/WordPracticeFeedback.tsx](../src/components/typing/WordPracticeFeedback.tsx) | 接入成分品读面板、当前目标发音和恢复原“为什么？”详情 |
| [src/pages/LearnSession.tsx](../src/pages/LearnSession.tsx) | 稳定手动阶段标题，向跟练传递辅助/声音，普通 reveal 按未答对处理 |
| [src/pages/TypingSentences.tsx](../src/pages/TypingSentences.tsx) | 拆出对比/跟练/品读状态，保存真正上一答案、共享格子及本地再练 |
| [src/components/study/StudyComparison.tsx](../src/components/study/StudyComparison.tsx) | 增加具体差异文案，保留原你的答案/参考表达对比 |
| [src/components/study/StudyReading.tsx](../src/components/study/StudyReading.tsx) | 冻结条目品读接入成分面板，每条本地重练/下一条，原结果不变 |
| [src/components/study/StudyEntryEditor.tsx](../src/components/study/StudyEntryEditor.tsx) | 条目编辑回到表单，保留三类录入、关联、导入、去重、删除 |
| [src/pages/Study.tsx](../src/pages/Study.tsx) | 上方测试摘要/入口、完整超长缓冲保护与恢复、末条品读聚焦完成 |
| [src/pages/Home.tsx](../src/pages/Home.tsx) | 紧凑录入入口，保留已有学习和旧会话继续入口 |
| [src/styles/typing.css](../src/styles/typing.css) | 共享格子、分词间距、操作行、成分标签/译文编辑和句子阶段样式，限定旧宽度规则 |
| [src/styles/session.css](../src/styles/session.css) | 同一手动阶段尺寸/标题位置、预留行和内部滚动，排除旧反馈规则干扰 |
| [src/styles/study.css](../src/styles/study.css) | 顶部可见测试摘要、编辑滚动定位和每条品读操作样式 |
| [src/styles/home.css](../src/styles/home.css) | 首页入口按钮使用内容宽度，避免铺满整行 |

**修改文件：16 个测试文件**

| 文件 | 验证或适配内容 |
| --- | --- |
| [src/features/sentences/parts.test.ts](../src/features/sentences/parts.test.ts) | 预置覆盖、完整词序/角色校验、支持生成与未知失败 |
| [src/features/sentences/reading.test.ts](../src/features/sentences/reading.test.ts) | 精确原文键、坏缓存、字段保存、上限和写失败 |
| [src/features/typing/spellingDifference.test.ts](../src/features/typing/spellingDifference.test.ts) | 缺少/多出词数、错误词位、现有大小写和标点规则 |
| [src/components/typing/SentenceReadingPanel.test.tsx](../src/components/typing/SentenceReadingPanel.test.tsx) | 生成保存、失败、译文编辑/重载、存储失败及编辑 IME/快捷键 |
| [src/components/typing/SentenceAnswerCards.test.tsx](../src/components/typing/SentenceAnswerCards.test.tsx) | 成分分组字段与新参考卡片回退 |
| [src/components/typing/SentenceRoleAnalysis.test.tsx](../src/components/typing/SentenceRoleAnalysis.test.tsx) | 参考成分展示与旧审核兼容 |
| [src/components/typing/WordTypingInput.test.tsx](../src/components/typing/WordTypingInput.test.tsx) | 单原生输入、格子溢出、完整值、点击/UTF-16/选区、IME、辅助与声音 |
| [src/components/typing/GuidedSentenceInput.test.tsx](../src/components/typing/GuidedSentenceInput.test.tsx) | 旧模式只用同一原生输入，双空格、最终值和组合清理 |
| [src/components/feedback/ExerciseFeedback.test.tsx](../src/components/feedback/ExerciseFeedback.test.tsx) | 对比后立即共享拼写、真正上一答案和原详情恢复 |
| [src/components/typing/WordSpellingFollowup.test.tsx](../src/components/typing/WordSpellingFollowup.test.tsx) | 跟练/品读、本地重练及 reveal 当前搭配不丢失 |
| [src/components/typing/WordPracticeFeedback.test.tsx](../src/components/typing/WordPracticeFeedback.test.tsx) | 参考卡片、发音和品读详情 |
| [src/components/study/StudyReading.test.tsx](../src/components/study/StudyReading.test.tsx) | 每条 Enter/Ctrl+;、本地重练、编辑事件隔离与冻结内容保留 |
| [src/pages/Study.test.tsx](../src/pages/Study.test.tsx) | 保留录入/冻结/失败/重载覆盖，新增 8001 字符禁止提交与恢复 |
| [src/pages/TypingSentences.test.tsx](../src/pages/TypingSentences.test.tsx) | 新分阶段流程、真正上一答案、焦点、重复输入保护及进度/重试 |
| [src/pages/LearnSession.test.tsx](../src/pages/LearnSession.test.tsx) | 新跟练操作顺序、焦点、原生输入、单次评分与进度 |
| [src/App.manualPractice.test.tsx](../src/App.manualPractice.test.tsx) | 调整用户操作顺序，保留手动不写 SRS、完整历史、辅助和非手动评分语义 |

本文件为新增验收记录；合计 25 个生产文件、16 个测试文件和 1 个记录文件。未改 App.tsx、Study 数据模型、服务端实现、依赖或锁文件。

**工作树与服务**

对照本轮开始前保存的 181 个未提交文件：无文件缺失；31 个已有文件在本轮授权范围内更新，其余 150 个文件哈希未变。另新增 10 个代码/测试文件及本验收记录。HEAD 仍为 6c257d9b2864dcbe440e4e4c5dbbe372c2ffb17b，没有提交、重置、清理或上传 GitHub。

保留证据：文件核对结果（本机文件：`%TEMP%/Lexora_preservation_final_20261013.json`）。本轮修改的已跟踪路径 git diff --check 通过。预览服务 [Lexora](http://127.0.0.1:4173/) 已恢复，最终健康检查为 HTTP 200。

**子代理分工**

| 子代理 | 完成内容 |
| --- | --- |
| flow_trace | 前段只读追踪拼写、评分、跟练、品读及存储边界 |
| sentence_parts | 前段句子成分模型、预置、局部生成器和本地缓存 |
| video_layout | 视频画面分析及早期相关页面实现 |
| flow_verification、flow_review | 前段成分测试及数据/接口审查 |
| frontend_finish | 完成界面集成、修复真实回归、IME 兼容和超长输入窄修复；lint/build 通过 |
| regression_finish | 专项及应用回归、旧操作顺序适配，完成最终相关和全量验证 |
| integration_review | 独立审查并发现答案/详情/reveal/IME/CSS 问题，复核修复及事件委托后关闭 Required 项 |

主线程负责范围、串行写入协调、审查整合、一行残留 CSS 修正、保留核对、服务恢复及本记录。较高能力的前端续修使用已授权 Sol/high 重试；测试和审查采用 Luna/high。主线程实际模型/推理设置未从工具确认，未冒称已切换配置。

**仍需明确的限制**

本地生成器不是任意英语句子的通用语法分析服务；不支持的复杂句会显示“暂时无法分析”。部分预置词元的音标/释义资料尚未收录，界面明确显示“未收录”，不编造。参考成分和译文缓存默认保存在当前浏览器，未纳入原备份/同步格式。

浏览器自动验收此前被策略阻止，工具仅返回 blocked by policy，未绕过该限制。因此 Chrome/Edge 100% 缩放的真实比例、切换动画/滚动条、实体输入法和实际声音仍未实测；自动测试和源码约束不能替代这些测量。本轮没有等待用户确认的代码修复事项。
