import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight, BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry,
  DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Raycaster, Scene, SphereGeometry, SRGBColorSpace,
  Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RIVER_THRESHOLD, type D8Result } from './d8-math';
import { ease, prefersReducedMotion } from './motion';

const CELL_SIZE = 1.52;
const CELL_GAP = 0.06;
const BASE_THICKNESS = 1.15;

function makeTopTexture(elev: number, acc: number, showAcc: boolean, isRiver: boolean, isSink: boolean, bgHex: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 160, 160);

  // Crisp inset cell border
  ctx.strokeStyle = isSink ? 'rgba(179,65,46,0.7)' : isRiver ? 'rgba(255,255,255,0.42)' : 'rgba(38,68,54,0.16)';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(4, 4, 152, 152);

  // Elevation number (top-left)
  ctx.font = '600 26px ui-monospace, Consolas, monospace';
  ctx.fillStyle = isRiver && acc > 16 ? '#eef8fe' : '#354b40';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(elev), 14, 12);

  // Accumulation number (bottom-right)
  if (showAcc) {
    ctx.font = '800 38px ui-monospace, Consolas, monospace';
    ctx.fillStyle = isRiver && acc > 16 ? '#ffffff' : isRiver ? '#0b4a6e' : '#1b5740';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(String(acc), 146, 148);
  }
  if (isSink) {
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = '#912f1f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('洼地', 80, 86);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Swiss cartographic hypsometric tinting: meadow green -> alpine sage -> sunlit apricot limestone, plus glossy cobalt river. */
function topColorHex(elev: number, min: number, max: number, isRiver: boolean, acc: number, maxAcc: number, isSink: boolean) {
  if (isSink) return '#f3cdc5';
  if (isRiver) {
    const k = Math.min(1, (acc - RIVER_THRESHOLD) / Math.max(1, maxAcc - RIVER_THRESHOLD));
    const r = Math.round(58 - k * 36);
    const g = Math.round(162 - k * 58);
    const b = Math.round(216 - k * 58);
    return `rgb(${r},${g},${b})`;
  }
  const span = Math.max(1, max - min);
  const t = Math.max(0, Math.min(1, (elev - min) / span));
  if (t < 0.5) {
    const k = t * 2;
    const r = Math.round(152 + k * 53);
    const g = Math.round(198 + k * 26);
    const b = Math.round(162 + k * 33);
    return `rgb(${r},${g},${b})`;
  }
  const k = (t - 0.5) * 2;
  const r = Math.round(205 + k * 34);
  const g = Math.round(224 + k * 2);
  const b = Math.round(195 + k * 9);
  return `rgb(${r},${g},${b})`;
}

type Droplet = {
  mesh: Mesh;
  r: number;
  c: number;
  t: number;
  speed: number;
};

export default function D8Diorama({ d8, step, editable, onCellClick, onFallback }: {
  d8: D8Result;
  step: number;
  editable: boolean;
  onCellClick: (r: number, c: number) => void;
  onFallback: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'top' | 'oblique'>('oblique');
  const onCellClickRef = useRef(onCellClick);
  onCellClickRef.current = onCellClick;
  const editableRef = useRef(editable);
  editableRef.current = editable;

  // Spherical orbit camera state (in radians): theta = azimuth, phi = polar angle from +Y.
  const camState = useRef({
    theta: -0.52,
    phi: 0.92,
    targetTheta: -0.52,
    targetPhi: 0.92,
    radius: 22.8,
    animFromTheta: -0.52,
    animFromPhi: 0.92,
    animT: 1,
    dragging: false,
    moved: false,
    lastX: 0,
    lastY: 0,
  });

  const sceneRef = useRef<{
    renderer: WebGLRenderer;
    scene: Scene;
    camera: PerspectiveCamera;
    terrainGroup: Group;
    droplets: Droplet[];
    blockMeshes: Mesh[];
    textures: CanvasTexture[];
  } | null>(null);

  const animateCameraTo = (theta: number, phi: number) => {
    const s = camState.current;
    s.animFromTheta = s.theta;
    s.animFromPhi = s.phi;
    s.targetTheta = theta;
    s.targetPhi = phi;
    s.animT = prefersReducedMotion() ? 1 : 0;
    if (prefersReducedMotion()) {
      s.theta = theta;
      s.phi = phi;
    }
  };

  // Step-choreographed smooth camera tilt: Step 0 starts top-down then tilts smoothly into 3D valley!
  useEffect(() => {
    if (step === 0) {
      setViewMode('oblique');
      const s = camState.current;
      s.theta = 0;
      s.phi = 0.08;
      const timer = window.setTimeout(() => animateCameraTo(-0.52, 0.92), prefersReducedMotion() ? 0 : 420);
      return () => window.clearTimeout(timer);
    } else if (step === 1) {
      setViewMode('oblique');
      animateCameraTo(-0.36, 0.78);
    } else if (step === 2) {
      setViewMode('oblique');
      animateCameraTo(-0.56, 0.96);
    } else {
      setViewMode('oblique');
      animateCameraTo(-0.46, 0.88);
    }
  }, [step]);

  // Mount Three.js renderer + continuous animation loop (smooth orbit + rolling raindrops).
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: WebGLRenderer;
    try {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2', { antialias: true });
      if (!context) { onFallback(); return; }
      renderer = new WebGLRenderer({ canvas, context, antialias: true });
    } catch {
      onFallback();
      return;
    }

    const scene = new Scene();
    scene.background = new Color('#eef3ec');
    const camera = new PerspectiveCamera(34, 16 / 10, 0.1, 120);

    // Warm museum diorama lighting
    scene.add(new HemisphereLight('#f7fbff', '#b9a892', 1.15));
    const sun = new DirectionalLight('#fff6e3', 1.45);
    sun.position.set(-10, 22, 12);
    scene.add(sun);
    const fill = new DirectionalLight('#d9ecff', 0.45);
    fill.position.set(14, 10, -12);
    scene.add(fill);
    scene.add(new AmbientLight('#ffffff', 0.25));

    // Geological cutaway earthen pedestal base
    const pedestalW = d8.cols * (CELL_SIZE + CELL_GAP) + 0.45;
    const pedestalD = d8.rows * (CELL_SIZE + CELL_GAP) + 0.45;
    const pedestal = new Mesh(
      new BoxGeometry(pedestalW, 0.65, pedestalD),
      new MeshStandardMaterial({ color: '#d0c4b2', roughness: 0.9 }),
    );
    pedestal.position.set(0, -0.325, 0);
    scene.add(pedestal);

    const terrainGroup = new Group();
    scene.add(terrainGroup);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    element.append(canvas);

    const state = { renderer, scene, camera, terrainGroup, droplets: [] as Droplet[], blockMeshes: [] as Mesh[], textures: [] as CanvasTexture[] };
    sceneRef.current = state;

    const resize = () => {
      const w = Math.max(1, element.clientWidth);
      const h = Math.max(1, element.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);

    // Pointer drag orbit + click raycasting for Step 4 dam/ditch editing
    const raycaster = new Raycaster();
    const pointer = new Vector2();

    const onDown = (e: PointerEvent) => {
      const s = camState.current;
      s.dragging = true;
      s.moved = false;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.animT = 1;
      canvas.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      const s = camState.current;
      if (!s.dragging) return;
      const dx = e.clientX - s.lastX;
      const dy = e.clientY - s.lastY;
      if (Math.hypot(dx, dy) > 3) s.moved = true;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.theta -= dx * 0.008;
      s.phi = Math.max(0.08, Math.min(1.28, s.phi - dy * 0.007));
    };
    const onUp = (e: PointerEvent) => {
      const s = camState.current;
      const wasClick = s.dragging && !s.moved;
      s.dragging = false;
      if (!wasClick || !editableRef.current) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(state.blockMeshes, false);
      const hit = hits[0]?.object?.userData as { r?: number; c?: number } | undefined;
      if (hit?.r !== undefined && hit?.c !== undefined) {
        onCellClickRef.current(hit.r, hit.c);
      }
    };
    const onContextLost = (e: Event) => { e.preventDefault(); onFallback(); };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', () => { camState.current.dragging = false; });
    canvas.addEventListener('webglcontextlost', onContextLost);

    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const s = camState.current;

      // Smooth camera transition
      if (s.animT < 1) {
        s.animT = Math.min(1, s.animT + dt / 0.72);
        const k = ease.inOut(s.animT);
        s.theta = s.animFromTheta + (s.targetTheta - s.animFromTheta) * k;
        s.phi = s.animFromPhi + (s.targetPhi - s.animFromPhi) * k;
      }

      const sinPhi = Math.sin(s.phi);
      camera.position.set(
        s.radius * sinPhi * Math.sin(s.theta),
        s.radius * Math.cos(s.phi) + 1.4,
        s.radius * sinPhi * Math.cos(s.theta),
      );
      camera.lookAt(0, 1.4, 0);

      // Animate rolling water droplets along D8 paths
      if (!prefersReducedMotion() && state.droplets.length > 0) {
        for (const drop of state.droplets) {
          drop.t = (drop.t + dt * drop.speed) % 1;
          const u = drop.mesh.userData as { from: Vector3; to: Vector3 };
          if (u?.from && u?.to) {
            drop.mesh.position.lerpVectors(u.from, u.to, drop.t);
            drop.mesh.position.y += Math.sin(drop.t * Math.PI) * 0.16;
          }
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      state.textures.forEach(t => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      sceneRef.current = null;
    };
  }, [onFallback, d8.rows, d8.cols]);

  // Rebuild 5×5 terrain blocks, D8 3D arrows, glowing river ribbon & rolling water droplets whenever `d8` or `step` changes.
  useEffect(() => {
    const state = sceneRef.current;
    if (!state) return;
    const { terrainGroup } = state;

    // Dispose previous meshes & textures cleanly
    terrainGroup.traverse(obj => {
      if (obj instanceof Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
    terrainGroup.clear();
    state.textures.forEach(t => t.dispose());
    state.textures = [];
    state.blockMeshes = [];
    state.droplets = [];

    const flat = d8.cells.flat();
    const minE = Math.min(...flat.map(c => c.elev));
    const maxE = Math.max(...flat.map(c => c.elev));
    const span = Math.max(1, maxE - minE);
    // Normalize vertical relief into a pleasing 0..3.0 world-unit diorama height
    const heightOf = (elev: number) => BASE_THICKNESS + ((elev - minE) / Math.max(8, span)) * 2.8;
    const posOf = (r: number, c: number) => ({
      x: (c - (d8.cols - 1) / 2) * (CELL_SIZE + CELL_GAP),
      z: (r - (d8.rows - 1) / 2) * (CELL_SIZE + CELL_GAP),
    });

    const showArrows = step >= 1;
    const showWater = step >= 2;
    const sideMat = new MeshStandardMaterial({ color: '#c4b7a3', roughness: 0.88 });

    // 1. Sculpted terrain columns (7×7)
    for (const cell of flat) {
      const h = heightOf(cell.elev);
      const { x, z } = posOf(cell.r, cell.c);
      const isRiver = showWater && cell.acc >= RIVER_THRESHOLD;
      const isSink = showArrows && cell.isSink;
      const hex = topColorHex(cell.elev, minE, maxE, isRiver, cell.acc, d8.maxAcc, isSink);
      const topTex = makeTopTexture(cell.elev, cell.acc, showWater, isRiver, isSink, hex);
      state.textures.push(topTex);

      const topMat = new MeshStandardMaterial({ map: topTex, roughness: isRiver ? 0.18 : 0.68, metalness: isRiver ? 0.12 : 0 });
      const materials = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
      const box = new Mesh(new BoxGeometry(CELL_SIZE, h, CELL_SIZE), materials);
      box.position.set(x, h / 2, z);
      box.userData = { r: cell.r, c: cell.c };
      terrainGroup.add(box);
      state.blockMeshes.push(box);

      // Glowing sink water pool ring if interior sink
      if (isSink) {
        const pool = new Mesh(
          new CylinderGeometry(0.48, 0.48, 0.06, 18),
          new MeshStandardMaterial({ color: '#d95b48', roughness: 0.3, transparent: true, opacity: 0.75 }),
        );
        pool.position.set(x, h + 0.04, z);
        terrainGroup.add(pool);
      }
    }

    // 2. Sleek slope-hugging 3D D8 flow arrows & rolling water droplets
    if (showArrows) {
      const upAxis = new Vector3(0, 1, 0);
      for (const cell of flat) {
        if (!cell.target) continue;
        const [tr, tc] = cell.target;
        const targetCell = d8.cells[tr][tc];
        const p1 = posOf(cell.r, cell.c);
        const p2 = posOf(tr, tc);
        const y1 = heightOf(cell.elev) + 0.09;
        const y2 = heightOf(targetCell.elev) + 0.09;
        const from = new Vector3(p1.x, y1, p1.z);
        const to = new Vector3(p2.x, y2, p2.z);
        const dir = new Vector3().subVectors(to, from);
        const len = dir.length();
        const unit = dir.clone().normalize();

        const isRiverEdge = showWater && cell.acc >= RIVER_THRESHOLD;
        const arrowColor = isRiverEdge ? '#0d5f94' : '#1d5942';
        const shaftRadius = isRiverEdge ? Math.min(0.095, 0.052 + cell.acc / 650) : 0.032;
        const startOffset = 0.16;
        const coneH = isRiverEdge ? 0.23 : 0.16;
        const coneR = isRiverEdge ? shaftRadius * 1.95 : 0.082;
        const shaftLen = Math.max(0.25, len * 0.62 - coneH);

        // Sleek shaft hugging the slope
        const shaft = new Mesh(
          new CylinderGeometry(shaftRadius, shaftRadius, shaftLen, 8),
          new MeshStandardMaterial({ color: arrowColor, roughness: 0.3 }),
        );
        shaft.position.copy(from).addScaledVector(unit, startOffset + shaftLen * 0.5);
        shaft.quaternion.setFromUnitVectors(upAxis, unit);
        terrainGroup.add(shaft);

        // Compact wedge-cone head
        const cone = new Mesh(
          new ConeGeometry(coneR, coneH, 10),
          new MeshStandardMaterial({ color: arrowColor, roughness: 0.3 }),
        );
        cone.position.copy(from).addScaledVector(unit, startOffset + shaftLen + coneH * 0.48);
        cone.quaternion.setFromUnitVectors(upAxis, unit);
        terrainGroup.add(cone);

        // 3. Rolling 3D water droplets in Step 2+
        if (showWater) {
          const dropRadius = isRiverEdge ? 0.12 : 0.072;
          const dropMesh = new Mesh(
            new SphereGeometry(dropRadius, 12, 10),
            new MeshStandardMaterial({
              color: isRiverEdge ? '#4cc4ff' : '#73c6f5',
              emissive: isRiverEdge ? '#11689e' : '#1b5f8a',
              emissiveIntensity: 0.38,
              roughness: 0.12,
            }),
          );
          const startPos = from.clone().add(new Vector3(0, 0.08, 0));
          const endPos = to.clone().add(new Vector3(0, 0.08, 0));
          dropMesh.position.copy(startPos);
          dropMesh.userData = { from: startPos, to: endPos };
          terrainGroup.add(dropMesh);
          state.droplets.push({
            mesh: dropMesh,
            r: cell.r,
            c: cell.c,
            t: ((cell.r * 7 + cell.c) * 0.13) % 1,
            speed: isRiverEdge ? 1.05 : 0.68,
          });
        }
      }
    }
  }, [d8, step]);

  return <div className="d8-diorama-wrap">
    <div className="d8-cam-pills" role="group" aria-label="三维沙盘视角">
      <button type="button" className="button compact" aria-pressed={viewMode === 'top'}
        onClick={() => { setViewMode('top'); animateCameraTo(0, 0.08); }}>俯视（平面图）</button>
      <button type="button" className="button compact" aria-pressed={viewMode === 'oblique'}
        onClick={() => { setViewMode('oblique'); animateCameraTo(-0.52, 0.92); }}>立体斜视</button>
      <button type="button" className="button compact"
        onClick={() => { setViewMode('oblique'); animateCameraTo(-0.52, 0.92); }}>复位视角</button>
    </div>
    <div
      ref={host}
      className={`d8-canvas${editable ? ' is-editable' : ''}`}
      role="img"
      aria-label={`${d8.rows}乘${d8.cols}三维 D8 水文沙盘，${viewMode === 'top' ? '俯视' : '立体斜视'}，最大汇流累积 ${d8.maxAcc}`}
    />
    <span className="d8-drag-badge" aria-hidden="true">
      {editable ? '拖拽旋转 360° · 点击任意方块改高程' : '拖拽画布可 360° 旋转山谷'}
    </span>
  </div>;
}
