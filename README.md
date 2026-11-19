# WBSplash

<img src="App/assets/icon-128.png" alt="WBSplash 山湖窗景图标" width="96">

面向 Windows 与 macOS 的桌面照片图库。使用 **Tauri 2 + Rust + Vite + TypeScript/CSS**，提供 Unsplash 搜索、Topic 与 Collection、本地目录浏览、照片预览、原图保存和缓存管理。Windows 使用系统 WebView2，macOS 使用 WKWebView。

## 功能与设计

- 默认 **960 × 680** 小窗口，图片在窗口内平滑展开、翻图、收回；支持键盘和拖拽关闭。
- Unsplash 关键词搜索、公开 Collection 链接/编号导入、Topic 名称筛选及 slug 直达。
- 本地文件夹和子目录浏览、图库记录保存、单张文件补充导入。
- 原图默认下载至系统 **图片 / WBSplash**，同名避让；另存为使用原生对话框。
- 应用管理的图片预览缓存和请求缓存可清理，源图、已保存照片、凭据与偏好保留。
- Windows 遵循 Fluent；macOS 有独立布局、字体、工具栏与菜单样式。当前内容区为 WebView 自绘，macOS 的半透明样式**不是原生 Liquid Glass**，完整平台体验仍需实机验收。
- 原创图标提供 SVG、多尺寸 PNG、Windows ICO 与 macOS ICNS。独立设计系统 HTML 将在应用验收后完成。

## 安装包与自动构建

仓库的 **Actions → Desktop builds** 在推送 `main`、`v*` 标签或手动运行时执行：前端构建、Rust 行为测试、Clippy、设计回归，然后分别生成 Windows NSIS 安装包与 macOS DMG。Windows 还运行隔离 WebView 集成测试。通过后从对应运行底部的 **Artifacts** 下载 `WBSplash-Windows-*` / `WBSplash-macOS-*`，保留 14 天。

CI 不需要 Unsplash 密钥，也不会把密钥编译进安装包。产物只存为私有仓库的 Actions artifacts，不自动公开发布。安装包未签名，macOS 未公证；构建成功不代表跨平台界面或真实在线服务已验收。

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

本轮 Windows 发布文件已整理到 `App/release/`：`WBSplash.exe` 可直接运行，`WBSplash-0.1.0-setup.exe` 为当前用户安装包。均依赖系统 WebView2，安装包可引导安装缺失的运行时。产物未签名。开发构建的默认输出仍位于 `App/src-tauri/target/release/` 及其 `bundle/nsis/`，本轮交付后清理编译缓存以节省空间。macOS 必须在 macOS 上构建及验收。

## 使用与数据

- 在连接设置中输入 Unsplash **Access Key**（不需要 Secret Key），密钥存入 Windows 凭据管理器或 macOS 钥匙串。也可在启动前通过 `UNSPLASH_ACCESS_KEY` 环境变量提供。密钥不进入前端包和日志。
- 本地图库支持 JPG、PNG、WebP，递归深度最多 8 层、每次最多 500 张、最多访问 20,000 个目录项；不跟随符号链接或目录联接。单图上限 100 MB，并限制解码内存。
- 保存原图默认写入系统“图片 / WBSplash”，同名自动避让；“另存为”使用系统对话框。保存原始字节，不使用预览图代替原图。取消和下载失败有独立状态。
- 目录及合集记录放在 Tauri 应用配置目录。生成的本地缩略图/预览和请求缓存放在应用缓存目录的 `Images/`、`Metadata/`。仅这两类缓存计入应用清理功能；WebView 的网络缓存由系统管理。
- 清理只处理符合应用命名规则的缓存文件，保留源图、已保存原图、配置与系统凭据。界面只拿到受限缓存文件 URL，不接收任意文件系统操作权限。
- 原 Electron 用户配置不会自动读取；迁移后需要重新添加本地目录、合集和 Access Key。原用户目录与照片不会随工程清理删除。

## 目录

- `App/src/`：共享界面；`desktop.ts` 封装 Tauri 调用与文件 URL。
- `App/src-tauri/`：窗口配置、Rust 原生逻辑、权限与行为测试。
- `App/tests/native-smoke.js`：真实 WebView 集成验证，只编译进启用 `native-smoke` feature 的测试构建。
- `Doc/`：设计、工程约定、任务和验证记录。
- `Designs/`：早期可编辑界面原型，`Desktop.dc.html` 为原型入口。
- `Pic/`：原始图片，禁止作为缓存清理。
- `Tests/`：历史设计原型测试（`node --test Tests/Design.test.mjs`）。

实际验证结果和未验收项见 [验证记录](Doc/验证记录.md)。工程约定见 [工程约定](Doc/工程约定.md)。

当前剩余工作以 [待办与验收](Doc/待办与验收.md) 为准，旧 Electron 清单仅作历史记录。原始 `Pic/` 不提交；设计原型的演示图片和画布文件独立保留，应用包不包含这些照片。
