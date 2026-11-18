type ExampleProject = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  tags: readonly string[];
  href: string;
};

/**
 * External GIS applications kept for inspiration. These are not AGISTutor
 * courses and must not be described as authored by, or importable into, this
 * project. Add new entries to this list when a project is verified.
 */
const EXAMPLES: readonly ExampleProject[] = [
  {
    id: 'mythmap',
    title: '山海寻踪 / MythMap',
    subtitle: '《山海经》文本与地图结合的 WebGIS',
    description: '把《山海经》中的地点、异兽与叙事组织到一张可浏览的网络地图里。读代码或体验交互，可以看到一个 GIS 应用怎样把文本、空间位置和图层组织在一起。',
    tags: ['WebGIS', '叙事地图', '外部项目'],
    href: 'https://github.com/hyc1005/mythmap',
  },
];

function MapIllustration() {
  return <svg className="example-art" viewBox="0 0 420 240" role="img" aria-label="抽象的山海地图轮廓示意">
    <defs>
      <linearGradient id="example-dusk" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#e9efe7" />
        <stop offset="1" stopColor="#dfe7dc" />
      </linearGradient>
    </defs>
    <rect width="420" height="240" fill="url(#example-dusk)" />
    <g stroke="#b9c7b8" strokeWidth="1" fill="none" opacity="0.7">
      <path d="M0 64 H420 M0 120 H420 M0 176 H420" />
      <path d="M70 0 V240 M150 0 V240 M230 0 V240 M310 0 V240" />
    </g>
    <path d="M-20 206 C60 190 92 150 150 158 C210 166 232 128 292 138 C350 148 380 120 440 132"
      stroke="#245a46" strokeWidth="2.4" fill="none" />
    <path d="M-20 232 C70 214 120 190 186 196 C252 202 286 172 356 180 C392 184 414 176 440 178"
      stroke="#7d9c87" strokeWidth="1.6" fill="none" strokeDasharray="5 6" />
    <path d="M46 168 C74 108 118 116 138 92 C158 68 198 84 214 74 C240 58 268 96 300 92 C330 88 348 108 366 122"
      stroke="#3f6b58" strokeWidth="1.3" fill="none" opacity="0.8" />
    <g fill="#245a46">
      <circle cx="138" cy="92" r="4.5" />
      <circle cx="214" cy="74" r="4.5" />
      <circle cx="300" cy="92" r="4.5" />
    </g>
    <g fill="#7d9c87">
      <circle cx="96" cy="146" r="3.5" />
      <circle cx="256" cy="126" r="3.5" />
      <circle cx="352" cy="146" r="3.5" />
    </g>
    <g fontFamily="ui-sans-serif, system-ui" fontSize="11" fill="#3d5647">
      <text x="132" y="80">北山</text>
      <text x="209" y="62">中山</text>
      <text x="295" y="80">南山</text>
    </g>
    <path d="M340 34 l8 14 l-16 0 z" fill="#245a46" opacity="0.75" />
    <text x="336" y="30" fontFamily="ui-sans-serif, system-ui" fontSize="10" fill="#245a46">N</text>
  </svg>;
}

export default function ExamplesPage() {
  return <main className="layout examples-page">
    <header className="examples-head">
      <span className="eyebrow">课程范例 · 外部 GIS 应用</span>
      <h1>把 GIS 用起来的项目</h1>
      <p>这里收录外部 GIS 应用，作为课程之外的参考：看看别人怎样把数据、地图和一段叙事组织在一起。它们不由 AGISTutor 制作，也不能直接导入为课程。</p>
    </header>

    <ul className="example-list">
      {EXAMPLES.map((project) => <li key={project.id} className="example-card">
        <MapIllustration />
        <div className="example-body">
          <div className="example-meta"><span className="status-chip">GIS 应用范例</span>{project.tags.map((tag) => <span key={tag} className="example-tag">{tag}</span>)}</div>
          <h2>{project.title}</h2>
          <p className="example-subtitle">{project.subtitle}</p>
          <p>{project.description}</p>
          <p className="example-observation"><strong>打开后观察</strong> · 先从《山海经》中的一个地点入手，看看它怎样与地图上的标记对应。再比较从文本与地图出发，分别能找到什么。</p><p className="example-disclaimer">外部项目：不由 AGISTutor 制作，也不作为 AGISTutor 课程使用。</p>
          <a className="button" href={project.href} target="_blank" rel="noopener noreferrer">查看 GitHub 仓库 ↗</a>
        </div>
      </li>)}
    </ul>
  </main>;
}
