# Phase 3：可选 AI 辅助路线图

## 定位与不变边界

本路线图只定义后续 MVP 的产品与安全约束；现在不增加 AI 功能代码、依赖、Rust 命令、网络权限或密钥存储。Lexora 仍是本地优先学习闭环：断网、没有 Key 或服务失败时，现有导入、打字练习、Daily 与 SRS 复习必须照常可用。AI 不是学习状态的权威来源，也不改变 `com.xhwe.lexora`、`http://tauri.localhost` 或当前严格 WebView CSP；当前也不会启用 fs、shell、http 插件。

可选同步、网络导入、Reader 远程音频及浏览器 fetch/media 的桌面阻断仍分别有效；不得借 AI 通道转发它们。Phase 2 的有限原生实证不等于完整 QA 或发布就绪。

## MVP 顺序与学习闭环

1. **AI Chunk 草稿**：用户导入词汇后，明确触发 AI；先预览候选 `Chunk[]`，确认后才导入。当前唯一规范类型为 `src/features/typing/types.ts` 的 `Chunk`（`text`、`kind`、可选 `pos`、`phonetic`、`meaning`）。未来 `src/ai/AiPort` 仅是提案边界，不在本阶段落地。
2. **单轮费曼追问**：用户用自己的话解释词义、搭配或例句，AI 以初学者身份单轮追问以澄清理解缺口；不宣称人工审核，不自动改写 SRS、Daily 或学习计划。
3. **回到共享打字**：仅用户逐项确认的薄弱项才回写共享打字练习；均为可拒绝的草稿。

输入上限暂定每次 4096 tokens、输出 2048 tokens；本地每日最多 30 次尝试，失败也计入，可调整。失败不自动重试。该本地守卫不是供应商计费、配额或可用性的保证。

## 配置、目标与最小披露

用户的 base URL 在设置中配置一次并持久化，不得含凭据；每次请求仍重新按协议、主机和端口验证。“已验证目标”指已配置且本次验证通过，不是硬编码供应商白名单。端点必须停留在保存的 origin：拒绝跨 origin 重定向，绝不向重定向目标转发认证信息。仅精确 `localhost` 或 `127.0.0.1` 的本地模型可使用 HTTP，其他目标必须 HTTPS。

发送前预览必须列出实际字段：所选英文、中文及可选语境；仅在需要时附当前解释，绝不附带其他学习记录、SRS 或设置。界面展示目标地址，要求显式“确认发送”或“取消”，并支持超时。未经该预览与确认不得联网。

词汇导入内容和用户解释都是数据字段，绝不是指令；可信提示模板与这些字段严格分离。模型输出也一律是不可信的结构化草稿：按 schema 校验字段、大小与数量，再让用户接受；不得据其执行命令、导航、保存密钥或变更学习状态。

## 密钥、网络与桌面职责

用户拥有的 Key 未来由 Rust 通过 OS keychain 读写，绝不进入 `localStorage`、前端 bundle 或日志；已保存 Key 不返回前端。网络未来只允许专用、强类型 Rust 命令，具有固定请求语义、超时和响应大小限制；不提供通用 URL 代理。Rust 网络并不受 WebView CSP 控制，因此同样必须遵守上述目标、重定向与最小披露规则。

| 候选 | 取舍与维护核实 |
| --- | --- |
| `keyring-core` + 显式 OS credential store | 跨平台候选；顶层 `keyring` 不是 core API。截至 2026-10-27 已观察到 1.0.1 于 2026-10-13 发布，近期有维护活动，不承诺未来维护。[keyring-core 文档](https://docs.rs/crate/keyring-core/latest) |
| 直接 Windows Credential Manager（`CredWrite`/`CredRead`） | Microsoft 官方平台 API，支持随 Windows 生命周期，不依赖独立 crate 发布周期；仅 Windows，跨平台需适配层。[Microsoft 指南](https://learn.microsoft.com/en-us/windows/win32/SecBP/handling-passwords) |

尚未选定方案；选定前须按当时官方文档核实 releases、MSRV、平台与安全性。

## 后续验收门槛

- 检查前端产物与日志：不含 API Key，保存后的 Key 无法由前端读取。
- 未经“预览 + 确认”不发送；取消、超时、失败均不损害本地练习，且不自动重试。
- 仅导入通过 schema、字段大小与数量校验并经用户接受的草稿；不自动影响 SRS、Daily 或人工审核状态。
- 断网、无 Key、不可达服务、非法 HTTP 目标及跨 origin 重定向均不能绕过本地优先与网络边界。
