# Mac mini 实机验收

当前发布目标：Apple Silicon（ARM64）。Intel Mac mini 暂无对应安装包。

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

原生Liquid Glass材质尚未接入，目前只有macOS独立CSS布局与半透明效果；不列作已实现或本版通过条件。macOS原生强调色与减少动画桥接、实际设置壁纸及权限也需后续补齐验证。

反馈请附macOS版本、芯片型号、应用版本、窗口尺寸，以及有问题时的截图或短录屏。分别记录通过/失败/未运行，不以DMG构建成功代替实机结论。
