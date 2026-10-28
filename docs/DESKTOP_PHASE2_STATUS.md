# 桌面端 Phase 2 状态（2026-10-27）

## 结论

Phase 2 已完成 Tauri 2 接入、锁定原生构建和有限 Windows 原生实证。新 NSIS `embedBootstrapper` 小包已在既有 WebView2 环境完成安装/卸载 QA；旧 offline 包的有限运行、安装/卸载及业务会话重启持久化实证仍有效。窗口状态/全屏、TTS、原生视觉和干净系统仍未全部验收；因此**不能标记为 Phase 2 全部验收完成或发布就绪**。

Phase 1 已按用户要求提交至本地 `feat/web-phase1`（`8b68922`）；桌面交付位于本地 `feat/desktop-tauri` 分支，未推送 GitHub。用户已确认名称为 **Lexora**、标识为 **com.xhwe.lexora**。发布后应保持该标识和完整生产 origin `http://tauri.localhost` 稳定；改变任一项可能使旧 `localStorage` 记录对新应用不可见、表现为丢失（并不必然物理删除），必须经显式迁移处理，不能随意改用 `useHttpsScheme`。

## 已确认事实

- 工具链实际可用：Node.js 24.14、Rust/cargo 1.99.1 stable MSVC、Visual Studio Build Tools 17.14.37824.6、Windows SDK 10.0.26100.0、WebView2 Evergreen 155.0.4283.62。
- Tauri/Rust 依赖锁定为 `tauri 2.12.5`、`tauri-build 2.7.4`、`tauri-plugin-single-instance 2.5.4`、`tauri-plugin-window-state 2.5.0`；npm API/CLI 均为 `2.12.4`。
- 配置为 1100 × 760（最小 900 × 600）窗口、单实例、窗口状态、严格 CSP、NSIS current-user 与 `embedBootstrapper` WebView2 安装模式。能力文件只有 `core:window:allow-is-fullscreen` 与 `core:window:allow-set-fullscreen`；没有 fs、Shell、HTTP、更新器或服务端资源权限。
- `npm run desktop:build -- -- --locked` 退出码 0，新的 NSIS 构建完成；可执行文件、安装器与 `Cargo.lock` 的路径、大小和 SHA-256 见 [桌面使用说明](DESKTOP.md)。构建日志：`<TEMP>/Lexora_phase2_20261027/bootstrapper-build/desktop-build-bootstrapper.stdout.log`。
- release 应用加载 `http://tauri.localhost/#/`、显示 `Ctrl+N`、UIA 输入、自动下一题（2/10）、`Ctrl+N` 本地练习生词标记、再次启动仅一个同 PID 进程及 Alt+F4 关闭的实证，均发生在本次安装模式切换前；它们不构成新小包的完整运行时 QA。
- 旧 offline 包曾在隔离 QA 环境安装/静默卸载成功，并以同一 QA WebView2 用户数据目录重开显示第 3/10 题“实现；达到”；这实证业务会话进度跨重启保留，不扩大为所有 localStorage 字段、窗口状态或备份流程均已验证。
- 新 `embedBootstrapper` 小包在已有 WebView2 的 QA 环境安装和卸载均退出码 0，目录为 `<TEMP>/Lexora_phase2_20261027/bootstrapper-installed/Lexora`；HKCU 卸载项、开始菜单和桌面快捷方式均创建、移除，AppData/profile 保留。本次小包 QA 没有启动应用，且该环境不是干净 Windows。
- `embedBootstrapper` 是内嵌小引导程序：已有 Runtime 会跳过；缺 Runtime 时需联网下载匹配 CPU 的 Runtime。当前没有额外 minimum 更新要求；缺 Runtime 且无法联网时会 bootstrap 失败，NSIS 以非零退出/Abort 结束。构建时也可能下载引导器。此安装联网不等于应用上传学习数据；完全离线部署须预先离线安装 Runtime。未通过卸载本机 Runtime 验证该冷启动情景。
- `npm run desktop:dev` 的 Rust debug 构建成功（1 分 18 秒）；`127.0.0.1:5173` 服务、`http://localhost:5173/#/` 原生窗口、正常打字 DOM 和 `Ctrl+N` 有实证。日志：`<TEMP>/Lexora_phase2_20261027/native-dev/desktop-dev.log`。
- `eslint.config.mjs` 现精确忽略 `src-tauri/target/**`，避免 ESLint 扫描原生生成 JS；并未忽略 `src-tauri` 源文件。
- normal 打字练习默认 `showHints: false` 是既有且有意的“默认空槽”策略，早于 Phase 1（`23b9826` 与 `docs/SLOT_REVIEW_ACCEPTANCE_2026-10-19.md` 已记录），不是本轮功能丢失。设置→“显示提示字母”仍可开启；normal + `showHints: true` 显示灰色首字母，关闭则为空槽。`SentenceTyper.test` 已覆盖开/关和 helper，共 3 文件 38 项实测通过，故无需恢复默认或重复添加测试。
- 2026-10-27 收尾 `npm run verify` 退出码 0：领域 159、服务 9、模块 12、Vitest 525（86 文件），共 705 项测试；`tsc -b`/Vite 处理 1716 modules 成功。ESLint 有 3 个既有警告、无错误；另有 2 条既有 jsdom navigation stderr 警告。依赖未变，未重跑 audit；上一轮 `npm audit --omit=dev` 为 0 漏洞。

收尾验证日志位于 `<TEMP>/Lexora_phase2_20261027/phase2-closeout-verify/npm-run-verify.final.stdout.log`（并有同目录 stderr/meta）。上一轮 verify/audit 日志位于 `verify/`（相对于同一验收临时目录）。这些日志是本机证据，不是可移植的发布资产。

## 变更范围与指标

本轮涉及 Tauri 壳、窗口 API 边界、桌面快捷键/全屏契约、Tauri CLI/API 与锁文件、构建产物忽略及文档；`Cargo.lock` 已新增。原生、前端、测试、环境/QA 和审查工作均为代理协作贡献；本报告只汇总已核验的结论。交付保留在本地分支，不推送 GitHub。

| 类型 | 文件 | 用途 |
| --- | --- | --- |
| 新增 | `src-tauri/Cargo.toml`、`Cargo.lock`、`build.rs`、`src/lib.rs`、`src/main.rs` | 原生入口、精确依赖锁定、单实例与窗口状态 |
| 新增 | `src-tauri/tauri.conf.json`、`capabilities/main.json`、`icons/` | 窗口、严格 CSP、最小全屏能力、NSIS `embedBootstrapper` 与应用图标 |
| 新增 | `src/lib/platform.ts`、`platform.test.ts` | 唯一桌面识别入口及测试 |
| 新增 | `src/components/typing/DesktopIntegration.test.tsx`、`typingShortcutBindings.test.ts` | 原生/网页全屏与快捷键契约测试 |
| 修改 | `src/components/typing/ImmersivePracticeLayout.tsx`、`typingShortcutBindings.ts` | 桌面全屏 API 懒加载，桌面 Ctrl+N／网页 Alt+N |
| 修改 | `package.json`、`package-lock.json`、`.gitignore`、`eslint.config.mjs` | Tauri 脚本/依赖、Vite 安全补丁、生成物排除 |
| 新增/修改 | `docs/DESKTOP.md`、本报告、`docs/screenshots/desktop-phase2/`、`README.md`、`MANIFEST.md` | 使用、验收边界、截图与文件职责 |
| 删除 | 无 | 原有功能和预先存在的 `Temp/` 保留 |

与已提交 `8b68922` 的同口径基线比较：代码行使用 PowerShell 非空行统计，前端 gzip 使用 .NET GzipStream。基线在独立目录还原构建，未修改已提交分支。代码增删统计覆盖 `src/`、`src-tauri/` 及根构建配置（`.gitignore`、`package.json`、`eslint.config.mjs`），不含锁文件、文档与图标；前端 gzip 也不含 Rust 二进制或离线 WebView2 安装器。

| 指标 | Phase 1 提交 | 当前桌面版本 |
| --- | ---: | ---: |
| 原有生产代码文件／非空行 | 167 / 13,487 | 168 / 13,503 |
| 测试文件／非空行 | 112 / 10,914 | 115 / 11,048 |
| 原生配置及 Rust 文件／非空行 | 0 / 0 | 6 / 100 |
| 本轮代码增删（不计锁文件、图标与文档） | — | +303 / −5 行 |
| npm 运行／开发直接依赖 | 9 / 13 | 10 / 14 |
| Rust 直接运行／构建依赖 | 0 / 0 | 3 / 1 |
| 前端 JS gzip 总计 | 205,204 B | 209,623 B |
| 前端 CSS gzip 总计 | 34,050 B | 34,050 B |
| 前端 JS＋CSS gzip | 239,254 B | 243,673 B（+4,419 B） |
| 原生可执行文件 | — | 9,073,664 B |
| NSIS 安装器（当前 `embedBootstrapper`） | — | 3,938,077 B |
| NSIS 安装器（历史 `offlineInstaller`） | — | 219,833,871 B |

当前小包 3,938,077 B（约 3.76 MiB）相对历史 offline 包缩小 215,895,794 B（98.21%）；旧包约 209.65 MiB 的主要增量是离线 WebView2，不能把任一安装器体积归为网页 gzip 增长。当前 release exe SHA-256 为 `72BC68285EB9422A9B3D57FCF410541766EC54C5EB77FC4868BA82CA2A14C366`，当前安装后 exe 为 `5BC735BDC8BA4177FFE9CA1695BDE14148A10F6661FB5214EDD4AB5B44627B29`；本报告只记录两者实测不同，不宣称它们相同或推断本次差异原因。

## 原生视觉与验收边界

UI 截图工具多次发生 FrameArrived/window capture 超时，点击坐标也不可用；即使用户确认解锁后问题仍在。因此原生截图与多尺寸外观验收尚未完成，不伪造截图，不把 UIA 树或自动化交互记录表述为截图或完整键盘覆盖。

网页生产预览的 1100×760 和 900×600 回归截图仍只证明浏览器：单词输入、完成词卡、网页 `Alt+N`、无远程资源请求及当时控制台状态。它们不能替代原生窗口或安装验收。

2026-10-27 使用独立 Chrome Playwright 会话与回环生产预览补查了 [1920×1080](screenshots/desktop-phase2/web-1920x1080.png)、[1366×768](screenshots/desktop-phase2/web-1366x768.png)、[390×844](screenshots/desktop-phase2/web-390x844.png)。三档均无文档横纵溢出，课程菜单与底部按钮位于视口内；390 宽下实际打开了课程抽屉。网页 Alt+N 生词标记和 ability 输入后前进至 2/10 正常，控制台 0 error / 0 warning，请求仅指向本机预览地址。该浏览器会话和自建预览服务已关闭。上述是网页视口证据，不能替代原生截图、原生全屏或真机验收。

本轮分工：`phase2_native_build` 完成锁定构建、ESLint 生成物排除、开发启动与隔离安装/卸载；`phase2_final_verify` 完成 705 项回归、生产依赖审计及三档网页截图；`phase2_environment_qa` 核对系统、WebView2 和隔离存储路径；`phase2_runtime_qa_docs` 核验官方数据目录与原生验收资料；`phase2_native_review` 复核权限、锁文件、范围和 NSIS 二进制标记差异；`phase2_docs_finalize` 整理文档及指标。主线完成集成、有限原生 UIA 行为核对和三张网页截图的视觉复核。

## 未完成项与风险

- [x] 历史 offline 包已完成本机安装、启动、静默卸载和会话重启实证；当前 `embedBootstrapper` 小包已完成已有 Runtime 环境的安装/卸载、HKCU 卸载项和快捷方式创建/移除，且保留 AppData/profile。本次小包未启动应用；两项均不是干净 Windows 验收。
- [ ] 第二次启动仅一个 PID 已证实；“既有窗口已被视觉聚焦”尚未证实。
- [ ] 业务会话进度已确认跨重启保留；窗口尺寸/位置/最大化状态恢复、原生全屏、实际可听 TTS、完整键盘/退格覆盖仍未完成。
- [ ] `desktop:dev` 已实证加载；release 中快捷键无法打开开发工具仍未作真实交互验证。`devtools: false` 与无 Rust devtools feature 仅为静态配置/源码事实。
- [ ] 无干净 Windows 实证：Sandbox 不可用，Hyper-V 查询要求管理员；本轮未安装额外组件。
- [ ] `cargo fmt --check` 未运行，因为最小工具链没有 `rustfmt`/`cargo-fmt`；未为此新增安装。
- [ ] 严格 CSP 仍会阻断可选同步、网络导入和 Reader 远程音频；未来支持这些功能需单独的产品与安全决策。

## 测试计数说明

测试数是测试用例数，不是断言数，也不等同于仅运行 UI Vitest。`npm run verify` 顺序运行 lint、领域、服务、模块、Vitest 和生产构建。

历史文档记录为 219（145 + 9 + 12 + 53）；网页 Phase 1 开始前为 672（159 + 9 + 12 + 492），确认的 Phase 1 提交为 697（159 + 9 + 12 + 517），桌面契约测试后为 705（159 + 9 + 12 + 525）。因此 219→672 为此前累计 +453，219→697 为累计 +478，Phase 1 自身净增 25，桌面契约测试再增 8；不存在算术冲突。

| 阶段 | 领域 | 服务 | 模块 | Vitest | 合计 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 历史早期记录 | 145 | 9 | 12 | 53 | 219 |
| 网页 Phase 1 开始前 | 159 | 9 | 12 | 492 | 672 |
| 已确认网页 Phase 1 | 159 | 9 | 12 | 517 | 697 |
| 当前桌面工作树 | 159 | 9 | 12 | 525 | 705 |

`test.each` 的每行数据分别计为一个用例；多个断言不增加用例数。历史 219 是当时证据，并非声称当前环境重跑仍得相同数字。
