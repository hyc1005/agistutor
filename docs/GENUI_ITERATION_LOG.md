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

---

## 第 2 轮（2026-12-26 01:17）— L2 岩性肌理实测（背斜向斜 + 石炭纪成煤）与像素自审

- **修改文件（均在白名单内）**：
  - [src/agent/gis-diagrams/guidelines.ts](../src/agent/gis-diagrams/guidelines.ts)
  - [src/agent/ui/gis-widget-card.css](../src/agent/ui/gis-widget-card.css)
- **解决的具体问题**：
  - 用第 1 轮新建的矿物渐变与岩性 `<pattern>`（页岩层理、砂岩点纹、灰岩砖纹、泥炭有机纹）实机重绘「背斜与向斜岩层剖面（含油气水与侵蚀倒置）」及「石炭纪高氧成煤碳氧循环」，在 366px 课程抽屉中抓取日/夜 5 张截图并逐像素自审。
- **自审发现与修正**：
  - 背斜/向斜剖面在叠加页岩/砂岩/灰岩肌理与低饱和油气水渐变后，已完全摆脱平涂简笔画感，暗黑模式无缝融合；
  - 石炭纪碳氧循环图暴露出弧线与副标题间距不足（文字轻微压线），已在 `guidelines.ts` 补入「文字与曲线/箭头/标注保持 ≥ 14px 净距，严禁压线或互撞」硬规范；
  - 统一 `.gis-diagram-body` 内边距为 `12px 16px`，与顶栏/底栏对齐。
- **截图证据**：`r2_fold_init_light.png`、`r2_fold_erod_light.png`、`r2_fold_erod_dark.png`、`r2_coal_light.png`、`r2_coal_dark.png`（存于会话 artifact 目录）。
- **门禁结果**：`npm run build` 与 `npm test`（133/133）通过。
- **下轮目标**：进入第 3 轮，截图自审并精修 `spectral_band_lab`、`choropleth_classifier`、`profile_cross_section` 三个 L1.5 实验室在 366px 窄栏与暗黑模式下的排版与留白。
