# 2026-10-12 打字界面细化：证据记录

**状态：本地 UI 测试范围通过；完整参考成分卡和真实设备验收仍 blocked。**

## 已归档的事实

- 固定字母格、手动单词的搭配／例句拼写后品读、居中句子答案卡，以及首页 1120 px 共轴布局已由实现线程完成。
- 已记录的自动化结果为：451 tests（domain 157、server 9、modules 12、Vitest 273／47 files），以及 lint、TypeScript 和 Vite production build（1,681 modules）通过；独立审阅为 ACCEPT。
- 本轮浏览器路径在原 `127.0.0.1:4197` 正常 UI 完成：10 词和 `ability` 重试后返回首页，选择句子；第一句答案一致并进入答案卡，第二句故意错误并显示参考表达。两种结果均显示“成分待审核”，没有角色卡。下一句按钮的焦点返回及 Enter 聚焦第二题 textarea 已实际观察。
- 手动单词原主作答失败保留，且不改变 SRS；本轮不把该行为冒充为真实设备验收。
- 本轮已修正：header/main 错轴、首页按钮拉满、滚动 input 焦点框裁角、品读边缘缺少 padding／重复成分，以及关闭偏好后焦点丢失。

## 视觉证据

主要对比图：[comparison-reference-current.png](screenshots/typing-ui-refinement/comparison-reference-current.png)。它以用户给定参考图和当前真实浏览器 PNG 并排，包含输入、课堂、答案、首页的全幅和重点局部。课堂与答案一行明确标注为“参考图与当前 390 × 844 响应式视口”，不作为逐像素或桌面尺寸比较。

主线程已查看对比图与四张最终全幅截图：在本地 UI 测试范围内，布局、字号层级、间距、控件和图标通过；字母格溢出按设计保留，首页轴线与按钮比例已修正，手机句子卡和上下文可见。

| 当前截图 | 实际 PNG 尺寸 | 用途与边界 |
| --- | --- | --- |
| `current/word-overflow-final.png` | 1280 × 800 | 8 字母固定格溢出状态的桌面证据。 |
| `current/word-long33-final.png` | 1280 × 800 | 33 字符固定格的桌面证据。中途编辑属于实际互动／DOM 观察，不由单张静图单独证明。 |
| `current/word-grid-mobile390-final.png` | 390 × 844 | 手机字母格内部滚动、无整页横向溢出。 |
| `current/sentence-classroom-mobile390-final.png` | 390 × 844 | 句子第一题输入态。 |
| `current/sentence-answer-mobile390-final.png` | 390 × 844 | 第一题正确后的英文整卡、中文下方和“成分待审核”。 |
| `current/sentence-next-mobile390-final.png` | 390 × 844 | 下一句 textarea 聚焦态。 |
| `current/sentence-wrong-mobile390-final.png` | 390 × 844 | 第二题错误后的参考表达和下一句操作。 |
| `current/home-default1280-final.png` | 1280 × 800 | 可作为完整桌面首页布局基准。 |
| `current/home-desktop-final.png` | 2292 × 1469 | 请求宽屏后的采集结果；不能称为 2560 宽截图。 |
| `current/home-wide1920.png` | 1685 × 1080 | 请求宽屏后的采集结果；不能称为 1920 宽截图。 |

首页 DOM 已记录 header/main 同为 1120 px 轴，2560 请求场景左边界为 841.33 px，主按钮为 136 px。由于宽屏 PNG 被采集工具缩窄，1280 × 800 的完整首页图才是本轮可用的视觉基准。

## 本地视觉审阅范围

1. 输入：8 字母与 33 字符固定格、溢出和中途编辑的互动状态保持可用。
2. 句子：正确与错误答案卡、参考表达、下一句焦点和待审核成分边界可见。
3. 响应式：390 宽句子卡与上下文可见，字母格内部滚动而页面没有横向溢出。
4. 首页：1120 px 共轴和 136 px 主按钮比例在本地截图与 DOM 检查中成立。
5. 控件：层级、间距、图标、关闭偏好后的焦点返回和输入滚动焦点框均经本地审阅。

本轮 P2 修复为 header/main 错轴、首页按钮拉满、滚动 input 焦点框裁角、品读边缘缺少 padding／重复成分，以及关闭偏好后焦点丢失。

## 明确未验收

- 句子浏览器操作本轮实际维持在 390 × 844：工具的 1280／desktop viewport 设置没有生效。不得将名称含 `1280` 或 `desktop` 的句子源文件当成桌面验证。
- 真实 Chrome／Edge、Windows 缩放、实体／手机 IME 和软键盘、音效听感与 TTS 质量未验收。
- 所有例句分析仍为 `reviewed:false`；没有伪造角色、人工审核信息或音标。已审核数据才可展示分组成分卡的行为属于自动化测试证据。
- 本报告不宣称此前第二阶段的所有真实设备或浏览器检查已经完成。

## 归档范围

`docs/screenshots/typing-ui-refinement/references/` 保存五张用户参考 PNG；`current/` 保存本轮真实 QA PNG；对比图由这些已归档图像生成。原始基线快照为 `<TEMP>/Lexora_baseline_snapshot_20261012_192734_461_5cd831f7edad462bbb36748cc4c3443f`，主线程已核对 131 个原文件零缺失、授权路径外零变化；分支和 HEAD 未变。本轮未提交、推送或创建 PR。
