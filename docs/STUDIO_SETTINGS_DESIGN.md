# 工作台设置设计记录

## 桌面端参考

以 OpenCode v2.6.3 桌面源码为基准，保留工作台原来的弹窗入口和界面配色。

| 参考 | 工作台适配 |
| --- | --- |
| [设置框架](https://github.com/anomalyco/opencode/blob/v2.6.3/packages/desktop/features/settings/src/lib.rs) | 固定标题和关闭入口。桌面宽度上限 1048px，左栏约 29%，右侧独立滚动。720px 及以下改成顶部双入口和横向服务列表。 |
| [设置行](https://github.com/anomalyco/opencode/blob/v2.6.3/packages/desktop/features/settings/src/rows.rs) | 同组模型共用边框，行内左右留白 20px，标题下方展示上下文、能力和价格。窄屏收紧间距，长标识符允许换行。 |
| [服务商](https://github.com/anomalyco/opencode/blob/v2.6.3/packages/desktop/features/settings/src/pages/providers.rs) | 服务连接页保留预设、凭据、测试及高级配置。选择左侧已有服务后直接编辑。 |
| [模型](https://github.com/anomalyco/opencode/blob/v2.6.3/packages/desktop/features/settings/src/pages/models.rs) | 按服务折叠，支持跨服务搜索、显示计数和单模型开关。 |

## 操作和数据

- 从「模型管理」进入。Ctrl / Cmd + F 聚焦当前页搜索，Esc 先清空搜索，再关闭设置。
- 服务连接页保留完整目录，可直接选用隐藏的模型。模型显示页控制工作台选择器，当前模型需先切换才能隐藏。
- 每个连接独立保存 hiddenModelIds。旧配置缺省时全部显示。刷新目录保留用户偏好，隐藏操作不改动凭据、自动纳入规则或手动添加的模型。
- 图标复用本地 Keyline 路径，状态动画复用完成和失败路径。图标授权见 src/agent/ui/KEYLINE-LICENSE.txt。

## 验收和后续

运行 npm run build、npm test、node tests/studio-connections.mjs 和 node tests/studio-real.mjs after。浏览器用例使用模拟服务响应，分别检查桌面和窄屏、模型刷新及失败保留、重载、选择器和工作台对话。

工作台偏好已接入同一导航，见下方更新。每个设置项需要有可用的实际行为、默认值、保存范围和恢复方式，再加入界面。

## 2026-12-19 工作台偏好

沿用 OpenCode 桌面设置行的分组方式与本地 Keyline 路径。桌面和窄屏均为服务连接、模型显示、偏好三个入口。搜索当前页的同时给出匹配的跨页入口。可从导航键盘进入，Tab 在弹窗内循环，关闭后焦点回到触发控件。恢复默认偏好需要确认，连接信息和模型目录不变。

- 通用。默认 Enter 发送，关闭后使用 Ctrl / Cmd + Enter。输入法选词不会提交，运行中可以输入草稿。停止按钮不会发送调整草稿。
- 外观。沿用 agistutor:theme，深浅色切换时已挂载引擎接收 ui.theme。按钮、面板改变颜色，保留专题图纸色。
- Agent 与制图。默认简洁，默认请模型保留局部修改时的视野。两个选项改变提示词，用户明确要求优先。不会阻断 RustGIS 命令。
- 数据与隐私。关掉历史写入不会删除本地记录。重新打开会保存当前对话。其余偏好存储在 agistutor:studio:preferences，写入异常时提示本页有效。
- 连接。重新配置端点或凭据后，旧请求不能覆盖新结果。连接状态和凭据仍由 provider registry 负责，不写入偏好。

验收命令、截图与已知边界详见 [体验审查](./STUDIO_EXPERIENCE_AUDIT.md)。
