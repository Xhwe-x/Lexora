# 网页优化 Phase 1：交付与验收（2026-10-26）

本轮完成网页 Phase 1；尚未进入 Tauri 桌面 Phase 2 或 AI 规划 Phase 3。工作位于 `feat/vocabulary-core`，基线 `d8c42b1`，全部变更仍在本地工作树，未提交、未推送。原有未跟踪 `Temp/` 保留。

## 1. 变更清单

### 新增

| 文件 | 用途 |
| --- | --- |
| `src/features/typing/types.ts` | 输入域 Item/Chunk 契约 |
| `src/features/typing/typerReducer.ts` | 纯输入规则、状态和派生选择器 |
| `src/features/typing/typerReducer.test.ts` | 正确、错误、跳词、跨词退格、完成、重置、规范化与单词题 |
| `src/features/typing/shortcuts.ts`、`shortcuts.test.ts` | 网页与桌面静态快捷键映射及验证 |
| `src/components/typing/AppPracticeNavigation.tsx` | 实际应用导航与课程配置上下文 |
| `src/components/typing/typingShortcutBindings.ts` | 映射表事件匹配和统一快捷键文案 |
| `src/phase1TestUtils.ts` | 测试通过真实抽屉/更多菜单导航 |
| `docs/WEB_PHASE1_AUDIT.md`、本文件、`docs/screenshots/web-phase1/` | 审计、验收及截图 |

### 修改

| 文件 | 改动摘要 |
| --- | --- |
| `src/App.tsx` | 首页挂载真实会话；统一导航；先解析直达 URL 再启动首页；按会话上下文保持手动重试不推进 SRS |
| `src/pages/Home.tsx` | 只提供抽屉内的课程设置；保留分组、数量、难度、句子说明和空列表恢复 |
| `src/pages/LearnSession.tsx` | 传递已确认的手动/计划复习上下文 |
| `src/components/Sidebar.tsx` | 导航抽屉和课程入口，保留外观切换 |
| `src/components/exercise/ExerciseShell.tsx` | 非沉浸阶段和会话摘要仍能打开导航，输入阶段不重复菜单 |
| `src/components/common/Modal.tsx` | summary 可进入焦点边界，关闭的 details 内容不抢占焦点 |
| `src/components/typing/ImmersivePracticeLayout.tsx` | 顶栏精简、CPM 左移、统一快捷键、品读阶段保留原按钮 Enter 行为 |
| `src/components/typing/ImmersivePracticePanels.tsx` | 课程/更多菜单、作答方式、外观设置；图标文字与全部原工具 |
| `src/components/typing/SentenceTyper.tsx`、`useTyper.ts` | Item 依赖，reducer 输入动作，稳定语义重置，保留原生/IME 桥接 |
| `src/components/typing/WordTypingInput.tsx` | 现有跟打/自由输入切换；自由输入累计键入、组合输入、粘贴和错误计数 |
| `src/components/typing/ReviewRow.tsx` | Item 词卡，已有词性颜色和句首大写，缺字段省略 |
| `src/features/typing/immersiveTyping.ts` | 原 API 派生自纯 reducer，删除重复算法；拒绝已满单词后的额外字符 |
| `src/features/typing/reviewCards.ts` | 原本地数据转成 Chunk，保留分组、译文编辑与已有词级字段 |
| `src/features/typing/immersivePreferences.ts` | 跟打为默认；自由输入选择沿用原偏好存储 |
| `src/styles/home.css`、`shell.css`、`immersive.css` | 抽屉配置、导航、单屏槽、主题和响应式布局 |
| `MANIFEST.md` | 更新职责与本轮文档入口 |

测试迁移与补充：`src/App.manualPractice.test.tsx`、`App.navigation.test.tsx`、`App.sentenceStudy.test.tsx`、`App.storageSafety.test.tsx`、`App.study.test.tsx`、`App.test.tsx`；`src/components/Sidebar.test.tsx`、`common/Modal.test.tsx`；`src/components/typing/ImmersivePracticeLayout.test.tsx`、`ReviewRow.test.tsx`、`SentenceTyper.test.tsx`、`WordTypingInput.test.tsx`、`useTyper.test.tsx`；`src/features/typing/immersivePreferences.test.ts`、`reviewCards.test.ts`；`src/pages/Home.test.tsx`、`LearnSession.test.tsx`、`Study.test.tsx`、`TypingSentences.test.tsx`。

没有删除整文件、产品功能、存储键或学习领域规则。替换代码的增删行见下表。

## 2. 前后指标

基线与结果均用 PowerShell `Measure-Object -Line` 计算非空代码行；包括生产代码与测试，排除文档、图片、构建产物及旧 Temp。新增测试辅助文件归入测试。gzip 统一使用 .NET `GzipStream`，不混用 Vite 的 gzip 统计。

| 指标 | 前 | 后 | 差值 |
| --- | ---: | ---: | ---: |
| 生产代码文件 / 非空行 | 162 / 13,276 | 167 / 13,483 | +5 / +207 |
| 测试文件 / 非空行 | 109 / 10,568 | 112 / 10,914 | +3 / +346 |
| 本轮代码 diff，含新增文件 | — | +1,146 / −537 行 | 净 +609（含空行） |
| 运行 / 开发依赖 | 9 / 13 | 9 / 13 | 0 |
| 全部 JS gzip | 205,055 B | 205,199 B | +144 B |
| 全部 CSS gzip | 33,555 B | 33,995 B | +440 B |
| JS + CSS gzip | 238,610 B | 239,194 B | +584 B，约 +0.24% |
| 主 JS gzip | 155,532 B | 155,137 B | −395 B |
| 自动化测试 | 672 | 697 | +25 |

体积基本持平；本轮收益是去重规则、减少常驻入口与恢复行为一致性，没有声称大幅减小 CSS 或全站包体。package.json、package-lock.json 的 SHA-256 与基线完全相同。

## 3. 测试结果

最终 `npm run verify` 退出 0：

```text
ESLint                         passed
Node learning domain tests     159 passed
Node server tests                9 passed
Reusable module tests           12 passed
Vitest                          83 files / 517 tests passed
TypeScript + Vite build         passed
Total                          697 tests passed
git diff --check               passed
```

最终生产构建入口 `index-Jm4flWuG.js`。生产预览 Chromium 控制台为 0 error、0 warning；观察到的资源均来自本地同源，没有远程资源请求。原 SRS/词汇调度/存储键文件未改动。

Playwright CLI 浏览器验收：

- 单词：空白初始槽；错误字符拒绝并计数；退格；Ability 词卡；Ctrl+; 重置；Enter 到下一题。
- 句子：`I study English every day.`，无需空格自动跳词；跨词退格把 study 恢复为 stud；完成后使用已有四组词卡，包括 every day；之后进入第二句。
- 句子测试前后的 SRS 与 Daily 原始存储值一致。刷新回录入页后点击“继续本次测试”，恢复第二句；这是原有的确认继续流程。
- 自由输入 `ax` 与 accept 的原差异比较保留，显示一次错误，Enter 继续进入后续拼写；全套原自由输入/IME/最终值测试通过。
- 自动下一题可开关；开启后 Accept 完成自动进入 Achieve；Alt+N 产生本地生词标记。
- 最近手动作答与课程配置在弹层可达；Tab/Shift+Tab/Escape、summary 焦点边界由自动化覆盖。
- 深色主题实际切换，输入画布背景 rgb(17,20,24)、文字 rgb(243,244,246)；减少动效模拟下仍可完成并出现词卡。
- 1920×1080、1366×768、390×844 的 document scrollWidth/scrollHeight 与视口一致；底栏底边与视口底边一致；390 宽隐藏五项快捷键文字，保留箭头。
- 实际 memoized WordSlot 自动化计数验证：普通按键只重渲染当前槽，词边界最多两个；未声称使用了浏览器 React DevTools Profiler。
- 使用 Impeccable 做改动目标扫描与有界视觉复查；没有据此宣称整个旧样式库不存在设计债务。

重现：打开本地网页；默认跟打；设置关闭自动下一题，输入 ability，尝试错误字母/Backspace，再完成和重练；通过课程菜单选择句子并加入列表，开始测试；在设置切换自由输入检查差异；分别调整三个视口。完整自动化入口仍为 `npm run verify`。

## 4. 截图

闭合浮层后的主页面布局、字体和槽样式对应最终实现。

| 尺寸/状态 | 文件 |
| --- | --- |
| 1920×1080 | [桌面大屏](screenshots/web-phase1/root-1920x1080.png) |
| 1366×768 | [笔记本](screenshots/web-phase1/root-1366x768.png) |
| 390×844 | [移动宽度](screenshots/web-phase1/root-390x844.png) |
| 单词词卡 | [Ability](screenshots/web-phase1/word-card-1366x768.png) |
| 句子分组词卡 | [Sentence](screenshots/web-phase1/sentence-card-1366x768.png) |
| 深色/自由输入比较 | [Dark](screenshots/web-phase1/dark-1366x768.png) |

可调参数集中在 `src/styles/immersive.css`：`--accent`、`--practice-chinese-size`、`--practice-word-size`、`--practice-prompt-gap`、`--slot-caret-visible`，以及槽宽 `.55em`、12px 间距、错误/词卡动画时长。提示、作答方式、自动下一题通过设置持久保存。

## 5. 分工、限制与下一阶段

| 子代理 | 已完成工作 |
| --- | --- |
| phase1_rules_audit | 阅读五份规则与硬约束 |
| phase1_input_audit、phase1_ui_audit | 状态流转、组件/CSS/依赖审计 |
| phase1_domain_impl | Item/Chunk、纯 reducer、适配层及边界修复 |
| phase1_frontend_impl、phase1_frontend_retry | 前端入口、导航、两种模式与输入集成；重派后完成跨模块收尾 |
| phase1_review | 独立复核，发现并确认关闭手动重试上下文、译文和 summary 焦点问题 |
| phase1_baseline | 基线 verify、行数/包体/依赖与部分新增测试 |
| feedback_browser_check | 基线与首批浏览器截图 |
| 主线程 | 整合、额度限制后的测试接管、路由/Enter/外观入口修复、最终 verify、浏览器验收与报告 |

浏览器验收使用独立自动化资料，不修改用户个人浏览器记录。Windows 真实输入法候选窗、音箱实际出声和物理触屏未实机确认；已验证组合输入事件、语音调用、媒体偏好和移动布局。没有新增网络 API，因此本轮不存在新增前后端接口联调。

Phase 2、Phase 3 未实施。等待用户确认本阶段后，才能开始 Tauri 2、Rust 环境和 Windows 安装包；标识 `com.xhwe.lexora` 也留到该阶段确认。未实施 fs/shell/http 插件、账号、密钥或 AI 功能。

## 追加：多词句子优先单行（2026-10-26）

上面的包体和行数为首轮 Phase 1 交付快照。本次根据用户截图，仅进一步修改 `src/styles/immersive.css`：拼写状态解除旧 920px 内容上限，补齐后续拼写容器宽度，字号从视口单位改为按真实容器宽度计算（CSS container units），最低 28px，不引入 JS 测量、依赖或输入逻辑变更。

实测 `Small steps help you achieve big goals.` 在 1920、1440、1366、1024、900 宽度下均为一行；900 宽时自动缩至约 33.6px。输入至最后一个词仍保持一行。390 宽时以 28px 分成居中多行，页面无纵向或横向溢出。重新运行 `npm run verify`，697 项测试与构建全部通过，浏览器无 error/warning。本次范围很小，由主线程完成，未调用子代理；无需额外用户确认事项。

截图：[1366×768](screenshots/web-phase1/sentence-fit-1366x768.png)、[1920×1080](screenshots/web-phase1/sentence-fit-1920x1080.png)、[390×844](screenshots/web-phase1/sentence-fit-390x844.png)。
