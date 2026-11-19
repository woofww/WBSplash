# Mac mini 实机验收

当前发布目标：Apple Silicon（ARM64）。Intel Mac mini 暂无对应安装包。

Liquid Glass验收包：源码提交`48ea83a`，从[仅Mac构建44580558389](https://github.com/woofww/WBSplash/actions/runs/44580558389)底部Artifacts下载`WBSplash-macOS-ARM64`并解压DMG。构建、ARM64与应用/DMG签名校验通过；该包暂沿用0.2.3版本号，公开Release的0.2.3仍为原正式版。验收包保留更新功能，但本次不发布自动更新，也不生成Windows包。Mac实际更新安装与原生材质运行仍待实机确认。

从公开更新仓库下载对应版本DMG，将WBSplash拖到Applications后打开。当前未配置Apple公证；如果系统阻止运行，请记录提示，不把系统拦截视作应用已运行。

0.2.2实机发现签名完整性错误：`code has no resources but signature indicates they must be present`。修复版本要求Tauri对完整应用进行ad-hoc签名，并在CI严格校验应用本体、DMG内应用及更新压缩包。ad-hoc签名不是Developer ID签名或Apple公证，不承诺首次打开免拦截。

安装修复版后，先执行以下只读校验；第一条必须成功退出。第二条在没有Apple公证时仍可能被拒绝，需要与应用签名损坏区分记录：

```bash
codesign --verify --deep --strict --verbose=2 "/Applications/WBSplash.app"
spctl --assess --type execute --verbose=4 "/Applications/WBSplash.app"
```

## 本版检查

- 默认小窗口约960×680；调整到640×480时导航、搜索、图片和按钮不互相遮挡。
- 系统浅色/深色主题切换后，应用跟随；字体清晰，中英文对齐，无Windows窗口按钮混入。
- 搜索展开、输入、Tab切换、回车提交正常；输入框没有双重边框、越界或按钮重叠。
- 照片按视口加载；滚动加载可关闭；点击预览与关闭返回缩略图连贯。减少动画开启时无强制缩放。
- 新版本首次启动展示“本次更新”明信片，关闭后重新启动不再弹出，设置内仍可查看。
- 文件夹选择包含子目录；保存到Pictures/WBSplash；清缓存后源照片和已保存文件保留。
- 升级测试：已能运行的旧版使用相同用户配置，在设置检查更新，确认版本及说明，下载安装，观察重启后为0.2.3，密钥和图库仍在。旧版被系统阻止时，先安装0.2.3的DMG完成运行验收，不视作已验证自动更新。

## 明确未完成

开发分支已接入原生Liquid Glass（macOS26+，Regular）；旧系统回退vibrancy；降低透明度或提高对比度时回退实色。系统强调色与减少动画已接入原生读取，主题变化及返回窗口时刷新。Mac CI编译和实机检查通过前不标记验收完成；WebView控件/弹窗仍是自绘样式，不是原生AppKit控件。

本轮重点检查：系统红黄绿按钮与胶囊导航不重叠、空白工具栏能拖动、全屏进出正常；640×480小窗口无横向溢出；默认首页无标题/作者，详情有完整信息；玻璃在浅深壁纸上可读；切换强调色、减少动画、降低透明度、提高对比度后返回窗口刷新，实色模式无透明工具条；缓存清理仍可使用。

反馈请附macOS版本、芯片型号、应用版本、窗口尺寸，以及有问题时的截图或短录屏。分别记录通过/失败/未运行，不以DMG构建成功代替实机结论。
