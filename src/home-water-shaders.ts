/**
 * Lightweight, zero-dependency WebGL2/WebGL1 fluid & water shaders for AGISTutor Homepage:
 * 1. HeroSdfLiquidRenderer — Unified Inigo Quilez polynomial `smin` Signed Distance Field
 *    (inspired by koji014/interactive-droplets & glslify/glsl-smooth-min) so the 70% liquid
 *    ceiling, pendant Earth droplet, and bottom Plateau-Rayleigh drip are ONE continuous
 *    implicit surface with shared 3D surface normals, Fresnel sheen, and optical caustics.
 * 2. LakeRippleRenderer — Real 2D wave-equation ping-pong heightfield simulation
 *    (inspired by evanw/webgl-water & qumeqa/ripples / brucira/water-ripple-effect) that
 *    physically refracts the North Pole Earth texture and renders Phong specular wave crests
 *    when the giant droplet slams into the footer lake (plus live mouse-hover ripples).
 */

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function createProgram(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function createFullscreenQuad(gl: WebGLRenderingContext): WebGLBuffer | null {
  const buf = gl.createBuffer();
  if (!buf) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  return buf;
}

const FULLSCREEN_VS = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 1. HERO UNIFIED SDF SMOOTH-MIN LIQUID PENDANT DROP & DRIP SHADER
// ---------------------------------------------------------------------------
const HERO_SDF_FS = `
precision highp float;
varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_ceilingY;      // in pixels from top
uniform vec2 u_dropPos;        // main pendant drop center in pixels
uniform float u_dropR;         // main pendant drop radius in pixels
uniform float u_neckK;         // smooth-min blend radius for ceiling <-> drop
uniform vec2 u_dripPos;        // falling micro-drop center in pixels
uniform float u_dripR;         // falling micro-drop radius in pixels
uniform float u_dripK;         // smooth-min blend radius for drop <-> drip
uniform float u_rippleY;       // bottom impact ripple Y
uniform float u_rippleT;       // 0..1 impact ripple progress (0 = inactive)
uniform float u_volume;        // 1 = full pendant drop, 0 = recoiled ceiling
uniform float u_isDark;
uniform float u_time;

// Inigo Quilez polynomial smooth minimum (glsl-smooth-min)
float smin(float a, float b, float k) {
  if (k <= 0.001) return min(a, b);
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// Signed distance to a subtle pear-shaped gravity-weighted droplet
float sdPendantDrop(vec2 p, vec2 c, float r) {
  if (r <= 0.5) return 1e5;
  vec2 q = p - c;
  // Slightly taper top crown & subtly weight bottom belly (real Bond-number asymmetry)
  float asym = clamp(q.y / max(1.0, r), -1.0, 1.0);
  q.x /= (1.0 + 0.075 * asym);
  q.y /= 1.05;
  return length(q) - r;
}

// Signed distance to the falling teardrop (slight aerodynamic elongation)
float sdMicroDrip(vec2 p, vec2 c, float r) {
  if (r <= 0.25) return 1e5;
  vec2 q = p - c;
  q.y /= 1.18;
  return length(q) - r;
}

// Unified implicit liquid field: ceiling + main pendant drop + dripping micro-drop
float mapLiquid(vec2 p) {
  // Subtle gentle surface wave along the 7:3 horizon
  float wave = sin(p.x * 0.0042 + u_time * 0.65) * 2.0 + sin(p.x * 0.009 - u_time * 0.4) * 0.9;
  float dCeiling = p.y - (u_ceilingY + wave);

  if (u_volume <= 0.01) {
    return dCeiling;
  }

  float dMain = sdPendantDrop(p, u_dropPos, u_dropR);
  // Smooth organic fusion between 70% liquid ceiling and main pendant drop
  float d = smin(dCeiling, dMain, u_neckK);

  // Smooth organic fusion between main pendant drop and dripping micro-drop!
  float dDrip = sdMicroDrip(p, u_dripPos, u_dripR);
  d = smin(d, dDrip, u_dripK);

  return d;
}

void main() {
  // Pixel coordinates with origin at top-left
  vec2 p = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);

  // Lower 30% luminous studio background
  vec3 lowerTop = u_isDark > 0.5 ? vec3(0.075, 0.110, 0.149) : vec3(0.980, 0.988, 0.992);
  vec3 lowerBot = u_isDark > 0.5 ? vec3(0.047, 0.067, 0.086) : vec3(0.957, 0.965, 0.973);
  vec3 bg = mix(lowerTop, lowerBot, clamp((p.y - u_ceilingY) / max(1.0, u_res.y - u_ceilingY), 0.0, 1.0));

  // Soft ground gravity shadow beneath the hanging pendant drop
  if (u_volume > 0.08) {
    vec2 shCenter = vec2(u_dropPos.x, min(u_res.y - 16.0, u_dropPos.y + u_dropR * 1.72));
    vec2 sq = (p - shCenter) / vec2(u_dropR * 0.95, u_dropR * 0.2);
    float sh = exp(-dot(sq, sq) * 1.9) * u_volume * (u_isDark > 0.5 ? 0.34 : 0.065);
    bg = mix(bg, vec3(0.02, 0.05, 0.08), sh);
  }

  // Soft capillary impact ripple at bottom after micro-drip lands
  if (u_rippleT > 0.001 && u_rippleT < 0.999) {
    vec2 rp = p - vec2(u_dropPos.x, u_rippleY);
    float dist = length(vec2(rp.x, rp.y * 4.2));
    float ringR = 5.0 + (1.0 - pow(1.0 - u_rippleT, 3.0)) * 34.0;
    float ring = exp(-pow((dist - ringR) * 0.55, 2.0)) * (1.0 - u_rippleT) * u_volume;
    vec3 rippleCol = u_isDark > 0.5 ? vec3(0.18, 0.83, 0.75) : vec3(0.06, 0.46, 0.43);
    bg = mix(bg, rippleCol, ring * (u_isDark > 0.5 ? 0.45 : 0.28));
  }

  float d = mapLiquid(p);

  // Analytical 2D screen-space gradient of the unified SDF for true 3D liquid curvature
  float eps = 1.6;
  vec2 grad = normalize(vec2(
    mapLiquid(p + vec2(eps, 0.0)) - mapLiquid(p - vec2(eps, 0.0)),
    mapLiquid(p + vec2(0.0, eps)) - mapLiquid(p - vec2(0.0, eps))
  ) + vec2(1e-5));

  // Anti-aliased liquid silhouette mask
  float aa = 1.25;
  float mask = 1.0 - smoothstep(-aa, aa, d);

  if (mask > 0.001) {
    // Upper 70% deeper cool-studio liquid base gradient
    float gy = clamp(p.y / max(1.0, u_ceilingY + u_dropR * 2.0), 0.0, 1.0);
    vec3 liqTop = u_isDark > 0.5 ? vec3(0.027, 0.043, 0.059) : vec3(0.848, 0.886, 0.918);
    vec3 liqMid = u_isDark > 0.5 ? vec3(0.039, 0.059, 0.082) : vec3(0.886, 0.918, 0.945);
    vec3 liqBot = u_isDark > 0.5 ? vec3(0.055, 0.094, 0.125) : vec3(0.914, 0.945, 0.968);
    vec3 liq = mix(mix(liqTop, liqMid, smoothstep(0.0, 0.7, gy)), liqBot, smoothstep(0.62, 1.0, gy));

    // Only apply 3D liquid dome curvature near the drop/meniscus/drip region (below ceiling)
    float dropRegion = smoothstep(u_ceilingY - 36.0, u_ceilingY + 26.0, p.y);
    // Smooth 3D liquid surface normal derived from SDF interior depth (-d)
    float edgeBand = clamp(-d / max(10.0, u_dropR * 0.58), 0.0, 1.0);
    float slope = (1.0 - edgeBand) * (1.0 - edgeBand) * dropRegion;
    vec3 N = normalize(vec3(grad.x * slope * 1.15, grad.y * slope * 1.15, sqrt(max(0.08, 1.0 - slope * slope * 0.85))));

    // Studio key light from upper-left & subtle cool rim from lower-right
    vec3 L1 = normalize(vec3(-0.55, -0.68, 0.48));
    vec3 L2 = normalize(vec3(0.35, 0.78, 0.52));
    vec3 V = vec3(0.0, 0.0, 1.0);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6) * dropRegion;
    vec3 H1 = normalize(L1 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 34.0) * dropRegion;
    vec3 H2 = normalize(L2 + V);
    float spec2 = pow(max(dot(N, H2), 0.0), 16.0) * dropRegion;

    vec3 accent = u_isDark > 0.5 ? vec3(0.18, 0.83, 0.75) : vec3(0.06, 0.46, 0.43);
    vec3 hiCol = u_isDark > 0.5 ? vec3(0.45, 0.94, 0.88) : vec3(1.0, 1.0, 1.0);

    // Subtle internal optical thickness & caustic bounce inside the hanging liquid
    liq = mix(liq, accent, fresnel * (u_isDark > 0.5 ? 0.24 : 0.14));
    liq += hiCol * spec1 * (u_isDark > 0.5 ? 0.30 : 0.72);
    liq += hiCol * spec2 * (u_isDark > 0.5 ? 0.14 : 0.34);

    // Ultra-crisp surface-tension meniscus rim right along d = 0
    float rimLine = exp(-pow(d / 1.35, 2.0));
    float rimStrength = mix(0.10, 0.38, dropRegion) * (u_isDark > 0.5 ? 1.15 : 0.9);
    liq = mix(liq, accent, rimLine * rimStrength);

    bg = mix(bg, liq, mask);
  }

  gl_FragColor = vec4(bg, 1.0);
}
`;

export interface HeroSdfParams {
  width: number;
  height: number;
  ceilingY: number;
  dropX: number;
  dropY: number;
  dropR: number;
  neckK: number;
  dripX: number;
  dripY: number;
  dripR: number;
  dripK: number;
  rippleY: number;
  rippleT: number;
  volume: number;
  isDark: boolean;
  time: number;
}

export class HeroSdfLiquidRenderer {
  private gl: WebGLRenderingContext;
  private prog: WebGLProgram;
  private buf: WebGLBuffer;
  private u: Record<string, WebGLUniformLocation | null>;

  private constructor(gl: WebGLRenderingContext, prog: WebGLProgram, buf: WebGLBuffer) {
    this.gl = gl;
    this.prog = prog;
    this.buf = buf;
    this.u = {
      res: gl.getUniformLocation(prog, 'u_res'),
      ceilingY: gl.getUniformLocation(prog, 'u_ceilingY'),
      dropPos: gl.getUniformLocation(prog, 'u_dropPos'),
      dropR: gl.getUniformLocation(prog, 'u_dropR'),
      neckK: gl.getUniformLocation(prog, 'u_neckK'),
      dripPos: gl.getUniformLocation(prog, 'u_dripPos'),
      dripR: gl.getUniformLocation(prog, 'u_dripR'),
      dripK: gl.getUniformLocation(prog, 'u_dripK'),
      rippleY: gl.getUniformLocation(prog, 'u_rippleY'),
      rippleT: gl.getUniformLocation(prog, 'u_rippleT'),
      volume: gl.getUniformLocation(prog, 'u_volume'),
      isDark: gl.getUniformLocation(prog, 'u_isDark'),
      time: gl.getUniformLocation(prog, 'u_time'),
    };
  }

  static create(canvas: HTMLCanvasElement): HeroSdfLiquidRenderer | null {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'default' });
    if (!gl) return null;
    const prog = createProgram(gl, FULLSCREEN_VS, HERO_SDF_FS);
    const buf = createFullscreenQuad(gl);
    if (!prog || !buf) return null;
    return new HeroSdfLiquidRenderer(gl, prog, buf);
  }

  render(p: HeroSdfParams) {
    const { gl, prog, buf, u } = this;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(p.width * dpr));
    const ph = Math.max(1, Math.round(p.height * dpr));
    if (gl.canvas.width !== pw || gl.canvas.height !== ph) {
      gl.canvas.width = pw;
      gl.canvas.height = ph;
    }

    gl.viewport(0, 0, pw, ph);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(u.res, p.width, p.height);
    gl.uniform1f(u.ceilingY, p.ceilingY);
    gl.uniform2f(u.dropPos, p.dropX, p.dropY);
    gl.uniform1f(u.dropR, p.dropR);
    gl.uniform1f(u.neckK, p.neckK);
    gl.uniform2f(u.dripPos, p.dripX, p.dripY);
    gl.uniform1f(u.dripR, p.dripR);
    gl.uniform1f(u.dripK, p.dripK);
    gl.uniform1f(u.rippleY, p.rippleY);
    gl.uniform1f(u.rippleT, p.rippleT);
    gl.uniform1f(u.volume, p.volume);
    gl.uniform1f(u.isDark, p.isDark ? 1.0 : 0.0);
    gl.uniform1f(u.time, p.time);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  dispose() {
    this.gl.deleteBuffer(this.buf);
    this.gl.deleteProgram(this.prog);
  }
}

// ---------------------------------------------------------------------------
// 2. FOOTER 2D WAVE-EQUATION LAKE RIPPLE & REFRACTION SHADER (evanw/webgl-water style)
// ---------------------------------------------------------------------------
// Uses RGBA8-encoded signed height (R) and velocity (G) centered at 0.5 so it works
// universally on EVERY WebGL1/WebGL2 GPU without requiring OES_texture_float extensions!

const WAVE_DROP_FS = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_prev;
uniform vec2 u_center;
uniform float u_radius;
uniform float u_strength;
uniform float u_aspect;

void main() {
  vec4 data = texture2D(u_prev, v_uv);
  float h = (data.r - 0.5) * 2.0;
  float v = (data.g - 0.5) * 2.0;

  vec2 d = v_uv - u_center;
  d.x *= u_aspect;
  float dist = length(d) / max(0.001, u_radius);
  if (dist < 1.0) {
    // Smooth cosine bell impact crater
    float drop = 0.5 + 0.5 * cos(dist * 3.14159265);
    h = clamp(h + drop * u_strength, -0.98, 0.98);
  }

  gl_FragColor = vec4(h * 0.5 + 0.5, v * 0.5 + 0.5, 0.5, 1.0);
}
`;

const WAVE_STEP_FS = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_prev;
uniform vec2 u_delta;
uniform float u_damping;

void main() {
  vec4 info = texture2D(u_prev, v_uv);
  float h = (info.r - 0.5) * 2.0;
  float v = (info.g - 0.5) * 2.0;

  float hL = (texture2D(u_prev, v_uv - vec2(u_delta.x, 0.0)).r - 0.5) * 2.0;
  float hR = (texture2D(u_prev, v_uv + vec2(u_delta.x, 0.0)).r - 0.5) * 2.0;
  float hD = (texture2D(u_prev, v_uv - vec2(0.0, u_delta.y)).r - 0.5) * 2.0;
  float hU = (texture2D(u_prev, v_uv + vec2(0.0, u_delta.y)).r - 0.5) * 2.0;

  // Classic 2D wave equation Laplacian step (evanw/webgl-water)
  float avg = (hL + hR + hD + hU) * 0.25;
  v += (avg - h) * 1.92;
  v *= u_damping;
  h += v;
  h *= 0.996;

  // Gentle boundary absorption to prevent harsh box reflections
  float edge = min(min(v_uv.x, 1.0 - v_uv.x), min(v_uv.y, 1.0 - v_uv.y));
  float absorb = smoothstep(0.0, 0.06, edge);
  h *= mix(0.86, 1.0, absorb);
  v *= mix(0.86, 1.0, absorb);

  gl_FragColor = vec4(clamp(h, -0.98, 0.98) * 0.5 + 0.5, clamp(v, -0.98, 0.98) * 0.5 + 0.5, 0.5, 1.0);
}
`;

const WAVE_RENDER_FS = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_height;
uniform sampler2D u_earth;
uniform vec2 u_delta;
uniform float u_isDark;

void main() {
  // Compute real 3D lake surface normal from heightfield gradient
  float hL = (texture2D(u_height, v_uv - vec2(u_delta.x, 0.0)).r - 0.5) * 2.0;
  float hR = (texture2D(u_height, v_uv + vec2(u_delta.x, 0.0)).r - 0.5) * 2.0;
  float hD = (texture2D(u_height, v_uv - vec2(0.0, u_delta.y)).r - 0.5) * 2.0;
  float hU = (texture2D(u_height, v_uv + vec2(0.0, u_delta.y)).r - 0.5) * 2.0;

  vec2 grad = vec2(hR - hL, hU - hD);
  vec3 N = normalize(vec3(-grad.x * 2.4, -grad.y * 2.4, 1.0));

  // Snell-inspired refraction of the underlying North Pole Earth texture!
  vec2 refractedUv = clamp(vec2(v_uv.x, 1.0 - v_uv.y) + grad * 0.055, vec2(0.002), vec2(0.998));
  vec4 earth = texture2D(u_earth, refractedUv);

  // Directional Phong specular reflection on wave crests
  vec3 L = normalize(vec3(-0.35, 0.65, 0.68));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0);
  float slopeMag = clamp(length(grad) * 3.8, 0.0, 1.0);

  vec3 crestCol = u_isDark > 0.5 ? vec3(0.38, 0.93, 0.86) : vec3(1.0, 1.0, 1.0);
  vec3 troughCol = u_isDark > 0.5 ? vec3(0.04, 0.16, 0.18) : vec3(0.06, 0.46, 0.43);

  vec3 col = earth.rgb;
  // Subtle caustic brightening on wave crests & subtle depth tint in troughs
  col += crestCol * spec * (u_isDark > 0.5 ? 0.62 : 0.78) * slopeMag;
  col = mix(col, troughCol, clamp(-grad.y * 0.45, 0.0, 0.22));

  // Keep alpha intact (transparent where Earth hasn't risen, opaque on Earth + visible wave crests)
  float alpha = clamp(earth.a + slopeMag * (u_isDark > 0.5 ? 0.32 : 0.24), 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`;

export class LakeRippleRenderer {
  private gl: WebGLRenderingContext;
  private dropProg: WebGLProgram;
  private stepProg: WebGLProgram;
  private renderProg: WebGLProgram;
  private buf: WebGLBuffer;
  private texA: WebGLTexture;
  private texB: WebGLTexture;
  private fboA: WebGLFramebuffer;
  private fboB: WebGLFramebuffer;
  private earthTex: WebGLTexture;
  private simW = 192;
  private simH = 96;
  private ping = 0;

  private constructor(
    gl: WebGLRenderingContext,
    dropProg: WebGLProgram,
    stepProg: WebGLProgram,
    renderProg: WebGLProgram,
    buf: WebGLBuffer,
    texA: WebGLTexture,
    texB: WebGLTexture,
    fboA: WebGLFramebuffer,
    fboB: WebGLFramebuffer,
    earthTex: WebGLTexture,
  ) {
    this.gl = gl;
    this.dropProg = dropProg;
    this.stepProg = stepProg;
    this.renderProg = renderProg;
    this.buf = buf;
    this.texA = texA;
    this.texB = texB;
    this.fboA = fboA;
    this.fboB = fboB;
    this.earthTex = earthTex;
  }

  static create(canvas: HTMLCanvasElement): LakeRippleRenderer | null {
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: true });
    if (!gl) return null;
    const dropProg = createProgram(gl, FULLSCREEN_VS, WAVE_DROP_FS);
    const stepProg = createProgram(gl, FULLSCREEN_VS, WAVE_STEP_FS);
    const renderProg = createProgram(gl, FULLSCREEN_VS, WAVE_RENDER_FS);
    const buf = createFullscreenQuad(gl);
    if (!dropProg || !stepProg || !renderProg || !buf) return null;

    const simW = 192;
    const simH = 96;
    const initData = new Uint8Array(simW * simH * 4);
    initData.fill(128); // 0.5 = zero height, zero velocity

    const makeSimTex = () => {
      const tex = gl.createTexture();
      if (!tex) return null;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, simW, simH, 0, gl.RGBA, gl.UNSIGNED_BYTE, initData);
      return tex;
    };

    const makeFbo = (tex: WebGLTexture) => {
      const fbo = gl.createFramebuffer();
      if (!fbo) return null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return fbo;
    };

    const texA = makeSimTex();
    const texB = makeSimTex();
    const earthTex = gl.createTexture();
    if (!texA || !texB || !earthTex) return null;
    const fboA = makeFbo(texA);
    const fboB = makeFbo(texB);
    if (!fboA || !fboB) return null;

    gl.bindTexture(gl.TEXTURE_2D, earthTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    return new LakeRippleRenderer(gl, dropProg, stepProg, renderProg, buf, texA, texB, fboA, fboB, earthTex);
  }

  private bindQuad(prog: WebGLProgram) {
    const { gl, buf } = this;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  }

  /** Inject a real physical drop impulse into the 2D wave heightfield (evanw/webgl-water addDrop) */
  addDrop(nx: number, ny: number, radius: number, strength: number, aspect: number) {
    const { gl, dropProg, simW, simH } = this;
    const srcTex = this.ping === 0 ? this.texA : this.texB;
    const dstFbo = this.ping === 0 ? this.fboB : this.fboA;

    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
    gl.viewport(0, 0, simW, simH);
    this.bindQuad(dropProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(gl.getUniformLocation(dropProg, 'u_prev'), 0);
    gl.uniform2f(gl.getUniformLocation(dropProg, 'u_center'), nx, 1.0 - ny);
    gl.uniform1f(gl.getUniformLocation(dropProg, 'u_radius'), radius);
    gl.uniform1f(gl.getUniformLocation(dropProg, 'u_strength'), strength);
    gl.uniform1f(gl.getUniformLocation(dropProg, 'u_aspect'), aspect);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    this.ping = 1 - this.ping;
  }

  /** Step the 2D wave equation forward */
  step(damping = 0.986) {
    const { gl, stepProg, simW, simH } = this;
    const srcTex = this.ping === 0 ? this.texA : this.texB;
    const dstFbo = this.ping === 0 ? this.fboB : this.fboA;

    gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
    gl.viewport(0, 0, simW, simH);
    this.bindQuad(stepProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(gl.getUniformLocation(stepProg, 'u_prev'), 0);
    gl.uniform2f(gl.getUniformLocation(stepProg, 'u_delta'), 1.0 / simW, 1.0 / simH);
    gl.uniform1f(gl.getUniformLocation(stepProg, 'u_damping'), damping);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    this.ping = 1 - this.ping;
  }

  /** Upload the offscreen North Pole Earth canvas and render it refracted through the live lake waves */
  render(earthCanvas: HTMLCanvasElement, width: number, height: number, isDark: boolean) {
    const { gl, renderProg, earthTex, simW, simH } = this;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(width * dpr));
    const ph = Math.max(1, Math.round(height * dpr));
    if (gl.canvas.width !== pw || gl.canvas.height !== ph) {
      gl.canvas.width = pw;
      gl.canvas.height = ph;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    this.bindQuad(renderProg);
    const heightTex = this.ping === 0 ? this.texA : this.texB;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, heightTex);
    gl.uniform1i(gl.getUniformLocation(renderProg, 'u_height'), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, earthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, earthCanvas);
    gl.uniform1i(gl.getUniformLocation(renderProg, 'u_earth'), 1);

    gl.uniform2f(gl.getUniformLocation(renderProg, 'u_delta'), 1.0 / simW, 1.0 / simH);
    gl.uniform1f(gl.getUniformLocation(renderProg, 'u_isDark'), isDark ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  dispose() {
    const { gl } = this;
    gl.deleteTexture(this.texA);
    gl.deleteTexture(this.texB);
    gl.deleteTexture(this.earthTex);
    gl.deleteFramebuffer(this.fboA);
    gl.deleteFramebuffer(this.fboB);
    gl.deleteBuffer(this.buf);
    gl.deleteProgram(this.dropProg);
    gl.deleteProgram(this.stepProg);
    gl.deleteProgram(this.renderProg);
  }
}
