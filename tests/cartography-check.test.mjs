import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCartographyStep } from '../src/cartography-check.ts';
const layer = (name, type, fill, stroke) => ({name, visible:true, dataset:{geometry_type:type, features:[{}]}, renderer:{Single:{fill,stroke}}});
function project() { return {active_map:0,maps:[{layers:[
  layer('Training AED','Point',[194,55,83,255],[86,99,127,255]),
  layer('Campus Paths','Polyline',[87,115,193,255],[87,115,193,255]),
  layer('Campus Buildings','Polygon',[192,204,223,255],[86,99,127,255]),
]}],layouts:[]}; }
const element = (id, kind, data) => ({id,visible:true,kind:{[kind]:data}});
function layout() {return {elements:[element(1,'MapFrame',{map:'UC Davis'}),element(2,'Text',{text:'校园地图'}),element(3,'Legend',{frame:1}),element(4,'NorthArrow',{frame:1}),element(5,'ScaleBar',{frame:1})]};}
test('各关必须更改正确图层的可见颜色', () => {
 const p=project(); for(let i=0;i<3;i++) assert.ok(checkCartographyStep(i,p));
 p.maps[0].layers[0].renderer.Single.fill=[0,55,83,255]; assert.equal(checkCartographyStep(0,p),null); assert.ok(checkCartographyStep(1,p));
 p.maps[0].layers[1].renderer.Single.stroke=[0,115,193,255]; assert.equal(checkCartographyStep(1,p),null);
 p.maps[0].layers[2].renderer.Single.fill=[0,204,223,255]; assert.equal(checkCartographyStep(2,p),null);
 p.maps[0].layers[2].visible=false; assert.ok(checkCartographyStep(2,p));
 p.maps[0].layers[2].visible=true; p.maps[0].layers[2].renderer.Single.fill=[null,204,223]; assert.ok(checkCartographyStep(2,p));
});
test('地图整饰需要同一布局中的校园地图框及相关元素', () => {
 const p=project(); assert.match(checkCartographyStep(3,p),/地图布局/); p.layouts=[layout()]; assert.equal(checkCartographyStep(3,p),null);
 p.layouts[0].elements[3].kind.NorthArrow.frame=55; assert.match(checkCartographyStep(3,p),/指北针/);
 p.layouts[0].elements[3].kind.NorthArrow.frame=1; p.layouts[0].elements[4].visible=false; assert.match(checkCartographyStep(3,p),/比例尺/);
 p.layouts[0].elements[4].visible=true; p.layouts[0].elements[1].kind.Text.text=' '; assert.match(checkCartographyStep(3,p),/标题/);
});
test('最后一关重新检查布局和三个颜色', () => {
 const p=project(); p.layouts=[layout()]; assert.match(checkCartographyStep(4,p),/颜色/);
 for(const [i,key] of [[0,'fill'],[1,'stroke'],[2,'fill']]) p.maps[0].layers[i].renderer.Single[key][0]=0;
 assert.equal(checkCartographyStep(4,p),null); assert.ok(checkCartographyStep(99,p)); assert.ok(checkCartographyStep(0,null));
});
