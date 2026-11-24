<div align="center">

<img src="App/assets/icon-128.png" alt="WBSplash 山湖窗景图标" width="96">

# WBSplash

**从一抹颜色，找到下一片风景。**

小窗口里的壁纸图库 · Unsplash 与本地照片 · 为 Windows 和 macOS 分别设计

[下载应用](https://github.com/woofww/WBSplash-Updates/releases/latest) · [更新记录](Doc/Release-notes.md) · [使用指南](#首次使用) · [开发指南](#本地开发)

![Windows x64](https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square)
![macOS Apple Silicon](https://img.shields.io/badge/macOS-Apple%20Silicon-333333?style=flat-square)
![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square)

</div>

WBSplash 是一款桌面照片与壁纸应用。默认 **960 × 680** 的小窗口，让照片成为主角：浏览时保持安静，悬停时靠近一点，点开后再了解作品与摄影师。你可以从 Unsplash 发现风景，也可以浏览自己的本地图库。

源码保存在私有仓库；[公开分发仓库](https://github.com/woofww/WBSplash-Updates)只提供安装包、更新清单与版本说明。

## 目录

- [下载与安装](#下载与安装)
- [界面预览](#界面预览)
- [功能亮点](#功能亮点)
- [首次使用](#首次使用)
- [两个系统，两种表达](#两个系统两种表达)
- [自动更新](#自动更新)
- [数据与隐私](#数据与隐私)
- [常见问题](#常见问题)
- [本地开发](#本地开发)
- [构建与发布](#构建与发布)
- [项目结构与文档](#项目结构与文档)

## 下载与安装

前往 **[Releases](https://github.com/woofww/WBSplash-Updates/releases/latest)** 下载已发布版本；Windows 与 macOS 安装包及签名更新清单在双平台构建与校验完成后统一发布。

| 系统 | 安装包 | 安装方式 |
| --- | --- | --- |
| Windows x64 | `*-setup.exe` | 运行安装向导；当前默认按用户安装至 `%LOCALAPPDATA%\WBSplash` |
| macOS Apple Silicon | `*_aarch64.dmg` | 打开磁盘映像，将 WBSplash 拖入“应用程序” |

Windows 依赖 WebView2 Runtime，缺失时由安装程序引导安装。当前没有提供 Intel Mac、Windows ARM64 或 Linux 安装包。

> macOS 包使用 ad-hoc 签名，尚未 Apple 公证；Windows 尚未配置 Authenticode 签名。系统可能提示无法验证开发者。Tauri 更新签名用于验证应用更新，不替代操作系统的开发者签名或公证。

## 界面预览

以下均为 **Windows · 0.4.2 本地构建 · 浅色模式**的实际窗口截图，使用在线 Unsplash 照片。macOS 使用独立样式，实机截图待补。

### 让照片成为主角

![Windows 精选图库：紧凑的照片网格与一体化工具栏](Doc/images/windows-gallery-042.jpg)

### 从主题、颜色和画幅出发

![Windows 发现入口：主题、颜色与画幅组合筛选](Doc/images/windows-discovery-042.jpg)

### 点开，再看作品与摄影师

![Windows 照片详情：大图、摄影师信息、设为壁纸与保存原图](Doc/images/windows-photo-042.jpg)

图示摄影作品来自 Unsplash；详情图摄影师为 Pietro De Grandi。截图仅用于展示应用界面。

### 每次体验更新，一张专属明信片

![Windows 0.4.2 专属更新卡片：先看见，自然清晰](Doc/images/windows-release-042.jpg)

## 功能亮点

### 看风景，也看创作

0.5.0 重新整理了作品标题、摄影师与原始尺寸。在详情中展开“拍摄信息”，可参考摄影师公开的相机、焦距、光圈、快门、ISO 与地点。信息按需读取，缺失字段不补造，失败可原位重试；本地照片暂不解析 EXIF。

“桌面预览”复用已加载的照片，按当前显示器比例模拟 Windows 11 任务栏或 macOS 菜单栏与悬浮 Dock，支持填充和适应。系统元素是示意，不读取真实桌面图标，也不会修改桌面。设置内可查看摄影主题更新页、版本记录与待讨论的路线图。详见[照片详情与路线图](Doc/照片详情与路线图.md)。

### 按颜色，发现风景

在“发现”中组合主题、颜色和画幅：例如 **海岸 · 蓝 · 竖屏**。主题包括风景、海岸、建筑、极简、抽象、纹理；精选与发现分别保留本次会话的浏览位置。颜色筛选用于在线 Unsplash 搜索，首版不分析本地照片颜色。

### 把合集留在眼前

导入 Unsplash Collection 链接或编号，以合集自身的照片作为可点击封面。旧记录按需补齐封面，空合集或封面加载失败时也保留入口。官方 Topic 入口同样保留在“发现”中。

### 浏览轻一点

0.4.2 改为默认自动清晰预览：点击立即展开已有缩略图，随后自动接上匹配窗口与DPI的清晰图片。大窗口详情不再受860像素宽上限限制，图库按可视区域连续补足；严格省流仍可选择，失败保留当前照片。等比展开、拖动回弹与关闭连续衔接，配有“先看见，自然清晰。”专属更新卡片。详见[渐进清晰预览](Doc/渐进清晰预览.md)。

- **按需加载**：图片进入视口附近才请求，最多同时加载 3 张；滚动自动翻页可以关闭。
- **省流量预览**：浏览不请求原图，缩略图和详情分别使用适合显示的尺寸。
- **一秒悬停预览**：复用已有缩略图；移开、滚动、点击或按 Esc 收起。
- **保留浏览现场**：同查询刷新保留已有照片，返回常用视图时恢复已加载页与位置。
- **失败原位重试**：单图失败在原处重试；网络异常保留图库，等待你选择“重试”或“稍后”。

### 好照片，留在桌面

添加本地文件夹并浏览子目录；也可补充添加单张文件。照片详情支持保存原图、另存为和设为桌面壁纸；保存后可打开所在文件夹。

原图默认下载到系统 **图片 / WBSplash**，重名时自动避让。缓存管理保留你的源图、下载照片、密钥和偏好。

## 首次使用

1. **浏览本地照片**：打开“本地图库”，添加文件夹，无需 Unsplash 密钥。
2. **连接 Unsplash**：在设置中导入自己的 **Access Key**，不需要 Secret Key。已导入时显示脱敏状态，更换前先移除旧密钥。
3. **开始发现**：关键词搜索，或在“发现”中选择主题、颜色与画幅；在“我的合集”导入 Collection 链接/编号。
4. **打开照片**：点击查看大图、作品信息与摄影师，再选择保存或设为壁纸。
5. **调整偏好**：按需要关闭滚动自动加载、省流量预览或启动后自动检查更新。

标准卡片支持点击框外、Esc 和关闭按钮；从框内拖到框外不会误关。

## 两个系统，两种表达

| | Windows | macOS |
| --- | --- | --- |
| 设计方向 | Fluent，小窗口、紧凑导航与系统字体 | Liquid Glass 方向，独立工具栏、SF 系统字体与菜单 |
| 原生材质 | Acrylic；系统关闭透明或高对比度时回退实色 | 接入 `NSGlassEffectView`；不支持时回退 vibrancy，降低透明度或增强对比度时回退实色 |
| 窗口 | 一体化工具栏，空白处拖动、双击最大化/还原 | 原生交通灯与独立窗口配置 |
| 验收边界 | 已运行 Windows WebView 集成测试；另一台设备材质缺失待排查 | 构建与签名检查不代替 Mac 实机材质和交互验收 |

共享照片与业务逻辑，平台样式分别维护。WebView 内控件仍为自绘，不能等同于原生 WinUI 或 AppKit 控件。动画遵循系统“减少动态效果”偏好。

0.4.0 新增外观设置与专属更新卡片：浅色、深色、跟随系统，窗口毛玻璃开关，以及深色高对比度。偏好保存在本机，系统辅助功能优先；详细边界见[外观与主题](Doc/外观与主题.md)。

## 自动更新

应用启动约 10 秒后检查版本，也可在设置中手动检查。发现更新后显示提示，**由你确认下载安装**；更新前校验签名和签名绑定的版本号，升级后显示本版更新卡片。

- 客户端通过公开更新仓库获取对应系统和架构的更新包，**不需要 GitHub 账号或更新令牌**。
- 当前 Windows 与 macOS 共用版本发布节奏，尚未拆分独立更新通道。
- 网络失败可以手动重试；开发版禁止安装更新。
- 0.1.0 没有更新入口，需要先手动安装支持更新的版本。
- 历史版本回退“时光机”尚未实现。

## 数据与隐私

| 数据 | 存放与处理 |
| --- | --- |
| Unsplash Access Key | Windows 凭据管理器 / macOS 钥匙串；前端不接收真实密钥，不写入日志或安装包 |
| 本地目录、合集记录 | Tauri 应用配置目录 |
| 缩略图、预览与请求元数据 | 应用缓存目录的 `Images/`、`Metadata/`；可在应用中清理 |
| 下载照片 | 系统图片目录下的 `WBSplash/`，或“另存为”指定位置 |
| Windows 壁纸副本 | 配置目录 `Wallpapers/` 内的 BMP，清缓存不会删除 |

缓存清理仅统计和处理应用管理的上述两类缓存，**不包含系统 WebView 网络缓存**。本地扫描不跟随符号链接或目录联接；支持 JPG、PNG、WebP，递归最多 8 层、每次最多 500 张，并限制目录项数量、单图大小和解码内存。

在线浏览会向 Unsplash API 和图片服务发送必要请求。请使用适用于本应用用途的授权与 Access Key；照片使用范围以摄影师和图库的授权为准。

## 常见问题

<details>
<summary><strong>为什么有些图片看起来没有原图清晰？</strong></summary>

默认省流量模式使用宽度 480、质量 60 的缩略图，详情宽度 1280、质量 75。悬停放大复用缩略图，因此清晰度有限；保存时下载原始文件，不以预览图代替。设置中可关闭省流量预览。旧版 WebView 不支持 Popover 时，悬停预览会禁用，点击预览仍可用。

</details>

<details>
<summary><strong>为什么网络失败后不一直自动重试？</strong></summary>

避免弱网时反复消耗流量。单图失败点击原位重试；服务连接异常可在提示卡片选择重试或稍后。密钥、额度和磁盘错误分别提示。

</details>

<details>
<summary><strong>为什么没有毛玻璃，或 Mac 提示无法验证应用？</strong></summary>

材质取决于系统版本、透明度和辅助功能设置，也可能受设备合成环境影响；另一台 Windows 11 设备的材质缺失尚待排查。Mac 当前尚未 Apple 公证。若提示应用已损坏，应先核对下载产物与签名检查结果，不直接认定为安全设置问题。Mac 验收步骤见 [macOS 验收](Doc/macOS验收.md)。

</details>

<details>
<summary><strong>旧 Electron 版的数据会自动迁移吗？</strong></summary>

不会自动读取旧版配置，需要重新添加目录、合集和 Access Key。旧目录及源照片不会因此被删除。

</details>

## 本地开发

环境：Node.js **24**（与 CI 一致）、Rust stable **1.90+**。Windows 需要 Visual Studio 2022 Build Tools 的 C++ 桌面开发组件、Windows SDK 和 WebView2；macOS 需要 Xcode Command Line Tools。

```sh
git clone https://github.com/woofww/WBSplash.git
cd WBSplash/App
npm ci
npm start
```

源码仓库为私有，克隆需相应访问权限。`npm start` 同时运行 Vite 与 Tauri 桌面窗口；`npm run dev` 仅启动前端，普通浏览器无法使用原生功能。Cargo 需要在 PATH 中。

```sh
# 在 App/ 内执行
npm run build
node --test tests/*.test.mjs ../Tests/Design.test.mjs
npm test
cargo clippy --locked --all-targets --all-features -- -D warnings
npm run test:desktop
npm run package

# macOS 构建 app 与 dmg
npm run tauri -- build --bundles app,dmg --target aarch64-apple-darwin
```

跨架构构建前需安装对应 Rust target；macOS 包须在 macOS 上构建。真实 WebView 测试使用隔离数据与凭据，Windows 测试包含打开测试保存目录的操作。也可通过 `UNSPLASH_ACCESS_KEY` 环境变量向原生端提供密钥，CI 不需要真实密钥。

测试临时数据集中在工程根目录 `Temp/`：`Rust/` 为单元测试临时夹，`Native-smoke/` 按每轮独立保存图库、图片缓存及Windows WebView配置，`Reports/tauri-report.json` 为最新报告。该目录已加入Git忽略；旧系统临时目录不自动清理。

## 构建与发布

[Desktop builds](https://github.com/woofww/WBSplash/actions/workflows/build.yml) 负责构建流程：

| 触发方式 | 平台 | 结果 |
| --- | --- | --- |
| 推送 main / Pull Request | Windows + macOS | 检查与私有验收产物 |
| 手动 Run workflow | `windows` / `macos` / `macos-intel` / `all` | `macos` 构建两种 Mac 架构；`macos-intel` 仅构建 Intel，不公开发布 |
| 推送与应用版本一致的 `v*` 标签 | Windows + macOS | 全部通过后发布安装包与 `latest.json` |

流水线执行版本一致性检查、前端构建、Node 测试、Rust 测试、Clippy、设计回归和 Windows WebView 集成测试。后续发布配置分别构建和检查 macOS ARM64 与 Intel 架构，并检查 app、DMG、更新归档中的系统签名；当前公开 0.6.0 仍仅提供 Apple Silicon 包。私有 Actions Artifacts 保留 14 天。

发布前运行 `node App/scripts/check-version.mjs`。发布凭据 `TAURI_SIGNING_PRIVATE_KEY`、`UPDATE_REPO_TOKEN` 仅放在私有仓库 Actions Secrets；签名私钥本地备份位于忽略的 `Local/`，不能提交。丢失签名密钥会影响已有客户端验证后续更新。

`App/release/` 的历史手工产物不代表最新版；构建默认输出在 `App/src-tauri/target/` 下。构建通过不代表 Mac 实机 UI、真实 Unsplash 返回或覆盖安装已经验收。

## 项目结构与文档

```text
WBSplash/
├── App/
│   ├── assets/        图标与应用资源
│   ├── src/           TypeScript 界面、平台样式与交互
│   ├── src-tauri/     Rust 原生逻辑、窗口配置与权限
│   ├── scripts/       版本、构建矩阵与更新清单检查
│   └── tests/         单元测试与真实 WebView 集成测试
├── Doc/               设计规范、验收与更新说明
├── Designs/           可编辑设计原型
├── Pic/               本地原始图片，不提交 Git
├── Tests/             历史设计原型回归
└── .github/workflows/ 双平台构建与发布
```

| 文档 | 内容 |
| --- | --- |
| [版本说明](Doc/Release-notes.md) | 当前版本变化 |
| [发现与合集](Doc/0.3.0发现与合集.md) | 0.3.0 设计、实现与验收边界 |
| [工程约定](Doc/工程约定.md) | 目录与开发规范 |
| [动效规范](Doc/动效规范.md) | 动画与减少动态效果 |
| [macOS 界面设计](Doc/macOS界面设计.md) | 平台设计与材质策略 |
| [macOS 验收](Doc/macOS验收.md) | Mac 实机检查步骤 |
| [待办与验收](Doc/待办与验收.md) | 当前完成状态与剩余项 |
| [验证记录](Doc/验证记录.md) | 测试证据与历史记录 |

独立设计系统 HTML、网络异常卡片动效及版本时光机仍为后续工作。设计原型的演示素材不随应用打包，原始照片和凭据不进入公开分发仓库。
