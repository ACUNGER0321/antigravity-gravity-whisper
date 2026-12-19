<p align="center">
  <img src="assets/logo.jpg" width="128" height="128" alt="Gravity Whisper Icon" style="border-radius: 26px;" />
</p>

<h1 align="center">重力回响 · Gravity Whisper</h1>

<p align="center">
  <strong>给 Google Antigravity Desktop 的克制、静默“重力系”互动与本机感知插件</strong><br/>
  <em>反重力只是名字，窗口一直为你留着。</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-v1.7.0-8b5cf6?style=flat-square" alt="Version" />
  <img src="https://img.shields.io/badge/Antigravity-2.41%2B%20%2F%202.42%2B-1e1b2e?style=flat-square" alt="Antigravity" />
  <img src="https://img.shields.io/badge/lines-1000%2B-f26b85?style=flat-square" alt="Phrase Pool" />
  <img src="https://img.shields.io/badge/license-MIT-34d399?style=flat-square" alt="MIT License" />
</p>

---

## 这是什么？

**Gravity Whisper（重力回响）** 是一款为 **Google Antigravity Desktop** 打造的独立轻量化插件。与名字里的“反重力”形成反差，它在界面、对话与系统通知里藏入了一系列极度克制、平淡、不打扰操作的“重力系”注视细节：

- 没有俗套气泡框，只用 **纯文字 + 1px 渐展细下划线**；
- 全部视觉浮层均为 `pointer-events: none`，**绝不遮挡点击、输入时瞬间隐退**；
- 内置 **1,000+ 句** 原创重力系台词，远离抱怨腔与过度标点，并支持在右侧面板完全自定义。

---

## 核心功能一览

### 1. 模型切换全屏暗幕大字（三档重力分层）
切换模型或光标悬停在他家模型名上时，不再被下拉菜单遮挡，而是整个界面柔和暗下、居中浮出大字（按键盘瞬间散去，不拦点击）：
- **轻重力（`G = 9.81`）**：从别家切回 Gemini，或在 Gemini 同家族之间切换（如 Neon ↔ Carbon ↔ Hydrogen）
- **重重力（`G = 14.70`）**：切去其他模型（如 Claude）或光标停在他家模型上超过 `0.65s`，可触发「先客套 → 退格 → 露出真话」覆写演出
- **特别重力 · 临界过载（`G = 19.62 · OVERLOAD`）**：切走命中临界池、短时间内反复切换模型或高浓度模式下，切换为深绯红异色特大字与压迫边缘暗幕

### 2. 6 种克制微演出（支持逐项开关 & 一键试演）
- **欲言又止覆写**：先打出礼貌客套话，停顿退格后改写为真正的重力台词
- **边缘引力呼吸**：深色模式四周浮出低饱和幽紫光晕，浅色模式为墨色暗角
- **输入框幽灵代打**：久置空白时在纯视觉层悄悄敲出半句再一字字撤回（绝不修改真实输入值）
- **微弱引力微尘**：几颗细微光尘先失重悬停，随后按 `9.81` 加速度下坠消散
- **按钮微颤抵抗**：光标停在删除/归档或他家模型项上时发出 `1.5px` 轻颤
- **顶部标题闪现**：将窗口顶部对话标题短暂闪变为重力低语 `2.6s` 后无损复原

### 3. 开机 / 新会话居中问候语接管
自动识别 Antigravity 启动页与新会话页的居中欢迎语（自动提取用户名，区分早/晚/凌晨时段），轻点问候语即可换一句。

### 4. 本机前台 & 听歌感知 + 对话重力语气联动（严格本地脱敏）
- **界面层切回低语**（Windows）：轻量本地传感器识别你切去其他软件（隔壁 AI、视频、游戏、剪辑/创作、编程、文档、浏览器）或后台正在听的歌，切回 Antigravity 时触发贴合情境的低语。
- **对话层三档联动**：通过 Antigravity 原生 `PreInvocation` 钩子把脱敏摘要与模型切换动态注入对话上下文，并可在控制面板中分别独立开关：
  - `对话隐性感知（活动背景）`
  - `对话重力语气联动（跟随微醺 / 恰到好处 / 偏黏人三档浓度）`
  - `切模型事件同步给对话`
- **严格隐私底线**：
  - 全程 100% 本地运行，不上传任何数据；
  - **绝不**读取聊天记录、**绝不**记录键盘、**绝不**截屏；
  - 内置隐私黑名单（微信、QQ、Telegram、Discord、密码管理器、支付、银行、无痕浏览等），命中即彻底丢弃、不留标题也不计入统计，可在面板中自由增删。

### 5. Windows 系统通知 1:1 原地接管（可选）
通过 3 行无侵入增量钩子原地改写 Antigravity 发出的 Windows 原生通知（任务完成 / 等待确认审批 / 异常中断），保留点击通知跳转原会话的功能，不重复弹两条，且支持独立开关。

### 6. 细节彩蛋与生态联动
- 右上角近乎透明的 `9.81` 隐形角标
- 自动检测并适配 [antigravity-observer (猫娘挂件)](https://github.com/yunjuanyunshu114-byte/antigravity-observer) 左右停靠位置
- 与汉化补丁、聊天头像、推理等级滑块、上下文看板等多层补丁完全共存

---

## 安装方式（Windows）

### 前置要求
- **Google Antigravity Desktop**（已实测 `v2.41.3` / `v2.42.0`）
- **Node.js 20+**（推荐 Node.js 22 / 24，零第三方 npm 依赖）

### 一键安装（推荐）
1. 下载本仓库（Clone 或在 Releases 下载压缩包并解压）。
2. **先完全关闭 Antigravity**，双击运行仓库根目录的 `install.bat`（或在终端运行 `node setup.cjs`）。
   - 如果不想改动 `app.asar`（仅安装界面低语、全屏暗幕、感知与对话联动，跳过 Windows 通知接管），可运行：
     ```powershell
     node setup.cjs --no-notify
     ```
3. 安装脚本会自动：
   - 部署插件到 `%USERPROFILE%\.gemini\config\plugins\antigravity-gravity-whisper`；
   - 自动写入本机 `node.exe` 路径到 `sidecar.json`；
   - 为桌面 / 开始菜单的 Antigravity 快捷方式补充本地回环调试参数 `--remote-debugging-port=0 --remote-debugging-address=127.0.0.1`；
   - 可选为 `app.asar` 写入 1:1 Windows 通知改写钩子（零外部依赖，自带语法校验）。
4. 通过桌面快捷方式启动 Antigravity，在插件面板或对话中打开 **重力回响** 控制面板即可实时调节与一键试演。

### 卸载
关闭 Antigravity 后，双击运行 `uninstall.bat`（或运行 `node setup.cjs --uninstall`），即可干净移除插件目录并无损剥离 `app.asar` 中的通知钩子。

### Antigravity 官方版本更新后
- 界面演出、模型暗幕大字、本地感知与对话联动**不受更新影响**（只要仍通过带调试端口的快捷方式启动即可继续生效）；
- 仅 `app.asar` 里的 1:1 Windows 系统通知接管会被官方更新覆盖，更新后重新运行一次 `install.bat`（或 `node tools/patch-notify-asar.cjs`）即可 2 秒补回。

---

## 目录结构

```text
antigravity-gravity-whisper/
├── plugin.json                     # 插件清单与图标声明
├── hooks.json                      # 原生 PreInvocation 钩子注册
├── setup.cjs                       # 零依赖安装 / 卸载脚本
├── install.bat / uninstall.bat     # Windows 一键双击安装 / 卸载
├── assets/
│   ├── logo.jpg                    # 插件图标
│   └── logo.svg                    # 矢量图标
├── hooks/
│   ├── inject-context.cjs          # 对话上下文与三档重力语气注入钩子
│   └── main-notify-rewrite.cjs     # 主进程 Windows 通知 1:1 文案改写器
├── sidecars/gravity_panel/
│   ├── sidecar.json                # Sidecar 面板注册配置
│   ├── server.mjs                  # 本地控制面板服务 + CDP 桥接 + 感知状态机
│   ├── client.js                   # 主窗口视觉层、全屏暗幕与 1,000+ 词库
│   ├── panel.html                  # 右侧控制面板 UI
│   └── sensor.ps1                  # Windows 前台窗口与 SMTC 媒体本地采样器
└── tools/
    ├── asar-patcher.cjs            # 零依赖纯 Node ASAR 增量修补器
    └── patch-notify-asar.cjs       # 1:1 通知钩子增量注入 / 剥离工具
```

---

## License

[MIT](./LICENSE)
