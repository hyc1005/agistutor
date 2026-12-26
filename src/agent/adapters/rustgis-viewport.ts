import type {RawProjectSnapshot} from './rustgis-bridge';

type MapState = NonNullable<RawProjectSnapshot['maps']>[number];
type Point = {x:number; y:number};
type Frame = {width:number; height:number};
type Bounds = {left:number;right:number;bottom:number;top:number};

export function bounds(features:unknown[]):Bounds|undefined {
  const box={left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
  function visit(points:unknown,depth:number):boolean {
    if(Array.isArray(points)) return depth>0 && points.length>0 && points.every(p=>visit(p,depth-1));
    const point=points as Point;
    if(!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
       Math.abs(point.x)>180 || Math.abs(point.y)>85.05112878) return false;
    box.left=Math.min(box.left,point.x);
    box.right=Math.max(box.right,point.x);
    box.bottom=Math.min(box.bottom,point.y);
    box.top=Math.max(box.top,point.y);
    return true;
  }
  // Bound context-generation work. Unknown geometry cannot prove an empty view.
  if(features.length>10000) return;
  for(const feature of features){
    const geometry=(feature as {geometry?:Record<string,unknown>})?.geometry;
    if(!geometry || !visit(geometry.Polygon ?? geometry.Line ?? geometry.Point,3)) return;
  }
  if(box.right-box.left>180 || !Number.isFinite(box.left)) return;
  return box;
}

/** The entire iframe overestimates the map rectangle. Intersection never proves rendering. */
export function viewportHealth(map:MapState|undefined,frame?:Frame) {
  if(!map) return 'unknown';
  const layers=map.layers?.filter(l=>l.visible!==false && (l.transparency??0)<100)??[];
  if(!layers.length) return 'no_visible_layers';
  if(layers.some(l=>Boolean(l.raster))) return 'unknown';
  if(layers.some(l=>!l.dataset?.features)) return 'unknown';
  if(layers.every(l=>!l.dataset?.features?.length)) return 'no_visible_features';
  const camera=map.camera as {center?:Point;res:number;bearing:number;pitch:number};
  if(map.projection!=='WebMercator' || !frame || !frame.width || !frame.height ||
     !camera?.center || camera.bearing!==0 || camera.pitch!==0 || !(camera.res>0) ||
     !Number.isFinite(camera.center.x) || !Number.isFinite(camera.center.y)) return 'unknown';
  const radius=6378137;
  const rad=Math.PI/180;
  const northing=(lat:number)=>radius*Math.asinh(Math.tan(lat*rad));
  // Use a generous margin for high-DPI canvases and symbol size.
  const dx=frame.width*camera.res, dy=frame.height*camera.res;
  for(const layer of layers) {
    const features=layer.dataset!.features!;
    if(!features.length) continue;
    const box=bounds(features);
    if(!box) return 'unknown';
    const east=radius*box.right*rad, west=radius*box.left*rad;
    const world=2*Math.PI*radius;
    const x=camera.center.x-Math.round((camera.center.x-(east+west)/2)/world)*world;
    if(x+dx>=west && x-dx<=east && camera.center.y+dy>=northing(box.bottom) &&
       camera.center.y-dy<=northing(box.top)) return 'possible_intersection';
  }
  return 'out_of_view';
}
