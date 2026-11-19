import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight, ArrowHelper, BufferGeometry, Color, DirectionalLight, DoubleSide,
  Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh, MeshStandardMaterial,
  OrthographicCamera, Scene, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { sectionColor, spacing } from './terrain-lesson';
import { useObservationChoice } from './concept-guide';

const verticalExaggeration = 3;

export default function TerrainScene({ heights, row, step, difference }: {
  heights: number[][]; row: number; step: number; difference: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useObservationChoice<'top' | 'oblique'>(step, 'oblique');
  const [failed, setFailed] = useState(false);
  const drawing = useRef<{ scene: Scene; camera: OrthographicCamera; render: () => void }>(null);

  useEffect(() => {
    const element = host.current!;
    let renderer: WebGLRenderer;
    try {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2', { antialias: true });
      if (!context) {
        setFailed(true);
        return;
      }
      renderer = new WebGLRenderer({ canvas, context, antialias: true });
    } catch {
      setFailed(true);
      return;
    }
    const scene = new Scene();
    scene.background = new Color('#edf3eb');
    const camera = new OrthographicCamera(-20, 20, 16, -16, 0.1, 150);
    const sunlight = new DirectionalLight('#fff7e5', 2);
    sunlight.position.set(-20, 40, 14);
    scene.add(new AmbientLight('#e7edff', 1.5), sunlight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    canvas.addEventListener('webglcontextlost', contextLost);
    element.append(canvas);
    function contextLost(event: Event) {
      event.preventDefault();
      setFailed(true);
    }
    function render() {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      const aspect = width / height;
      const halfHeight = Math.max(13, 15 / aspect);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderer.render(scene, camera);
    }
    drawing.current = { scene, camera, render };
    const observer = new ResizeObserver(render);
    observer.observe(element);
    return () => {
      drawing.current = null;
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', contextLost);
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  useEffect(() => {
    const active = drawing.current;
    if (!active || failed) return;
    const { scene, camera, render } = active;
    const group = new Group();
    const vertices = heights.map((line, z) => line.map((height, x) =>
      new Vector3((x - 1) * spacing, (height - 100) * verticalExaggeration, (z - 1) * spacing)));
    const indices = [0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5, 3, 6, 4, 4, 6, 7, 4, 7, 5, 5, 7, 8];
    const terrain = new BufferGeometry();
    terrain.setAttribute('position', new Float32BufferAttribute(vertices.flat().flatMap(point => point.toArray()), 3));
    terrain.setIndex(indices);
    terrain.computeVertexNormals();
    group.add(new Mesh(terrain, new MeshStandardMaterial({ color: '#70a584', side: DoubleSide })));

    function line(points: Vector3[], color: string, lift: number) {
      group.add(new Line(new BufferGeometry().setFromPoints(points.map(point => point.clone().add(new Vector3(0, lift, 0)))),
        new LineBasicMaterial({ color })));
    }
    vertices.forEach(points => line(points, '#315d49', 0.08));
    vertices[0].forEach((_, index) => line(vertices.map(points => points[index]), '#315d49', 0.08));
    line(vertices[row], sectionColor, 0.21);
    for (const index of [0, 2]) {
      const marker = new Mesh(new SphereGeometry(0.58, 12, 8), new MeshStandardMaterial({ color: sectionColor }));
      marker.position.copy(vertices[row][index]);
      marker.position.y += 0.55;
      group.add(marker);
    }
    if (step === 3 && difference !== 0) {
      const east = difference < 0;
      const tail = vertices[row][east ? 0 : 2].clone().add(new Vector3(0, 1.7, 0));
      const direction = vertices[row][east ? 2 : 0].clone().sub(vertices[row][east ? 0 : 2]).normalize();
      const arrow = new ArrowHelper(direction, tail, 17, sectionColor, 2.8, 1.7);
      arrow.line.geometry = arrow.line.geometry.clone();
      arrow.cone.geometry = arrow.cone.geometry.clone();
      group.add(arrow);
    }

    camera.up.set(0, view === 'top' ? 0 : 1, view === 'top' ? -1 : 0);
    camera.position.set(view === 'top' ? 0 : -12, view === 'top' ? 55 : 29, view === 'top' ? 0 : 36);
    camera.lookAt(0, 0, 0);
    scene.add(group);
    render();
    return () => {
      scene.remove(group);
      group.traverse(object => {
        if (object instanceof Mesh || object instanceof Line) {
          object.geometry.dispose();
          object.material.dispose();
        }
      });
    };
  }, [heights, row, step, difference, view, failed]);

  return <figure className="terrain-scene">
    {!failed && <div className="study-controls" role="group" aria-label="三维地形视角">
      <button className="button compact" type="button" aria-pressed={view === 'top'} onClick={() => setView('top')}>俯视</button>
      <button className="button compact" type="button" aria-pressed={view === 'oblique'} onClick={() => setView('oblique')}>斜视</button>
      <button className="button compact" type="button" onClick={() => setView('oblique')}>复位视角</button>
    </div>}
    <div className="terrain-canvas" ref={host} hidden={failed} role="img" aria-label={`程序生成的三维坡面，${view === 'top' ? '俯视' : '斜视'}，橙线为所选测线`} />
    {failed ? <p role="status">三维视图暂不可用。可继续用高程表与剖面核对坡向。</p>
      : <figcaption>{view === 'top' ? '北在上，东在右。' : '北在远侧，东在右侧。'}橙线对应所选测线，垂向放大 {verticalExaggeration} 倍。</figcaption>}
  </figure>;
}
