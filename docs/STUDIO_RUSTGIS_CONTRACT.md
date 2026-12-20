# Studio 与 RustGIS 的制图命令契约

验证对象为本仓库 rustgis-web-5b70f1f73d59e40d_bg.wasm。升级引擎时重新执行下方测试，命令名存在于二进制中不代表嵌入环境已授权。这里记录浏览器实测和适配器约定，不能替代引擎的完整 API 文档。

## 北京案例的结论

原始文件一次导入为 china，一个图层、35 个要素。引擎把 adcode 读为 Text，匹配值为字符串 110000。第一轮应先查字段，再设单个强调类别及默认类别。已有分类后只发送变化项。保持已有 Web Mercator 可显示全国和北京。切换 albers 后相机中心重置为零，执行 zoomFull 后中心变化但只显示部分区域，仍未看到北京。自定义 PROJ 字符串被本构建拒绝。不能将命令回执或相机非零当成渲染证明。

| 业务意图 | 实测原生命令 | 验证依据 |
| --- | --- | --- |
| 精确强调一个值 | layer.classStyle 的 field、value、create=true、color | renderer.Unique.classes 仅有匹配类别 |
| 其他区域统一设色 | layer.classStyle 的 other=true、color | renderer.Unique.other.fill |
| 仅标注目标 | labels.class.update 的 where、labels.field 的 field、labels.enable 的 on | labels.where、field、enabled 和地图截图 |
| 其他区域填充透明度 30% | other 类别颜色使用八位 RGBA，末字节 B3 | 默认类别 alpha 为 179，目标仍为 255 |
| 独立图层过滤 | layer.definitionQuery 的 where | definition_query 保留 SQL 文本 |
| 复制后独立透明度 | layer.copy、layer.paste、layer.transparency 的 value | 副本保留过滤条件，副本为 30，原层为 0 |

复制不保证共享数据源。选择集不会替代持久渲染。定义查询的互补条件应覆盖 NULL 并保留原有过滤。单层高亮工具拒绝已有定义查询、不同专题分类和冲突标注规则，避免覆盖用户成果。透明度针对其他类别填充，不能等价为整个图层特效。

## 调用成本与边界

- inspect_layer_data 读取宿主快照，不发送引擎命令。样本限于存在六位 adcode 的行政区候选字段，最多 10 项。该规则不能证明所有名称均公开，敏感数据不应依赖字段名作匿名化。引擎原生命令通道也没有全面的数据脱敏保证。
- highlight_features 首次分类用两条命令，后续改色一条，条件标注最多三条，其他类别透明度一条。重复提交相同已确认样式不发新命令。整轮操作不拆分数据，也不把 GeoJSON 作为模型参数。
- 可见性检查只在已知平面 Web Mercator、无旋转和俯仰时估计。外框使用整个 iframe 并放宽边距，只报告明确偏离。相交可能仍不可见，其他投影返回 unknown。内置 albers 与 adcode 图层组合有保护。
- 工程导入没有回显。confirmed=false 时为导入快照，后续引擎 project 消息可确认变更。revision 是宿主接收顺序，不是引擎事务号。部分原生命令仍只有回执。
- 工具结果中的 latestCanvas 覆盖更早的事实。面板挂载、偏好或只读模式仍可能改变系统指导或工具目录。固定回放不衡量真实模型选工具能力、延迟和缓存费用。

## 离线回归

在安装了项目依赖和 Edge 的 Windows 工作区串行运行。最后一项使用本机数据路径，无须将数据提交到仓库。

```powershell
npm run test:studio
node --test "tests/*.test.mjs"
npm run build
node tests/studio-connections.mjs
node tests/studio-real.mjs after
node tests/studio-beijing-native.mjs
node tests/studio-beijing-native.mjs "$HOME/Desktop/china.json"
```

北京脚本阻止外部请求，默认使用合成图形。真实文件运行后检查 .verification/native-bj.png。检查项包括图例外目标像素、四轮修改、重复提交、工程重载、语言切换、三种宽度顶栏位置以及定义查询和复制。studio-real 使用固定 SSE 与模拟凭据。不要用 studio-live-map 替代离线回归。

## 开发代理

Vite 开发代理仅允许内置服务来源和开发者通过 AGIS_LLM_PROXY_ORIGINS 明确列出的来源（英文逗号分隔，协议、域名及端口完全匹配，无路径或尾斜杠）。例如仅在可信本机需要代理 Ollama 时设置为 http://127.0.0.1:11434。浏览器直连不经过此策略。代理拒绝跳转，限制请求方法、Header 和请求体，不能替代生产网关或网络出口控制。
