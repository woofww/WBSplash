# macOS：风景与玻璃

本轮目标是960×680的小窗口照片应用，不改变Windows的Fluent/Acrylic布局。

| 层级 | 设计与实现 |
| --- | --- |
| 原生窗口 | 系统红黄绿按钮；Overlay标题栏，不额外占一条标题栏；左侧100px避让系统按钮 |
| 材质 | macOS26+使用NSGlassEffectView Regular；旧系统NSVisualEffectView Sidebar；降低透明度/增强对比度时清除材质，使用实色 |
| 导航与操作 | 顶部76px空间内分组胶囊；精选/本地/专题与右侧工具分组；不显示Windows窗口按钮 |
| 内容 | 图片间距10px，圆角9px，首页隐藏标题作者；详情中显示作者、尺寸、下载和壁纸操作 |
| 字体 | -apple-system，系统SF和中文后备字体；正文13px，详情标题15px，弹窗标题20px；避免人为字距拉伸 |
| 色彩 | 浅色底#F5F5F7、文字#202124、次级文字#68686F；深色底#242426、文字#F1F1F3；主色读取NSColor.controlAccentColor |
| 动效 | 复用已有200ms图片解码淡入、FLIP预览和250ms弹窗过渡；不增加循环装饰或新的动效依赖；原生降低动画设置关闭非必要运动 |

原生材质由AppKit绘制在WebView后方。WebView的导航、弹窗和详情工具条仍是自绘控件，其中CSS backdrop-filter不是原生Liquid Glass。不能把CSS截图作为原生材质验收。原生外观API在主线程调用；重新获得焦点和系统主题变化时刷新偏好，同一材质不重复叠加。

验收：Windows真实WebView验证布局隔离；Mac CI检查编译、签名与架构；Mac mini检查材质、红黄绿位置、拖动、浅深色、系统强调色、降低透明度/增强对比度/减少动画，以及640×480小窗口和全屏进出。Windows CSS预览只验证布局，不能验证Mac的材质、字体渲染或性能。
