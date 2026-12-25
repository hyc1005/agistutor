# AGISTutor GenUI 出版级视觉与可读性迭代日志（`feat/gis-components`）

> **目标**：围绕「极简高级感（Cuvii Typography）+ 真正帮助理解」，仅在 GenUI 白名单目录内完成最多 6 轮高质量迭代，0 在线模型额度、不触碰 RustGIS/主项目制图线、每轮独立提交与截图自审。

---

## 第 1 轮（2026-12-26 01:15）— L2 沙箱出版级 SVG 矿物渐变与地质肌理底座

- **修改文件（均在白名单内）**：
  - [src/agent/gis-diagrams/assemble-gis-document.ts](../src/agent/gis-diagrams/assemble-gis-document.ts)
  - [src/agent/gis-diagrams/guidelines.ts](../src/agent/gis-diagrams/guidelines.ts)
- **解决的具体问题**：
  - 消除 L2 自由 SVG 只能用生硬平涂色块与刺眼原色画地学插图的结构性天花板。
- **核心改动**：
  - 在离线沙箱文档中内置零依赖、CSS 变量驱动、日/夜自动热切换的 `<defs>` 资产库：
    - 6 套自然史低饱和矿物渐变（`#agis-grad-teal / slate / ochre / cobalt / moss / terracotta`）；
    - 4 套物理流体/煤层渐变（`#agis-grad-gas / oil / water / coal`），替代高饱和原色块；
    - 5 套透明地质岩性 `<pattern>` 肌理（`#agis-pat-sandstone` 砂岩点纹、`#agis-pat-shale` 页岩层理、`#agis-pat-limestone` 灰岩砖纹、`#agis-pat-granite` 花岗岩基底、`#agis-pat-peat` 泥炭有机纹）；
    - 2 套极简箭头 marker（`#agis-arrow` / `#agis-arrow-accent`）。
  - 在 `guidelines.ts` 补齐简洁调用规范。
- **门禁结果**：`npm run build` 通过；`npm run test:studio`（127/127）通过。
- **下轮目标**：用新肌理与矿物渐变底座重绘「背斜与向斜（含油气水与侵蚀倒置）」与「石炭纪高氧成煤碳氧循环」两张 L2 示例，Playwright 截日/夜双主题图并读图自审。
