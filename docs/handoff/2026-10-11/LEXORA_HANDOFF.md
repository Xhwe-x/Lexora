# Lexora 开发交接 — 2026-10-11

## 当前进度

**最近这轮打字体验优化：第一阶段代码完成，自动化通过，真实设备验收未完成；第二阶段尚未开始。**

这里的“第一／第二阶段”指最近约定的打字体验优化，不代表最初 0–6 的完整产品路线已经完成。

- Stage 0：本地 JSON 备份、导入预览及恢复保护已有实现；IndexedDB 迁移仍未实施。
- 最近第一阶段：每字母一格、三种键盘音效、不遮挡的偏好面板、版面稳定已实现。
- 最近第二阶段：经审核的例句成分显示、六级提示尚未实施。必须先取得第一阶段验收确认。
- 词包、目标词表、粘贴识别、AI 翻译／语块等仍是独立的后续产品工作，不能标成已完成。

## 仓库与安全边界

- 项目目录：`F:\codex项目\Lexora`。
- 本次交接确认的分支：`codex/apple-liquid-glass`。
- 本次交接确认的 HEAD：`6c257d9`。**HEAD 不包含全部当前改动，不能仅从该提交重建现状。**
- 当前有大量已修改和未跟踪文件，包括有效开发成果。先运行 `git status --short`，不得 reset、clean、全量 restore 或删除未知文件。
- 代码尚未上传 GitHub；没有本次交接的提交、推送、PR 或迁移授权。
- 遵循用户最新 AGENTS 规则：小改留在主线程；有实际收益的独立工作才委派；共享工作树的写入必须串行，明确允许／禁止路径，子代理不得再委派。

## 先读的资料

1. 当前适用的项目规则、`README.md`、`CLAUDE.md`、`MODIFICATION_GUIDE.md`、`MANIFEST.md`、`package.json`。
2. `docs/TYPING_PHASE1_ACCEPTANCE.md`：2026-10-11 的第一阶段验收记录与当前证据边界。
3. `docs/STAGE0_BACKUP_IMPLEMENTATION.md`：备份范围、合并限制与尚未迁移 IndexedDB 的事实。
4. `docs/handoff/2026-10-08/MANUAL_PRACTICE_POLICY.md`：手动练习不改变长期进度的既定策略。
5. `docs/handoff/2026-10-08/words-76.json` 与 `src/data/words.ts`：交接数据及当前词库；以最新源码为准。

较早的报告和截图仅用于历史对照，不得用其旧测试数量或旧界面宣布当前验收通过。

## 第一阶段已实现

- 一个真实、可编辑的原生 input，文字不透明；格子只提供背景、边线和状态，不复制字母镜像。
- 用实际 `1ch` 测量与像素格宽统一字符步长。长内容、非字母、输入法组合输入、编辑中间位置或空间不足时，在同一 input 上回退原生显示。
- 原始输入／粘贴不截断、不自动过滤；回退时不生成大量隐藏格子。
- 轻敲、机械键盘、打字机三种 Web Audio 本地合成声音，有独立试听。键盘声音基于 keydown，忽略长按重复、组合键与输入法组合事件。
- 偏好入口在顶部栏；宽屏为预留右栏，窄屏为下方非遮挡面板。常规面板不内部滚动，极矮屏按需滚动；页面整体滚动仍允许。
- 偏好开关／选项触控区补到 44px，按钮与快捷键样式对齐；保留句子完整输入／词位引导。
- 修复句子页面板挂载位置、答后关闭面板返回“下一句”的焦点，统一顶部间距、滚动条预留和“我的”页居中。
- UI 偏好保存在 `lexora.practice.ui.v1`。新字段向后兼容，不作为学习数据或长期进度。

主要接手入口：

- `src/components/typing/WordTypingInput.tsx`
- `src/components/typing/PracticeControls.tsx`
- `src/components/typing/typingSounds.ts`、`typingKeySound.ts`、`usePracticePreferences.ts`
- `src/pages/LearnSession.tsx`、`TypingSentences.tsx`
- `src/styles/typing.css`、`session.css`、`base.css`、`my.css`

完整生产／测试文件清单见第一阶段验收记录。

## 不得改变的行为

- 手动练习答对、答错及本轮重试均不修改 `WordProgress` 或长期 SRS；尝试记录与会话内纠错继续保留。
- 本轮不修改 SRS 算法、长期调度、重试上限、筛选语义、路由和一级信息架构。
- 可视字符差异不能取代现有规范化答案判定。
- 关闭辅助不能抹掉当前题已使用辅助的证据。
- 不能依据 0/10 删除会话；已提交但未继续时仍可能显示 0/10。
- 保留 React 19 + TypeScript + Vite 6 + Tailwind CSS 4（无 Preflight）和现有手写 CSS，不引入新的 UI／动画框架。
- 保持安静的 Apple-like Liquid Glass：控制层玻璃、内容可读、单一蓝色强调，不恢复旧的多页面竞争色或大面积装饰渐变。

## 最后一次验证证据

根据最后一次实际执行的、包含 44px 修正的验证结果：

| 检查 | 结果 |
| --- | --- |
| `npm run verify` | PASS |
| 领域测试 | 154/154 |
| 服务端测试 | 9/9 |
| 模块测试 | 12/12 |
| Vitest | 248/248，40 文件 |
| 测试合计 | 423 |
| `npx tsc -b --pretty false` | PASS |
| 生产构建／lint | PASS |
| `git diff --check` | PASS，仅换行转换警告 |

这是已保存的验证证据，**整理本交接文件时没有重新运行测试**。接手后改代码必须重新跑相应检查。

`package.json` 没有独立 `typecheck` 或 `test:ui` 脚本。类型检查包含在 build；现有 UI／交互测试在 Vitest 中。不要猜脚本名称。

有效截图目录：`docs/screenshots/typing-phase1/`，共 8 张，包含桌面字母格、展开偏好、390px、320px 回退、深色、句子结果和“我的”页。

## 尚未验证／不能宣称通过

- 用户报告 Edge、Chrome 的浏览器缩放和 Windows 显示缩放均为 100%；本轮自动化使用的是内置 Chromium，不是用户实际 Edge／Chrome 配置。
- 125%／150% 浏览器缩放、实体键盘与输入法、手机真机键盘、音效听感及语音质量未完成验收。
- 1920／2560 的布局尺寸检查已做，但截图工具会裁切；被拒绝的宽屏图片不能作为完整视觉通过证据。
- 系统强制色、减少透明度等没有完整的本轮偏好截图矩阵；没有完整 WCAG 或运行时帧率认证。
- 现有六条句子拆解与六条例句分析是不同数据集，均不能当作人工审核过的语法答案。已有“未经人工校对”提示不等价于第二阶段的审核门禁。

## 接手后的顺序

1. 核对工作树、上述报告及最新源码，保护未提交成果，不重做已有效完成的第一阶段。
2. 用户先在实际浏览器试听三种音效并检查格子、偏好面板、输入法。记录具体浏览器、缩放和问题，而不是仅凭自动化测试宣布设备通过。
3. 第一阶段确认后，才开始最近第二阶段：
   - 成分数据必须按句子／位置标注，不能从单词词性猜主谓宾。
   - 草稿默认 `reviewed:false`；未审核时不显示主谓宾标签。
   - 六级提示基于实际可用且已审核的数据；没有已审核角色时不能展示“目标词是宾语”之类结论。
   - 本轮只记录辅助事件，不改 SRS；需要进度映射时先出方案并取得用户决定。
4. 词包、IndexedDB 迁移、词典许可与 AI 代理另行设计、验证和确认，不顺手混入第二阶段。

## 启动与交付

在项目目录中执行 `npm run dev`，默认开发地址为 `http://localhost:5173/`。如端口占用，以实际启动输出为准。

构建预览使用 `npm run build` 后执行 `npm run preview`。之前的 4195 是验收时的临时端口，不保证交接时仍在运行。

不同浏览器、配置文件和端口拥有独立本地数据。切换预览地址看到空进度，不代表原地址的数据已被删除。

后续汇报区分：已从代码确认的事实、合理推测、未验证假设和无法确认的信息。提供实际检查结果与有效截图，不上传 GitHub，除非用户重新明确授权。

## 2026-10-12 update — Phase 2 implementation record

The user authorized Phase 2 development after this historical handoff. The implemented result is recorded in [the Phase 2 implementation record](../../TYPING_PHASE2_IMPLEMENTATION.md): six ordered manual hints; strict human-review, exact-sentence, span, and target gates for sentence-role disclosure; assistance-history compatibility; and the compact home configuration layout.

**Current status: implementation and automated verification pass; human content review and real-device acceptance are incomplete.** All twelve currently shipped sentence analyses remain `reviewed: false`; no reviewer identity or date was invented. L5 is disabled until an exact example has genuine review metadata and a target-role annotation. Manual practice still does not update `WordProgress` or SRS.

The recorded final checks were `npm.cmd test -- src/pages/LearnSession.test.tsx` (14/14), `npm.cmd run verify` (444 total tests: domain 157, server 9, modules 12, Vitest 266 in 44 files, plus lint and TypeScript/Vite build), and `git diff --check` (pass with only LF/CRLF warnings). The valid home IAB capture is [`docs/screenshots/typing-phase2/home-desktop.jpg`](../../screenshots/typing-phase2/home-desktop.jpg), physically 1265 × 791 despite its 1280 × 800 request; it demonstrated no horizontal overflow at capture, not acceptance on a physical device, Chrome, or Edge.

### 2026-10-12 final QA evidence addendum

Three further valid IAB JPEGs are recorded in the Phase 2 screenshot folder: `word-hints-desktop.jpg` (1265 × 712), `word-input-mobile390.jpg` (375 × 812), and `word-hints-mobile390.jpg` (375 × 812). They verify the actual L3 “名词” disclosure, safe L4 masking (“搭配：_____ to do sth”), stable desktop input top when hints open (delta 0), mobile no-horizontal-overflow values, and the reachable disabled L5 reason. The desktop image is a normal viewport covering only the input and L1–L3; the mobile six-level image is a normal viewport after page scrolling, not a stitched or full-page capture. The full-page attempt failed and is not presented as acceptance. No answer was submitted in this browser pass; legacy metadata, correct/wrong behavior, and manual no-SRS semantics remain automated-test evidence. The new evidence does not establish 320 px, 300 px, 2560 px, Chrome, Edge, physical IME, hardware keyboard, mobile keyboard, sound, or TTS acceptance.
