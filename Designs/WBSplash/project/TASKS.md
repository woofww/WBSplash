# 界面设计任务

| id | title | scope | owner | verify | status | passes | evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UI-1 | 完成图库、预览和缓存管理可点击设计 | project/*.dc.html、canvas.json | 主会话 | Design CLI check | done | true | Design CLI check：退出 0，no findings；仅结构校验 |
| UI-2 | 明确缓存边界和验收条件 | 原设计文档、project/README.md | 主会话 | 审核需求对应设计与验收说明 | done | true | 已更新 Doc/壁纸图库设计.md 和 project/README.md，列明清理保护边界与正式验收 |

范围：仅界面设计；不安装 Tauri，不操作真实缓存，不接入系统保存。

| id | title | scope | owner | verify | status | passes | evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UI-3 | 根业务目录大写并建立工程规范 | Designs、Doc、Tests、README.md | 主会话 | 目录清单和文档入口 | done | true | Designs/Doc/Pic/Tests；README 和两份规范已写入 |
| UI-4 | 桌面窗口、网格与图片展开原型 | project/Desktop.dc.html、canvas.json | 主会话 | Design check、Node 逻辑测试 | done | true | check：11 files no findings；Node：5 passed，0 failed，仅覆盖结构与逻辑 |
| UI-5 | 实际窗口验证动画与键鼠体验 | Desktop 原型与未来 Tauri 窗口 | 主会话 | Doc/界面交互规范.md 手工步骤 | pending | false | 未运行，不能以单元测试替代真实动画验收 |

| UI-6 | 打磨预览适配、动画与缓存导航 | Desktop/Cache、Tests、Doc | 主会话 | Node tests + Design check | done | true | Node 9 passed/0 failed；Design check 11 files no findings；真实窗口验收仍见 UI-5 |

| UI-7 | 参考 Cuto/MyerSplash 优化视觉层级与真实图集 | Desktop、Tests、Doc | 主会话 | Node tests + Design check | done | true | 六张图选择测试通过；Node 10/10；Design check 无问题；视觉待 UI-5 |

| UI-8 | 根据实际 MyerSplash 体验收敛小窗口布局 | Desktop、Tests、Doc | 主会话 | Node tests + Design check | done | true | Node 11/11；Design check 无问题；本应用视觉仍待 UI-5 |

| UI-9 | 修复用户反馈的空白预览并实测显示 | 预览服务、Desktop | 主会话 | 新链接实际显示及图片展开、缓存入口操作 | running | false | 新服务 53480 页面/JS/CSS/session/files HTTP 200；CUA 超时，Chrome 操作未获许可，待实际画面确认；用户要求中午完成 |
