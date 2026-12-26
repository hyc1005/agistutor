import { GIS_DIAGRAM_MODULES, type GisDiagramModule } from './types.ts';

export const GIS_DIAGRAM_CORE_GUIDELINE = `# AGISTutor GIS 动态示意规范（L2 沙箱）

输出纯 HTML/SVG 内容片段（禁止 DOCTYPE/html/head/body，总长 ≤ 20 KB），在离线零外网沙箱中渲染。

## 铁律
1. 仅用于教学原理、空间拓扑、数据结构与算法步骤示意；涉及投影变形、格陵兰/非洲面积对比、IDW 插值、球状半变异函数时必须改用 render_gis_widget。禁止编造真实地点统计数值。
2. 零外链：禁止外部 <script src>、<link>、图片 URL、<iframe>、eval()、localStorage。所有图形用原生 SVG / Canvas 2D / 原生 JS 实现。
3. 结构顺序：<style>（≤15 行）→ 主体 HTML/SVG → <script> 置底。禁止 position: fixed（会破坏自适应高度）。
4. 视觉克制与日夜自适应：
   - 外层背景透明，无霓虹、发光或装饰渐变。仅在表达岩性、流体或深度时使用预置渐变。所有可见文字（含图例和次要标注）按最终显示字号 ≥ 13px。
   - 使用宿主变量：var(--ink)、var(--muted)、var(--accent)、var(--on-accent)、var(--surface)、var(--panel)、var(--line)、var(--font-sans)、var(--mono)。
   - SVG 直接用预置矿物色阶与出版肌理（日夜自动反转）：
     - 色阶类：.c-teal / .c-slate / .c-ochre / .c-cobalt / .c-moss / .c-terracotta；文字类 .t / .th / .ts、箭头线 .arr（配 marker-end="url(#agis-arrow)" 或 url(#agis-arrow-accent)）、虚引线 .leader。
     - 预置矿物渐变（直接 fill="url(#...)"，替代生硬平涂）：#agis-grad-teal / #agis-grad-slate / #agis-grad-ochre / #agis-grad-cobalt / #agis-grad-moss / #agis-grad-terracotta；物理流体/煤层渐变：#agis-grad-gas / #agis-grad-oil / #agis-grad-water / #agis-grad-coal。
     - 预置地质岩性透明肌理（叠在渐变层之上）：#agis-pat-sandstone（砂岩点纹）、#agis-pat-shale（页岩层理）、#agis-pat-limestone（灰岩砖纹）、#agis-pat-granite（花岗岩基底）、#agis-pat-peat（泥炭有机纹）。
5. 复杂度预算、留白美学与点击下钻：
   - 极简克制：每张图只聚焦 1 个核心空间/机理关系，**必须以真实几何/剖面/流程图形为主体（SVG 占 ≥70% 视觉面积）**，严禁用纯文字方框列表充当示意图；留白 ≥ 30%，单图 ≤ 3 套矿物色阶、标注 ≤ 8 字；**文字与曲线/箭头/标注间保持 ≥ 14px 净距，严禁文字压线或互撞**。
   - 按 300px 有效图宽构图，SVG 用 width="100%" 与匹配内容的 viewBox。标题由宿主提供，先画主图，单位只标一次；图例紧邻对应图形，辅助线退后，突出当前变化。窄栏多图上下排布。控件最多一行，不重复图中已有的文字或交互。
   - 细节不硬塞图内，为关键节点绑定 onclick="window.askTutor('具体追问')"，用户点击后自动填入输入框供追问。
6. 两层动效：按钮/卡片只做 0.15s 背景/边框过渡（禁缩放弹跳）；核心 GIS 过程（水流、扫描、网格分裂、抽稀）可做清晰的步骤切换或平滑过渡。`;

export const GIS_DIAGRAM_MODULE_GUIDELINES: Record<GisDiagramModule, string> = {
  topology: `## 模块：空间拓扑与叠加（topology）
- 用半透明/描边叠加区分输入要素 A（.c-teal）与 B（.c-cobalt），结果高亮用 .c-ochre 或虚线轮廓。
- 九交模型（DE-9IM）建议先画 A/B 空间关系，再放 3×3 精简矩阵，点击不同关系按钮切换图形与矩阵。
- 缓冲区/裁剪/相交/擦除需标清“原要素 → 算子 → 结果”三态切换，避免文字压住几何边界。`,

  algorithm: `## 模块：GIS 数据结构与算法步骤（algorithm）
- 顶部或底部放单行控制栏（上一步 / 下一步 / 复位 + 当前步序号），画布占 ≥70% 高度。
- 四叉树/R-Tree 用嵌套矩形与等距树节点联动高亮；D8 汇流用 3×3 或 5×5 高程格网展示 8 邻域坡降与流向箭头；Douglas-Peucker 标出垂距最大点与阈值 ε，使用分档按钮。
- 步进变化优先突出当前激活像元/节点（var(--accent) 描边），勿一次性展示全部中间态。`,

  workflow: `## 模块：遥感与制图流水线（workflow）
- 单行横向流程 ≤ 4 步（超 4 步折成 2 行），节点尺寸统一、对齐同一中轴线，箭头用 SVG marker + .arr。
- 遥感波段运算（如 NDVI=(NIR-Red)/(NIR+Red)）可配分档按钮模拟不同地物（植被/水体/裸土）反射率并实时更新结果条。
- 每个阶段节点可绑定 window.askTutor(...) 供点击深入追问该步骤原理。`,

  concept: `## 模块：地学与 GIS 核心概念图解（concept）
- 必须用**真实的几何/剖面/循环 SVG 插图**帮助学生一眼看懂，严禁画纯文字对比框或表单。
- **自然曲线与 clipPath 裁切铁律**：画侵蚀面、不整合面、地形倒置或地层剖面时，先画**完整连续的平滑三次贝塞尔（C/S）岩层**，再用 <clipPath> 沿自然起伏的地表曲线整体裁切——**严禁手算折线拼断层**（否则边缘僵硬难看）；被侵蚀掉的原有构造用细虚线留在 <clipPath> 外。
- **物理现象图形化**：油气水（气顶/油层/地下水透镜体）、水流、风向、岩浆通道等必须画成可辨识的几何形状与柔和色块，不能只贴文字标签。
- 图面保持教科书插图质感：标注简洁（≤ 8 字）、用虚引线 .leader 指向关键部位，可配 1 组 2 态极简切换按钮，点击关键部位触发 window.askTutor(...)。`,
};

export function getGisDiagramGuidelines(modules?: readonly GisDiagramModule[]): string {
  const picked = modules && modules.length > 0 ? modules : [];
  const seen = new Set<GisDiagramModule>();
  const sections: string[] = [GIS_DIAGRAM_CORE_GUIDELINE];
  for (const mod of picked) {
    if (seen.has(mod) || !(mod in GIS_DIAGRAM_MODULE_GUIDELINES)) continue;
    seen.add(mod);
    sections.push(GIS_DIAGRAM_MODULE_GUIDELINES[mod]);
  }
  return sections.join('\n\n');
}

export function listGisDiagramModules(): readonly GisDiagramModule[] {
  return GIS_DIAGRAM_MODULES;
}
