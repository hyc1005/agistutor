export const clamp = (n:number) => Math.max(0,Math.min(1,n));
export function ramp(p:number, from:number, to:number) {
  const t=clamp((p-from)/(to-from));
  return t*t*(3-2*t);
}

// Constant annual rates, no cross-boundary groundwater exchange.
export function budget(well:boolean, rate:number, percent:number) {
  const years=clamp(percent/100);
  const input=well?120:rate;
  const losses=well?40+rate:750;
  return {input, losses, years, delta:(input-losses)*years};
}

// Cross-valley section. Elevation is measured down from the top of the scene.
export function valleyFloor(x:number, p:number, ice:boolean) {
  const r=clamp(Math.abs(x-400)/290);
  const initial=112+50*(1-r*r);
  const incision=ramp(p,30,ice?84:100);
  const final=ice ? 298-186*r**5 : 303-191*r;
  return initial+(final-initial)*incision;
}

export function valleyState(p:number,ice:boolean) {
  const stage=p<8?0:p<30?1:p<84?2:3;
  const floor=valleyFloor(400,p,ice);
  const front=ice?ramp(p,23,34)*(1-ramp(p,84,100)):1;
  // The free surface stays level across the cut. The retreating glacier thins in place.
  return {stage,floor,front,top:ice ? floor-(floor-121)*front : floor-12};
}

// Two constant time scales. First follow both grains until sand reaches the bed.
export function timeAt(p:number) {
  return p<=35 ? 40*p/35 : 40+3960*(p-35)/65;
}

export function transport(seconds:number,flow:number,sand:boolean) {
  const speed=sand ? .05 : .0005;
  const landing=2/speed;
  const travel=Math.min(seconds,landing);
  return {distance:flow*travel,depth:travel*speed,settled:seconds>=landing};
}
