import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { prefersReducedMotion } from './motion';
import { pickText, useLocale } from './i18n';

export type EarthLayerId = 'crust' | 'moho' | 'mantle' | 'gutenberg' | 'outer-core' | 'inner-core';

/**
 * Procedural equirectangular Earth texture (ocean + simplified continents)
 * so the 3D cutaway globe looks crisp in both light and dark modes with zero external image fetches.
 */
function createEarthSurfaceTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Ocean gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#bae6fd');
    grad.addColorStop(0.14, '#1d6fa5');
    grad.addColorStop(0.5, '#155e8f');
    grad.addColorStop(0.86, '#1d6fa5');
    grad.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle graticule lines
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 12; i++) {
      const x = (w / 12) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let j = 1; j < 6; j++) {
      const y = (h / 6) * j;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Simplified stylized continents
    ctx.fillStyle = '#3b8c66';
    const blobs: [number, number, number, number][] = [
      // North America
      [118, 74, 48, 30], [104, 98, 22, 18],
      // South America
      [162, 156, 22, 36], [174, 178, 12, 22],
      // Europe & Asia
      [272, 68, 28, 18], [344, 72, 72, 32], [380, 108, 26, 20],
      // Africa
      [274, 128, 34, 38], [286, 162, 16, 20],
      // Australia
      [420, 168, 24, 16],
      // Greenland
      [196, 38, 18, 12],
    ];
    for (const [cx, cy, rx, ry] of blobs) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Polar caps
    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 18, w, 18);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural radial-gradient texture for concentric cutaway strata (Mantle / Outer Core).
 * RingGeometry UVs map center -> (0.5, 0.5) and outer radius -> edge, so radial bands align cleanly.
 */
function createRadialStrataTexture(stops: readonly [number, string][]): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric thermal/mineral rings for depth
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.2;
    for (let r = 24; r < cx; r += 16) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Interactive 3D Earth with a clean 1/8 octant cutaway revealing Crust, Mantle, Outer Core, and Inner Core.
 */
export function EarthCutaway3D({ activeLayer }: { activeLayer: EarthLayerId }) {
  const [locale] = useLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const activeRef = useRef<EarthLayerId>(activeLayer);
  activeRef.current = activeLayer;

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

    const width = Math.max(280, host.clientWidth || 380);
    const heightFor = (w: number) => Math.min(362, Math.max(240, w * .82));
    const height = heightFor(width);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(2.35, 1.55, 2.55);
    camera.lookAt(0, 0, 0);

    // Balanced studio lighting so cutaway faces read cleanly in both light and dark modes
    scene.add(new THREE.AmbientLight(0xffffff, 0.92));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(5, 6, 4);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.48);
    fillLight.position.set(-4, 2, 3);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0x99f6e4, 0.35);
    rimLight.position.set(-4, -3, -4);
    scene.add(rimLight);

    const BASE_ROT_X = 0.18;
    const BASE_ROT_Y = -0.58;
    const root = new THREE.Group();
    root.rotation.set(BASE_ROT_X, BASE_ROT_Y, 0);
    scene.add(root);

    const surfaceTex = createEarthSurfaceTexture();
    const mantleTex = createRadialStrataTexture([
      [0.52, '#9a2a14'],
      [0.68, '#c2410c'],
      [0.84, '#ea580c'],
      [0.96, '#fb923c'],
      [1.0, '#fdba74'],
    ]);
    const outerCoreTex = createRadialStrataTexture([
      [0.42, '#fef08a'],
      [0.68, '#fbbf24'],
      [0.92, '#f59e0b'],
      [1.0, '#d97706'],
    ]);

    const crustMat = new THREE.MeshStandardMaterial({ map: surfaceTex, color: 0xffffff, roughness: 0.62, metalness: 0.04 });
    const crustCutMat = new THREE.MeshStandardMaterial({ color: 0x8b6b48, roughness: 0.78, side: THREE.DoubleSide });
    const mantleMat = new THREE.MeshStandardMaterial({ map: mantleTex, color: 0xffffff, roughness: 0.68, side: THREE.DoubleSide });
    const outerCoreMat = new THREE.MeshStandardMaterial({ map: outerCoreTex, color: 0xffffff, roughness: 0.48, side: THREE.DoubleSide });
    const innerCoreMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      roughness: 0.28,
      emissive: 0xfde047,
      emissiveIntensity: 0.35,
    });

    // Build outer Earth shell with (+x, +y, +z) octant removed
    const lowerGeo = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    root.add(new THREE.Mesh(lowerGeo, crustMat));
    const upperGeo = new THREE.SphereGeometry(1, 48, 24, Math.PI, Math.PI * 1.5, 0, Math.PI / 2);
    root.add(new THREE.Mesh(upperGeo, crustMat));

    // Inner core (full glowing sphere at center, visible in the cutaway pocket)
    const innerCoreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 24), innerCoreMat);
    root.add(innerCoreMesh);

    // Helper: non-overlapping orthogonal quarter-ring faces for each stratum,
    // returning face handles so the selected layer can smoothly step outward.
    type StrataFaces = { xy: THREE.Mesh; yz: THREE.Mesh; xz: THREE.Mesh };
    const addCutawayRingFaces = (innerR: number, outerR: number, mat: THREE.Material): StrataFaces => {
      const xy = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 48, 1, 0, Math.PI / 2), mat);
      root.add(xy);

      const yz = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 48, 1, 0, Math.PI / 2), mat);
      yz.rotation.y = -Math.PI / 2;
      root.add(yz);

      const xz = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 48, 1, -Math.PI / 2, Math.PI / 2), mat);
      xz.rotation.x = -Math.PI / 2;
      root.add(xz);

      return { xy, yz, xz };
    };

    const setFacesOffset = (faces: StrataFaces, offset: number) => {
      faces.xy.position.z = offset;
      faces.yz.position.x = offset;
      faces.xz.position.y = offset;
    };

    // Helper: add 3 orthogonal quarter-ring boundary arcs (used for Moho, Gutenberg & active highlights)
    const addBoundaryArcs = (radius: number, thickness: number, mat: THREE.Material, zOffset: number) => {
      const group = new THREE.Group();
      const innerR = Math.max(0.01, radius - thickness / 2);
      const outerR = radius + thickness / 2;

      const xy = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 48, 1, 0, Math.PI / 2), mat);
      xy.position.z = zOffset;
      group.add(xy);

      const yz = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 48, 1, 0, Math.PI / 2), mat);
      yz.rotation.y = -Math.PI / 2;
      yz.position.x = zOffset;
      group.add(yz);

      const xz = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 48, 1, -Math.PI / 2, Math.PI / 2), mat);
      xz.rotation.x = -Math.PI / 2;
      xz.position.y = zOffset;
      group.add(xz);

      root.add(group);
      return group;
    };

    // Non-overlapping concentric strata faces (zero z-fighting)
    const crustFaces = addCutawayRingFaces(0.94, 1.0, crustCutMat);
    const mantleFaces = addCutawayRingFaces(0.54, 0.94, mantleMat);
    const outerCoreFaces = addCutawayRingFaces(0.24, 0.54, outerCoreMat);
    setFacesOffset(crustFaces, 0.001);
    setFacesOffset(mantleFaces, 0.001);
    setFacesOffset(outerCoreFaces, 0.001);

    // Moho (r=0.94) & Gutenberg (r=0.54) discontinuity arcs
    const mohoMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    const gutenbergMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    const mohoArcs = addBoundaryArcs(0.94, 0.022, mohoMat, 0.012);
    const gutenbergArcs = addBoundaryArcs(0.54, 0.022, gutenbergMat, 0.012);

    // Active-layer crisp outer rim highlight
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
    const crustRim = addBoundaryArcs(1.0, 0.024, rimMat, 0.016);
    const innerRim = addBoundaryArcs(0.24, 0.024, rimMat, 0.016);

    // Pointer drag rotation + smooth recenter whenever activeLayer changes
    let dragging = false;
    let userDragged = false;
    let recenterRequested = false;
    let lastLayer: EarthLayerId = activeRef.current;
    let lastX = 0;
    let lastY = 0;
    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';

    const onDown = (e: PointerEvent) => {
      dragging = true;
      userDragged = true;
      recenterRequested = false;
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
      root.rotation.x = Math.max(-0.9, Math.min(0.9, root.rotation.x + dy * 0.008));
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
      const w = Math.max(260, host.clientWidth || 380);
      const nextHeight = heightFor(w);
      camera.aspect = w / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(w, nextHeight);
    };
    window.addEventListener('resize', onResize);

    // Smooth per-stratum step-out interpolation state
    let crustOff = 0.001;
    let mantleOff = 0.001;
    let outerOff = 0.001;
    let innerScale = 1.0;
    let elapsed = 0;

    let raf = 0;
    const reduced = prefersReducedMotion();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      elapsed += 0.018;

      const cur = activeRef.current;
      if (cur !== lastLayer) {
        lastLayer = cur;
        // Smoothly bring the cutaway back to the front whenever user picks a layer/boundary
        recenterRequested = true;
        userDragged = false;
      }

      const isBoundary = cur === 'moho' || cur === 'gutenberg';

      // Harmonious focus contrast: keep unselected layers readable instead of muddy dark gray
      crustMat.color.setHex(cur === 'crust' ? 0xffffff : 0xaab8c6);
      crustMat.emissive.setHex(cur === 'crust' ? 0x0f766e : 0x000000);
      crustMat.emissiveIntensity = cur === 'crust' ? 0.16 : 0;
      crustCutMat.color.setHex(cur === 'crust' ? 0xc8955c : 0x6b5c4d);

      mantleMat.color.setHex(cur === 'mantle' ? 0xffffff : isBoundary ? 0xb59588 : 0x9b8278);
      mantleMat.emissive.setHex(cur === 'mantle' ? 0xc2410c : 0x000000);
      mantleMat.emissiveIntensity = cur === 'mantle' ? 0.28 : 0;

      outerCoreMat.color.setHex(cur === 'outer-core' ? 0xffffff : isBoundary ? 0xc4ad84 : 0xa59272);
      outerCoreMat.emissive.setHex(cur === 'outer-core' ? 0xd97706 : 0x000000);
      outerCoreMat.emissiveIntensity = cur === 'outer-core' ? 0.32 : 0;

      innerCoreMat.color.setHex(cur === 'inner-core' ? 0xffffff : 0xc4bc8e);
      innerCoreMat.emissiveIntensity = cur === 'inner-core' ? 0.85 : 0.18;

      // Smooth 3D step-out highlight on the selected stratum
      const lerpFactor = reduced ? 1 : 0.16;
      crustOff += ((cur === 'crust' ? 0.014 : 0.001) - crustOff) * lerpFactor;
      mantleOff += ((cur === 'mantle' ? 0.018 : 0.001) - mantleOff) * lerpFactor;
      outerOff += ((cur === 'outer-core' ? 0.022 : 0.001) - outerOff) * lerpFactor;
      innerScale += ((cur === 'inner-core' ? 1.12 : 1.0) - innerScale) * lerpFactor;

      setFacesOffset(crustFaces, crustOff);
      setFacesOffset(mantleFaces, mantleOff);
      setFacesOffset(outerCoreFaces, outerOff);
      innerCoreMesh.scale.setScalar(innerScale);

      // Moho (r=0.94) and Gutenberg (r=0.54) discontinuity arcs
      const pulse = reduced ? 0 : Math.sin(elapsed * 2.8) * 0.006;
      mohoMat.color.setHex(cur === 'moho' ? 0x2dd4bf : cur === 'mantle' ? 0xfdba74 : 0xe2e8f0);
      mohoMat.opacity = cur === 'moho' ? 1.0 : cur === 'crust' || cur === 'mantle' ? 0.72 : 0.34;
      mohoArcs.scale.setScalar(cur === 'moho' ? 1.008 + pulse : 1.0);

      gutenbergMat.color.setHex(cur === 'gutenberg' ? 0x38bdf8 : cur === 'outer-core' ? 0xfde68a : 0xe2e8f0);
      gutenbergMat.opacity = cur === 'gutenberg' ? 1.0 : cur === 'mantle' || cur === 'outer-core' ? 0.72 : 0.34;
      gutenbergArcs.scale.setScalar(cur === 'gutenberg' ? 1.012 + pulse : 1.0);

      crustRim.visible = cur === 'crust';
      innerRim.visible = cur === 'inner-core';

      // Keep cutaway facing viewer with a gentle sway instead of spinning behind the globe
      if (!dragging) {
        if (recenterRequested) {
          const targetY = BASE_ROT_Y + (reduced ? 0 : Math.sin(elapsed * 0.55) * 0.14);
          root.rotation.y += (targetY - root.rotation.y) * 0.1;
          root.rotation.x += (BASE_ROT_X - root.rotation.x) * 0.1;
          if (Math.abs(targetY - root.rotation.y) < 0.005 && Math.abs(BASE_ROT_X - root.rotation.x) < 0.005) {
            recenterRequested = false;
          }
        } else if (!userDragged && !reduced) {
          root.rotation.y = BASE_ROT_Y + Math.sin(elapsed * 0.55) * 0.14;
          root.rotation.x = BASE_ROT_X + Math.sin(elapsed * 0.35) * 0.03;
        }
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      surfaceTex.dispose();
      mantleTex.dispose();
      outerCoreTex.dispose();
      renderer.dispose();
    };
  }, []);

  if (fallback) {
    return (
      <div className="earth-3d-fallback">
        {pickText(locale, '当前浏览器未启用 WebGL，无法渲染 3D 剖切地球。', 'WebGL is disabled in this browser; unable to render the 3D Earth cutaway.')}
      </div>
    );
  }

  return (
    <div className="earth-3d-wrap">
      <div
        ref={hostRef}
        className="earth-3d-canvas"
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

    const width = Math.max(280, host.clientWidth || 380);
    const height = Math.min(362, Math.max(267, width * .66));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0.7, 3.35);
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
      const w = Math.max(260, host.clientWidth || 380);
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', onResize);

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
