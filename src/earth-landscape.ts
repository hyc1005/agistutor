import * as T from 'three';
import { bell, hash, noise, outerSphereEmphasis, ridge, river, riverHeight, tectonics, waterCycle, watershedParticleFade } from './earth-model';
import { pigment, type Exhibit, type Studio } from './ui/diorama-studio';
import type { OuterSphereId, TectonicSimMode } from './earth-interactive-stages';

export type Landscape = {
  mode: 'water' | TectonicSimMode;
  value: number;
  focus?: OuterSphereId;
  select?: (id:OuterSphereId) => void;
};

const mountain = `
  vec3 N=normalize(n);
  float light=max(0.,dot(N,normalize(vec3(-.9,.86,.36))));
  vec2 p=v.xz+v.y*vec2(.39,.72);
  float detail=fbm(p*19.);
  float grit=grain()*.047+(detail-.5)*.18;
  float h=v.y+grit*.9;
  float slope=1.-N.y;
  vec3 turf=mix(vec3(.19,.36,.27),vec3(.7,.72,.38),fbm(p*3.));
  turf*=1.+.18*forest;
  vec3 stone=mix(vec3(.32,.30,.29),vec3(.74,.64,.53),fbm(p*5.+detail));
  vec3 c=mix(turf,stone,smoothstep(.42,1.05,h+.85*slope));
  if(kind==1.) c=mix(c,stone,smoothstep(.25,1.35,h));
  float snow=smoothstep(line-.14,line+.13,h-slope*.55+.16*detail);
  c=mix(c,vec3(.96,.975,.96),snow);
  c=mix(vec3(.84,.74,.54),c,smoothstep(.01,.13,h));
  c+=grit;
  if(kind==0.) c*=1.-.32*emphasis.y-.24*emphasis.w-.24*max(0.,emphasis.x-emphasis.z);
  c*=mix(vec3(.54,.62,.73),vec3(1.21,1.15,1.05),light)*st.x;
  c*=mix(vec3(1.),vec3(.72,.84,.99),night);
  if(st.y>0. && kind==0.){
    float ripples=noise2(vec2(v.x*35.+time*speed*3.,v.z*86.));
    vec3 riverCol=mix(vec3(.21,.62,.65),vec3(.02,.75,.96),emphasis.x);
    riverCol=mix(riverCol,vec3(.14,.74,.64),emphasis.z*.85);
    c=mix(c,riverCol+ripples*.25,smoothstep(.0,.35,st.y));
  }
  if(kind==1. && length(v.xz-vec2(1.35,-.15))<.17 && volcano>.26)
    c=vec3(1.,.41,.12)+detail*.23;
  gl_FragColor=vec4(c,1.);
`;
const sea = `
  vec2 p=v.xz*vec2(8.,43.);
  float wave=fbm(p+vec2(time*.55,time*.8)+fbm(p*.25)*2.);
  vec3 c=mix(vec3(.09,.34,.45),vec3(.33,.72,.69),exp(-st.x*3.));
  vec3 waveNormal=normalize(vec3(dFdx(wave),.71,dFdy(wave)));
  float fresnel=pow(1.-clamp(dot(waveNormal,normalize(cameraPosition-v)),0.,1.),4.);
  c+=.095*fresnel+.28*smoothstep(.57,.84,wave)+.11*(wave-.5)+.04*grain();
  c=mix(c,vec3(.87,.94,.87),1.-smoothstep(.0,.045,st.x+.035*(wave-.5)));
  if(kind==0.) {
    float photic=exp(-st.x*2.4);
    c+=emphasis.x*vec3(.01,.16,.19)+emphasis.z*mix(vec3(.02,.07,.08),vec3(.04,.22,.19),photic)-.12*(emphasis.y+emphasis.w);
  }
  gl_FragColor=vec4(c*(1.-night*.25),1.);
`;

// The wall's UVs carry the exact terrain elevation and the plate's local dip.
const strata = `
  float x=v.x, y=v.y;
  float depth=st.x-y;
  float a=fbm(v.xy*3.+v.z);
  float grit=grain()*.065+.13*(fbm(v.xy*28.+v.z)-.5);
  float fold=.075*sin(3.*x+v.z)+.055*a;
  float q=y-fold-.32*st.x;
  if(kind==2.){
    float thrust=fract(x*.9-y*.52+.15*sin(x*3.));
    q-=rise*(.25*sin(5.*x-1.9*y)+.27*thrust+.26*st.x);
  }
  float bed=q*8.+.34*a;
  vec3 c=mix(vec3(.47,.29,.21),vec3(.87,.71,.51),noise2(vec2(floor(bed),2.)));
  c+=.045*sin(bed*25.)+.045*sin(bed*7.)+.09*(a-.5);
  if(fract(bed)<.06)c*=.8;
  if(kind==0.){
    if(depth<.13+.04*a)c=vec3(.31,.22,.16)+a*.15;
    if(q<-.83)c=mix(vec3(.24,.24,.27),vec3(.48,.43,.38),a);
    if(abs(q+.58)<.089)c=mix(vec3(.13,.38,.45),vec3(.46,.77,.75),a)+.09*sin(60.*q+time*speed+x*6.);
  }else{
    float root=-.87+fold;
    if(kind==2.)root-=rise*(1.17*exp(-pow(abs((x-.6)/1.7),2.))+.33*smoothstep(-1.,2.,x));
    if(y<root){
      float convection=fbm(v.xy*1.3+vec2(a,time*.032));
      c=mix(vec3(.41,.18,.18),vec3(.88,.42,.22),convection);
      c+=.038*sin(14.*y+8.*convection+2.*x);
    }
    if(kind==2. && gap>.0){
      float dx=x-1.46*gap;
      float d=-.65-y-max(0.,dx)*max(0.,dx)*.68;
      if(x> -1.52*gap && d>0. && d<.22)
        c=mix(c,vec3(.19,.28,.33)+a*.12,smoothstep(.0,.23,gap));
    }
    if(kind==1.){
      float slab=st.y;
      float d=slab-y;
      if(x>-1. && y<-.62+.12*x && y>slab && x<1.6)
        c=mix(vec3(.41,.21,.19),vec3(.9,.42,.21),a);
      if(d>0. && d<.36 && slab> -2.85){
        c=mix(vec3(.14,.22,.29),vec3(.35,.46,.52),a);
        if(d<.085)c=vec3(.54,.65,.64);
      }
      float dx=x-1.35+.11*sin(y*5.)+.055*(a-.5);
      float conduit=abs(dx)/(.037+.22*exp(-18.*(y+.64)*(y+.64)));
      if(y>slab && y> -1.36 && y<st.x && volcano>.06){
        float heat=smoothstep(.0,1.,volcano)*exp(-conduit*.62);
        c=mix(c,vec3(1.,.41,.09),heat);
        if(conduit<volcano*1.4)c=vec3(1.,.58+.29*a,.21);
      }
    }
  }
  c+=grit;
  if(kind==0.) c*=1.+.28*emphasis.w-.32*(emphasis.y+emphasis.z);
  c*=mix(.78,1.,smoothstep(-3.,.0,y))*(1.-night*.16);
  if(abs(v.x)>3.999)c*=.72;
  if(y>st.x+.001)c=mix(vec3(.08,.26,.36),vec3(.26,.64,.66),exp(3.*y))+.025*grain();
  gl_FragColor=vec4(c,1.);
`;

const uniforms = 'uniform float kind, line, rise, volcano, forest, speed, gap; uniform vec4 emphasis;';
const slabY = (x:number,p:number) => -.48-.13*p-.046*x-(.28+.56*p)*Math.max(0,x+1.16)**1.35;
const axes = (water:boolean) => water ? [256,192,2.45,-1.35] : [224,112,1.95,-2.85];

export const landscape: Exhibit<Landscape> = (studio, initial) => {
  const {scene,camera} = studio;
  const water=initial.mode==='water', andes=initial.mode==='subduction';
  const [nx,nz,extent,bottom]=axes(water);
  const u = {
    kind:new T.Uniform(water?0:andes?1:2), line:new T.Uniform(1.55),
    gap:new T.Uniform(0), rise:new T.Uniform(0), volcano:new T.Uniform(0), emphasis:new T.Uniform(new T.Vector4()), forest:new T.Uniform(0), speed:new T.Uniform(1),
  };
  const weights = new T.Vector4();
  const target = water ? .48 : -.28;
  camera.position.set(water?-5.5:-2.8, target+(water?10:4.1),18);
  camera.lookAt(0,target,0);

  const land=new T.PlaneGeometry(8,extent*2,nx,nz).rotateX(-Math.PI/2);
  const heights=land.attributes.position, uv=land.attributes.uv;
  const surface=new T.Mesh(land,pigment(studio,mountain,u,uniforms));
  scene.add(surface);
  const ocean=land.clone();
  const waterMesh=new T.Mesh(ocean,pigment(studio,sea,u,uniforms));
  scene.add(waterMesh);
  const wallMat=pigment(studio,strata,u,uniforms);
  const walls=[nx,nz].map((count,k)=>{
    const g=new T.PlaneGeometry(1,1,count,1);
    const m=new T.Mesh(g,wallMat);
    scene.add(m);
    return {m,count,index:(j:number)=> k ? j*(nx+1) : nz*(nx+1)+j};
  });
  const points=Array.from({length:heights.count},(_,i)=>{
    const x=heights.getX(i), z=heights.getZ(i);
    const r=ridge(x*.93+6,z*.69+4);
    const b=noise(x*1.3+23,z*1.45);
    const d=Math.abs(z-river(x));
    const channel=Math.max(.04,.083-.018*x);
    const peak=(cx:number,cz:number,w:number)=>bell((x-cx)/w)*bell((z-cz)/(.74*w));
    const mountainMass=2.36*peak(1.25,-1.22,1.27)+2.25*peak(2.71,.41,1.2)+1.41*peak(3.86,-1.52,1.22)+1.3*peak(-.23,-1.8,1.1);
    const foothills=.105*(x+1.72)+.31*(b-.36)+.26*(r-.32);
    const relief=foothills+mountainMass*(.26+.84*r);
    const valley=bell(Math.max(0,d-channel)*3.8);
    const y=relief*(1-valley)+Math.min(relief,riverHeight(x))*valley;
    const cone=Math.hypot(x-1.35,z+.15);
    const arc=(.45+1.25*r)*bell((x-1.6-.2*z)/1.26);
    const volcano=Math.max(0,1.87-1.74*cone)+.26*r-.39*bell(cone/.14);
    const crest=(.32+1.08*r)*(1.62*bell((x-.31-.22*z-.15*Math.sin(z*4))/.84)+.91*bell((x-1.7+.3*z)/.65));
    return {x,z,r,b,y,stream:1-d/channel,arc,volcano,crest};
  });
  function deform(value:number) {
    const {uplift,volcProg,subProg:p}=tectonics(value);
    u.gap.value=Math.max(0,1-p/.32);
    u.rise.value=uplift; u.volcano.value=volcProg;
    for(let i=0;i<points.length;i++){
      const {x,z,r,b,y,stream,arc,volcano,crest}=points[i];
      let h=y;
      if(andes){
        const continent=.5+.5*Math.tanh((x+.54)*3.4);
        const floor=-.28-.07*b-(.25+.32*p)*bell((x+1.1)/.38);
        h=floor*(1-continent)+continent*(.04+.16*r+p*arc*.78+volcProg*volcano*.83);
      }else if(!water){
        const gap=u.gap.value;
        const shelf=.5+.5*Math.tanh((Math.abs(x)-gap*1.48)*5);
        const foreland=T.MathUtils.smoothstep(z,.75,extent);
        const oceanGap=(.54+.15*b)*(1-shelf);
        const relief=crest*(1-.74*foreland)+.74*(.5+.5*Math.tanh((x-1.16)*2));
        h=.1+.32*r+.1*(b-.5)-oceanGap+uplift*relief;
        h=Math.min(2.26+.24*r,h);
      }
      heights.setY(i,h);
      ocean.attributes.uv.setX(i,-h);
      uv.setY(i,x<2.2 && h>0 ? stream : -1);
    }
    // Directional horizon occlusion across each west-east transect.
    for(let row=0;row<=nz;row++){
      let horizon=-10;
      for(let j=0;j<=nx;j++){
        const i=row*(nx+1)+j;
        horizon=Math.max(heights.getY(i),horizon-6/nx);
        uv.setX(i,1-.27*Math.min(1,(horizon-heights.getY(i))*4));
      }
    }
    for(const {m,count,index} of walls){
      const g=m.geometry;
      for(let j=0;j<=count;j++){
        const i=index(j), h=heights.getY(i), {x,z}=points[i];
        for(const k of [j,j+count+1]){
          g.attributes.position.setXYZ(k,x,k===j?Math.max(h,0):bottom,z);
          g.attributes.uv.setXY(k,h,slabY(x,p));
        }
      }
      g.attributes.position.needsUpdate=g.attributes.uv.needsUpdate=true;
      g.computeBoundingSphere();
    }
    heights.needsUpdate=uv.needsUpdate=ocean.attributes.uv.needsUpdate=true;
    land.computeVertexNormals();
    land.computeBoundingSphere();
  }
  let value=initial.value, moving=false;
  deform(value);
  const effects=water ? watershed(studio,points,u.emphasis.value) : andes ? eruption(studio) : ammonite(studio,heights,nx,nz);
  return {
    width:water?10.25:9.35, height:water?7.12:6.6,
    animated:()=>water || andes || moving || value<39,
    update(props,dt,reduced){
      const next=reduced ? props.value : T.MathUtils.damp(value,props.value,8,dt);
      const old=value;
      value=Math.abs(next-props.value)<.03 ? props.value : next;
      moving=value!==props.value;
      if(!water && value!==old) deform(value);
      if(water){
        const {heat,snowlineM}=waterCycle(value);
        u.line.value=snowlineM/2900;
        u.speed.value=(.38+heat)*(props.focus==='hydrosphere'?1.4:1);
        const [wWater, wAir, wLife, wRock] = outerSphereEmphasis(props.focus);
        weights.set(wWater, wAir, wLife, wRock);
        u.emphasis.value.lerp(weights, reduced ? 1 : 1-Math.exp(-12*dt));
        u.forest.value=u.emphasis.value.z;
      }
      effects(value);
    },
    pick(ray,props){
      if(!props.select)return;
      const hit=ray.intersectObjects([surface,waterMesh,...walls.map(w=>w.m)])[0];
      props.select(!hit?'atmosphere':hit.object===waterMesh?'hydrosphere':
        hit.object!==surface?'lithosphere':hit.uv && hit.uv.y>0?'hydrosphere':
        hit.point.y<1?'biosphere':'lithosphere');
    },
  };
};

function particles(scene:T.Scene,count:number,color:number,size:number,opacity=1){
  const geometry=new T.BufferGeometry();
  const position=new T.BufferAttribute(new Float32Array(count*3),3);
  geometry.setAttribute('position',position);
  const cloud=new T.Points(geometry,new T.PointsMaterial({color,size,opacity,transparent:true,depthWrite:false}));
  cloud.frustumCulled=false;
  scene.add(cloud);
  return {cloud,position,set(fn:(i:number)=>number[]){
    for(let i=0;i<count;i++){
      const [x,y,z]=fn(i);
      position.setXYZ(i,x,y,z);
    }
    position.needsUpdate=true;
  }};
}

function watershed({scene,time,night}:Studio,points:{x:number;y:number;z:number;stream:number}[], emphasis:T.Vector4){
  const sites=points.filter(({x,y,z,stream},i)=> y>.13 && y<.89 && stream<-.45 &&
    hash(i,83)<.13*noise(x*2+11,z*2) && x> -1.45);
  const trees=new T.InstancedMesh(new T.ConeGeometry(1,1,7),new T.MeshStandardMaterial({roughness:1}),sites.length*4);
  const dummy=new T.Object3D();
  sites.forEach(({x,y,z},i)=>{
    const h=.068+.145*hash(i,3);
    const color=new T.Color().setHSL(.18+.23*hash(i,8),.33,.115+.135*hash(i,14));
    for(let k=0;k<4;k++){
      dummy.position.set(x,y+h*(.16+.21*k),z);
      dummy.rotation.y=i*17+k;
      dummy.scale.setScalar(h*(.235-.044*k));
      dummy.scale.y=h*.56;
      dummy.updateMatrix();
      trees.setMatrixAt(i*4+k,dummy.matrix);
      trees.setColorAt(i*4+k,color.clone().multiplyScalar(.76+.26*k));
    }
  });
  scene.add(trees);
  // Cloud density is sampled once per texel. Offset planes supply depth and parallax.
  const w=256,h=96;
  const data=new Uint8Array(w*h*4);
  for(let i=0;i<w*h;i++){
    const x=i%w/w*2-1,y=Math.floor(i/w)/h*2-1;
    const field=ridge(x*2+7,y+4);
    const density=1-x*x-y*y+.96*(field-.68);
    const light=215+field*45-y*29;
    data.set([Math.min(255,light*.96),Math.min(255,light),Math.min(255,light*1.06),
      255*T.MathUtils.smoothstep(density,0,.49)],i*4);
  }
  const tex=new T.DataTexture(data,w,h);
  tex.colorSpace=T.SRGBColorSpace; tex.magFilter=T.LinearFilter; tex.needsUpdate=true;
  const clouds=Array.from({length:7},(_,i)=>{
    const m=new T.Mesh(new T.PlaneGeometry(2.55,.87),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
    m.rotation.x=-.48;
    m.position.set(-2.7+i*.87,2.47+hash(i,4)*.53,-1.24+hash(i,5));
    m.scale.setScalar(.59+hash(i,2)*.53);
    m.scale.y*=.75+hash(i,13)*.65;
    if(i%2)m.scale.x*=-1;
    m.material.side=T.DoubleSide;
    scene.add(m);
    return m;
  });
  const vapor=particles(scene,180,0x7abdc6,.028,.72);
  const snow=particles(scene,72,0xfff8e1,.037,.87);
  const rain=particles(scene,240,0x478ea9,.024,.78);
  const aquifer=particles(scene,37,0x9de6dd,.03,.8);
  const runoff=particles(scene,52,0xe5ffff,.057);
  const leaves=particles(scene,90,0x64ffbc,.056);
  const marineLife=particles(scene,36,0x5eead4,.044);
  const seep=particles(scene,66,0x60eeff,.054);
  const rootFlow=particles(scene,40,0xa2ff89,.048);
  // Place the underground paths just in front of the exposed cross-section.
  function soilPath(i:number, upward:boolean) {
    const x = upward ? -0.85 + (i % 10) * 0.42 : -1.15 + (i % 10) * 0.54;
    const ground=points[points.length-257+Math.round((x+4)*32)].y;
    const f=(Math.floor(i/10)/ (upward?4:7)+t*.45)%1;
    const depth=upward ? (1-f)*.38 : f*(.56+.68*ground-.075*Math.sin(3*x+2.45));
    return [x-.13*depth,ground-depth,2.47];
  }
  let t=0,last=0;
  return (value:number)=>{
    const {heat}=waterCycle(value);
    t+=(time.value-last)*(.45+heat);
    last=time.value;
    const {x:water,y:air,z:life,w:rock}=emphasis;
    const fade=watershedParticleFade(water, life, rock);
    trees.material.color.setRGB(1-.38*life,1+1.1*life,1-.32*life);
    vapor.cloud.material.opacity=fade*(.72+.28*air);
    vapor.cloud.material.size=.028+.036*air;
    rain.cloud.material.opacity=fade*(.78+.22*air);
    rain.cloud.material.size=.024+.035*air;
    snow.cloud.material.opacity=fade*.87;
    runoff.cloud.visible=water>.01;
    runoff.cloud.material.opacity=water;
    if(runoff.cloud.visible) runoff.set(i=>{
      const x=1.35-3.2*((i/52+t*.23)%1);
      return [x,Math.max(0,riverHeight(x))+.045,river(x)];
    });
    leaves.cloud.visible=rootFlow.cloud.visible=life>.01 && sites.length>0;
    marineLife.cloud.visible=life>.01;
    leaves.cloud.material.opacity=rootFlow.cloud.material.opacity=life;
    marineLife.cloud.material.opacity=life*.85;
    if(leaves.cloud.visible){
      leaves.set(i=>{
        const site=sites[Math.floor(hash(i,19)*sites.length)];
        const f=(hash(i,7)+t*.34)%1;
        return [site.x+.18*f,site.y+.14+f*.95,site.z];
      });
      rootFlow.set(i=>soilPath(i,true));
    }
    if(marineLife.cloud.visible){
      marineLife.set(i=>{
        const drift=(hash(i,23)+t*.08)%1;
        const x=-3.65+hash(i,11)*2.15+.28*Math.sin(t*.9+i);
        const z=(hash(i,17)-.5)*4.2+.16*Math.cos(t*.7+i*1.3);
        const y=.035+.05*Math.sin(drift*Math.PI*2+i);
        return [x,y,z];
      });
    }
    seep.cloud.visible=rock>.01;
    seep.cloud.material.opacity=rock;
    if(seep.cloud.visible) seep.set(i=>soilPath(i,false));
    clouds.forEach((m,i)=>{
      m.position.x=-2.7+i*.87+Math.sin(t*.26+i)*.21;
      m.material.opacity=(.52+.22*heat+.26*air)*fade;
      m.material.color.setHex(night.value?0x99b3c7:0xffffff);
    });
    rain.cloud.material.color.setHex(night.value?0x91c9dc:0x397997);
    rain.cloud.geometry.setDrawRange(0,Math.floor(60+180*heat));
    vapor.set(i=>{
      const f=(hash(i,1)+t*.14)%1;
      return [-3.96+hash(i,7)*1.73+2.75*f*f+.14*Math.sin(f*13+i),.03+f*2.6,(hash(i,8)-.5)*3.9-f];
    });
    snow.cloud.geometry.setDrawRange(0,Math.round(72-heat*64));
    snow.set(i=>{
      const f=(hash(i,5)+t*.32)%1;
      return [.56+hash(i,3)*2+.12*Math.sin(i+f*9),2.77-f*1.45,hash(i,4)*1.3-1.16];
    });
    rain.set(i=>{
      const f=(hash(i,4)+t*.75)%1;
      return [-.73+hash(i,5)*3.4+.25*f,2.53-f*2.3,hash(i,7)*1.65-1.58];
    });
    aquifer.cloud.material.opacity=.52+.48*(rock+water)-.42*(life+air);
    aquifer.cloud.material.size=.03+.035*(rock+water);
    aquifer.set(i=>{
      const x=4-8*((i/37+t*.055)%1);
      const idx=points.length-257+Math.round((x+4)*32);
      return [x,-.56+.075*Math.sin(3*x+2.45)+.32*points[idx].y,2.46];
    });
  };
}

function eruption({scene,time}:Studio){
  const quakes=particles(scene,34,0xffe6a0,.078);
  const fluids=particles(scene,42,0xffbc6b,.032);
  const ash=particles(scene,96,0x73655b,.052,.46);
  return (value:number)=>{
    const {subProg:p,volcProg:v}=tectonics(value);
    quakes.set(i=>{
      const f=hash(i,21);
      const x=-1.25+f*(.8+1.19*p);
      const y=slabY(x,p)-hash(i,16)*.22;
      return [x,y,1.965];
    });
    fluids.set(i=>{
      const f=(time.value*.34+hash(i,17))%1;
      const x=.025+hash(i,7)*1.09;
      return [x+(1.35-x)*f,T.MathUtils.lerp(slabY(x,p),-.56,f),1.966];
    });
    ash.cloud.visible=fluids.cloud.visible=v>.14;
    ash.set(i=>{
      const f=(time.value*.38+hash(i,7))%1;
      return [1.35+f*(hash(i,14)*.68+.28),.26+.68*p+1.26*v+f*.96,-.15+hash(i,16)*f*.48];
    });
  };
}

function ammonite({scene}:Studio,heights:T.BufferAttribute | T.InterleavedBufferAttribute,nx:number,nz:number){
  const shell=new T.Group();
  const ivory=new T.MeshStandardMaterial({color:0xfff0c9,roughness:.74});
  const path=[];
  const ribs=new T.InstancedMesh(new T.SphereGeometry(1,9,7),ivory,154);
  const rib=new T.Object3D();
  shell.add(ribs);
  for(let i=0;i<154;i++){
    const a=i*.115,r=.018*Math.exp(a*.14);
    const point=new T.Vector3(Math.cos(a)*r,Math.sin(a)*r,0);
    path.push(point);
    rib.position.copy(point); rib.rotation.z=a;
    rib.scale.set(r*.42,r*.093,r*.24);
    rib.updateMatrix();
    ribs.setMatrixAt(i,rib.matrix);
  }
  shell.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),154,.012,6),ivory));
  const matrix=new T.Mesh(new T.SphereGeometry(.246,36,18),new T.MeshStandardMaterial({color:0x653b26}));
  matrix.scale.z=.12;
  matrix.position.z=-.034;
  shell.add(matrix);
  scene.add(shell);
  return (value:number)=>{
    const {uplift}=tectonics(value);
    const x=.46*uplift;
    const i=nz*(nx+1)+Math.round((x+4)*nx/8);
    const bed=heights.getY(i)-.27;
    shell.position.set(x,Math.min(bed,-.63+uplift*1.09),2.035);
    shell.rotation.z=.65*uplift;
  };
}
