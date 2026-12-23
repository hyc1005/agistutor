const unit = (x: number) => Math.min(1, Math.max(0, x));

export function waterCycle(solar: number) {
  const heat = unit((solar - 20) / 80);
  return { heat, evapRate: Math.round(280 + solar * 3.1), snowlineM: Math.round(3100 + heat * 2000) };
}

/**
 * Compute 3D watershed emphasis weights `[hydrosphere, atmosphere, biosphere, lithosphere]`.
 * Selecting biosphere also highlights hydrosphere because life spans oceans and freshwater systems.
 */
export function outerSphereEmphasis(
  focus?: 'cycle' | 'atmosphere' | 'hydrosphere' | 'biosphere' | 'lithosphere',
): readonly [water: number, air: number, life: number, rock: number] {
  const water = focus === 'hydrosphere' || focus === 'biosphere' ? 1 : 0;
  const air = focus === 'atmosphere' ? 1 : 0;
  const life = focus === 'biosphere' ? 1 : 0;
  const rock = focus === 'lithosphere' ? 1 : 0;
  return [water, air, life, rock];
}

export function watershedParticleFade(water: number, life: number, rock: number): number {
  return 1 - 0.85 * Math.min(1, Math.max(0, water + life + rock));
}

// Teaching scenarios, with vertically exaggerated relief. No observational time series.
export function tectonics(progress: number) {
  const subProg = unit((progress - 10) / 90);
  const volcProg = unit((progress - 30) / 65);
  const t = unit((subProg - .32) / .68);
  const uplift = t * t * (3 - 2 * t);
  return {
    subProg, volcProg, uplift,
    slabDepthKm: Math.round(40 + progress * 6.2),
    trenchDepthKm: (4.2 + subProg * 6.6).toFixed(1),
    upliftMeters: Math.round(subProg * 4800 + volcProg * 1400),
    himalayaMa: Math.round(70 * (1 - subProg)),
    fossilElevM: Math.round(-2400 + uplift * 7800),
    crustRootKm: Math.round(35 + uplift * 37),
  };
}

// Seeded lattice field shared by the ridge, rock and forest generators.
export function hash(x: number, z: number) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z);
  let a = x - i, b = z - j;
  a *= a * (3 - 2 * a);
  b *= b * (3 - 2 * b);
  return (hash(i,j)*(1-a) + hash(i+1,j)*a)*(1-b)
    + (hash(i,j+1)*(1-a) + hash(i+1,j+1)*a)*b;
}
export function ridge(x: number, z: number) {
  let f = 0, amp = .53;
  x += .54 * noise(x * 1.7, z * 1.7);
  z += .46 * noise(z * 1.3, x * 1.3);
  for (let i = 0; i < 6; i++) {
    const r = 1 - Math.abs(2 * noise(x,z) - 1);
    f += amp * r * r;
    amp *= .53;
    [x,z] = [1.74*x + 1.15*z + 13, 1.74*z - 1.15*x];
  }
  return f;
}

export const river = (x: number) => .25 - x*.47 + .33*Math.sin(3*x) + .13*Math.cos(5*x);
export const bell = (x: number) => Math.exp(-x*x);
export const riverHeight = (x: number) => .12*(x+1.7) + .19*Math.max(0,x-.45)**2;

// Trace a ray in concentric constant-speed shells using the conserved spherical
// ray parameter r*sin(i)/v. Speeds are illustrative, radii are normalised.
export function seismicRay(parameter: number, shear: boolean, liquid: boolean) {
  const layers = shear ? [4.6,5.7,6.8,4.5,4.8] : [8,10.5,13,9.5,11];
  const radii = [1,.84,.69,.545,.192,0];
  let angle=0;
  const points=[[0,1]];
  for(let i=0;i<layers.length;i++){
    if (i===3 && shear && liquid) return points;
    const offset=parameter*layers[i];
    if(offset>=radii[i]) break;
    const radius=Math.max(offset,radii[i+1]);
    angle+=Math.acos(offset/radii[i])-Math.acos(offset/radius);
    points.push([radius*Math.sin(angle),radius*Math.cos(angle)]);
    if(offset>=radii[i+1]) break;
  }
  for(let i=points.length-2;i>=0;i--){
    const [x,y]=points[i];
    points.push([Math.sin(2*angle)*y-Math.cos(2*angle)*x,Math.cos(2*angle)*y+Math.sin(2*angle)*x]);
  }
  return points;
}
