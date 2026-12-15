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

// A fixed-depth settling flume. Speeds are representative, not inferred from grain diameter.
export const flumeDepth = 1.2;
export const runSeconds = 80;
export const currents = [0.1, 0.2, 0.3] as const;

export function transport(seconds: number, flow: number, coarse: boolean) {
  const speed = coarse ? 0.06 : 0.015;
  const landing = flumeDepth / speed;
  const travel = Math.max(0, Math.min(seconds, landing));
  return {distance: flow * travel, depth: travel * speed, settled: seconds >= landing};
}

export function fossilSection(p: number) {
  const uplift = ramp(p, 47, 87);
  const burial = ramp(p, 13, 43);
  const exposed = ramp(p, 80, 100);
  const crust = (x: number) => 347 - uplift * (38 + 191 * Math.exp(-(((x - 495) / 250) ** 2)));
  const surface = (x: number) => crust(x) - 88 * burial + 49 * exposed;
  return {burial, uplift, exposed, crust, surface};
}
