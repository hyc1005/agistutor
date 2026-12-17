import * as T from 'three';
import { pigment, type Exhibit } from './ui/diorama-studio';
import type { EarthLayerId } from './earth-3d';

type Props = {
  layer: EarthLayerId;
  angle: [number, number];
  surface: (refresh: () => void) => T.CanvasTexture;
};

const cut = `
  float r=length(v);
  vec2 p=vec2(v.x+v.z,v.y);

  float rock=fbm(p*13.+fbm(p*7.));
  float m=fbm(p*4.+vec2(rock*.55,time*.024));
  float swirl=fbm(p*7.+m*1.7+vec2(time*.07,0.));
  float crystal=hash(floor(p*117.+rock));
  vec3 c=mix(vec3(.52,.20,.145),vec3(.95,.62,.34),smoothstep(.49,.98,r));
  c+=.17*(m-.5)+.073*(rock-.5)+.021*sin(r*235.+m*7.);
  float id=2.;
  if(r>.971){c=vec3(.43,.34,.26)+rock*.22; id=0.;}
  if(r<.545){
    c=mix(vec3(.88,.45,.15),vec3(1.,.81,.38),1.-smoothstep(.19,.55,r));
    c+=(swirl-.5)*.37;
    id=4.;
  }
  if(r<.192){
    c=vec3(1.,.86,.57)+crystal*.105-.1*p.x+.28*p.y;
    id=5.;
  }
  c*=1.-.24*shade;
  c*=1.-.16*exp(-8.*p.x);
  c+=grain()*.048;
  if(id==focus)c+=.09;
  float edge=focus==1.?.971:focus==3.?.545:focus==5.?.192:2.;
  if(abs(r-edge)<.010)c=vec3(.58,.96,.92);
  gl_FragColor=vec4(c*(1.-night*.09),1.);
`;

export const cutaway: Exhibit<Props> = (studio, initial) => {
  const { scene, camera } = studio;
  camera.position.set(0, 0, 6);
  const root = new T.Group();
  scene.add(root);
  const surface = new T.MeshStandardMaterial({ map: initial.surface(studio.refresh), roughness: 0.74 });
  const shell = new T.Mesh(new T.SphereGeometry(1, 192, 96, Math.PI, Math.PI * 1.5), surface);
  // SphereGeometry remaps its partial longitude interval to [0,1].
  const uv = shell.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.75 + 0.5);
  surface.map!.wrapS = T.RepeatWrapping;
  root.add(shell);
  const focus = new T.Uniform(0);
  const makeFace = (shade: number) =>
    pigment(studio, cut, { focus, shade: { value: shade } }, 'uniform float focus,shade;');
  const disk = new T.Mesh(new T.CircleGeometry(1, 168, -Math.PI / 2, Math.PI), makeFace(0));
  root.add(disk);
  const other = disk.clone();
  other.material = makeFace(1);
  other.rotation.y = -Math.PI / 2;
  root.add(other);

  return {
    width: 2.28,
    height: 2.28,
    update({ layer, angle }) {
      root.rotation.set(0.15 + angle[1], -0.51 + angle[0], -0.11);
      focus.value = ['crust', 'moho', 'mantle', 'gutenberg', 'outer-core', 'inner-core'].indexOf(layer);
      surface.emissive.setHex(layer === 'crust' ? 0x10282a : 0x020405);
    },
  };
};
