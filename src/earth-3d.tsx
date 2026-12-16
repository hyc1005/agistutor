import { StaticPlate } from './earth-static';
import { cutaway } from './earth-cutaway';
import { useStudio } from './ui/diorama-studio';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { geoEquirectangular, geoGraticule10, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import { assetUrl } from './base-url';
import { prefersReducedMotion } from './motion';
import { pickText, useLocale } from './i18n';

export type EarthLayerId = 'crust' | 'moho' | 'mantle' | 'gutenberg' | 'outer-core' | 'inner-core';
export type SeismicWaveMode = 'off' | 'real-liquid' | 'hypo-solid';

export function EarthCutaway3D({
  activeLayer,
  waveMode = 'off',
}: {
  activeLayer: EarthLayerId;
  waveMode?: SeismicWaveMode;
}) {
  const [locale] = useLocale();
  const [angle,rotate]=useState<[number,number]>([0,0]);
  const drag=useRef<[number,number] | null>(null);
  const hasDragged=angle[0]!==0||angle[1]!==0;
  const {ref,failed:fallback}=useStudio(cutaway,{
    layer:activeLayer,waves:waveMode,angle,
    surface:(refresh:()=>void)=>{
      const {texture,loadRealCoastlines}=createEarthTexture();
      loadRealCoastlines(refresh);
      return texture;
    },
  });
  if (fallback) return <StaticPlate name="cut" title="液态外核与地震波"/>;

  return (
    <div className="earth-3d-wrap geo-cut">
      <canvas ref={ref} className="geo-sphere"
        onPointerDown={e=>{drag.current=[e.clientX,e.clientY];e.currentTarget.setPointerCapture(e.pointerId);}}
        onPointerMove={e=>{
          if(!drag.current)return;
          const dx=e.clientX-drag.current[0],dy=e.clientY-drag.current[1];
          drag.current=[e.clientX,e.clientY];
          rotate(([x,y])=>[x+dx*.009,Math.max(-1,Math.min(1,y+dy*.009))]);
        }}
        onLostPointerCapture={()=>{drag.current=null}}
        onDoubleClick={()=>rotate([0,0])}
        aria-label={pickText(locale, '可拖拽旋转的 3D 剖切地球，展示地壳、地幔、外核与内核', 'Interactive 3D Earth cutaway showing crust, mantle, outer core, and inner core')}
      />
      <span className={`earth-3d-drag-badge${hasDragged ? ' is-dismissed' : ''}`} aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
          <path d="M3 3v5h5" />
          <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
          <path d="M16 16h5v5" />
        </svg>
        360°
      </span>
      {waveMode !== 'off' && (
        <div className="earth-wave-legend" aria-live="polite">
          <span>
            <i className="is-pwave" />
            {pickText(locale, 'P 波（纵波 · 折射穿核）', 'P-wave (refracts through core)')}
          </span>
          <span>
            <i className="is-swave" />
            {waveMode === 'real-liquid'
              ? pickText(locale, 'S 波（遇液态外核中断）', 'S-wave (stopped by liquid core)')
              : pickText(locale, 'S 波（假设固态 · 穿透地核）', 'S-wave (hypothetical solid core)')}
          </span>
        </div>
      )}
    </div>
  );
}

export type QuakeDepthFilter = 'all' | 'shallow' | 'mid' | 'deep';

type QuakeEvent = {
  id: string;
  lon: number;
  lat: number;
  depthKm: number;
  mag: number;
  band: 'shallow' | 'mid' | 'deep';
  featured?: boolean;
};

type PlateBoundary = {
  kind: 'subduction' | 'ridge' | 'transform';
  points: readonly [number, number][];
};

// Typed tectonic plate boundaries (lon, lat) in degrees
const PLATE_BOUNDARIES: readonly PlateBoundary[] = [
  // Western Pacific Ring of Fire (subduction)
  {
    kind: 'subduction',
    points: [[162, 56], [150, 45], [142, 36], [132, 26], [126, 12], [134, 2], [150, -6], [168, -16], [178, -24], [175, -38], [166, -46]],
  },
  // Aleutian -> Alaska -> Cascadia -> Middle America -> Peru-Chile Trench (subduction)
  {
    kind: 'subduction',
    points: [[168, 54], [-174, 51], [-152, 58], [-132, 54], [-125, 45]],
  },
  {
    kind: 'transform',
    points: [[-125, 42], [-122, 37], [-118, 34], [-114, 30], [-109, 23]],
  },
  {
    kind: 'subduction',
    points: [[-105, 19], [-92, 14], [-82, 7], [-79, -2], [-76, -12], [-71, -24], [-72, -38], [-74, -52]],
  },
  // Alpine-Himalayan & Sunda Collision/Subduction Belt
  {
    kind: 'subduction',
    points: [[-6, 36], [14, 38], [28, 38], [46, 36], [62, 30], [78, 34], [92, 28], [97, 16], [95, 4], [106, -8], [124, -8]],
  },
  // Mid-Atlantic Ridge (divergent)
  {
    kind: 'ridge',
    points: [[-18, 66], [-28, 52], [-34, 38], [-44, 22], [-38, 6], [-18, -4], [-14, -20], [-14, -38], [-6, -54]],
  },
  // East Pacific Rise (divergent)
  {
    kind: 'ridge',
    points: [[-108, 20], [-104, 8], [-106, -6], [-112, -22], [-114, -38], [-124, -54]],
  },
  // East African Rift & Indian Ocean Ridge (divergent)
  {
    kind: 'ridge',
    points: [[42, 12], [36, -2], [34, -14], [48, -32], [68, -26], [78, -42], [110, -48], [140, -52]],
  },
];

// Curated iconic global earthquakes
const FEATURED_QUAKES: readonly QuakeEvent[] = [
  { id: 'wenchuan', lon: 103.4, lat: 31.0, depthKm: 19, mag: 7.9, band: 'shallow', featured: true },
  { id: 'tohoku', lon: 142.4, lat: 38.3, depthKm: 29, mag: 9.1, band: 'shallow', featured: true },
  { id: 'sumatra', lon: 95.9, lat: 3.3, depthKm: 30, mag: 9.1, band: 'shallow', featured: true },
  { id: 'valdivia', lon: -73.0, lat: -38.2, depthKm: 33, mag: 9.5, band: 'shallow', featured: true },
  { id: 'alaska', lon: -147.6, lat: 61.0, depthKm: 25, mag: 9.2, band: 'shallow', featured: true },
  { id: 'san-francisco', lon: -122.4, lat: 37.8, depthKm: 12, mag: 7.9, band: 'shallow', featured: true },
  { id: 'turkey', lon: 37.0, lat: 37.2, depthKm: 18, mag: 7.8, band: 'shallow', featured: true },
  { id: 'nepal', lon: 84.7, lat: 28.2, depthKm: 15, mag: 7.8, band: 'shallow', featured: true },
  { id: 'iceland', lon: -21.0, lat: 64.0, depthKm: 10, mag: 6.5, band: 'shallow' },
  { id: 'mid-atlantic', lon: -32.0, lat: 10.5, depthKm: 12, mag: 6.8, band: 'shallow' },
  { id: 'nz-kaikoura', lon: 173.0, lat: -42.7, depthKm: 15, mag: 7.8, band: 'shallow', featured: true },
  { id: 'mexico', lon: -98.5, lat: 18.5, depthKm: 48, mag: 7.1, band: 'shallow' },
  // Intermediate (70–300 km) along Wadati-Benioff subduction zones
  { id: 'hindu-kush', lon: 70.4, lat: 36.5, depthKm: 210, mag: 7.5, band: 'mid', featured: true },
  { id: 'japan-mid', lon: 140.2, lat: 36.5, depthKm: 140, mag: 7.2, band: 'mid' },
  { id: 'andes-mid', lon: -68.5, lat: -22.5, depthKm: 125, mag: 7.4, band: 'mid' },
  { id: 'kuril-mid', lon: 151.0, lat: 46.5, depthKm: 165, mag: 7.3, band: 'mid' },
  { id: 'java-mid', lon: 110.5, lat: -7.5, depthKm: 110, mag: 7.0, band: 'mid' },
  { id: 'philippines-mid', lon: 125.0, lat: 7.2, depthKm: 180, mag: 7.2, band: 'mid' },
  // Deep-focus (>300 km) exclusively inside deep subducting slabs
  { id: 'bolivia-deep', lon: -67.6, lat: -13.8, depthKm: 631, mag: 8.2, band: 'deep', featured: true },
  { id: 'okhotsk-deep', lon: 153.2, lat: 54.9, depthKm: 609, mag: 8.3, band: 'deep', featured: true },
  { id: 'fiji-deep', lon: -178.1, lat: -18.2, depthKm: 600, mag: 8.2, band: 'deep', featured: true },
  { id: 'tonga-deep', lon: -177.2, lat: -21.0, depthKm: 520, mag: 7.9, band: 'deep' },
  { id: 'bonin-deep', lon: 140.5, lat: 27.8, depthKm: 664, mag: 7.8, band: 'deep', featured: true },
  { id: 'banda-deep', lon: 129.0, lat: -6.5, depthKm: 430, mag: 7.4, band: 'deep' },
];

// Deterministic realistic belt density (~150 events) so the seismic swarm itself traces Earth's plates
function buildGlobalQuakeSwarm(): readonly QuakeEvent[] {
  const list: QuakeEvent[] = [...FEATURED_QUAKES];
  let seed = 20261215;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  let seq = 0;
  for (const boundary of PLATE_BOUNDARIES) {
    const pts = boundary.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const [lon1, lat1] = pts[i];
      const [lon2, lat2] = pts[i + 1];
      const steps = boundary.kind === 'subduction' ? 3 : 2;
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.25 + rand() * 0.5) / steps;
        const jitterLon = (rand() - 0.5) * 3.2;
        const jitterLat = (rand() - 0.5) * 2.6;
        const lon = lon1 + (lon2 - lon1) * t + jitterLon;
        const lat = Math.max(-75, Math.min(75, lat1 + (lat2 - lat1) * t + jitterLat));
        const r = rand();
        let band: 'shallow' | 'mid' | 'deep' = 'shallow';
        let depthKm = 12 + rand() * 48;
        if (boundary.kind === 'subduction') {
          if (r > 0.78) {
            band = 'deep';
            depthKm = 340 + rand() * 300;
          } else if (r > 0.48) {
            band = 'mid';
            depthKm = 85 + rand() * 195;
          }
        }
        list.push({
          id: `swarm-${seq++}`,
          lon,
          lat,
          depthKm,
          mag: 6.2 + rand() * 1.6,
          band,
        });
      }
    }
  }
  return list;
}

export const GLOBAL_QUAKES: readonly QuakeEvent[] = buildGlobalQuakeSwarm();

function lonLatToVec3(lon: number, lat: number, radius: number): THREE.Vector3 {
  const phi = ((lon + 180) * Math.PI) / 180;
  const theta = ((90 - lat) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

let cachedEarthCanvas: HTMLCanvasElement | null = null;
let cachedWorldTopoPromise: Promise<any> | null = null;

function drawScientificEarth(canvas: HTMLCanvasElement, worldTopo?: any) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Deep ocean gradient
  const ocean = ctx.createLinearGradient(0, 0, 0, h);
  ocean.addColorStop(0, '#386b80');
  ocean.addColorStop(0.22, '#24596b');
  ocean.addColorStop(0.5, '#1c5168');
  ocean.addColorStop(0.78, '#24596b');
  ocean.addColorStop(1, '#386b80');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, w, h);

  const proj = geoEquirectangular().fitSize([w, h], { type: 'Sphere' });
  const path = geoPath(proj, ctx);

  // Subtle scientific graticule
  ctx.beginPath();
  path(geoGraticule10());
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  if (worldTopo?.objects?.land || worldTopo?.objects?.countries) {
    const landObj = worldTopo.objects.land ?? worldTopo.objects.countries;
    const landGeo = feature(worldTopo, landObj) as any;

    // Sage continents
    ctx.beginPath();
    path(landGeo);
    ctx.fillStyle = '#829b85';
    ctx.fill();

    // Crisp luminous cyan-slate coastline
    ctx.strokeStyle = 'rgba(210, 236, 210, 0.75)';
    ctx.lineWidth = 1.35;
    ctx.stroke();
  }
}

function createEarthTexture(): { texture: THREE.CanvasTexture; loadRealCoastlines: (onReady: () => void) => void } {
  if (!cachedEarthCanvas) {
    cachedEarthCanvas = document.createElement('canvas');
    cachedEarthCanvas.width = 2048;
    cachedEarthCanvas.height = 1024;
    drawScientificEarth(cachedEarthCanvas);
  }
  const texture = new THREE.CanvasTexture(cachedEarthCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const loadRealCoastlines = (onReady: () => void) => {
    if (!cachedWorldTopoPromise) {
      cachedWorldTopoPromise = fetch(assetUrl('data/world-110m.topo.json'))
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    }
    cachedWorldTopoPromise.then((topo) => {
      if (topo && cachedEarthCanvas) {
        drawScientificEarth(cachedEarthCanvas, topo);
        texture.needsUpdate = true;
        onReady();
      }
    });
  };

  return { texture, loadRealCoastlines };
}

/**
 * High-craft 3D Scientific Globe showing typed tectonic plate boundaries,
 * real world coastlines, Fresnel atmosphere, and depth-embedded global earthquakes
 * (with optional X-ray mantle transparency to reveal Wadati-Benioff subduction slabs).
 */
export function EarthTectonics3D({
  depthFilter,
  showBoundaries = true,
  xray = false,
}: {
  depthFilter: QuakeDepthFilter;
  showBoundaries?: boolean;
  xray?: boolean;
}) {
  const [locale] = useLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const stateRef = useRef({ depthFilter, showBoundaries, xray });
  stateRef.current = { depthFilter, showBoundaries, xray };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setFallback(true);
      return;
    }

    const measure = () => ({
      width: Math.max(280, host.clientWidth || 480),
      height: Math.max(300, Math.min(440, Math.round(host.clientHeight || 400))),
    });
    const { width, height } = measure();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 50);
    camera.position.set(0, 0.56, 3.95);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.95));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4.5, 5.5, 4.5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.6);
    rimLight.position.set(-5, -1, -3);
    scene.add(rimLight);

    camera.position.z = 3.95 / Math.min(1,camera.aspect);
    const root = new THREE.Group();
    // Face Western Pacific Ring of Fire + East Asia + Sunda initially
    root.rotation.set(0.2, -3.86, 0);
    scene.add(root);

    const disposables: { dispose: () => void }[] = [];

    // 1. Real-coastline scientific globe
    const { texture: surfaceTex, loadRealCoastlines } = createEarthTexture();
    disposables.push(surfaceTex);
    const sphereGeo = new THREE.SphereGeometry(1, 64, 48);
    const sphereMat = new THREE.MeshStandardMaterial({
      map: surfaceTex,
      roughness: 0.78,
      metalness: 0.08,
      transparent: true,
      opacity: 1,
    });
    disposables.push(sphereGeo, sphereMat);
    const globeMesh = new THREE.Mesh(sphereGeo, sphereMat);
    globeMesh.renderOrder = 1;
    root.add(globeMesh);

    // Subtle inner core reference sphere (visible in X-ray mantle mode)
    const coreGeo = new THREE.SphereGeometry(0.54, 32, 24);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x0f2942,
      transparent: true,
      opacity: 0,
      wireframe: true,
    });
    disposables.push(coreGeo, coreMat);
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    root.add(coreMesh);

    // 2. Fresnel atmospheric rim glow shell
    const atmoGeo = new THREE.SphereGeometry(1.075, 48, 36);
    const atmoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: {
        uColor: { value: new THREE.Color(0x76aabd) },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float fresnel = pow(1.0 - max(0.0, dot(-vNormal, vViewDir)), 2.6);
          gl_FragColor = vec4(uColor, fresnel * 0.34);
        }
      `,
    });
    disposables.push(atmoGeo, atmoMat);
    root.add(new THREE.Mesh(atmoGeo, atmoMat));

    // 3. Color-coded glowing tectonic plate boundary tubes
    const boundaryGroup = new THREE.Group();
    root.add(boundaryGroup);
    const boundaryMats: Record<PlateBoundary['kind'], THREE.MeshBasicMaterial> = {
      subduction: new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.78 }),
      ridge: new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 }),
      transform: new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.7 }),
    };
    disposables.push(boundaryMats.subduction, boundaryMats.ridge, boundaryMats.transform);

    for (const boundary of PLATE_BOUNDARIES) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < boundary.points.length - 1; i++) {
        const a = lonLatToVec3(boundary.points[i][0], boundary.points[i][1], 1.008);
        const b = lonLatToVec3(boundary.points[i + 1][0], boundary.points[i + 1][1], 1.008);
        const segs = 5;
        for (let s = 0; s < segs; s++) {
          pts.push(a.clone().lerp(b, s / segs).normalize().multiplyScalar(1.008));
        }
      }
      const last = boundary.points[boundary.points.length - 1];
      pts.push(lonLatToVec3(last[0], last[1], 1.008));
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 2), 0.0048, 5, false);
      disposables.push(tubeGeo);
      boundaryGroup.add(new THREE.Mesh(tubeGeo, boundaryMats[boundary.kind]));
    }

    // 4. Depth-embedded global earthquake swarm + pulse shockwave rings + radial depth stems
    const bandColor: Record<'shallow' | 'mid' | 'deep', number> = {
      shallow: 0xff4d5a,
      mid: 0xfbbf24,
      deep: 0x38bdf8,
    };
    const markerGeo = new THREE.SphereGeometry(1, 12, 10);
    const ringGeo = new THREE.RingGeometry(0.75, 1.0, 24);
    disposables.push(markerGeo, ringGeo);

    const bandMats = {
      shallow: new THREE.MeshBasicMaterial({ color: bandColor.shallow, transparent: true, opacity: 0.96 }),
      mid: new THREE.MeshBasicMaterial({ color: bandColor.mid, transparent: true, opacity: 0.94 }),
      deep: new THREE.MeshBasicMaterial({ color: bandColor.deep, transparent: true, opacity: 0.98 }),
    };
    const stemMats = {
      mid: new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55 }),
      deep: new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }),
    };
    disposables.push(bandMats.shallow, bandMats.mid, bandMats.deep, stemMats.mid, stemMats.deep);

    const pulseRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; band: 'shallow' | 'mid' | 'deep' }[] = [];
    let phaseIdx = 0;

    for (const q of GLOBAL_QUAKES) {
      // Embed intermediate & deep earthquakes radially inside Earth's mantle (660 km ≈ 0.104 R_earth)
      const depthRadius =
        q.band === 'shallow'
          ? 1.015
          : Math.max(0.86, 1.0 - (q.depthKm / 6371) * 1.25);

      const pos = lonLatToVec3(q.lon, q.lat, depthRadius);
      const mesh = new THREE.Mesh(markerGeo, bandMats[q.band]);
      mesh.position.copy(pos);
      const baseScale = q.featured
        ? 0.02 + Math.max(0, q.mag - 6.8) * 0.0065
        : 0.011 + Math.max(0, q.mag - 6.2) * 0.004;
      mesh.scale.setScalar(baseScale);
      mesh.renderOrder = 3;
      root.add(mesh);

      // Radial depth stem from hypocenter to surface epicenter for mid/deep quakes
      if (q.band !== 'shallow') {
        const surfacePos = lonLatToVec3(q.lon, q.lat, 1.01);
        const stemGeo = new THREE.BufferGeometry().setFromPoints([pos, surfacePos]);
        disposables.push(stemGeo);
        const stem = new THREE.Line(stemGeo, stemMats[q.band]);
        stem.renderOrder = 2;
        root.add(stem);
      }

      // Expanding pulse ring on featured earthquakes
      if (q.featured) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: bandColor[q.band],
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        disposables.push(ringMat);
        const ring = new THREE.Mesh(ringGeo, ringMat);
        const surfPos = lonLatToVec3(q.lon, q.lat, 1.018);
        ring.position.copy(surfPos);
        ring.lookAt(surfPos.clone().multiplyScalar(2));
        ring.renderOrder = 4;
        root.add(ring);
        pulseRings.push({ mesh: ring, mat: ringMat, phase: (phaseIdx++ * 0.43) % 1, band: q.band });
      }
    }

    let alive = true;
    loadRealCoastlines(() => {
      if (alive) renderer.render(scene, camera);
    });

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';

    const onDown = (e: PointerEvent) => {
      dragging = true;
      setHasDragged(true);
      lastX = e.clientX;
      lastY = e.clientY;
      dom.style.cursor = 'grabbing';
      dom.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      root.rotation.y += dx * 0.008;
      root.rotation.x = Math.max(-1.05, Math.min(1.05, root.rotation.x + dy * 0.008));
    };
    const onUp = () => {
      dragging = false;
      dom.style.cursor = 'grab';
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);

    let visible = true;
    const observer = new IntersectionObserver(
      (entries) => { visible = entries[0]?.isIntersecting ?? true; },
      { threshold: 0.05 },
    );
    observer.observe(host);

    const onResize = () => {
      const next = measure();
      camera.aspect = next.width / next.height;
      camera.position.z = 3.95 / Math.min(1,camera.aspect);
      camera.updateProjectionMatrix();
      renderer.setSize(next.width, next.height);
    };
    window.addEventListener('resize', onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    let raf = 0;
    let clock = 0;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const tick = () => {
      const reduced = motion.matches;
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) return;
      if (!reduced) clock += 0.012;

      const dark=document.documentElement.dataset.theme==='dark';
      sphereMat.color.setHex(dark?0x91abc5:0xffffff);
      bandMats.deep.color.setHex(dark?0x6addff:0x0074b8);
      keyLight.intensity=dark?1.24:1.96;
      const { depthFilter: curFilter, showBoundaries: showB, xray: curXray } = stateRef.current;

      // Smoothly dim non-matching depth bands instead of harsh hide
      const fade = reduced ? 1 : .16;
      const targetShallow = curFilter === 'all' || curFilter === 'shallow' ? 0.96 : 0.08;
      const targetMid = curFilter === 'all' || curFilter === 'mid' ? 0.94 : 0.08;
      const targetDeep = curFilter === 'all' || curFilter === 'deep' ? 0.98 : 0.08;
      bandMats.shallow.opacity += (targetShallow - bandMats.shallow.opacity) * fade;
      bandMats.mid.opacity += (targetMid - bandMats.mid.opacity) * fade;
      bandMats.deep.opacity += (targetDeep - bandMats.deep.opacity) * fade;
      stemMats.mid.opacity += ((curFilter === 'all' || curFilter === 'mid' ? 0.55 : 0.04) - stemMats.mid.opacity) * fade;
      stemMats.deep.opacity += ((curFilter === 'all' || curFilter === 'deep' ? 0.78 : 0.04) - stemMats.deep.opacity) * fade;

      // Smooth X-ray mantle transparency (auto-hint slightly translucent when filtering deep-only)
      const targetGlobeOpacity = curXray ? 0.44 : curFilter === 'deep' || curFilter === 'mid' ? 0.56 : 1.0;
      sphereMat.opacity += (targetGlobeOpacity - sphereMat.opacity) * fade;
      sphereMat.depthWrite = sphereMat.opacity > 0.88;
      coreMat.opacity += ((curXray || curFilter === 'deep' ? 0.12 : 0) - coreMat.opacity) * fade;

      boundaryGroup.visible = showB;

      // Animate expanding shockwave pulse rings on featured quakes
      for (const ring of pulseRings) {
        const active = curFilter === 'all' || curFilter === ring.band;
        const p = reduced ? 0.35 : (clock * 0.55 + ring.phase) % 1;
        const scale = 0.024 + p * 0.068;
        ring.mesh.scale.setScalar(scale);
        ring.mat.opacity = active ? (1 - p) * 0.72 : 0;
      }

      if (!dragging && !reduced) {
        root.rotation.y += 0.0022;
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      for (const item of disposables) item.dispose();
      renderer.dispose();
    };
  }, []);

  if (fallback) return <StaticPlate name="globe" title="板块边界与模拟震源"/>;

  return (
    <div className="earth-3d-wrap earth-3d-wrap--tectonics">
      <div
        ref={hostRef}
        className="earth-3d-canvas"
        aria-label={pickText(locale, '可旋转的 3D 板块边界与全球地震带地球', 'Interactive 3D globe showing plate boundaries and global earthquakes')}
      />
      <span className={`earth-3d-drag-badge${hasDragged ? ' is-dismissed' : ''}`} aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
          <path d="M3 3v5h5" />
          <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
          <path d="M16 16h5v5" />
        </svg>
        360°
      </span>
    </div>
  );
}

/**
 * Interactive 3D Geoid ("Gravity Potato") morphing between smooth Reference Ellipsoid (0%)
 * and exaggerated gravity undulations (100%) with optional Reference Ellipsoid wireframe.
 */
export function GeoidPotato3D({ exaggeration, showEllipsoid }: { exaggeration: number; showEllipsoid: boolean }) {
  const [locale] = useLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const stateRef = useRef({ exaggeration, showEllipsoid });
  stateRef.current = { exaggeration, showEllipsoid };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setFallback(true);
      return;
    }

    const measure = () => ({
      width: Math.max(280, host.clientWidth || 440),
      height: Math.max(280, Math.min(430, Math.round(host.clientHeight || 390))),
    });
    const { width, height } = measure();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0.66, 3.15);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
    keyLight.position.set(4, 5, 5);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    fillLight.position.set(-4, -3, -2);
    scene.add(fillLight);

    const root = new THREE.Group();
    scene.add(root);

    // Base high-res sphere for Geoid deformation
    const geo = new THREE.IcosahedronGeometry(1, 5);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    const baseDirs = new Float32Array(count * 3);
    const undulation = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    // Deterministic spherical harmonic-like gravity anomalies (Indian Ocean low, Iceland/New Guinea highs)
    for (let i = 0; i < count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;
      baseDirs[i * 3] = nx;
      baseDirs[i * 3 + 1] = ny;
      baseDirs[i * 3 + 2] = nz;

      const u =
        0.38 * Math.sin(nx * 3.1 + 0.6) * Math.cos(ny * 2.4) +
        0.34 * Math.cos(nz * 2.8 - 0.5) * Math.sin(nx * 2.1 + ny * 1.9) -
        0.28 * Math.sin(ny * 3.6 + nz * 2.2);
      undulation[i] = u;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const geoidMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.48,
      metalness: 0.08,
    });
    const geoidMesh = new THREE.Mesh(geo, geoidMat);
    root.add(geoidMesh);

    // Smooth Reference Ellipsoid wireframe shell
    const ellipGeo = new THREE.SphereGeometry(1.03, 24, 16);
    ellipGeo.scale(1.02, 0.96, 1.02); // subtle oblate flattening
    const wire = new THREE.LineSegments(
      new THREE.WireframeGeometry(ellipGeo),
      new THREE.LineBasicMaterial({ color: 0x0f766e, transparent: true, opacity: 0.42 }),
    );
    root.add(wire);

    const lowColor = new THREE.Color(0x0284c7);
    const midColor = new THREE.Color(0x14b8a6);
    const highColor = new THREE.Color(0xea580c);
    const tmpColor = new THREE.Color();

    let lastExag = -1;
    const applyDeformation = (exag: number) => {
      const k = exag / 100;
      const colorAttr = geo.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        const nx = baseDirs[i * 3];
        const ny = baseDirs[i * 3 + 1];
        const nz = baseDirs[i * 3 + 2];
        const u = undulation[i];
        // Subtle oblate ellipsoid base + exaggerated geoid bumps
        const r = 1 + u * 0.24 * k;
        pos.setXYZ(i, nx * r * 1.02, ny * r * 0.96, nz * r * 1.02);

        const cVal = Math.max(-1, Math.min(1, u * 1.45 * (0.25 + 0.75 * k)));
        if (cVal < 0) {
          tmpColor.copy(midColor).lerp(lowColor, -cVal);
        } else {
          tmpColor.copy(midColor).lerp(highColor, cVal);
        }
        colorAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
      }
      pos.needsUpdate = true;
      colorAttr.needsUpdate = true;
      geo.computeVertexNormals();
    };

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';

    const onDown = (e: PointerEvent) => {
      dragging = true;
      setHasDragged(true);
      lastX = e.clientX;
      lastY = e.clientY;
      dom.style.cursor = 'grabbing';
      dom.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      root.rotation.y += dx * 0.008;
      root.rotation.x = Math.max(-1.0, Math.min(1.0, root.rotation.x + dy * 0.008));
    };
    const onUp = () => {
      dragging = false;
      dom.style.cursor = 'grab';
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);

    let visible = true;
    const observer = new IntersectionObserver(
      (entries) => { visible = entries[0]?.isIntersecting ?? true; },
      { threshold: 0.05 },
    );
    observer.observe(host);

    const onResize = () => {
      const next = measure();
      camera.aspect = next.width / next.height;
      camera.updateProjectionMatrix();
      renderer.setSize(next.width, next.height);
    };
    window.addEventListener('resize', onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    let raf = 0;
    const reduced = prefersReducedMotion();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!visible) return;

      const { exaggeration: targetEx, showEllipsoid: show } = stateRef.current;
      const diff = targetEx - lastExag;
      if (Math.abs(diff) > 0.04) {
        lastExag = reduced ? targetEx : lastExag + diff * 0.24;
        if (Math.abs(targetEx - lastExag) <= 0.04) lastExag = targetEx;
        applyDeformation(lastExag);
      }
      wire.visible = show;

      if (!dragging && !reduced) {
        root.rotation.y += 0.003;
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      geo.dispose();
      ellipGeo.dispose();
      renderer.dispose();
    };
  }, []);

  if (fallback) {
    return (
      <div className="earth-3d-fallback">
        {pickText(locale, '当前浏览器未启用 WebGL，无法渲染 3D 大地水准面。', 'WebGL is disabled in this browser; unable to render the 3D geoid.')}
      </div>
    );
  }

  return (
    <div className="earth-3d-wrap">
      <div
        ref={hostRef}
        className="earth-3d-canvas"
        aria-label={pickText(locale, '可旋转的 3D 大地水准面重力土豆与参考椭球体线框', 'Interactive 3D geoid undulation model with reference ellipsoid wireframe')}
      />
      <span className={`earth-3d-drag-badge${hasDragged ? ' is-dismissed' : ''}`} aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
          <path d="M3 3v5h5" />
          <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
          <path d="M16 16h5v5" />
        </svg>
        360°
      </span>
    </div>
  );
}
