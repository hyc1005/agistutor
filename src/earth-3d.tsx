import { StaticPlate } from './earth-static';
import { cutaway } from './earth-cutaway';
import { useStudio } from './ui/diorama-studio';
import { useWebglSuspended } from './ui/webgl-budget';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { geoEquirectangular, geoGraticule10, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import { assetUrl } from './base-url';
import { prefersReducedMotion } from './motion';
import { pickText, useLocale } from './i18n';
import {
  depthBandOf,
  loadEarthSeismicData,
  REGIME_BY_CODE,
  type FeaturedQuake,
  type PlateBoundaryFilter,
  type PlateBoundaryKind,
  type QuakeTuple,
  type SeismicDepthBand,
  type SeismicDepthFilter,
} from './earth-seismic-data';

export type { PlateBoundaryFilter, PlateBoundaryKind, SeismicDepthFilter, FeaturedQuake };

export type EarthLayerId = 'crust' | 'moho' | 'mantle' | 'gutenberg' | 'outer-core' | 'inner-core';

export function EarthCutaway3D({
  activeLayer,
}: {
  activeLayer: EarthLayerId;
}) {
  const [locale] = useLocale();
  const [angle, rotate] = useState<[number, number]>([0, 0]);
  const drag = useRef<[number, number] | null>(null);
  const hasDragged = angle[0] !== 0 || angle[1] !== 0;
  const { ref, failed: fallback } = useStudio(cutaway, {
    layer: activeLayer,
    angle,
    surface: (refresh: () => void) => {
      const { texture, loadRealCoastlines } = createEarthTexture();
      loadRealCoastlines(refresh);
      return texture;
    },
  });
  if (fallback) return <StaticPlate name="cut" title="地球内部圈层剖切" />;

  return (
    <div className="earth-3d-wrap geo-cut">
      <canvas
        ref={ref}
        className="geo-sphere"
        onPointerDown={(e) => {
          drag.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dx = e.clientX - drag.current[0];
          const dy = e.clientY - drag.current[1];
          drag.current = [e.clientX, e.clientY];
          rotate(([x, y]) => [x + dx * 0.009, Math.max(-1, Math.min(1, y + dy * 0.009))]);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onDoubleClick={() => rotate([0, 0])}
        aria-label={pickText(
          locale,
          '可拖拽旋转的 3D 剖切地球，展示地壳、地幔、外核与内核',
          'Interactive 3D Earth cutaway showing crust, mantle, outer core, and inner core',
        )}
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
 * real world coastlines, Fresnel atmosphere, and seismic belt clusters
 * grouped by convergent, divergent, and transform regimes.
 */
export function EarthTectonics3D({
  boundaryFilter = 'all',
  depthFilter = 'all',
  showBoundaries = true,
  selectedQuake = null,
  onSelectQuake,
}: {
  boundaryFilter?: PlateBoundaryFilter;
  depthFilter?: SeismicDepthFilter;
  showBoundaries?: boolean;
  selectedQuake?: FeaturedQuake | null;
  onSelectQuake?: (quake: FeaturedQuake | null) => void;
}) {
  const [locale] = useLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const suspended = useWebglSuspended();
  const [hasDragged, setHasDragged] = useState(false);
  const stateRef = useRef({ boundaryFilter, depthFilter, showBoundaries, onSelectQuake });
  stateRef.current = { boundaryFilter, depthFilter, showBoundaries, onSelectQuake };

  useEffect(() => {
    if (suspended) return;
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

    // 3. Real PB2002 plate boundary LineSegments (3 draw calls) & USGS 2025 InstancedMesh (<= 9 draw calls)
    const boundaryGroup = new THREE.Group();
    root.add(boundaryGroup);
    const boundaryMats: Record<PlateBoundaryKind, THREE.LineBasicMaterial> = {
      subduction: new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.72 }),
      ridge: new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.62 }),
      transform: new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.68 }),
    };
    disposables.push(boundaryMats.subduction, boundaryMats.ridge, boundaryMats.transform);

    const depthColor: Record<SeismicDepthBand, number> = {
      shallow: 0xfb7185,
      intermediate: 0xfbbf24,
      deep: 0x38bdf8,
    };
    const depthRadius: Record<SeismicDepthBand, number> = {
      shallow: 1.013,
      intermediate: 1.0155,
      deep: 1.018,
    };

    const markerGeo = new THREE.SphereGeometry(1, 8, 6);
    const ringGeo = new THREE.RingGeometry(0.74, 1.0, 24);
    const hitGeo = new THREE.SphereGeometry(0.044, 8, 6);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    disposables.push(markerGeo, ringGeo, hitGeo, hitMat);

    type QuakeBucket = {
      kind: PlateBoundaryKind;
      depthBand: SeismicDepthBand;
      mesh: THREE.InstancedMesh;
      mat: THREE.MeshBasicMaterial;
    };
    const quakeBuckets: QuakeBucket[] = [];
    const pulseRings: {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      phase: number;
      kind: PlateBoundaryKind;
      depthBand: SeismicDepthBand;
    }[] = [];
    const hitTargets: { mesh: THREE.Mesh; quake: FeaturedQuake }[] = [];

    let alive = true;
    loadRealCoastlines(() => {
      if (alive) renderer.render(scene, camera);
    });

    void loadEarthSeismicData().then(({ usgs, boundaries }) => {
      if (!alive) return;

      // Build 3 LineSegments meshes from PB2002 segments
      const lineCoords: Record<PlateBoundaryKind, number[]> = {
        subduction: [],
        ridge: [],
        transform: [],
      };
      for (const [regimeCode, pts] of boundaries.segments) {
        const kind = REGIME_BY_CODE[regimeCode];
        const arr = lineCoords[kind];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = lonLatToVec3(pts[i][0], pts[i][1], 1.007);
          const b = lonLatToVec3(pts[i + 1][0], pts[i + 1][1], 1.007);
          const dist = a.distanceTo(b);
          const steps = dist > 0.08 ? Math.min(8, Math.ceil(dist / 0.05)) : 1;
          let prev = a;
          for (let s = 1; s <= steps; s++) {
            const next = s === steps ? b : a.clone().lerp(b, s / steps).normalize().multiplyScalar(1.007);
            arr.push(prev.x, prev.y, prev.z, next.x, next.y, next.z);
            prev = next;
          }
        }
      }
      for (const kind of ['subduction', 'ridge', 'transform'] as const) {
        if (lineCoords[kind].length === 0) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(lineCoords[kind], 3));
        disposables.push(geo);
        const lines = new THREE.LineSegments(geo, boundaryMats[kind]);
        lines.renderOrder = 2;
        boundaryGroup.add(lines);
      }

      // Group all 2,129 USGS 2025 earthquakes into 3x3 (regime x depthBand) InstancedMesh buckets
      const grouped = new Map<string, { kind: PlateBoundaryKind; depthBand: SeismicDepthBand; items: QuakeTuple[] }>();
      for (const q of usgs.quakes) {
        const kind = REGIME_BY_CODE[q[4]];
        const depthBand = depthBandOf(q[2]);
        const key = `${kind}:${depthBand}`;
        let entry = grouped.get(key);
        if (!entry) {
          entry = { kind, depthBand, items: [] };
          grouped.set(key, entry);
        }
        entry.items.push(q);
      }

      const dummy = new THREE.Object3D();
      for (const { kind, depthBand, items } of grouped.values()) {
        const mat = new THREE.MeshBasicMaterial({
          color: depthColor[depthBand],
          transparent: true,
          opacity: 0.92,
        });
        disposables.push(mat);
        const inst = new THREE.InstancedMesh(markerGeo, mat, items.length);
        const r = depthRadius[depthBand];
        items.forEach((q, idx) => {
          dummy.position.copy(lonLatToVec3(q[0], q[1], r));
          const magBoost = Math.pow(Math.max(0, q[3] - 5.0), 1.35) * 0.0042;
          dummy.scale.setScalar(0.0075 + magBoost);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.renderOrder = depthBand === 'deep' ? 5 : depthBand === 'intermediate' ? 4 : 3;
        root.add(inst);
        quakeBuckets.push({ kind, depthBand, mesh: inst, mat });
      }

      // Add pulsing rings + click hit targets for M>=7.0 featured earthquakes
      usgs.featured.forEach((fq, idx) => {
        const kind = REGIME_BY_CODE[fq.regime];
        const depthBand = depthBandOf(fq.depth);
        const ringMat = new THREE.MeshBasicMaterial({
          color: depthColor[depthBand],
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        disposables.push(ringMat);
        const ring = new THREE.Mesh(ringGeo, ringMat);
        const surfPos = lonLatToVec3(fq.lon, fq.lat, 1.02);
        ring.position.copy(surfPos);
        ring.lookAt(surfPos.clone().multiplyScalar(2));
        ring.renderOrder = 6;
        root.add(ring);
        pulseRings.push({ mesh: ring, mat: ringMat, phase: (idx * 0.37) % 1, kind, depthBand });

        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.copy(surfPos);
        root.add(hitMesh);
        hitTargets.push({ mesh: hitMesh, quake: fq });
      });

      renderer.render(scene, camera);
    }).catch(() => {});

    let dragging = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';

    const onDown = (e: PointerEvent) => {
      dragging = true;
      setHasDragged(true);
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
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
    const onUp = (e: PointerEvent) => {
      const wasTap = dragging && Math.hypot(e.clientX - downX, e.clientY - downY) < 6;
      dragging = false;
      dom.style.cursor = 'grab';
      if (wasTap && stateRef.current.onSelectQuake && hitTargets.length > 0) {
        const rect = dom.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitTargets.map((t) => t.mesh), false);
        const matched = hits[0] ? hitTargets.find((t) => t.mesh === hits[0].object)?.quake ?? null : null;
        stateRef.current.onSelectQuake(matched);
      }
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

      const dark = document.documentElement.dataset.theme === 'dark';
      sphereMat.color.setHex(dark ? 0x91abc5 : 0xffffff);
      keyLight.intensity = dark ? 1.24 : 1.96;
      const { boundaryFilter: curFilter, depthFilter: curDepth, showBoundaries: showB } = stateRef.current;

      // Smoothly highlight matching plate boundaries & seismic depth/regime buckets
      const fade = reduced ? 1 : 0.18;
      for (const k of ['subduction', 'ridge', 'transform'] as const) {
        const match = curFilter === 'all' || curFilter === k;
        boundaryMats[k].opacity += ((match ? 0.74 : 0.12) - boundaryMats[k].opacity) * fade;
      }

      for (const bucket of quakeBuckets) {
        const matchBoundary = curFilter === 'all' || curFilter === bucket.kind;
        const matchDepth = curDepth === 'all' || curDepth === bucket.depthBand;
        const targetOpacity = matchBoundary && matchDepth ? 0.94 : curDepth !== 'all' && !matchDepth ? 0.02 : 0.08;
        bucket.mat.opacity += (targetOpacity - bucket.mat.opacity) * fade;
        bucket.mesh.visible = bucket.mat.opacity > 0.03;
      }

      boundaryGroup.visible = showB;

      // Animate expanding shockwave pulse rings on M>=7.0 featured quakes
      for (const ring of pulseRings) {
        const active =
          (curFilter === 'all' || curFilter === ring.kind) &&
          (curDepth === 'all' || curDepth === ring.depthBand);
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
      renderer.forceContextLoss();
      dom.remove();
    };
  }, [suspended]);

  if (fallback || suspended) return <StaticPlate name="globe" title="板块边界与模拟震源"/>;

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
      {selectedQuake && (
        <div className="earth-quake-callout" role="status">
          <strong>M{selectedQuake.mag.toFixed(1)} · {pickText(locale, selectedQuake.placeZh, selectedQuake.place)}</strong>
          <span>{pickText(locale, `震源深 ${selectedQuake.depth} km · ${selectedQuake.date}`, `Depth ${selectedQuake.depth} km · ${selectedQuake.date}`)}</span>
          {onSelectQuake && (
            <button type="button" aria-label={pickText(locale, '关闭震中信息', 'Close earthquake details')} onClick={() => onSelectQuake(null)}>×</button>
          )}
        </div>
      )}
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
  const suspended = useWebglSuspended();
  const [hasDragged, setHasDragged] = useState(false);
  const stateRef = useRef({ exaggeration, showEllipsoid });
  stateRef.current = { exaggeration, showEllipsoid };

  useEffect(() => {
    if (suspended) return;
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
      renderer.forceContextLoss();
      dom.remove();
    };
  }, [suspended]);

  if (fallback || suspended) {
    return (
      <div className="earth-3d-fallback">
        {suspended
          ? pickText(locale, '助教侧栏已展开，3D 大地水准面已休眠以节省显存（关闭侧栏自动恢复）。', '3D geoid paused while the tutor drawer is open (close drawer to resume).')
          : pickText(locale, '当前浏览器未启用 WebGL，无法渲染 3D 大地水准面。', 'WebGL is disabled in this browser; unable to render the 3D geoid.')}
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
