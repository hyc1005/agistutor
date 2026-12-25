import * as T from 'three';
import { useEffect, useRef, useState } from 'react';

const STUDIO_RIM_COLOR = {
  light: '#fcfaf5',
  dark: '#e2e8f0',
} as const;

export type Studio = {
  scene: T.Scene;
  refresh: () => void;
  camera: T.OrthographicCamera;
  time: T.Uniform<number>;
  night: T.Uniform<number>;
};

export type Exhibit<P> = (studio: Studio, initial: P) => {
  width: number;
  height: number;
  update: (p: P, dt: number, reduced: boolean) => void;
  pick?: (ray: T.Raycaster, p: P) => void;
  animated?: () => boolean;
};

export function disposeScene(scene: T.Scene) {
  const resources = new Set<{ dispose(): void }>();
  scene.traverse((obj) => {
    if (!(obj instanceof T.Mesh || obj instanceof T.Line || obj instanceof T.Points)) return;
    if (obj instanceof T.InstancedMesh) resources.add(obj);
    resources.add(obj.geometry);
    for (const m of [obj.material].flat()) {
      if (m.map) resources.add(m.map);
      resources.add(m);
    }
  });
  resources.forEach((r) => r.dispose());
}

const MAX_ACTIVE_STUDIO_CONTEXTS = 4;

interface ActiveStudioSlot {
  visible: () => boolean;
  lastSeen: () => number;
  evict: () => void;
}

const activeStudioSlots = new Set<ActiveStudioSlot>();

function enforceStudioContextBudget(current: ActiveStudioSlot) {
  if (activeStudioSlots.size < MAX_ACTIVE_STUDIO_CONTEXTS) return;
  const candidates = [...activeStudioSlots]
    .filter((s) => s !== current && !s.visible())
    .sort((a, b) => a.lastSeen() - b.lastSeen());
  while (activeStudioSlots.size >= MAX_ACTIVE_STUDIO_CONTEXTS && candidates.length > 0) {
    const victim = candidates.shift()!;
    victim.evict();
  }
}

export function useStudio<P>(create: Exhibit<P>, props: P) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  const refresh = useRef<() => void>(() => {});
  const [failed, fail] = useState(false);

  useEffect(() => {
    latest.current = props;
    refresh.current();
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = 0;
    let visible = false;
    let lastSeen = performance.now();
    let mounted = true;

    let renderer: T.WebGLRenderer | null = null;
    let scene: T.Scene | null = null;
    let camera: T.OrthographicCamera | null = null;
    let exhibit: ReturnType<Exhibit<P>> | null = null;
    let time: T.Uniform<number> | null = null;
    let night: T.Uniform<number> | null = null;
    let sky: T.HemisphereLight | null = null;
    let sun: T.DirectionalLight | null = null;
    let rim: T.DirectionalLight | null = null;

    const slot: ActiveStudioSlot = {
      visible: () => visible,
      lastSeen: () => lastSeen,
      evict: () => teardownRenderer(),
    };

    const applyTheme = () => {
      if (!night || !sky || !sun || !rim) return;
      const dark = document.documentElement.dataset.theme === 'dark';
      night.value = +dark;
      sky.intensity = dark ? 1.1 : 1.65;
      sun.color.set(dark ? 0xcde4ff : 0xffedce);
      rim.color.set(dark ? STUDIO_RIM_COLOR.dark : STUDIO_RIM_COLOR.light);
      rim.intensity = dark ? 2.4 : 1.45;
    };

    const syncSize = () => {
      if (!renderer || !camera || !exhibit) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const half = Math.max(exhibit.height, (exhibit.width * h) / w) / 2;
      camera.top = half;
      camera.bottom = -half;
      camera.right = (half * w) / h;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2, 1350 / w));
      renderer.setSize(w, h, false);
    };

    function teardownRenderer() {
      cancelAnimationFrame(frame);
      frame = 0;
      activeStudioSlots.delete(slot);
      if (scene) {
        disposeScene(scene);
        scene = null;
      }
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
        renderer = null;
      }
      camera = null;
      exhibit = null;
      time = null;
      night = null;
      sky = null;
      sun = null;
      rim = null;
    }

    function ensureRenderer(): boolean {
      if (renderer) return true;
      if (!mounted) return false;
      enforceStudioContextBudget(slot);
      try {
        renderer = new T.WebGLRenderer({ canvas: canvas!, antialias: true, alpha: true });
      } catch {
        fail(true);
        return false;
      }
      fail(false);
      scene = new T.Scene();
      camera = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 80);
      time = new T.Uniform(0);
      night = new T.Uniform(0);
      exhibit = create({ scene, camera, time, night, refresh: schedule }, latest.current);

      sun = new T.DirectionalLight(0xffedce, 2.1);
      sun.position.set(-6, 8, 4);
      sky = new T.HemisphereLight(0xd7eaff, 0xb18c78, 1.65);
      rim = new T.DirectionalLight(0xffeddb, 1.45);
      rim.position.set(2, 4, -6);
      scene.add(sun, sky, rim);

      activeStudioSlots.add(slot);
      applyTheme();
      syncSize();
      return true;
    }

    function draw(now: number) {
      frame = 0;
      if (!visible || document.hidden) return;
      if (!ensureRenderer() || !renderer || !scene || !camera || !exhibit || !time) return;
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      if (!media.matches) time.value += dt;
      exhibit.update(latest.current, dt, media.matches);
      renderer.render(scene, camera);
      if (!media.matches && (exhibit.animated?.() ?? true)) schedule();
    }

    function schedule() {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
    }
    refresh.current = schedule;

    const resize = new ResizeObserver(() => {
      syncSize();
      schedule();
    });
    resize.observe(canvas);

    const intersection = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) {
          lastSeen = performance.now();
          schedule();
        } else {
          cancelAnimationFrame(frame);
          frame = 0;
        }
      },
      { rootMargin: '200px' },
    );
    intersection.observe(canvas);

    const observer = new MutationObserver(() => {
      applyTheme();
      schedule();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    const pick = (e: MouseEvent) => {
      if (!camera || !exhibit) return;
      const ray = new T.Raycaster();
      const b = canvas.getBoundingClientRect();
      ray.setFromCamera(
        new T.Vector2((2 * (e.clientX - b.left)) / b.width - 1, 1 - (2 * (e.clientY - b.top)) / b.height),
        camera,
      );
      exhibit.pick?.(ray, latest.current);
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const onContextRestored = () => {
      teardownRenderer();
      if (visible) schedule();
    };
    canvas.addEventListener('click', pick);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    media.addEventListener('change', schedule);
    document.addEventListener('visibilitychange', schedule);

    return () => {
      mounted = false;
      visible = false;
      observer.disconnect();
      intersection.disconnect();
      resize.disconnect();
      media.removeEventListener('change', schedule);
      document.removeEventListener('visibilitychange', schedule);
      canvas.removeEventListener('click', pick);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      teardownRenderer();
    };
  }, [create]);

  return { ref, failed };
}

// Procedural mineral pigment fields authored in display space for a natural-history print palette.
export const fields = `
varying vec3 v, n;
varying vec2 st;
uniform float time,night;
float hash(vec2 p){
  vec3 q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise2(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  return .52*noise2(p)+.27*noise2(p*2.13)+.14*noise2(p*4.3)+.07*noise2(p*8.7);
}
float grain(){return hash(gl_FragCoord.xy)-.5;}
`;

export function pigment(
  studio: Studio,
  body: string,
  uniforms: Record<string, T.IUniform> = {},
  extra = '',
) {
  return new T.ShaderMaterial({
    uniforms: { time: studio.time, night: studio.night, ...uniforms },
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 v,n; varying vec2 st;
      void main(){
        v=position; n=normal; st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: fields + extra + '\nvoid main(){\n' + body + '\n}',
  });
}
