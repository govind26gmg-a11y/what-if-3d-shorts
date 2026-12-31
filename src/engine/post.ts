// v6 realism, batch 4 (K camera): post-processing for the stone test.
//   RenderPass (MSAA 4) -> lens blur pre + main (thin-lens depth of field, focus on him every frame: 64, 91)
//   -> one final pass: exposure that adapts a little between sun and shade (66), a slight vignette (66), and the
//      impact shake of the picture itself at f200 (92).
// Tone mapping: with a composer every scene pass renders into a render target, where three.js skips tone mapping.
// To keep the v5 look exactly (Neutral, exposure 1.12, applied per material, the 2D card left untouched), the
// tonemapping chunk is replaced by an unconditional copy of three's Neutral curve; materials that must stay
// un-tone-mapped (the character cards, sparks) define NO_TM.
// The lens blur passes are ported from the longitude project (lensblur.ts there).
import * as THREE from "three";
import { Effect, EffectAttribute, BlendFunction } from "postprocessing";
import { Uniform } from "three";

export const EXPOSURE = 1.12;
THREE.ShaderChunk.tonemapping_fragment = /* glsl */ `
#ifndef NO_TM
{ vec3 color = gl_FragColor.rgb * ${EXPOSURE.toFixed(3)};
  const float StartCompression = 0.8 - 0.04; const float Desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak >= StartCompression) {
    float d = 1. - StartCompression;
    float newPeak = 1. - d * d / (peak + d - StartCompression);
    color *= newPeak / peak;
    float g = 1. - 1. / (Desaturation * (peak - newPeak) + 1.);
    color = mix(color, vec3(newPeak), g);
  }
  gl_FragColor.rgb = color; }
#endif
`;
/** keep a material out of the tone curve (the 2D character is painted in final display colours) */
export const noTM = (m: THREE.Material) => { m.defines = { ...(m.defines ?? {}), NO_TM: "" }; m.needsUpdate = true; };

// ---------------- 56 PCSS-like sun shadows: sharp at the contact, softer the farther the caster ----------------
// Blocker search, then a PCF kernel whose radius grows with (receiver depth - blocker depth). The sun shadow camera
// is an ortho box 28 m wide and 159 m deep (world.ts), so depth differences are linear in metres.
// Penumbra ~ 0.018 m per metre of distance (the sun's disc is 0.0093; a little hazier for soft painterly shade).
const PCSS = /* glsl */ `
#define PCSS_BS 16
#define PCSS_PF 24
const float PCSS_DEPTH_M = 159.0, PCSS_WIDTH_M = 28.0, PCSS_K = 0.018;
vec2 pcssDisk(int i, int n, float rot){ float r = sqrt((float(i) + 0.5) / float(n)); float a = float(i) * 2.39996323 + rot; return vec2(cos(a), sin(a)) * r; }
float pcssShadow(sampler2D sm, vec3 c, vec2 size){
  float tex = 1.0 / size.x;
  float rot = fract(sin(dot(c.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
  float maxR = 0.06 / PCSS_WIDTH_M;                                // search up to 6 cm of penumbra radius
  float sum = 0.0; float nb = 0.0;
  for (int i = 0; i < PCSS_BS; i++) {
    float z = unpackRGBAToDepth(texture2D(sm, c.xy + pcssDisk(i, PCSS_BS, rot) * maxR));
    if (z < c.z) { sum += z; nb += 1.0; }
  }
  if (nb < 0.5) return 1.0;
  float dz = (c.z - sum / nb) * PCSS_DEPTH_M;                      // metres from the blocker to this point
  float r = clamp(dz * PCSS_K / PCSS_WIDTH_M, 1.2 * tex, maxR);    // penumbra radius in shadow-map uv
  float s = 0.0;
  for (int i = 0; i < PCSS_PF; i++) s += texture2DCompare(sm, c.xy + pcssDisk(i, PCSS_PF, rot + 1.3) * r, c.z);
  return s / float(PCSS_PF);
}
`;
{
  const ch = THREE.ShaderChunk as unknown as Record<string, string>;
  let s = ch.shadowmap_pars_fragment;
  s = s.replace("vec2 texture2DDistribution(", PCSS + "\n\tvec2 texture2DDistribution(");
  s = s.replace(/#if defined\( SHADOWMAP_TYPE_PCF \)\s*vec2 texelSize/, "#if defined( SHADOWMAP_TYPE_PCF )\n\t\t\tshadow = pcssShadow( shadowMap, shadowCoord.xyz, shadowMapSize );\n\t\t#elif 0\n\t\t\tvec2 texelSize");
  ch.shadowmap_pars_fragment = s;
}

// ---------------- lens blur (thin-lens DOF), from the longitude project ----------------
const frag = /* glsl */ `
uniform float focus;      // focus distance along the view axis (m)
uniform float cInf;       // blur-disc radius (px at 1080x1920) of things at infinity; 0 = off
uniform float nearScale;  // extra blur for things in front of the focus plane
uniform float maxCoC;     // px at 1080x1920
#define GOLDEN 2.39996323
float cocAt(float d, float s) {
  float c = cInf * s * (1.0 - focus / max(d, 1e-3));
  if (c < 0.0) c *= nearScale;
  return clamp(c, -maxCoC * s, maxCoC * s);
}
float distAt(vec2 uv) { return -getViewZ(readDepth(uv)); }
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  if (cInf < 0.25) { outputColor = inputColor; return; }
  float s = resolution.y / 1920.0;
  float d0 = -getViewZ(depth);
  float r0 = abs(cocAt(d0, s));
  float R = r0 * SPREAD;
  vec3 acc = inputColor.rgb; float wsum = 1.0;
  if (R > 0.5) {
    for (int i = 0; i < TAPS; i++) {
      float rr = sqrt((float(i) + 0.5) / float(TAPS)) * R;
      float a = float(i) * GOLDEN + ROT;
      vec2 suv = uv + vec2(cos(a), sin(a)) * rr * texelSize;
      float ds = distAt(suv);
      float rs = abs(cocAt(ds, s)) * SPREAD;
      if (ds > d0) rs = min(rs, R);
      float w = clamp(rs - rr + 0.5, 0.0, 1.0);
      acc += texture2D(inputBuffer, suv).rgb * w; wsum += w;
    }
  }
  vec3 col = acc / wsum;
#if NEAR_TAPS > 0
  float M = maxCoC * s;
  vec3 fg = vec3(0.0); float fw = 0.0, cov = 0.0;
  for (int i = 0; i < NEAR_TAPS; i++) {
    float rr = sqrt((float(i) + 0.5) / float(NEAR_TAPS)) * M;
    if (rr <= R) continue;
    float a = float(i) * GOLDEN + 1.0;
    vec2 suv = uv + vec2(cos(a), sin(a)) * rr * texelSize;
    float ds = distAt(suv);
    if (ds >= d0 * 0.97) continue;
    float rs = abs(cocAt(ds, s));
    float w = clamp(rs - rr + 0.5, 0.0, 1.0);
    fg += texture2D(inputBuffer, suv).rgb * w; fw += w;
    cov += w * (M * M) / max(rs * rs, 1.0);
  }
  if (fw > 0.0) col = mix(col, fg / fw, clamp(cov / float(NEAR_TAPS), 0.0, 1.0));
#endif
  outputColor = vec4(col, inputColor.a);
}`;
type Stage = { taps: number; spread: number; nearTaps: number; rot: number };
const PRE: Stage = { taps: 16, spread: 0.287, nearTaps: 0, rot: 0.61 };
const MAIN: Stage = { taps: 64, spread: 0.958, nearTaps: 32, rot: 0 };
export class LensBlurEffect extends Effect {
  constructor({ maxCoC = 24, nearScale = 1.2, stage = MAIN }: { maxCoC?: number; nearScale?: number; stage?: Stage } = {}) {
    super("LensBlurEffect", frag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
      defines: new Map<string, string>([["TAPS", String(stage.taps)], ["SPREAD", stage.spread.toFixed(4)], ["NEAR_TAPS", String(stage.nearTaps)], ["ROT", stage.rot.toFixed(4)]]),
      uniforms: new Map<string, Uniform>([["focus", new Uniform(10)], ["cInf", new Uniform(0)], ["nearScale", new Uniform(nearScale)], ["maxCoC", new Uniform(maxCoC)]]),
    });
  }
  set focus(v: number) { this.uniforms.get("focus")!.value = v; }
  set cInf(v: number) { this.uniforms.get("cInf")!.value = v; }
}
export class LensBlur {
  readonly pre: LensBlurEffect; readonly main: LensBlurEffect;
  constructor({ maxCoC = 24, nearScale = 1.2 } = {}) {
    this.pre = new LensBlurEffect({ maxCoC, nearScale, stage: PRE });
    this.main = new LensBlurEffect({ maxCoC, nearScale, stage: MAIN });
  }
  set focus(v: number) { this.pre.focus = v; this.main.focus = v; }
  set cInf(v: number) { this.pre.cInf = v; this.main.cInf = v; }
}

// ---------------- final look: exposure adaptation, vignette, picture shake ----------------
const finalFrag = /* glsl */ `
uniform float expo;      // 1 = no change; >1 brightens (the eye opening up in shade)
uniform float vig;       // vignette strength at the corners
uniform vec3 shake;      // picture offset (uv x, uv y) and roll (rad) at the impact
uniform float szoom;     // (r6) fixed eased overscan while it shakes (1 = none)
uniform vec2 heat;       // (87, r5) x = shimmer strength (uv), y = time (s): a faint wobble over the far fields only
void mainUv(inout vec2 uv) {
  if (heat.x > 0.0) {
    float z = -getViewZ(readDepth(uv));
    // only far ground (fields and hills 40 m+), never the sky (depth 1) or anything near him
    float k = smoothstep(60.0, 160.0, z) * (1.0 - smoothstep(1300.0, 1600.0, z)); // sky dome sits at 1800 m
    if (k > 0.0) {
      float w = sin(uv.y * 900.0 + heat.y * 7.0 + sin(uv.x * 23.0 + heat.y * 1.3) * 2.0) * 0.6
              + sin(uv.y * 1500.0 - heat.y * 11.0 + uv.x * 40.0) * 0.4;
      uv.x += heat.x * k * w;
      uv.y += heat.x * 0.35 * k * sin(uv.x * 600.0 + heat.y * 5.0);
    }
  }
  vec2 a = vec2(resolution.x / resolution.y, 1.0);
  vec2 p = (uv - 0.5) * a;
  float c = cos(shake.z), s = sin(shake.z);
  p = mat2(c, -s, s, c) * p;
  float zoom = szoom; // no edges show while it shakes
  uv = p / a / zoom + 0.5 + shake.xy;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb * expo;
  vec2 q = (uv - 0.5) * vec2(resolution.x / resolution.y, 1.0) * 1.9;
  float v = 1.0 - vig * smoothstep(0.35, 1.25, dot(q, q));
  outputColor = vec4(min(c * v, vec3(1.0)), inputColor.a);
}`;
export class FinalEffect extends Effect {
  constructor() {
    super("FinalEffect", finalFrag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([["expo", new Uniform(1)], ["vig", new Uniform(0.16)], ["shake", new Uniform(new THREE.Vector3())], ["heat", new Uniform(new THREE.Vector2())], ["szoom", new Uniform(1)]]),
    });
  }
  set expo(v: number) { this.uniforms.get("expo")!.value = v; }
  setHeat(amp: number, t: number) { (this.uniforms.get("heat")!.value as THREE.Vector2).set(amp, t); }
  setShake(x: number, y: number, r: number, over = 0) { (this.uniforms.get("shake")!.value as THREE.Vector3).set(x, y, r); this.uniforms.get("szoom")!.value = 1 + over; }
}
