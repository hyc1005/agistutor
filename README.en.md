<div align="center">

# AGISTutor

**Learn GIS in the browser — and build the exercises there too.**

[简体中文](README.md) · [English](README.en.md) · [Live Demo (GitHub Pages)](https://hyc1005.github.io/agistutor/)

![Release](https://img.shields.io/badge/version-v1.1.0-0F766E?style=flat-square)
![Stack](https://img.shields.io/badge/React_19-TypeScript_·_Vite_8-1F2937?style=flat-square)
![Engine](https://img.shields.io/badge/Engine-RustGIS_WASM-0F766E?style=flat-square)
![Deploy](https://img.shields.io/badge/Deploy-GitHub_Pages-2563EB?style=flat-square)

<br />

<img src="docs/screenshots/hero-act1-light.png" alt="AGISTutor 3D Earth Hero and Signal Arcs" width="880" />

</div>

---

## Preview

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/hero-act2-light.png" alt="Two-act sticky docking hero in Light Studio mode" />
      <br /><sub><b>Light Studio · Sticky Docking Overview</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/hero-act2-dark.png" alt="Two-act sticky docking hero in Precision Obsidian Dark mode" />
      <br /><sub><b>Precision Obsidian · Synced Dark Mode</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/curriculum-graph.png" alt="14-course prerequisite graph" />
      <br /><sub><b>14-Course Prerequisite Graph & Tracks</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/curriculum-detail.png" alt="Interactive concept lesson and lab stage" />
      <br /><sub><b>Bidirectional Step Sync & Interactive Stage</b></sub>
    </td>
  </tr>
</table>

---

## Key Features

- **14-Course Structured Route**: Organized across **Foundations (3) → Core (5) → Extension (4) → Practice (2)** with zero intra-column backtracking, graph/list views, bidirectional hover highlights (upstream prerequisites + downstream unlocks), and 3 goal-based tracks.
- **Interactive Concept Stages**: Built on a shared `<StageShell>` foundation with route-level lazy loading, combining a `cobe` 2.1 unrolling 3D/2D globe (scroll-linked flatten, click-outside toggle, and offscreen idle pause), `d3-geo` map projections, `MapLibre GL` vector scenes, and `Three.js` terrain/hydrology simulations.
- **Embedded RustGIS WASM Workbench**: Zero-install spatial analysis in a same-origin `iframe` (`postMessage` bridge) supporting buffers, clipping, Landsat band combinations, and identity-checked SQL attribute queries.
- **4-Step Course Authoring Editor**: Instructors can upload WGS84 GeoJSON, author explanation scenes and query-checked practice stages, and export/import portable `.json` course packages.
- **Pure Static & Dual Theme**: Courses, project snapshots, and progress persist in browser `localStorage`; Light Studio and Precision Obsidian Dark themes sync seamlessly with RustGIS.

---

## Representative Cases & Labs

| Case / Lab | Course | Format | What Students Do |
| --- | --- | --- | --- |
| Why do maps distort? | Earth Science | Interactive + RustGIS | Compare Greenland vs. Africa under Mercator and equal-area projections |
| Campus building footprints | GIS Fundamentals | 3 scenes + 3 lab stages | Select buildings by attribute, compute geometry areas, and compare |
| Campus AED coverage | Spatial Analysis | 4 scenes + 4 lab stages | Run a 300 m buffer & path clip; contrast coverage vs. walkable distance |
| Remote sensing bands | Remote Sensing | Curtain + RustGIS | Interpret Landsat 7 true-colour (3-2-1), false-colour (4-3-2), and SLC-off gaps |
| Web map layers & tile loading | WebGIS Development | CSS 3D cascade + dual viewport | Inspect real OSM 3-tier layers (basemap/data/view), tile caching, BBOX filtering, and GeoJSON export |

---

## Tech Stack & Structure

- **Frontend**: `React 19` · `TypeScript` · `Vite 8` · `Base UI` · `Motion` · `Sonner` · `cobe` v2 · `d3-geo` · `MapLibre GL` · `Three.js`
- **GIS Workbench Engine**: Powered by open-source [RustGIS](https://github.com/opengeos/RustGIS) (Rust → WebAssembly, Apache-2.0)
- **Testing & CI**: `node:test` (93 unit tests) · `Playwright` E2E & dual-theme smoke suite · GitHub Actions deployment to GitHub Pages

> **Workbench Attribution (RustGIS)**: AGISTutor does not build its own GIS engine — it **embeds and builds upon the open-source [RustGIS](https://github.com/opengeos/RustGIS) project (Apache-2.0)** as the in-browser GIS workbench (pinned WASM bundle in `public/rustgis/`, integrated via same-origin `iframe` + `postMessage`; you can also try its standalone hosted build at [web.rustgis.app](https://web.rustgis.app)). See [provenance.json](public/rustgis/provenance.json) and [LICENSE.txt](public/rustgis/LICENSE.txt).

```text
src/                  React app (3D hero, curriculum route, concept stages, RustGIS lab, editor)
public/rustgis/       Pinned RustGIS WASM bundle, provenance manifest & license
public/data/          Campus GeoJSON, Landsat imagery & synthetic inspection exercise data
tests/                node:test unit tests & Playwright browser regression suite
.github/workflows/    GitHub Pages subpath (/agistutor/) build & deploy workflow
```

---

## Local Development & Tests

Requires **Node.js 24+** and a WebGL-capable Chromium browser:

```bash
git clone https://github.com/hyc1005/agistutor.git
cd agistutor
npm install
npm run dev -- --port 5183 --strictPort
```

Open `http://127.0.0.1:5183/`.

```bash
npm run build          # TypeScript check + Vite production build
npm test               # Run 93 unit tests
npm run test:theme     # Run light/dark dual-theme Playwright smoke check
npm run test:browser   # Run full Playwright suite (requires dev server on :5183)
```

---

<details>
<summary><b>Data Sources, Engine Provenance & Boundaries</b></summary>

- **Campus basemap & buildings**: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL); the AED location is hypothetical for teaching only.
- **Synthetic exercise data**: `public/data/author-exercises/riverside-inspection/` contains synthetic teaching data and does not represent a real site.
- **RustGIS engine**: Prebuilt WASM bundle (Apache-2.0, see [public/rustgis/LICENSE.txt](public/rustgis/LICENSE.txt) and [provenance.json](public/rustgis/provenance.json)).
- **Local storage scope**: Courses, project snapshots, and progress reside in browser `localStorage`; export `.json` course packages before clearing site data.
- **Repository license**: Code in this repository does not yet include an open-source license file; please contact the maintainer via GitHub Issues before reusing or redistributing.

</details>


---

> 💬 **Feedback Welcome**: Have ideas for the curriculum roadmap, interactive visuals, or lab exercises? Please open a [GitHub Issue](https://github.com/hyc1005/agistutor/issues) — your feedback directly helps improve the course design!
