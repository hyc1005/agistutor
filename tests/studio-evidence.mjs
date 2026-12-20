import assert from 'node:assert/strict';
import {layoutReport} from '../src/agent/adapters/publication.ts';

export function matchesLegend(label,target){
  if(typeof label!=='string')return false;
  const text=label.normalize('NFKC').trim();
  if(!text.startsWith(target))return false;
  return /^(?:\s*\((?:重点突出|重点区域|突出显示|目标区域|研究区|重点|主体)\))?$/.test(text.slice(target.length));
}

export function verifyProject(before,states,specOrTarget){
  const spec=typeof specOrTarget==='string'
    ? {
        target:specOrTarget,
        rendererType:'Unique',
        singleClass:true,
        field:specOrTarget==='海南省'?'region':'name',
        center:specOrTarget==='海南省'?[110.325,19]:[116,40],
        centerTol:0.6,
        minFrames:2,
      }
    : {rendererType:'Unique',minFrames:1,centerTol:0.6,...specOrTarget};
  const end=states.at(-1);
  const {projection,layers}=before.maps[0];
  for(const state of states){
    const m=state.maps[0];
    if(!spec.allowProjectionChange && !spec.expectedProjection){
      assert.deepEqual(m.projection,projection,'projection');
    }
    assert.deepEqual(m.layers.map(l=>[l.name,l.dataset]),layers.map(l=>[l.name,l.dataset]),'source');
  }
  if(spec.expectedProjection){
    const endProj=end.maps[0].projection;
    const projStr=typeof endProj==='string'?endProj:JSON.stringify(endProj);
    assert.ok(projStr.toLowerCase().includes(String(spec.expectedProjection).toLowerCase()),`expected projection ${spec.expectedProjection}, got ${projStr}`);
  }
  const layer=spec.layerName
    ? end.maps[0].layers.find(l=>l.name===spec.layerName)
    : end.maps[0].layers[0];
  assert.ok(layer,`layer ${spec.layerName??0} not found`);
  assert.notEqual(layer.visible,false,'target layer hidden');

  let rgb=null;
  if(spec.rendererType==='Unique'){
    const unique=layer.renderer?.Unique;
    assert.ok(unique,'expected Unique renderer');
    if(spec.field) assert.equal(unique.field,spec.field,'classification field');
    if(spec.singleClass){
      assert.equal(unique.classes.length,1,'single target class');
      const [[key,style]]=unique.classes;
      if(spec.target) assert.equal(key,spec.target,'target');
      assert.notDeepEqual(style.fill,unique.other?.fill);
      if(spec.target){
        assert.ok(matchesLegend(unique.class_labels?.[key]??key,spec.target),'legend target');
        assert.ok(unique.other_label&&unique.other_label!==spec.target,'other category must be distinct');
      }
      rgb=style.fill.slice(0,3);
    }else{
      const minClasses=spec.minClasses??2;
      assert.ok(unique.classes.length>=minClasses,`expected at least ${minClasses} Unique classes, got ${unique.classes.length}`);
      rgb=unique.classes[0]?.[1]?.fill?.slice(0,3)??null;
    }
  }else if(spec.rendererType==='Graduated'){
    const grad=layer.renderer?.Graduated;
    assert.ok(grad,'expected Graduated renderer');
    if(spec.field) assert.equal(grad.field,spec.field,'graduated field');
    const count=Array.isArray(grad.classes)?grad.classes.length:typeof grad.classes==='number'?grad.classes:Array.isArray(grad.breaks)?grad.breaks.length:0;
    assert.ok(count>=(spec.minClasses??3),`expected Graduated classes, got ${count}`);
  }else if(spec.rendererType==='Proportional'){
    const prop=layer.renderer?.Proportional;
    assert.ok(prop,'expected Proportional renderer');
    if(spec.field) assert.equal(prop.field,spec.field,'proportional field');
  }

  assert.ok(end.layouts.length>=1,'expected at least one layout');
  const layout=spec.layoutName
    ? end.layouts.find(l=>l.name===spec.layoutName)
    : end.layouts.at(-1);
  assert.ok(layout,'layout not found');
  const report=layoutReport(layout);
  assert.deepEqual(report.outside,[],'elements outside page');
  assert.deepEqual(report.review,[],'overlapping content elements');
  if(spec.forbidOverMap!==false) assert.deepEqual(report.overMap,[],'surrounds overlapping map frame');
  if(spec.expectLegend!==false) assert.ok(report.boxes.some(b=>b.kind==='Legend'),'expected Legend');

  const frames=layout.elements.filter(e=>e.visible!==false&&e.kind.MapFrame).sort((a,b)=>b.w*b.h-a.w*a.h);
  assert.ok(frames.length>=spec.minFrames,`expected >=${spec.minFrames} MapFrame(s), got ${frames.length}`);
  const [main,inset]=frames.map(e=>e.kind.MapFrame);
  if(spec.minFrames>=2) assert.ok(inset.scale>main.scale,'inset scale must be wider than main scale');
  if(spec.center){
    const {x,y}=main.center;
    const [lon,lat]=spec.center;
    assert.ok(Math.abs(x-lon)<spec.centerTol&&Math.abs(y-lat)<spec.centerTol,'focus');
  }
  if(spec.expectLabels){
    assert.ok(layer.labels?.enabled,'expected labels enabled');
    if(typeof spec.expectLabels==='string') assert.equal(layer.labels.field,spec.expectLabels,'label field');
  }
  if(states.length>1 && spec.singleClass){
    const [a,b,c,d]=states.map(s=>s.maps[0]);
    for(const state of states.slice(1)){
      assert.deepEqual(state.layouts,states[0].layouts,'layout and extents');
      assert.deepEqual(state.maps[0].camera,a.camera);
    }
    const first=a.layers[0].renderer.Unique;
    const style=layer.renderer.Unique.classes[0][1];
    assert.notDeepEqual(first.classes[0][1].fill,style.fill);
    const expected=structuredClone(a);
    expected.layers[0].renderer.Unique.classes[0][1]=style;
    assert.deepEqual(b,expected,'non-target changes');
    expected.layers[0].labels=c.layers[0].labels;
    assert.deepEqual(c,expected);
    assert.deepEqual(d,c);
    assert.ok(layer.labels.enabled&&layer.labels.field===layer.renderer.Unique.field);
  }
  return {report,frame:frames[0],rgb};
}

// Browser-side pixel evidence. Restrict sampling to the real map frame.
export async function inspectPixels({png,frame,report,rgb}){
  const img=new Image();
  img.src='data:image/png;base64,'+png;
  await img.decode();
  const canvas=document.createElement('canvas');
  canvas.width=img.width;canvas.height=img.height;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(img,0,0);
  const sx=img.width/report.width,sy=img.height/report.height;
  const w=Math.round(frame.w*sx),h=Math.round(frame.h*sy);
  const {data}=ctx.getImageData(frame.x*sx,frame.y*sy,w,h);
  let count=0,x=0,y=0,right=0,edge=0;
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3]||rgb.some((v,j)=>Math.abs(v-data[i+j])>3))continue;
    const u=(i/4%w)/w,v=Math.floor(i/4/w)/h;
    count++;x+=u;y+=v;
    if(u>.595)right++;
    if(Math.min(u,v,1-u,1-v)<.005)edge++;
  }
  return {coverage:count/(w*h),dx:x/count-.5,dy:y/count-.5,right,edge,width:img.width,height:img.height};
}
