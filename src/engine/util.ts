import * as THREE from "three";

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const smoother = (t: number) => { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const seg = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const vlerp = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);

/** deterministic hash -> [0,1) */
export const hash1 = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const hash2 = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123; return s - Math.floor(s); };
export const vnoise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
};
export const fbm = (x: number, y: number, oct = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; };
/** seeded PRNG */
export const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };

// ---------------- wind: ONE direction for everything + gust fronts that travel across the scene ----------------
// gust(t, x, z) is 0..1. Plants, trees, hair, cloth, dust, falling leaves, birds and the ambience all read it.
// The JS and GLSL versions use the same integer hash, so a gust reaches the grass, the oak and the character
// at the same moment in every part of the code.
export const WIND_DIR = new THREE.Vector2(0.946, 0.324); // heading +x (a little +z), same as the clouds
export const WIND_SPEED = 6.0;  // m/s: how fast gust fronts sweep along WIND_DIR
export const CLOUD_V = 4.5;     // m/s: cloud (and cloud-shadow) drift along WIND_DIR
const ihash = (x: number, y: number) => {
  let h = (Math.imul((x + 4096) | 0, 1597334673) ^ Math.imul((y + 4096) | 0, 1376312589)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const inoise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(ihash(xi, yi), ihash(xi + 1, yi), u), lerp(ihash(xi, yi + 1), ihash(xi + 1, yi + 1), u), v);
};
/** stable per-object random 0..1 from a world position (same as wHash(floor(p)) in GLSL) */
export const windHash = (x: number, z: number) => ihash(Math.floor(x), Math.floor(z));
/** gust strength 0..1 at time t (seconds) and ground position x,z */
export const gust = (t: number, x: number, z: number) => {
  const s = x * WIND_DIR.x + z * WIND_DIR.y - WIND_SPEED * t; // along-wind coordinate, moving with the fronts
  const a = -x * WIND_DIR.y + z * WIND_DIR.x;                  // across-wind
  const n = 0.62 * inoise(s * 0.12, a * 0.09) + 0.38 * inoise(s * 0.19 + 7.3, a * 0.11 + 3.1); // (r6) tighter fronts: 2-3 gust bands across a wide shot
  const k = clamp01((n - 0.3) / 0.42);
  return k * k * (3 - 2 * k);
};
/** whole-scene gust envelope at time t (for sound, or anything not tied to one spot): the gust at the stone */
export const gustHere = (t: number) => gust(t, 0.1, -0.8);
/** uniforms every wind-reading shader shares (world.ts SH spreads these in) */
export const WIND_U = { uWT: { value: 0 }, uWDir: { value: WIND_DIR.clone() } };
export const setWindFrame = (f: number) => { WIND_U.uWT.value = f / 30; };
export const WIND_GLSL = /* glsl */ `
#ifndef WIND_GLSL_DEF
#define WIND_GLSL_DEF
uniform float uWT;
uniform vec2 uWDir;
float wHash(vec2 p){ uvec2 q = uvec2(ivec2(p) + 4096);
  uint h = (q.x * 1597334673u) ^ (q.y * 1376312589u);
  h = (h ^ (h >> 15u)) * 0x2c1b3c6du; h = (h ^ (h >> 12u)) * 0x297a2d39u; h ^= h >> 15u;
  return float(h) * (1.0 / 4294967296.0); }
float wNoise(vec2 p){ vec2 i = floor(p), f = p - i; vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x), u.y); }
float windGust(vec2 xz){
  float s = dot(xz, uWDir) - ${WIND_SPEED.toFixed(2)} * uWT;
  float a = dot(xz, vec2(-uWDir.y, uWDir.x));
  float n = 0.62 * wNoise(vec2(s * 0.12, a * 0.09)) + 0.38 * wNoise(vec2(s * 0.19 + 7.3, a * 0.11 + 3.1));
  return smoothstep(0.0, 1.0, clamp((n - 0.3) / 0.42, 0.0, 1.0));
}
// branch sway of a tree whose origin is org and scale sc: the trunk stays still, outer limbs and the crown move,
// a steady lean downwind that grows in each gust plus a slow out-of-step rock (phase from the tree's position)
vec3 treeSway(vec3 wp, vec3 org, float sc){
  vec3 lp = (wp - org) / sc;
  float w = pow(clamp((lp.y - 1.4) / 3.2, 0.0, 1.0), 1.5) * (0.35 + 0.65 * clamp(length(lp.xz) / 2.6, 0.0, 1.0));
  float ph = wHash(floor(org.xz * 0.731)) * 6.2832;
  float g = windGust(wp.xz);
  float osc = 0.6 * sin(uWT * 1.55 + ph + dot(lp.xz, vec2(0.35, 0.22))) + 0.3 * sin(uWT * 2.6 + ph * 1.7);
  // (r6) smaller, real-oak amplitudes: a crown leans a few cm, more in a gust, plus a quicker small twitch of the
  // outer twigs (~0.8 Hz, a third of the lean) that varies across the crown
  float amt = w * sc * (0.022 + 0.06 * g) * (1.0 + 0.45 * osc);
  float tw = w * w * sc * (0.007 + 0.02 * g) * sin(uWT * 5.0 + ph * 3.1 + dot(lp, vec3(1.7, 1.1, 1.3)));
  vec2 d = uWDir * (amt + tw) + vec2(-uWDir.y, uWDir.x) * (w * sc * (0.008 + 0.018 * g) * sin(uWT * 1.2 + ph * 2.3) + 0.6 * tw);
  return vec3(d.x, -0.2 * amt, d.y);
}
#endif
`;
/** JS twin of treeSway (used to move the canopy spheres that shade the 2D character) */
export const treeSway = (t: number, wx: number, wy: number, wz: number, ox: number, oy: number, oz: number, sc: number) => {
  const lx = (wx - ox) / sc, ly = (wy - oy) / sc, lz = (wz - oz) / sc;
  const w = Math.pow(clamp01((ly - 1.4) / 3.2), 1.5) * (0.35 + 0.65 * clamp01(Math.hypot(lx, lz) / 2.6));
  const ph = windHash(ox * 0.731, oz * 0.731) * 6.2832;
  const g = gust(t, wx, wz);
  const osc = 0.6 * Math.sin(t * 1.55 + ph + lx * 0.35 + lz * 0.22) + 0.3 * Math.sin(t * 2.6 + ph * 1.7);
  const amt = w * sc * (0.022 + 0.06 * g) * (1 + 0.45 * osc);
  const tw = w * w * sc * (0.007 + 0.02 * g) * Math.sin(t * 5.0 + ph * 3.1 + lx * 1.7 + ly * 1.1 + lz * 1.3);
  const p = w * sc * (0.008 + 0.018 * g) * Math.sin(t * 1.2 + ph * 2.3) + 0.6 * tw;
  return new THREE.Vector3(WIND_DIR.x * (amt + tw) - WIND_DIR.y * p, -0.2 * amt, WIND_DIR.y * (amt + tw) + WIND_DIR.x * p);
};

// ---------------- clouds: one definition shared by the ground shader and the character shading ----------------
// The ellipses live in "ground-shadow space": a point p is in a cloud's shadow when its sun-projected ground spot
// q = p.xz - L.xz * p.y / L.y is inside the ellipse. The shadows drift with the wind at CLOUD_V (the same speed
// as the cloud sprites) and the clouds slowly change shape.
export const CLOUD_H = 160;
export const CLOUD_N = 10;
const CL0: [number, number, number, number][] = [
  // the small cloud whose shadow sweeps over the farmer in S3 (edge reaches him ~f126, gone by ~f170)
  [-20.9, -7.8, 3.6, 9.0],
  [-60, -40, 26, 18], [30, -95, 34, 22], [-90, -170, 52, 34], [60, 40, 24, 16],
  [110, -60, 38, 26], [-40, -300, 70, 45], [80, -250, 55, 40], [-150, -60, 40, 28], [10, -420, 80, 50],
];
export const cloudsAt = (f: number): [number, number, number, number][] => {
  const t = f / 30;
  return CL0.map(([x, z, rx, rz], i) => [
    x + CLOUD_V * WIND_DIR.x * t, z + CLOUD_V * WIND_DIR.y * t,
    rx * (1 + 0.07 * Math.sin(t * 0.45 + i * 1.7)), rz * (1 + 0.07 * Math.sin(t * 0.38 + i * 2.3 + 1)),
  ]);
};
export const cloudShadow = (f: number, p: THREE.Vector3, L: THREE.Vector3) => {
  const k = p.y / Math.max(L.y, 0.05);
  const qx = p.x - L.x * k, qz = p.z - L.z * k;
  let s = 0;
  for (const [x, z, rx, rz] of cloudsAt(f)) {
    const dx = (qx - x) / rx, dz = (qz - z) / rz, r = dx * dx + dz * dz;
    const v = 1 - (r <= 0.74 ? 0 : r >= 1 ? 1 : ((r - 0.74) / 0.26) ** 2 * (3 - 2 * (r - 0.74) / 0.26)); // (r6) a narrower soft edge: the shadow's front reads as it sweeps
    s = Math.max(s, v);
  }
  return s;
};
export const CLOUD_GLSL = /* glsl */ `
uniform vec4 uCl[${CLOUD_N}];
uniform vec3 uSunL;
uniform float uClAmt;
float cloudSh(vec3 p){
  vec2 q = p.xz - uSunL.xz * p.y / max(uSunL.y, 0.05);
  float s = 0.0;
  for (int i = 0; i < ${CLOUD_N}; i++) {
    vec2 d = (q - uCl[i].xy) / uCl[i].zw;
    float r = dot(d, d);
    s = max(s, 1.0 - smoothstep(0.74, 1.0, r));
  }
  return s * uClAmt;
}
`;

/** sunlight getting through leaf masses, 0 (blocked) .. 1 (full sun), for a point p and sun direction L.
 *  Spheres [cx,cy,cz,r] are solid. Spheres with a 5th value t (seconds) are leaf masses: the ray's path length
 *  through them sets how thick the leaves are along it, and a gap pattern decides where sun spots get through
 *  (thin canopy near the rim has many gaps, deep canopy few). The pattern lives in the plane across the sun's rays at
 *  the crown, so it moves with the swaying spheres, and it shimmers as the leaves flutter, faster in gusts:
 *  dappled, moving shade with soft-edged spots. */
const gMemo: { t: number; sph: number[][] | null; g: number } = { t: NaN, sph: null, g: 0 };
export const canopyLight = (px: number, py: number, pz: number, L: THREE.Vector3, sph: number[][]) => {
  let tau = 0, wy = 0, wsum = 0, t = 0;
  for (const s of sph) {
    const ox = px - s[0], oy = py - s[1], oz = pz - s[2];
    const b = ox * L.x + oy * L.y + oz * L.z;
    const c = ox * ox + oy * oy + oz * oz - s[3] * s[3];
    if (!(c < 0 || (b < 0 && b * b - c > 0))) continue;
    if (s.length < 5) return 0;
    const half = Math.sqrt(Math.max(0, b * b - c)) / s[3]; // half chord / r: 1 through the middle, 0 at the rim
    tau += half; t = s[4]; wy += s[1] * half; wsum += half;
  }
  if (tau <= 0) return 1;
  // the point where the ray crosses the middle height of the leaves it passes through, in a frame across the rays
  const k = (wy / wsum - py) / Math.max(L.y, 0.05);
  const qx = px + L.x * k, qy = py + L.y * k, qz = pz + L.z * k;
  const ex = L.z, ez = -L.x, el = Math.hypot(ex, ez) || 1;                 // horizontal axis across the sun
  const u = (qx * ex + qz * ez) / el;
  const v = qy * (L.x * L.x + L.z * L.z) / el - (qx * L.x + qz * L.z) * L.y / el; // second axis across the sun
  // the gust over this crown (gusts are ~10 m wide, so one value per crown and frame; memoised, it is per pixel)
  if (t !== gMemo.t || sph !== gMemo.sph) { gMemo.t = t; gMemo.sph = sph; gMemo.g = gust(t, sph[0][0], sph[0][2]); }
  const j = 0.12 + 0.3 * gMemo.g; // leaf flutter shifts the gaps a little, more in a gust
  const n = 0.65 * vnoise(u * 11.0 + j * Math.sin(t * 6.1 + v * 2.0), v * 11.0 + j * Math.sin(t * 5.3 + u * 1.7))
    + 0.35 * vnoise(u * 4.2 + 11.3, v * 4.2 + 0.25 * Math.sin(t * 1.3));
  const open = 0.6 * Math.exp(-0.12 * tau);            // share of sun that gets through: ~55% at the rim, ~25% deep inside
  const thr = 0.5 + 0.48 * (0.5 - open);               // (n's quantile, so 'open' is the area fraction of sun spots)
  return clamp01((n - thr) / 0.035 + 0.5);             // soft edge
};
/** ray (origin p, dir L) vs spheres -> true if the sun is blocked (see canopyLight) */
export const raySpheres = (px: number, py: number, pz: number, L: THREE.Vector3, sph: number[][]) => canopyLight(px, py, pz, L, sph) < 0.5;
