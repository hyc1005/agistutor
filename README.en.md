<div align="center">

# AGISTutor

**Learn GIS in the browser — and build the exercises there too.**

[简体中文](README.md) · [English](README.en.md) · [Live Demo (GitHub Pages)](https://hyc1005.github.io/agistutor/)

![Release](https://img.shields.io/badge/version-v1.1.0-0F766E?style=flat-square)
![Stack](https://img.shields.io/badge/React_19-TypeScript_·_Vite_8-1F2937?style=flat-square)
![Engine](https://img.shields.io/badge/Engine-RustGIS_WASM-0F766E?style=flat-square)
![Deploy](https://img.shields.io/badge/Deploy-GitHub_Pages-2563EB?style=flat-square)

<br />

<img src="docs/screenshots/hero-act1-light.png" alt="AGISTutor WebGL Crystal Teardrop Earth Hero and Meniscus" width="880" />

</div>

---

## Preview

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/hero-act2-dark.png" alt="Crystal teardrop Earth hero in Precision Obsidian Dark mode" />
      <br /><sub><b>Precision Obsidian · Crystal Teardrop Hero in Synced Dark Mode</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/hero-act2-light.png" alt="Play / Do / Learn homepage with right-docked AI Tutor orb" />
      <br /><sub><b>Play / Do / Learn Homepage · Right-Docked AI Tutor Water Bead</b></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/curriculum-graph.png" alt="14-course prerequisite graph" />
      <br /><sub><b>14-Course Roadmap (4 Stages + 4 GIS Capability Domains)</b></sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/curriculum-detail.png" alt="Earth Science orthographic 3D watershed diorama workbench" />
      <br /><sub><b>Editorial Diorama Benchmark · Orthographic 3D + GLSL Mineral Shaders</b></sub>
    </td>
  </tr>
</table>

---

## Key Features

- **Teaching assistant**. Click the half-visible globe on the right edge of a lesson to open the sidebar. Select a passage first to quote it. Expand a question to see which text, captions or lab feedback the assistant received. Sending an image thumbnail requires confirmation each time. See the [offline evaluation guide in Chinese](docs/TEACHING_AGENT_EVALUATION.md).

- **Beginner-Friendly Three-Act WebGL Droplet Homepage**: Zero-dependency WebGL shaders render a translucent meniscus ceiling and a suspended crystal-clear teardrop encapsulating the spinning dot-matrix Earth (with phase-lagged meniscus coupling, tip-aiming tilt, and damped capillary surface ripples). On scroll, the teardrop morphs into a right-edge magnetic "AI GIS Tutor" orb, then plunges into the footer's North Pole Earth lake with real-time 2D wave-equation refraction ripples before auto-sleeping at 0% GPU.
- **14-Course Structured Route**: Organized across **Foundations (3) → Core (5) → Extension (4) → Practice (2)** with zero intra-column backtracking, graph/list toggle, bidirectional hover highlights (upstream prerequisites + downstream unlocks), and filtering across 4 orthogonal GIS capability domains (Geodesy & Datums / Remote Sensing & Cartography / Spatial Data & Analysis / Algorithms & Engineering).
- **Learning Archive & 24-Plate EPSG Export Studio**: Features a 16-seal cartographic achievement vault (including 4 encrypted hidden easter eggs and custom-course guest seals), tiered stamp-unlock animations, custom 8-seal curation, and high-resolution bilingual PNG poster export across 24 curated EPSG plates (Archival Light / Obsidian Dark × Desktop 16:9 / Mobile 9:16).
- **Editorial Diorama Scientific Visuals**: Built on a unified `<CourseChapterDeck>` (fixed-height 60:40 split with `<= 2px` zero-jump chapter switching), `<ExhibitFrame>` exhibit chrome, `<TactileSlider>` vernier scrub bars, `<ExercismQuiz>` focused self-checks, and a shared orthographic Three.js + GLSL mineral-pigment engine (`src/ui/diorama-studio.ts`, zero `.riv` proprietary dependencies). `01-earth` (Earth Science) now serves as the bilingual benchmark — featuring a 3D hydrologic watershed cutaway, P/S-wave liquid vs. solid core contrast, morphing 3D rock specimen + non-linear rock-cycle state machine, and Andean subduction / 70 Ma Himalayan collision cutaways — codified in [COURSE_TEMPLATE.md](docs/COURSE_TEMPLATE.md) for all 14 courses.
- **Embedded RustGIS WASM Workbench**: Zero-install spatial analysis in a same-origin `iframe` (`postMessage` bridge) supporting buffers, clipping, Landsat band combinations, projection switching, and identity-checked SQL attribute queries.
- **4-Step Course Authoring Editor**: Instructors can upload WGS84 GeoJSON, author explanation scenes and query-checked practice stages, and export/import portable `.json` course packages.
- **Pure Static & Dual Theme**: Courses, project snapshots, and progress persist in browser `localStorage`; Light Studio and Precision Obsidian Dark themes sync seamlessly with RustGIS.

---

## Representative Courses & Labs

| Case / Lab | Course | Format | What Students Do |
| --- | --- | --- | --- |
| Earth systems: hydrologic cycle, interior, rock cycle & orogeny | Earth Science | Orthographic 3D/GLSL dioramas + state machine + bilingual | 256×192 watershed cutaway, 3D cutaway Earth with P/S-wave liquid vs. solid core contrast, morphing 3D mineral specimen + branching rock cycle, 3D global seismicity + Andean/Himalayan 70 Ma orogeny, 5-era fossil gallery & 1-to-1 self-check |
| Two-station leveling & closure adjustment | Surveying | 5-chapter single-deck + 2.5D field sim | Contrast elevation/Δh/building height, slope vs. horizontal distance, telescopic leveling & handwritten fieldbook, 4-station closed-loop tolerance check & adjustment |
| Satellite ranging & error diagnosis | GNSS Positioning | Interactive stage + SVG lab | 1/2/3-satellite trilateration, receiver clock bias Δt slider, DOP geometry comparison & multipath/occlusion troubleshooting |
| Storm flood monitoring | GIS Programming | Block-style Python + live map | Reorder variables, trace `for + if` loops line-by-line to flag flood/elevation stations |
| Campus building footprints | GIS Fundamentals | 3 scenes + 3 lab stages | Select buildings by attribute, compute geometry areas, and compare |
| Campus AED coverage | Spatial Analysis | 4 scenes + 4 lab stages | Run a 300 m buffer & path clip; contrast straight-line coverage vs. walkable distance |
| Remote sensing bands | Remote Sensing | Curtain + RustGIS | Interpret Landsat 7 true-colour (3-2-1), false-colour (4-3-2), and SLC-off scan gaps |
| Web map layers & tile loading | WebGIS Development | CSS 3D cascade + dual viewport | Inspect real OSM 3-tier layers (basemap/data/view), tile caching, BBOX filtering, and GeoJSON export |

---

## Tech Stack & Structure

- **Frontend**: `React 19` · `TypeScript` · `Vite 8` · `Base UI` · `Motion` · `Sonner` · Native `WebGL` Fluid & Wave Shaders · `d3-geo` · `MapLibre GL` · `Three.js`
- **GIS Workbench Engine**: Powered by open-source [RustGIS](https://github.com/opengeos/RustGIS) (Rust → WebAssembly, Apache-2.0)
- **Testing & CI**: `node:test` (unit tests covering the teaching assistant, geoscience & property invariants, handbook schema, archive atlas & RustGIS protocol checks) · `Playwright` E2E (`test:earth` zero-jump & WebGL fallback + 12-route dual-theme smoke suite) · GitHub Actions deployment to GitHub Pages

> **Workbench Attribution (RustGIS)**: AGISTutor does not build its own GIS engine — it **embeds and builds upon the open-source [RustGIS](https://github.com/opengeos/RustGIS) project (Apache-2.0)** as the in-browser GIS workbench (pinned WASM bundle in `public/rustgis/`, integrated via same-origin `iframe` + `postMessage`; you can also try its standalone hosted build at [web.rustgis.app](https://web.rustgis.app)). See [provenance.json](public/rustgis/provenance.json) and [LICENSE.txt](public/rustgis/LICENSE.txt).

```text
src/                  React app (3-act WebGL droplet hero, curriculum route, single-deck workbenches, RustGIS lab, editor)
docs/handbook/        Structured 14-course handbooks (for human study, future RAG & small-model fine-tuning)
public/rustgis/       Pinned RustGIS WASM bundle, provenance manifest & license
public/data/          Campus GeoJSON, Landsat imagery, synthetic inspection data & 96 v4 EPSG plates (WebP)
tests/                node:test unit tests & Playwright browser regression suite
.github/workflows/    GitHub Pages subpath (/agistutor/) build & deploy workflow
```

---

## Local Development & Tests

Requires **Node.js 22+** and a WebGL-capable Chromium browser:

```bash
git clone https://github.com/hyc1005/agistutor.git
cd agistutor
npm install
npm run dev -- --port 5183 --strictPort
```

Open `http://127.0.0.1:5183/`.

```bash
npm run build          # TypeScript check + Vite production build
npm test               # Run the regular unit tests
npm run test:earth     # Run 01-earth dual-theme, zero-jump & WebGL fallback regression
npm run test:theme     # Run light/dark dual-theme Playwright smoke check (requires dev server)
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
