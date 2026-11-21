# WBSplash

<img src="App/assets/icon-128.png" alt="WBSplash 山湖窗景图标" width="96">

面向 Windows 与 macOS 的桌面照片图库。使用 **Tauri 2 + Rust + Vite + TypeScript/CSS**，提供 Unsplash 搜索、Topic 与 Collection、本地目录浏览、照片预览、原图保存和缓存管理。Windows 使用系统 WebView2，macOS 使用 WKWebView。

## 功能与设计

- 默认 **960 × 680** 小窗口，图片在窗口内平滑展开、翻图、收回；支持键盘和拖拽关闭。
- Unsplash 关键词搜索、公开 Collection 链接/编号导入、Topic 名称筛选及 slug 直达。
- 缩略图进入视口附近才请求，最多并发 3 张，25 秒超时后释放队列；翻页按需加载，预览和原图下载单独触发，不后台批量抓图。
- 网络或服务异常时弹出轻量提示，可选“重试”或“稍后”；保留已有图库，不自动重复请求。密钥无效、额度不足与磁盘权限错误分别说明。
- 本地文件夹和子目录浏览、图库记录保存、单张文件补充导入。
- 原图默认下载至系统 **图片 / WBSplash**，同名避让；另存为使用原生对话框。
- 应用管理的图片预览缓存和请求缓存可清理，源图、已保存照片、凭据与偏好保留。
- Windows 使用 Fluent/Acrylic，macOS 使用独立原生窗口配置、SF 系统字体、紧凑工具栏和菜单。开发中的 macOS 原生材质通过 `NSGlassEffectView` 接入，系统不支持时回退为 vibrancy，降低透明度或增强对比度开启时使用实色；WebView 控件仍为自绘，不能等同于原生 AppKit 控件。Mac 实机体验仍待验收。
- 原创图标提供 SVG、多尺寸 PNG、Windows ICO 与 macOS ICNS。独立设计系统 HTML 将在应用验收后完成。

## 安装包与自动构建

仓库的 **Actions → Desktop builds** 在推送 `main`、`v*` 标签或手动运行时执行：前端构建、Rust 行为测试、Clippy、设计回归，然后分别生成 Windows NSIS 安装包与 macOS DMG。Windows 还运行隔离 WebView 集成测试。通过后从对应运行底部的 **Artifacts** 下载 `WBSplash-Windows-*` / `WBSplash-macOS-*`，保留 14 天。

手动验收：**Actions → Desktop builds → Run workflow → platform**，选择 `macos`、`windows` 或 `all`（默认）。手动运行只构建所选平台的私有验收包，即使选择版本标签也不会公开发布；macOS 当前目标为 Apple Silicon ARM64。常规 main/PR 自动检查及正式标签发布保留双平台，避免更新清单缺少另一平台。

CI 不需要 Unsplash 密钥，也不会把密钥编译进安装包。常规和手动产物保存为私有 Actions artifacts；正式 `v*` 标签才触发公开更新发布。macOS 包有 ad-hoc 系统签名，更新包另有 Tauri 验签；尚未 Apple 公证或 Windows Authenticode 签名。构建成功不代表跨平台界面或真实在线服务已验收。

## 开发

环境：Node.js 22.12+（或 20.19+）、Rust stable（至少 1.88；以依赖要求为准）。Windows 需要 Visual Studio 2022 Build Tools 的“使用 C++ 的桌面开发”及 Windows SDK、WebView2 Runtime；macOS 需要 Xcode Command Line Tools。

```powershell
cd App
npm ci
npm start
```

`npm start` 同时启动 Vite 和 Tauri 窗口。`npm run dev` 只运行前端，普通浏览器不能调用本地系统功能。Rust/Cargo 需在 PATH 中；默认安装位置为 `$env:USERPROFILE\.cargo\bin`。

```powershell
# App/ 内执行
npm run build       # TypeScript 检查及前端构建
npm test            # Rust 行为测试
npm run test:desktop # 真实 WebView 集成测试，使用隔离测试目录和凭据
npm run package     # 构建当前平台应用；Windows 默认生成 NSIS 安装包

# macOS 上构建 app 和 dmg
npm run tauri -- build --bundles app,dmg
```

发布版本统一从 [公开更新仓库](https://github.com/woofww/WBSplash-Updates/releases) 下载。Windows 安装包依赖系统 WebView2，可引导安装缺失的运行时。更新包具有 Tauri 更新签名；Windows 系统代码签名和 Apple 公证尚未配置。`App/release/` 中的旧手工整理产物不代表最新版本；构建默认输出位于 `App/src-tauri/target/release/`。macOS 必须在 macOS 上构建及验收。

推送 `v` 开头且与应用版本一致的 Git 标签后，Actions 检查并构建 Windows x64 NSIS、macOS ARM64 DMG/更新包；两个平台全部通过后才公开发布版本及 `latest.json`。常规 main/PR 构建仅生成私有 Actions 产物，不发布版本。提交前运行 `node App/scripts/check-version.mjs`。

应用启动10秒后自动检查新版本（可在设置关闭），发现更新以设置图标的小圆点和设置内提示呈现。用户确认后下载、校验更新签名及签名绑定的版本号，再安装并重启；网络失败可手动重试。无需更新账号或令牌，客户端不保存更新凭据。开发版禁止安装更新。0.1.0没有更新入口，需要手动安装0.2.0一次。

发布所需 `TAURI_SIGNING_PRIVATE_KEY`、`UPDATE_REPO_TOKEN` 仅配置在私有源码仓库的 Actions Secrets；不要写入源码。签名私钥备份在忽略的本地 `Local/` 目录，应妥善保留，丢失后已有客户端无法验证新密钥签出的更新。

## 使用与数据

- 浏览上下文在本次会话内记忆：精选/搜索、本地图库和最近访问的专题/合集保留滚动位置，返回时复用已加载页；最多保留8个视图。点击当前专题标签可再打开专题选择。
- 缩略图失败后点击卡片原位重试，仍遵守最多3张并发；详情失败时在预览内重试。单张图片错误不再弹全局网络对话框。
- 照片保存成功后提供“打开所在文件夹”；取消或失败不显示该动作。原生端只打开最近成功保存照片的目录，不接受前端提供任意路径。
- Windows 使用无独立标题栏的一体化工具栏及原生 Acrylic；系统禁用透明或开启高对比度时回退实色。空白工具栏可拖动窗口，双击最大化/还原。
- 设置内可关闭“滚动自动加载”和“省流量预览”。省流量模式缩略图宽度 480、质量 60，详情宽度 1280、质量 75；浏览不请求原图。分页只追加卡片，图片按视口加载且最多并发 3 张；失败后等待手动操作。
- 已导入的密钥显示脱敏占位，前端不接收真实密钥；更换前须先移除，原生接口也拒绝直接覆盖。
- 照片详情可“设为桌面壁纸”，先保存原图至图片目录。Windows 另外保留配置目录 `Wallpapers/` 下的 BMP 供系统使用，清缓存不会删除；macOS 使用系统自动化接口，可能需要用户授予自动化权限。
- 在连接设置中输入 Unsplash **Access Key**（不需要 Secret Key），密钥存入 Windows 凭据管理器或 macOS 钥匙串。也可在启动前通过 `UNSPLASH_ACCESS_KEY` 环境变量提供。密钥不进入前端包和日志。
- 本地图库支持 JPG、PNG、WebP，递归深度最多 8 层、每次最多 500 张、最多访问 20,000 个目录项；不跟随符号链接或目录联接。单图上限 100 MB，并限制解码内存。
- 保存原图默认写入系统“图片 / WBSplash”，同名自动避让；“另存为”使用系统对话框。保存原始字节，不使用预览图代替原图。取消和下载失败有独立状态。
- 目录及合集记录放在 Tauri 应用配置目录。生成的本地缩略图/预览和请求缓存放在应用缓存目录的 `Images/`、`Metadata/`。仅这两类缓存计入应用清理功能；WebView 的网络缓存由系统管理。
- 清理只处理符合应用命名规则的缓存文件，保留源图、已保存原图、配置与系统凭据。界面只拿到受限缓存文件 URL，不接收任意文件系统操作权限。
- 原 Electron 用户配置不会自动读取；迁移后需要重新添加本地目录、合集和 Access Key。原用户目录与照片不会随工程清理删除。

## 目录

0.3.0开发版新增“发现”：主题、颜色、画幅组合筛选；精选与发现独立记住本次会话的浏览位置。Collection以集合自带照片作为封面入口，旧导入记录按需补齐封面；空合集也能打开。标准弹窗支持点击框外关闭，保留Esc和X。设计及验收边界见[发现与合集](Doc/0.3.0发现与合集.md)。当前改动尚未发布。

图库支持鼠标悬停1秒放大查看，移开、滚动、点击或按Esc收起，不抢焦点；复用已加载的缩略图，不主动请求原图，因此省流量缩略图放大后的清晰度有限。旧版WebView不支持Popover时禁用悬停，点击预览仍可用。未变化的照片在工具栏重绘和同查询刷新时保留已解码节点；刷新失败保留已有图库，不宣称已在所有设备消除掉帧。

- `App/src/`：共享界面；`desktop.ts` 封装 Tauri 调用与文件 URL。
- `App/src-tauri/`：窗口配置、Rust 原生逻辑、权限与行为测试。
- `App/tests/native-smoke.js`：真实 WebView 集成验证，只编译进启用 `native-smoke` feature 的测试构建。
- `Doc/`：设计、工程约定、任务和验证记录。
- `Designs/`：早期可编辑界面原型，`Desktop.dc.html` 为原型入口。
- `Pic/`：原始图片，禁止作为缓存清理。
- `Tests/`：历史设计原型测试（`node --test Tests/Design.test.mjs`）。

实际验证结果和未验收项见 [验证记录](Doc/验证记录.md)。工程约定见 [工程约定](Doc/工程约定.md)。

当前剩余工作以 [待办与验收](Doc/待办与验收.md) 为准，旧 Electron 清单仅作历史记录。原始 `Pic/` 不提交；设计原型的演示图片和画布文件独立保留，应用包不包含这些照片。
