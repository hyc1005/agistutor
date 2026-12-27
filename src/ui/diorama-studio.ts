import * as T from 'three';
import { useEffect, useRef, useState } from 'react';
import { useWebglSuspended } from './webgl-budget';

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

export function useStudio<P>(create: Exhibit<P>, props: P) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  const refresh = useRef<() => void>(() => {});
  const [failed, fail] = useState(false);
  const suspended = useWebglSuspended();

  useEffect(() => {
    latest.current = props;
    refresh.current();
  });

  useEffect(() => {
    if (suspended) return;
    const canvas = ref.current;
    if (!canvas) return;

    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      fail(true);
      return;
    }
    fail(false);

    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 80);
    const time = new T.Uniform(0);
    const night = new T.Uniform(0);
    const exhibit = create({ scene, camera, time, night, refresh: schedule }, latest.current);

    const sun = new T.DirectionalLight(0xffedce, 2.1);
    sun.position.set(-6, 8, 4);
    const sky = new T.HemisphereLight(0xd7eaff, 0xb18c78, 1.65);
    const rim = new T.DirectionalLight(0xffeddb, 1.45);
    rim.position.set(2, 4, -6);
    scene.add(sun, sky, rim);

    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = 0;
    let visible = false;

    function draw(now: number) {
      frame = 0;
      if (!visible || document.hidden) return;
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
      schedule();
    });
    resize.observe(canvas);

    const intersection = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) {
          schedule();
        } else {
          cancelAnimationFrame(frame);
          frame = 0;
        }
      },
      { rootMargin: '160px' },
    );
    intersection.observe(canvas);

    const theme = () => {
      const dark = document.documentElement.dataset.theme === 'dark';
      night.value = +dark;
      sky.intensity = dark ? 1.1 : 1.65;
      sun.color.set(dark ? 0xcde4ff : 0xffedce);
      rim.color.set(dark ? STUDIO_RIM_COLOR.dark : STUDIO_RIM_COLOR.light);
      rim.intensity = dark ? 2.4 : 1.45;
      schedule();
    };
    theme();
    const observer = new MutationObserver(theme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    const pick = (e: MouseEvent) => {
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
      fail(true);
    };
    canvas.addEventListener('click', pick);
    canvas.addEventListener('webglcontextlost', onContextLost);
    media.addEventListener('change', schedule);
    document.addEventListener('visibilitychange', schedule);

    return () => {
      visible = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      intersection.disconnect();
      resize.disconnect();
      media.removeEventListener('change', schedule);
      document.removeEventListener('visibilitychange', schedule);
      canvas.removeEventListener('click', pick);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      disposeScene(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [create, suspended]);

  return { ref, failed: failed || suspended };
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
