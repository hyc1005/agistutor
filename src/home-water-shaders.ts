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
// 1. HERO CRYSTAL-CLEAR LIQUID MENISCUS CUSP SHADER (03 RELEASE AESTHETIC)
// ---------------------------------------------------------------------------
const HERO_SDF_FS = `
precision highp float;
varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_ceilingY;      // base liquid horizon in pixels from top
uniform vec2 u_dropPos;        // suspended teardrop belly center in pixels
uniform float u_dropR;         // teardrop belly radius in pixels
uniform float u_cuspX;         // decoupled meniscus cusp X (lags behind droplet)
uniform float u_cuspDepth;     // downward capillary meniscus cusp depth (px)
uniform float u_cuspWidth;     // shoulder half-width of the meniscus (px)
uniform float u_agitation;     // 0..1 surface ripple energy driven by droplet motion
uniform float u_volume;        // 1 = hero active, 0 = recoiled calm ceiling
uniform float u_isDark;
uniform float u_time;

// Signed distance to the crystal-clear upper liquid membrane with a capillary meniscus cusp
float mapLiquid(vec2 p) {
  float wave =
    sin(p.x * 0.0038 + u_time * 0.62) * 2.0 +
    sin(p.x * 0.0085 - u_time * 0.38) * 0.9;

  // Dynamic damped capillary ripple radiating outward from the cusp when agitated
  float distCusp = abs(p.x - u_cuspX);
  float ripple =
    sin(distCusp * 0.036 - u_time * 5.4) *
    exp(-distCusp / 260.0) *
    u_agitation * 5.2;

  float shoulderW = max(24.0, u_cuspWidth);
  float tipW = max(9.0, shoulderW * 0.19);

  // Broad shoulder lags at u_cuspX; fine pinched tip subtly leans toward u_dropPos.x
  float dxShoulder = p.x - u_cuspX;
  float tipX = mix(u_cuspX, u_dropPos.x, 0.24);
  float dxTip = p.x - tipX;

  float sag = u_cuspDepth * 0.38 * exp(-(dxShoulder * dxShoulder) / (2.0 * shoulderW * shoulderW));
  float tip = u_cuspDepth * 0.62 * exp(-(dxTip * dxTip) / (2.0 * tipW * tipW));

  float surfaceY = u_ceilingY + wave + ripple + (sag + tip) * u_volume;
  return p.y - surfaceY;
}

void main() {
  // Pixel coordinates with origin at top-left
  vec2 p = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);

  // Lower luminous studio field (clean subtle warm-paper / obsidian gradient)
  vec3 lowerTop = u_isDark > 0.5 ? vec3(0.072, 0.105, 0.142) : vec3(0.988, 0.991, 0.994);
  vec3 lowerBot = u_isDark > 0.5 ? vec3(0.047, 0.067, 0.086) : vec3(0.968, 0.974, 0.979);
  vec3 bg = mix(lowerTop, lowerBot, clamp((p.y - u_ceilingY) / max(1.0, u_res.y - u_ceilingY), 0.0, 1.0));

  // Soft suspended gravity shadow + transmitted optical caustic beneath the floating teardrop Earth
  if (u_volume > 0.06) {
    vec2 shCenter = vec2(u_dropPos.x, min(u_res.y - 18.0, u_dropPos.y + u_dropR * 1.62));
    vec2 sq = (p - shCenter) / vec2(u_dropR * 0.96, u_dropR * 0.22);
    float sh = exp(-dot(sq, sq) * 1.85) * u_volume * (u_isDark > 0.5 ? 0.38 : 0.075);
    bg = mix(bg, vec3(0.02, 0.06, 0.10), sh);

    // Subtle focused caustic glow at the center of the shadow (light focused through water lens)
    vec2 cq = (p - shCenter) / vec2(u_dropR * 0.42, u_dropR * 0.11);
    float caustic = exp(-dot(cq, cq) * 2.4) * u_volume;
    vec3 causticCol = u_isDark > 0.5 ? vec3(0.16, 0.78, 0.72) : vec3(0.76, 0.93, 0.98);
    bg = mix(bg, causticCol, caustic * (u_isDark > 0.5 ? 0.18 : 0.42));
  }

  float d = mapLiquid(p);

  // Analytical 2D gradient for true 3D curved meniscus lighting
  float eps = 1.4;
  vec2 grad = normalize(vec2(
    mapLiquid(p + vec2(eps, 0.0)) - mapLiquid(p - vec2(eps, 0.0)),
    mapLiquid(p + vec2(0.0, eps)) - mapLiquid(p - vec2(0.0, eps))
  ) + vec2(1e-5));

  float aa = 1.2;
  float mask = 1.0 - smoothstep(-aa, aa, d);

  if (mask > 0.001) {
    // Crystal-clear ice-blue / deep-teal translucent membrane gradient
    float gy = clamp(p.y / max(1.0, u_ceilingY + u_cuspDepth), 0.0, 1.0);
    vec3 liqTop = u_isDark > 0.5 ? vec3(0.028, 0.048, 0.068) : vec3(0.892, 0.942, 0.976);
    vec3 liqMid = u_isDark > 0.5 ? vec3(0.040, 0.070, 0.098) : vec3(0.922, 0.962, 0.988);
    vec3 liqBot = u_isDark > 0.5 ? vec3(0.060, 0.112, 0.148) : vec3(0.955, 0.982, 0.996);
    vec3 liq = mix(mix(liqTop, liqMid, smoothstep(0.0, 0.68, gy)), liqBot, smoothstep(0.58, 1.0, gy));

    // Proximity to the central cusp boosts optical curvature and sheen
    float cuspFocus = exp(-pow((p.x - u_cuspX) / max(40.0, u_cuspWidth * 1.15), 2.0));
    float edgeBand = clamp(-d / mix(26.0, 44.0, cuspFocus), 0.0, 1.0);
    float slope = (1.0 - edgeBand) * (1.0 - edgeBand);

    vec3 N = normalize(vec3(grad.x * slope * 1.25, grad.y * slope * 1.25, sqrt(max(0.08, 1.0 - slope * slope * 0.82))));
    vec3 L1 = normalize(vec3(-0.48, -0.72, 0.50));
    vec3 L2 = normalize(vec3(0.32, 0.80, 0.50));
    vec3 V = vec3(0.0, 0.0, 1.0);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);
    float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 28.0);
    float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 14.0);

    // Translucent bright water belly right behind the meniscus rim
    vec3 rimTint = u_isDark > 0.5 ? vec3(0.18, 0.83, 0.75) : vec3(0.18, 0.56, 0.74);
    vec3 hiCol = u_isDark > 0.5 ? vec3(0.52, 0.96, 0.90) : vec3(1.0, 1.0, 1.0);

    // Soft bright inner meniscus band (gives the glassy liquid edge seen in 03 RELEASE)
    float innerRidge = exp(-pow((d + 4.8) / 3.2, 2.0));
    float outerDepth = exp(-pow((d + 1.2) / 1.5, 2.0));

    liq = mix(liq, rimTint, fresnel * mix(0.10, 0.24, cuspFocus) * (u_isDark > 0.5 ? 1.1 : 0.85));
    liq += hiCol * innerRidge * mix(0.28, 0.68, cuspFocus) * (u_isDark > 0.5 ? 0.34 : 0.85);
    liq += hiCol * spec1 * mix(0.18, 0.55, cuspFocus) * (u_isDark > 0.5 ? 0.32 : 0.78);
    liq += hiCol * spec2 * mix(0.10, 0.28, cuspFocus) * (u_isDark > 0.5 ? 0.16 : 0.40);

    // Crisp refractive dark-cyan outer edge along d = 0
    vec3 rimEdgeCol = u_isDark > 0.5 ? vec3(0.22, 0.86, 0.78) : vec3(0.30, 0.60, 0.75);
    liq = mix(liq, rimEdgeCol, outerDepth * mix(0.24, 0.52, cuspFocus) * (u_isDark > 0.5 ? 0.95 : 0.72));

    // Tiny luminous core right inside the pinched cusp tip
    float tipX = mix(u_cuspX, u_dropPos.x, 0.24);
    float tipGlow = exp(-pow((p.x - tipX) / 12.0, 2.0)) * exp(-pow((d + 9.0) / 8.0, 2.0)) * u_volume;
    liq += hiCol * tipGlow * (u_isDark > 0.5 ? 0.24 : 0.58);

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
  cuspX: number;
  cuspDepth: number;
  cuspWidth: number;
  agitation: number;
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
      cuspX: gl.getUniformLocation(prog, 'u_cuspX'),
      cuspDepth: gl.getUniformLocation(prog, 'u_cuspDepth'),
      cuspWidth: gl.getUniformLocation(prog, 'u_cuspWidth'),
      agitation: gl.getUniformLocation(prog, 'u_agitation'),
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
    gl.uniform1f(u.cuspX, p.cuspX);
    gl.uniform1f(u.cuspDepth, p.cuspDepth);
    gl.uniform1f(u.cuspWidth, p.cuspWidth);
    gl.uniform1f(u.agitation, p.agitation);
    gl.uniform1f(u.volume, p.volume);
    gl.uniform1f(u.isDark, p.isDark ? 1.0 : 0.0);
    gl.uniform1f(u.time, p.time);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  dispose() {
    this.gl.deleteBuffer(this.buf);
    this.gl.deleteProgram(this.prog);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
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
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
