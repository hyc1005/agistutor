import * as T from 'three';
import { hash, ridge } from './earth-model';
import { pigment, type Exhibit } from './ui/diorama-studio';
import type { RockStateId } from './earth-interactive-stages';

const mineral = `
  vec3 N=normalize(n);
  vec3 w=pow(abs(N),vec3(4.)); w/=w.x+w.y+w.z;
  float d=dot(w,vec3(fbm(v.yz*9.),fbm(v.xz*9.),fbm(v.xy*9.)));
  float m=fbm(v.xy*2.+v.z+d*.3);
  vec2 p=v.xy+v.z*vec2(.35,.18);
  float light=max(0.,dot(N,normalize(vec3(-.65,1.,.63))));
  float facet=hash(floor(p*33.+d));
  float glint=pow(max(0.,dot(N,normalize(vec3(-.35,.6,1.)))),8.)*facet;
  float vein=abs(sin(v.y*8.+v.x*2.+m*9.+d*1.8));
  float lamina=v.y*13.+v.x*2.+m*.72+d*.4;
  vec3 igneous=mix(vec3(.15,.18,.19),vec3(.82,.81,.7),smoothstep(.49,.84,d*.67+facet*.33));
  vec3 sediment=mix(vec3(.47,.31,.22),vec3(.95,.82,.61),noise2(vec2(floor(lamina),3.)));
  sediment+=.056*sin(lamina*15.)-.18*step(.91,fract(lamina));
  vec3 marble=mix(vec3(.37,.42,.43),vec3(.95,.92,.86),smoothstep(.0,.28,vein));
  vec3 gneiss=mix(vec3(.18,.22,.26),vec3(.83,.73,.65),smoothstep(.32,.77,vein));
  float lava=fbm(p*3.+vec2(.0,time*.12)+d*.46);
  float crust=smoothstep(.01,.125,abs(lava-.49));
  vec3 hot=mix(vec3(1.,.31,.03),vec3(1.,.9,.46),pow(1.-crust,4.));
  vec3 c=igneous*weights.y+sediment*weights.z+mix(gneiss,marble,carbonate)*weights.w+vec3(.19,.125,.12)*weights.x;
  c+=(d-.5)*.42+grain()*.1;
  c*=mix(vec3(.46,.51,.59),vec3(1.32,1.24,1.12),light)*mix(1.,.86,night);
  c+=glint*.24;
  c=mix(c,hot,weights.x*(1.-crust*.94));
  gl_FragColor=vec4(c,1.);
`;

type Sample = { state:RockStateId; carbonate:boolean };
export const specimen:Exhibit<Sample>= (studio,initial)=>{
  const {scene,camera}=studio;
  camera.position.set(0,.85,6);
  camera.lookAt(0,-.08,0);
  const weights=new T.Vector4();
  const carbonate=new T.Uniform(0);
  const material=pigment(studio,mineral,{weights:{value:weights},carbonate},
    'uniform vec4 weights; uniform float carbonate;');
  const geo=new T.IcosahedronGeometry(1,52);
  const attr=geo.attributes.position;
  const p=new T.Vector3();
  for(let i=0;i<attr.count;i++){
    p.fromBufferAttribute(attr,i);
    const r=.84+.3*ridge(p.x*1.7+p.z+4,p.y*1.9+p.z*.4);
    const shape=(t:number)=>Math.sign(t)*Math.abs(t)**.74;
    attr.setXYZ(i,shape(p.x)*r*1.29,shape(p.y)*r*.82+.13*p.x,shape(p.z)*r*.89);
  }
  geo.computeVertexNormals();
  const sample=new T.Mesh(geo,material);
  scene.add(sample);
  const gravel=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.95}),1050);
  const dummy=new T.Object3D();
  for(let i=0;i<gravel.count;i++){
    const theta=hash(i,12)*Math.PI*2, radius=Math.sqrt(hash(i,1));
    dummy.position.set(radius*Math.cos(theta)*1.64,hash(i,8)*(1-radius)*1.2-.66,radius*Math.sin(theta));
    dummy.rotation.set(i,i*4,i*12);
    const size=.038+.098*hash(i,3)**3;
    dummy.scale.set(size,size*.74,size*.92);
    dummy.updateMatrix();
    gravel.setMatrixAt(i,dummy.matrix);
    gravel.setColorAt(i,new T.Color().setHSL(.063+.04*hash(i,22),.32,.22+.58*hash(i,4)));
  }
  scene.add(gravel);
  const targets:Record<RockStateId,T.Vector4>={
    magma:new T.Vector4(1,0,0,0),igneous:new T.Vector4(0,1,0,0),
    sediment:new T.Vector4(0,0,1,0), sedimentary:new T.Vector4(0,0,1,0),metamorphic:new T.Vector4(0,0,0,1),
  };
  weights.copy(targets[initial.state]);
  let loose=+(initial.state==='sediment'), active=false;
  return {width:3.95,height:2.48, animated:()=>active,
    update({state,carbonate:limestone},dt,reduced){
      const k=reduced?1:1-Math.exp(-dt*4);
      weights.lerp(targets[state],k);
      carbonate.value=+limestone;
      const goal=+(state==='sediment');
      loose+=(goal-loose)*k;
      gravel.visible=loose>.005;
      gravel.scale.set(.68+loose*.32,loose, .82+loose*.18);
      gravel.position.y=-.64*(1-loose);
      sample.visible=loose<.995;
      sample.scale.set(1-loose, (1-loose)*(1-.24*weights.x),1-loose);
      sample.position.y=-.36*loose;
      active=state==='magma'||Math.abs(goal-loose)>.003||weights.dot(targets[state])<.999;
    }
  };
};
