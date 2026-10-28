# Lexora Windows 桌面端（Tauri 2）

本文是 Windows 桌面端的操作说明和验收边界。截至 2026-10-27，Phase 2 已生成并验证可构建的 Windows 安装包，完成有限原生运行、安装和会话重启实证；它**尚未完成全部运行时、视觉和干净系统验收，不可标记为发布就绪**。

## 已确认的范围与构建身份

- 用户已于 2026-10-27 确认应用名为 `Lexora`、标识为 `com.xhwe.lexora`。生产 origin 为完整的 `http://tauri.localhost`；发布后不得随意改动标识或 origin，否则旧 `localStorage` 记录可能对新应用不可见、表现为丢失（并不必然物理删除），必须提供显式迁移，不能借此改用 `useHttpsScheme`。
- 窗口初始大小为 1100 × 760，最小为 900 × 600；配置单实例及窗口尺寸、位置、最大化状态恢复。
- 原生全屏仅由两项窗口能力暴露；开发工具默认关闭。未配置文件系统、Shell、HTTP、更新器或服务端资源权限。
- Windows 打包目标为 NSIS current-user 安装，使用内嵌 WebView2 引导程序（`embedBootstrapper`）；没有 MSI 或自动更新配置。
- 生产 CSP 保持严格。可选同步/网络导入与 Reader 远程音频不在当前桌面支持范围，不能因菜单存在而视作已兼容。
- normal 打字练习默认关闭首字母提示（默认空槽）是既有产品策略，不是本轮回归；设置中的“显示提示字母”仍可开启，normal 模式开启后显示灰色首字母，关闭后保持空槽。

已在本机完成 `npm run desktop:build -- -- --locked`（退出码 0）。产物如下，哈希用于识别本次已验证构建，不是签名或发布证明：

| 产物 | 路径 | 大小 | SHA-256 |
| --- | --- | ---: | --- |
| 原生可执行文件 | `src-tauri/target/release/lexora.exe` | 9,073,664 B（约 8.65 MiB） | `72BC68285EB9422A9B3D57FCF410541766EC54C5EB77FC4868BA82CA2A14C366` |
| NSIS 安装器 | `src-tauri/target/release/bundle/nsis/Lexora_1.0.0_x64-setup.exe` | 3,938,077 B（约 3.76 MiB） | `A047A283D880D57943D791F56BBD73C9DE8F9D8B3110F9C9A65F1356E26AC6CF` |
| Rust 锁文件 | `src-tauri/Cargo.lock` | 115,188 B | `C44262357DC15B21DA366AEEE5F23F004066ACBE695181BC6F3F938E4107D4CF` |

新安装器较旧 `offlineInstaller` 产物 219,833,871 B（约 209.65 MiB，SHA-256 `EC11802F1D0490DCE5844874090AB91459215AF6DC10464A2F7C10930429FE74`）缩小 215,895,794 B（98.21%）。旧包的大部分体积为离线 WebView2；两种安装器体积均不应与前端 gzip 体积混为一谈。

本轮同口径代码增删为 +303 / −5 行，统计覆盖 `src/`、`src-tauri/` 及根构建配置（`.gitignore`、`package.json`、`eslint.config.mjs`），不含锁文件、文档与图标；完整对比表见 [Phase 2 状态报告](DESKTOP_PHASE2_STATUS.md)。

本次小包安装后的可执行文件为 9,073,664 B，SHA-256 `5BC735BDC8BA4177FFE9CA1695BDE14148A10F6661FB5214EDD4AB5B44627B29`。它与构建目录 release 文件的哈希不同；本报告只记录实测哈希，不将二者表述为相同文件。旧 offline 安装器曾确认由 Tauri NSIS patch 写入 3 字节 bundle 类型标记（`UNK`→`NSS`），该历史结论不替代本次小包的二进制差异审查。

## 本机环境与命令

本次实际使用环境为 Node.js 24.14、Rust/cargo 1.99.1 stable MSVC、Visual Studio Build Tools 17.14.37824.6、Windows SDK 10.0.26100.0 和 WebView2 Evergreen 155.0.4283.62。已具备这些前置条件的机器可在项目根目录运行：

```powershell
npm ci
npm run desktop:dev
npm run desktop:build -- -- --locked
```

`desktop:dev` 启动前端开发服务器和原生窗口；`desktop:build` 在 `src-tauri/target/release/bundle/nsis/` 生成安装器。首次或依赖变化后的 Cargo 构建会更新 `src-tauri/Cargo.lock`，应审阅该锁文件后再纳入版本控制。

`cargo fmt --check` 本轮未运行：当前最小 Rust 工具链没有 `rustfmt`/`cargo-fmt`，本轮不因此额外安装组件。该事实不影响已成功的锁定构建，但也不是格式检查通过的证据。

`embedBootstrapper` 会内嵌小型引导程序：已有 WebView2 Runtime 时检测并跳过；缺 Runtime 时需要联网下载与 CPU 匹配的 Runtime。当前配置未额外设置 minimum 更新要求；离线且缺 Runtime 时引导会失败，NSIS 将以非零退出/Abort 结束。构建阶段也可能下载引导器。安装器为获取 Runtime 的联网行为不等于应用上传学习数据；完全离线部署须预先离线安装 Runtime。该“缺 Runtime + 无网络”冷启动情景未通过卸载本机 Runtime 实测。[Tauri Windows 安装器](https://v2.tauri.app/distribute/windows-installer/)、[webviewInstallMode 配置](https://v2.tauri.app/reference/config/#webviewinstallmode) 与 [Microsoft WebView2 分发说明](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution) 提供相应参考。

## 已运行的原生实证

以下仅覆盖所列行为：

- release 可执行文件启动并加载 `http://tauri.localhost/#/`；界面显示桌面快捷键 `Ctrl+N`。
- 在专用 `WEBVIEW2_USER_DATA_FOLDER`（`<TEMP>/Lexora_phase2_20261027/qa-webview`）中，UIA 可向输入框写入 `ability`；答题后自动进入下一题（2/10）。
- 按 `Ctrl+N` 后界面显示“已添加本地练习生词”标记。
- 再次启动后只保留一个同 PID 进程；Alt+F4 可正常关闭窗口。
- 先前 release UIA、`Ctrl+N` 与第 3/10 题会话重启持久化证据均早于本次安装模式切换，仍有效，但不构成本次小包的完整原生 QA。
- 本次 `embedBootstrapper` 小包在已有 WebView2 的 QA 环境安装及静默卸载均退出码 0，目录为 `<TEMP>/Lexora_phase2_20261027/bootstrapper-installed/Lexora`；HKCU 卸载项、开始菜单和桌面快捷方式均按预期创建、移除，应用数据/profile 保留。本次小包 QA 没有启动应用。
- `npm run desktop:dev` 的 Rust debug 构建在 1 分 18 秒后成功启动；`127.0.0.1:5173` 服务和 `http://localhost:5173/#/` 的原生窗口、正常打字 DOM 与 `Ctrl+N` 均有实证。

这些是 UI 自动化与进程层证据：第二次启动的“聚焦既有窗口”视觉效果尚未证实，UIA 树不是截图，也不构成完整键盘覆盖。

## 数据、Origin 与网络边界

桌面 origin 为 `http://tauri.localhost`，与浏览器开发服务器、浏览器配置文件的 `localStorage` 相互隔离。浏览器已有记录不会自动迁入桌面端；本地 JSON 备份是手动迁移入口，未实现自动迁移，也不应为此改用 `useHttpsScheme`。

核心离线练习仍在当前范围内。若未来需要同步、链接导入或远程音频，必须先作产品和安全决策，再最小化扩展 CSP 与能力模型。

## 仍须完成的验收

- [x] 旧 offline 包已完成本机安装、启动、静默卸载及会话重启实证；新 `embedBootstrapper` 小包已完成既有 Runtime 环境的安装/卸载、HKCU 卸载项和开始菜单/桌面快捷方式创建与移除实证，但本次未启动应用。两者均是隔离 QA 环境，不是干净 Windows。
- [ ] 业务会话进度已确认跨重启保留；仍需覆盖窗口尺寸/位置/最大化状态恢复、全屏状态读取/切换及其他存储行为。
- [ ] 验证 Windows TTS 可用声音。
- [ ] 取得原生应用的可用截图并完成外观验收。当前窗口/帧截图工具超时、点击坐标不可用；没有原生截图，不应以 UIA 树替代。
- [ ] 在干净 Windows 上安装、启动、卸载，并重复核心学习、备份导入、窗口与声音测试。当前无可用 Sandbox，Hyper-V 查询需要管理员权限；本轮未安装额外组件，故干净系统未测。

网页截图只能证明浏览器回归，不能替代上述原生验收。完整证据、指标、Web 验证和历史测试计数见 [Phase 2 状态报告](DESKTOP_PHASE2_STATUS.md)。

`devtools: false` 和未启用 Rust devtools feature 是配置/源码静态事实；release 快捷键无法打开开发工具尚未作真实交互验收，不能据此扩大表述。

Tauri 配置、能力、单实例、窗口状态、图标与 Windows 安装器的官方参考分别见 [配置](https://v2.tauri.app/reference/config/)、[Capabilities](https://v2.tauri.app/security/capabilities/)、[single-instance](https://v2.tauri.app/plugin/single-instance/)、[window-state](https://v2.tauri.app/plugin/window-state/)、[图标](https://v2.tauri.app/develop/icons/) 和 [Windows 安装器](https://v2.tauri.app/distribute/windows-installer/)。
