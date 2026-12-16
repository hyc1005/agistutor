import * as T from 'three';
import { pigment, type Exhibit } from './ui/diorama-studio';
import { seismicRay } from './earth-model';
import type { EarthLayerId, SeismicWaveMode } from './earth-3d';

type Props = {
  layer:EarthLayerId;
  waves:SeismicWaveMode;
  angle:[number,number];
  surface:(refresh:()=>void)=>T.CanvasTexture;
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
    c+=mix((swirl-.5)*.37,(crystal-.5)*.16,solid);
    id=4.;
  }
  if(r<.192){
    c=vec3(1.,.86,.57)+crystal*.105-.1*p.x+.28*p.y;
    id=5.;
  }
  c*=1.-.24*shade;
  c*=1.-.16*exp(-8.*p.x);
  c+=grain()*.048;
  if(id==focus)c+=.085;
  float edge=focus==1.?.971:focus==3.?.545:focus==5.?.192:2.;
  if(abs(r-edge)<.009)c=vec3(.58,.96,.92);
  gl_FragColor=vec4(c*(1.-night*.09),1.);
`;

export const cutaway:Exhibit<Props>=(studio,initial)=>{
  const {scene,camera,time}=studio;
  camera.position.set(0,0,6);
  const root=new T.Group();
  scene.add(root);
  const surface=new T.MeshStandardMaterial({map:initial.surface(studio.refresh),roughness:.74});
  const shell=new T.Mesh(new T.SphereGeometry(1,192,96,Math.PI,Math.PI*1.5),surface);
  // SphereGeometry remaps its partial longitude interval to [0,1].
  const uv=shell.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)*.75+.5));
  surface.map!.wrapS=T.RepeatWrapping;
  root.add(shell);
  const focus=new T.Uniform(0), solid=new T.Uniform(0);
  const makeFace=(shade:number)=>pigment(studio,cut,{focus,solid,shade:{value:shade}},'uniform float focus,solid,shade;');
  const disk=new T.Mesh(new T.CircleGeometry(1,168,-Math.PI/2,Math.PI),makeFace(0));
  root.add(disk);
  const other=disk.clone();
  other.material=makeFace(1);
  other.rotation.y=-Math.PI/2;
  root.add(other);
  const pulses:{dot:T.Mesh; path:T.CurvePath<T.Vector3>}[]=[];
  const rays=new T.Group(), liquid=new T.Group(), hypo=new T.Group();
  root.add(rays); rays.add(liquid,hypo);
  function ray(group:T.Group,param:number,shear=false){
    const points=seismicRay(param,shear,group===liquid).map(([x,y])=>new T.Vector3(x,y,.009));
    const path=new T.CurvePath<T.Vector3>();
    for(let j=1;j<points.length;j++)path.add(new T.LineCurve3(points[j-1],points[j]));
    const ink=new T.MeshBasicMaterial({color:shear?0x691e3d:0x12556d});
    const bright=new T.MeshBasicMaterial({color:shear?0xffe3b7:0x9af6ff});
    const count=shear?Math.ceil(path.getLength()/.067):1;
    for(let i=0;i<count;i++){
      const segment=shear?new T.LineCurve3(path.getPoint(i/count),path.getPoint((i+.66)/count)):path;
      group.add(new T.Mesh(new T.TubeGeometry(segment,shear?2:100,shear?.010:.007,6),ink));
    }
    const dot=new T.Mesh(new T.SphereGeometry(.018,12,10),bright);
    pulses.push({dot,path});
    group.add(dot);
    if(group===liquid){
      const stop=new T.Mesh(new T.RingGeometry(.019,.034,32),ink);
      stop.position.copy(points.at(-1)!); stop.position.z+=.006;
      group.add(stop);
    }
  }
  ray(rays,.047);ray(rays,.009);ray(rays,.028);
  ray(liquid,.078,true);ray(hypo,.078,true);
  const arc=new T.Mesh(new T.RingGeometry(1.016,1.035,84,1,-Math.PI/2,77*Math.PI/180),
    new T.MeshBasicMaterial({color:0xc7654d,transparent:true,opacity:.68}));
  liquid.add(arc);
  const source=new T.Mesh(new T.SphereGeometry(.035,24,16),new T.MeshBasicMaterial({color:0xfee69b}));
  source.position.set(0,1,.013);rays.add(source);
  return {width:2.32,height:2.32,
    update({layer,waves,angle}){
      root.rotation.set(.15+angle[1],-.51+angle[0],-.11);
      focus.value=['crust','moho','mantle','gutenberg','outer-core','inner-core'].indexOf(layer);
      surface.emissive.setHex(layer==='crust'?0x10282a:0x020405);
      solid.value=+(waves==='hypo-solid');
      rays.visible=waves!=='off';
      liquid.visible=waves==='real-liquid';hypo.visible=!!solid.value;
      for(const {dot,path} of pulses)dot.position.copy(path.getPoint((time.value*.32)%1));
    }
  };
};
