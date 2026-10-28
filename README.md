# Lexora

> 把英语，打进脑海里。

Lexora 是一个本地优先的英语学习 Web 应用。首页将打字练习放在第一位：从中文线索出发，主动输入英文；单词、阅读、复习、每日学习与学习统计仍是完整学习闭环中的辅助入口。默认不需要账号、数据库或 AI API。

## 目录

- [功能](#功能)
- [界面预览](#界面预览)
- [开始使用](#开始使用)
- [数据与学习行为](#数据与学习行为)
- [可选同步与安全边界](#可选同步与安全边界)
- [技术栈](#技术栈)
- [验证](#验证)
- [许可](#许可)

## 功能

### 打字优先的首页

- 选择单词或句子练习；输入前英文答案保持隐藏，提交后获得即时反馈。
- 单词练习可按 All / A1 / A2 / B1 筛选，并以 5、10 或 20 个为一组浏览完整的 76 词目录。
- 手动单词练习沿用现有会话、错题回队和可恢复的活动会话；如果已有未完成会话，会先恢复该会话。无论答对、答错或手动重试，均不修改 `WordProgress` 或 SRS；尝试历史与会话内错题重试仍会保留。
- 句子练习使用 6 条固定目标句，以规范化匹配判定是否与目标一致。其他自然表达会作为与参考表达不同来呈现，而不会被诊断为“错误英语”。
- 打字支持可关闭的轻按键音效与音量调整；声音由 Web Audio 本地合成，不下载参考视频或第三方声音资源。
- 句子默认使用整句输入；可在“练习偏好”切换逐词引导，用空格换词、Enter 检查。手动单词打字提供固定六级提示：词长、首字母、词性、搭配／语境、已审核例句成分和显示答案；词性与语境需手动打开，例句成分只在精确句子、位置和人工审核记录齐全时可用，否则明确禁用。提交后可切换词级对照与六条固定句子的静态拆解格式示例；这些拆解尚未完成人工校对，不能视为已审核的语法结论。

### 学习闭环

- Daily 与 Review 使用短会话；新词按“理解 → 识别 → 主动回忆”推进。
- Reader 支持本地内容、阅读偏好、查词保存、文章进度、可选音频和文章复习包。
- 单词库、复习中心、学习统计和设置保留为独立入口。
- 起点测评给出内容安排建议，不是 CEFR 认证或成绩预测。

## 界面预览

| 首页 | 深色单词库 | 移动端句子拆解 |
| --- | --- | --- |
| [![首页桌面浅色](docs/screenshots/apple-glass/home-desktop-light.jpg)](docs/screenshots/apple-glass/home-desktop-light.jpg) | [![深色单词库](docs/screenshots/apple-glass/words-desktop-dark.jpg)](docs/screenshots/apple-glass/words-desktop-dark.jpg) | [![移动端句子拆解](docs/screenshots/apple-glass/sentence-analysis-mobile-light.jpg)](docs/screenshots/apple-glass/sentence-analysis-mobile-light.jpg) |

上表为当前本地 Apple Glass 实现的实际截图。历史公开基线截图见[打字优先实施记录](docs/TYPING_PRIMARY_IMPLEMENTATION.md)；本轮五页、菜单展开与打字状态的完整证据及验收边界见[本轮实施与验收报告](docs/APPLE_LIQUID_GLASS_IMPLEMENTATION.md)。2026-10-10 的打字阶段当前实现、实际截图、自动化验证与尚未验证的设备行为见[打字阶段实施记录](docs/TYPING_STAGE_IMPLEMENTATION.md)。当前 Phase 1 的已确认边界、接受截图与设备未验证项见[Phase 1 验收记录](docs/TYPING_PHASE1_ACCEPTANCE.md)。Phase 2 的提示门禁、审核内容边界、首页证据和自动化验证见[Phase 2 实施记录](docs/TYPING_PHASE2_IMPLEMENTATION.md)。这些本地提交尚未上传 GitHub。

## 开始使用

已验证环境为 Node.js 24.14.0 与 npm 11.9.0。其他 Node 版本必须满足依赖的 engines 要求，并支持完整验证所需的 `--experimental-strip-types`。

```bash
npm ci
npm run dev
```

开发服务器默认在 `http://localhost:5173`。构建后预览：

```bash
npm run build
npm run preview
```

预览服务器默认在 `http://localhost:4173`。

## 数据与学习行为

Lexora 将学习记录保存在当前浏览器 origin 的 `localStorage` 中；不同浏览器、浏览器配置文件或 origin 之间不会共享本地数据。本地存储不是加密存储，共享设备请自行保护浏览器配置文件。

- 手动单词练习（包括手动会话中的重试）答对或答错都不会修改 `WordProgress`、计数、状态、连续正确数或 SRS 到期时间；它仍会记录尝试历史并在当前会话中保留错题重试。Daily、定时 Review、Reader 复习及其他非手动路径的既有 SRS 行为不变。
- 句子练习不标记 Daily 完成，也不写入单词 SRS 事件；它仅在内存中保存，刷新页面会重新开始。
- 单词会话快照可恢复，保证刷新或返回后不会静默丢失当前会话。
- 外观切换仅作用于当前页面会话；刷新后回到系统外观偏好。
- 打字声音、音量和句子输入方式单独保存在 `lexora.practice.ui.v1`，不进入学习记录、活动会话或同步 schema。重置学习记录不清除这项个人界面偏好。
- 可在设置中手动下载和导入本地 JSON 备份；备份只在本机文件选择流程中处理，不会上传。它涵盖当前学习状态和可选练习界面偏好，但固定句子练习进度仅在内存中保存，刷新后会重新开始，因而不会导出。
- 备份文件是明文，可能包含你粘贴的阅读内容，请妥善保存，不要公开上传。新设备恢复完整配置时可选择“覆盖”；“合并”会保留本地冲突记录与设置。过期活动会话和跨日日计划仍按原有规则处理。
- 本地备份与 Remote Sync 相互独立：既有 Remote Sync 的 apply 行为保持不变，也不应被理解为已获得本地备份导入的事务性恢复保护。完整范围、冲突规则与未验证项见 [Stage 0 本地备份实施记录](docs/STAGE0_BACKUP_IMPLEMENTATION.md)。

## 可选同步与安全边界

核心学习流程在应用加载后不依赖可选服务、账号或 AI API，也不会自动上传学习数据。可选 Node 服务仅在你显式启动并配置 token 后提供受限文本/字幕导入和手动跨设备同步；完整说明见 [server/README.md](server/README.md)。

- 同步必须由用户明确点击上传或下载；不要把 `SYNC_TOKEN` 放入前端代码、浏览器扩展或日志。
- URL 导入只接受受限的文本类响应，并拒绝 localhost、回环、私网、链路本地和 metadata 地址；服务不下载、代理或保存视频、音频等二进制内容。
- 若自行部署服务，请负责 HTTPS、强 token 保管、网络暴露范围、出站网络控制与备份。

## 技术栈

- React 19、TypeScript 5.7、Vite 6
- Tailwind CSS 4（未启用 Preflight，以兼容既有 CSS）
- 本地维护的 shadcn 风格 Button（Radix Slot、CVA、`clsx`、`tailwind-merge`）
- Vitest、Node test runner、ESLint

界面以 Apple-like Liquid Glass 为控制层材质：导航、工具条、弹窗、下拉面板与打字输入面板外壳使用玻璃；题面、原生输入主体、反馈、单词卡和阅读正文保持实色。未启用 Tailwind Preflight，也未增加 UI 或动画依赖。代码包含无 blur、减少透明度、高对比、强制系统色和减少动态效果的回退；真实设备与偏好模式的未验证项见验收报告。

## 验证

项目现有完整验证命令：

```bash
npm run lint
npm run test:domain
npm run test:server
npm run test:modules
npm test
npm run build
```

也可以用 `npm run verify` 顺序执行以上检查。历史 311 项基线为：ESLint、领域测试 145/145、服务端测试 9/9、模块测试 12/12，以及 30 个文件中的 145/145 Vitest 测试和 `tsc -b`/Vite 生产构建。2026-10-10 的打字阶段验证通过 ESLint、领域测试 154/154、服务端测试 9/9、模块测试 12/12、38 个文件中的 196/196 Vitest 测试，以及 `tsc -b`/Vite 生产构建；测试合计 371 项。这两项均为历史计数，不是当前计数。Phase 1 的最终已运行验证为 `npm run verify`（lint、领域 154、服务端 9、模块 12、40 个文件中的 248 个 Vitest 测试及生产构建，共 423 项测试）、`npx tsc -b --pretty false` 和 `git diff --check`；设备与截图未验证边界见 [Phase 1 验收记录](docs/TYPING_PHASE1_ACCEPTANCE.md)。Phase 2 的最终已运行验证为 `npm.cmd test -- src/pages/LearnSession.test.tsx`（14/14）、`npm.cmd run verify`（lint、领域 157、服务端 9、模块 12、44 个文件中的 266 个 Vitest 测试，以及 TypeScript/Vite 生产构建；共 444 项测试）和 `git diff --check`；其内容和设备边界见 [Phase 2 实施记录](docs/TYPING_PHASE2_IMPLEMENTATION.md)。这些是当前阶段的自动化证据，不代表人工语法审核、真实设备或所有浏览器情形已完成。没有单独的 `typecheck` 脚本，类型检查由 `build` 中的 `tsc -b` 执行。历史公开基线说明保留在 [打字优先实施记录](docs/TYPING_PRIMARY_IMPLEMENTATION.md)，本轮手动练习策略的范围、界面证据与限制见 [手动练习策略验收记录](docs/handoff/2026-10-08/MANUAL_PRACTICE_POLICY.md)，本轮界面证据与未验证边界在 [Apple Glass 验收报告](docs/APPLE_LIQUID_GLASS_IMPLEMENTATION.md)，本地备份的范围、截图与限制在 [Stage 0 本地备份实施记录](docs/STAGE0_BACKUP_IMPLEMENTATION.md)，当前打字阶段的完整边界见 [打字阶段实施记录](docs/TYPING_STAGE_IMPLEMENTATION.md)。

## 桌面端（Tauri 2，验收中）

已生成 Windows NSIS `embedBootstrapper` 安装器，并完成锁定构建；旧 offline 包已有有限原生运行、安装/卸载和业务会话重启持久化实证，新小包已验证既有 WebView2 环境的安装/卸载但未启动应用。窗口/全屏、TTS、原生视觉及干净 Windows 验收尚未完成，不能视为发布就绪。用户已确认名称 `Lexora` 和标识 `com.xhwe.lexora`；发布后不得随意改变该标识或 `http://tauri.localhost` origin。桌面端不启用 fs、shell、http 插件。开发与构建命令、产物哈希、当前工具链和验收清单见[桌面使用说明](docs/DESKTOP.md)。

当前 Web 验证为 705 项；本轮同口径代码增删为 +303 / −5 行（覆盖 `src/`、`src-tauri/` 与根构建配置，不含锁文件、文档与图标）。历史 219→672→697→705 的计数来源、构建证据、已确认边界和未完成项见 [Phase 2 状态报告](docs/DESKTOP_PHASE2_STATUS.md)。

## 许可

本项目代码采用 [MIT License](LICENSE)。第三方来源与许可边界见 [SOURCES.md](SOURCES.md)、[LICENSES/UPSTREAM-NOTICE.md](LICENSES/UPSTREAM-NOTICE.md) 和 [docs/LICENSE-NOTES.md](docs/LICENSE-NOTES.md)。
