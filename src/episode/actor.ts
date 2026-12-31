// A full 3D character: real skeleton driven by motion-capture clips (baked bone rotations), then the live layers on top:
// hands reaching real objects (two-bone IK), head and neck following a target, fingers, breathing, blinks, mouth.
// Every frame is a pure function of the frame number.
import * as THREE from "three";
import { clamp, clamp01, lerp, smooth, hash1 } from "../engine/util";

type Clip = { off: number; T: number; hips: number[][]; plant: number[][] };
export type MotionData = { bones: string[]; fingers: Record<string, number[][]>; ankle: number; hipz: number; clips: Record<string, Clip>; data: Float32Array };
export type Place = { x?: number; y?: number; z?: number; yaw?: number; /** pin the hips to this world point */ hip?: [number, number, number]; /** keep the clip's own travel but start its hips over x,z at this clip frame */ at?: number };
const Q = () => new THREE.Quaternion(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

export type FaceSpec = { c: number[]; eyes: number[][]; mouth: number[]; lid: string; front: number };
export class Actor {
  root = new THREE.Group(); b: Record<string, THREE.Bone> = {}; restL: Record<string, THREE.Quaternion> = {}; restW: Record<string, THREE.Quaternion> = {}; restP: Record<string, THREE.Vector3> = {};
  meshes: THREE.SkinnedMesh[] = []; morphs: { m: THREE.SkinnedMesh; d: Record<string, number> }[] = []; U = { uBlink: { value: 0 }, uJaw: { value: 0 }, uSmile: { value: 0 }, uBrow: { value: 0 } };
  seed: number; base = [1, 1, 1];
  constructor(public name: string, model: THREE.Object3D, public mo: MotionData, seed = 1, public face?: FaceSpec) {
    this.seed = seed; this.root.add(model); model.updateMatrixWorld(true);
    model.traverse((o) => {
      if ((o as THREE.Bone).isBone) { const bn = o as THREE.Bone, n = bn.name; this.b[n] = bn; this.restL[n] = bn.quaternion.clone(); this.restW[n] = bn.getWorldQuaternion(Q()); this.restP[n] = bn.getWorldPosition(V()); }
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
        const m = o as THREE.SkinnedMesh; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.meshes.push(m);
        if (m.morphTargetDictionary && m.morphTargetInfluences) this.morphs.push({ m, d: m.morphTargetDictionary });
        const mt = m.material as THREE.MeshStandardMaterial; if (face) faceShader(mt, face, this.U, name === "trump" ? this.restP : undefined);
      }
    });
  }
  // ---- clip playback
  private read(c: Clip, f: number, i: number, out: THREE.Quaternion) { const S = 3 + 4 * this.mo.bones.length, o = c.off + f * S + 3 + 4 * i, D = this.mo.data; return out.set(D[o], D[o + 1], D[o + 2], D[o + 3]); }
  private pel(c: Clip, f: number) { const S = 3 + 4 * this.mo.bones.length, o = c.off + f * S, D = this.mo.data; return V(D[o], D[o + 1], D[o + 2]); }
  hips(clip: string, t: number) { const c = this.mo.clips[clip]; const tt = clamp(t, 0, c.T - 1), a = Math.floor(tt), b = Math.min(c.T - 1, a + 1), u = tt - a; return V(...(c.hips[a].map((v, k) => lerp(v, c.hips[b][k], u)) as [number, number, number])); }
  /** play a clip at clip-frame t. Optional second clip blended in with weight w */
  play(clip: string, t: number, p: Place = {}, mixIn?: { clip: string; t: number; w: number }) {
    this.root.visible = true;
    const c = this.mo.clips[clip]; if (!c) throw new Error(this.name + " has no clip " + clip);
    const tt = clamp(t, 0, c.T - 1), a = Math.floor(tt), b = Math.min(c.T - 1, a + 1), u = tt - a, q1 = Q(), q2 = Q();
    const m = mixIn && mixIn.w > 0 ? this.mo.clips[mixIn.clip] : null; const mt = m ? clamp(mixIn!.t, 0, m.T - 1) : 0, ma = Math.floor(mt), mb = m ? Math.min(m.T - 1, ma + 1) : 0;
    for (const n in this.restL) this.b[n].quaternion.copy(this.restL[n]);
    this.mo.bones.forEach((n, i) => {
      const bn = this.b[n]; if (!bn) return;
      this.read(c, a, i, q1); this.read(c, b, i, q2); q1.slerp(q2, u);
      if (m) { const r1 = this.read(m, ma, i, Q()), r2 = this.read(m, mb, i, Q()); r1.slerp(r2, mt - ma); q1.slerp(r1, mixIn!.w); }
      bn.quaternion.copy(q1);
    });
    const pp = this.pel(c, a).lerp(this.pel(c, b), u); if (m) pp.lerp(this.pel(m, ma).lerp(this.pel(m, mb), mt - ma), mixIn!.w);
    this.b.pelvis.position.copy(pp);
    const yaw = p.yaw ?? 0; this.root.rotation.set(0, yaw, 0); this.root.scale.set(this.base[0], this.base[1], this.base[2]);
    let h = this.hips(clip, p.at ?? 0); 
    if (p.hip) { h = this.hips(clip, tt); if (m) h.lerp(this.hips(mixIn!.clip, mt), mixIn!.w); const r = h.clone().applyAxisAngle(UP, yaw); this.root.position.set(p.hip[0] - r.x, p.hip[1] - r.y, p.hip[2] - r.z); }
    else { const r = V(h.x, 0, h.z).applyAxisAngle(UP, yaw); this.root.position.set((p.x ?? 0) - r.x, p.y ?? 0, (p.z ?? 0) - r.z); }
    this.grip("l", 0.3); this.grip("r", 0.3);
    this.root.updateMatrixWorld(true); return this;
  }
  /** a simpler skeleton may miss a spine or neck bone: use the nearest one it has */
  has(n: string) { if (this.b[n]) return n; const alt: Record<string, string[]> = { spine_05: ["spine_04", "spine_03", "spine_02"], spine_04: ["spine_03"], neck_02: ["neck_01"], ring_01_l: ["pinky_01_l"], ring_01_r: ["pinky_01_r"] }; return (alt[n] ?? []).find((k) => this.b[k]) ?? "pelvis"; }
  pos(n: string) { n = this.has(n); return this.b[n].getWorldPosition(V()); }
  wq(n: string) { n = this.has(n); return this.b[n].getWorldQuaternion(Q()); }
  /** how far a bone has turned from its rest pose, in world space */
  delta(n: string) { return this.wq(n).multiply(this.restW[this.has(n)].clone().invert()); }
  private setW(n: string, q: THREE.Quaternion) { const bn = this.b[n], pq = bn.parent!.getWorldQuaternion(Q()); bn.quaternion.copy(pq.invert().multiply(q)); bn.updateMatrixWorld(true); }
  /** rotate a bone about a world axis */
  turn(n: string, ax: THREE.Vector3, ang: number) { if (this.b[n] && Math.abs(ang) > 1e-5) this.setW(n, Q().setFromAxisAngle(ax.clone().normalize(), ang).multiply(this.wq(n))); return this; }
  /** rotate about an axis given in the character's own body frame (x = his left, y up, z forward) */
  turnB(n: string, ax: THREE.Vector3, ang: number) { return this.turn(n, ax.clone().applyQuaternion(this.delta("pelvis")), ang); }
  // ---- head follows a target, neck first shares the turn; limited like a real neck
  look(target: THREE.Vector3, w = 1, max = 62) {
    const fwd = V(0, 0, 1).applyQuaternion(this.delta("head")), eye = this.pos("head").add(V(0, 0.09, 0)), to = target.clone().sub(eye).normalize();
    const chest = V(0, 0, 1).applyQuaternion(this.delta("spine_05"));
    const lim = max * Math.PI / 180, a0 = chest.angleTo(to); if (a0 > lim) to.copy(chest.clone().applyQuaternion(Q().setFromAxisAngle(chest.clone().cross(to).normalize(), lim)));
    const ax = fwd.clone().cross(to), ang = fwd.angleTo(to) * w; if (ax.lengthSq() < 1e-8) return this; ax.normalize();
    this.turn("neck_01", ax, ang * 0.25); this.turn("neck_02", ax, ang * 0.25); this.turn("head", ax, ang * 0.5);
    // keep the head level: take out most of the sideways tilt this added
    return this;
  }
  // ---- two-bone IK
  private ik2(a: string, b: string, c: string, target: THREE.Vector3, w: number, pole?: THREE.Vector3) {
    if (w <= 0) return; const qc = this.wq(c), h = this.pos(a), k = this.pos(b), e = this.pos(c), t = e.clone().lerp(target, clamp01(w));
    const L1 = k.distanceTo(h), L2 = e.distanceTo(k), dv = t.clone().sub(h), d = clamp(dv.length(), Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.998), n = dv.normalize();
    let p = k.clone().sub(h); p.addScaledVector(n, -p.dot(n));
    if (pole) { const q = pole.clone().addScaledVector(n, -pole.dot(n)).normalize(); p = p.lengthSq() < 1e-6 ? q : p.normalize().lerp(q, clamp01(w)); }
    if (p.lengthSq() < 1e-6) p.set(0, -1, 0); p.normalize();
    const ad = (L1 * L1 - L2 * L2 + d * d) / (2 * d), r = Math.sqrt(Math.max(0, L1 * L1 - ad * ad)), K = h.clone().addScaledVector(n, ad).addScaledVector(p, r), Tt = h.clone().addScaledVector(n, d);
    this.setW(a, Q().setFromUnitVectors(k.clone().sub(h).normalize(), K.clone().sub(h).normalize()).multiply(this.wq(a)));
    const e2 = this.pos(c), k2 = this.pos(b); this.setW(b, Q().setFromUnitVectors(e2.sub(k2).normalize(), Tt.sub(k2).normalize()).multiply(this.wq(b)));
    this.setW(c, qc);
  }
  /** palm centre in world space */
  palm(s: "l" | "r") { const h = this.pos("hand_" + s), m = this.pos("middle_01_" + s); return h.lerp(m, 0.72); }
  /** rest directions of a hand: along the fingers, and out of the palm */
  private handRest(s: "l" | "r") {
    const P = this.restP, f = P["middle_01_" + s].clone().sub(P["hand_" + s]).normalize(), side = P["index_01_" + s].clone().sub(P["ring_01_" + s]).normalize();
    const nrm = f.clone().cross(side).normalize(); if (s === "r") nrm.negate(); return { f, n: nrm }; // n points out of the palm
  }
  /** put the palm on a world point; optionally aim the fingers (dir) and the palm (nrm) */
  hand(s: "l" | "r", target: THREE.Vector3, w = 1, o: { dir?: THREE.Vector3; nrm?: THREE.Vector3; pole?: THREE.Vector3 } = {}) {
    if (w <= 0) return this;
    if (o.dir && o.nrm) {
      const R = this.handRest(s), bas = (f: THREE.Vector3, n: THREE.Vector3) => { const x = f.clone().normalize(), z = n.clone().addScaledVector(x, -n.dot(x)).normalize(); return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z); };
      const q = Q().setFromRotationMatrix(bas(o.dir, o.nrm).multiply(bas(R.f, R.n).transpose())).multiply(this.restW["hand_" + s]);
      this.setW("hand_" + s, this.wq("hand_" + s).slerp(q, clamp01(w)));
    }
    const off = this.palm(s).sub(this.pos("hand_" + s)), g = this.root;
    const pole = o.pole ?? V(s === "l" ? 0.55 : -0.55, -1, -0.45).applyQuaternion(g.quaternion);
    this.ik2("upperarm_" + s, "lowerarm_" + s, "hand_" + s, target.clone().sub(off), w, pole); return this;
  }
  foot(s: "l" | "r", ankle: THREE.Vector3, w = 1, pole?: THREE.Vector3) { this.ik2("thigh_" + s, "calf_" + s, "foot_" + s, ankle, w, pole ?? V(0, 0.4, 1).applyQuaternion(this.root.quaternion)); return this; }
  /** finger curl 0 = flat, 0.3 = relaxed, 1 = fist. point = index stays straight */
  grip(s: "l" | "r", g: number, point = 0) {
    for (const n in this.mo.fingers) { if (!n.endsWith("_" + s) || !this.b[n]) continue; const [a, b] = this.mo.fingers[n]; let k = g; if (n.startsWith("index")) k = lerp(g, 0.03, point);
      this.b[n].quaternion.set(a[0], a[1], a[2], a[3]).slerp(Q().set(b[0], b[1], b[2], b[3]), clamp(k, 0, 1.1)); }
    return this;
  }
  /** small life on top: breathing in the chest and shoulders, a slow weight shift, blinks. f = video frame */
  live(f: number, o: { breath?: number; blink?: number; jaw?: number; smile?: number; brow?: number; sway?: number } = {}) {
    const t = f / 30 + this.seed * 1.73, br = Math.sin(t * 2 * Math.PI * 0.3) * (o.breath ?? 1);
    this.turnB("spine_04", V(1, 0, 0), -0.011 * br); this.turnB("spine_05", V(1, 0, 0), -0.013 * br);
    this.turnB("clavicle_l", V(0, 0, 1), 0.012 * br); this.turnB("clavicle_r", V(0, 0, 1), -0.012 * br);
    const sw = (o.sway ?? 1) * 0.012; this.turnB("spine_02", V(0, 0, 1), sw * Math.sin(t * 1.1)); this.turnB("neck_01", V(0, 1, 0), 0.02 * (o.sway ?? 1) * Math.sin(t * 0.83 + 1));
    let bl = o.blink ?? 0; { const per = 78 + 30 * hash1(this.seed), g = f + this.seed * 37, k = Math.floor(g / per), at = 12 + hash1(this.seed * 3.1 + k) * (per - 26), x = (g % per) - at; if (x > 0 && x < 7) bl = Math.max(bl, x < 2.5 ? x / 2.5 : 1 - (x - 2.5) / 4.5); }
    this.expr(bl, o.jaw ?? 0, o.smile ?? 0, o.brow ?? 0); return this;
  }
  expr(blink: number, jaw: number, smile: number, brow: number) {
    this.U.uBlink.value = blink; this.U.uJaw.value = jaw; this.U.uSmile.value = smile; this.U.uBrow.value = brow;
    for (const { m, d } of this.morphs) { const I = m.morphTargetInfluences!; I.fill(0);
      const S = (k: string, v: number) => { if (k in d) I[d[k]] = v; };
      S("blink", blink); for (const s of ["L", "R", "Left", "Right"]) { S("eyeBlink" + s, blink); S("mouthCornerPull" + s, smile); S("mouthSmile" + s, smile); S("browRaiseOuter" + s, Math.max(0, brow)); S("browRaiseIn" + s, Math.max(0, brow)); S("browOuterUp" + s, Math.max(0, brow)); S("browDown" + s, Math.max(0, -brow)); S("eyeWiden" + s, Math.max(0, brow - 0.35) * (1 - blink)); S("eyeWide" + s, Math.max(0, brow - 0.35) * (1 - blink)); }
      S("browInnerUp", Math.max(0, brow)); S("jawOpen", jaw); }
  }
  hide() { this.root.visible = false; }
  /** the chin, cheeks and hair must move with the skull: these models had part of the face tied to the neck, so it smeared when the head turned */
  rigidHead(mouthY: number) {
    for (const m of this.meshes) { const hi = m.skeleton.bones.findIndex((x) => x.name === "head"), P = m.geometry.attributes.position as THREE.BufferAttribute, I = m.geometry.attributes.skinIndex as THREE.BufferAttribute, W = m.geometry.attributes.skinWeight as THREE.BufferAttribute; if (hi < 0) continue;
      const sm = (a: number, b: number, x: number) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); }; const nw = new Float32Array(P.count * 4), ni = new Uint16Array(P.count * 4);
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i), x = Math.abs(P.getX(i)); let w = Math.max(sm(mouthY - 0.062, mouthY - 0.034, y) * sm(-0.01, 0.035, z), sm(mouthY - 0.005, mouthY + 0.03, y)); if (x > 0.16) w = 0;
        const ids = [I.getX(i), I.getY(i), I.getZ(i), I.getW(i)], ws = [W.getX(i), W.getY(i), W.getZ(i), W.getW(i)]; if (w > 0) { for (let k = 0; k < 4; k++) ws[k] *= 1 - w; let k = ids.findIndex((v, q) => v === hi && ws[q] > 0); if (k < 0) { k = ws.indexOf(Math.min(...ws)); ws[k] = 0; ids[k] = hi; } ws[k] += w; const s = ws[0] + ws[1] + ws[2] + ws[3]; for (let q = 0; q < 4; q++) ws[q] /= s; }
        nw.set(ws, i * 4); ni.set(ids, i * 4); }
      m.geometry.setAttribute("skinIndex", new THREE.BufferAttribute(ni, 4)); m.geometry.setAttribute("skinWeight", new THREE.BufferAttribute(nw, 4)); } }
}

/** eyelids, brows and a talking mouth for models that came without face controls: the jaw is moved on the real mesh, lids and
 *  the open mouth are drawn in the model's own rest space, so they stay glued to the skin at any angle */
function faceShader(m: THREE.MeshStandardMaterial, F: FaceSpec, U: Actor["U"], cuff?: Record<string, THREE.Vector3>) {
  const P = (px: number, py: number) => [F.c[0] + (px - 400) * 0.0004, F.c[1] + (400 - py) * 0.0004];
  const e = F.eyes.map(([x, y, rx, ry]) => { const p = P(x, y); return `vec4(${p[0].toFixed(5)},${p[1].toFixed(5)},${(rx * 0.0004).toFixed(5)},${(ry * 0.0004).toFixed(5)})`; });
  const mp = P(F.mouth[0], F.mouth[1]), mw = F.mouth[2] * 0.0004, lid = new THREE.Color(F.lid), z0 = F.front.toFixed(4), ey = P(0, F.eyes[0]?.[1] ?? 0)[1];
  m.customProgramCacheKey = () => "face:" + JSON.stringify(F);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRP; uniform float uJaw, uSmile, uBrow;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      vRP = position;
      { float fr = smoothstep(${z0} - 0.05, ${z0} + 0.01, position.z);
        float dx = position.x - ${mp[0].toFixed(5)}, dy = position.y - ${mp[1].toFixed(5)};
        float jw = fr * smoothstep(0.002, -0.014, dy) * smoothstep(-0.115, -0.055, dy) * (1.0 - smoothstep(0.045, 0.085, abs(dx)));
        transformed.y -= uJaw * 0.021 * jw; transformed.z -= uJaw * 0.007 * jw;
        float cr = fr * exp(-pow((abs(dx) - ${mw.toFixed(5)}) / 0.014, 2.0) - pow(dy / 0.014, 2.0));
        transformed.y += uSmile * 0.007 * cr; transformed.x += sign(dx) * uSmile * 0.004 * cr;
        float bw = fr * exp(-pow((position.y - ${(ey + 0.022).toFixed(5)}) / 0.012, 2.0)); transformed.y += uBrow * 0.006 * bw; }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRP; uniform float uJaw, uBlink;")
      .replace("#include <map_fragment>", `#include <map_fragment>
${cuff ? ["l", "r"].map((s) => { const h = cuff["hand_" + s], d = cuff["middle_01_" + s].clone().sub(h).normalize(), g = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`; return `{ vec3 w = vRP - ${g(h)}; float a = dot(w, ${g(d)}), r = length(w - a * ${g(d)}); if (r < 0.10 && a < 0.042 && a > -0.13) { float hem = smoothstep(0.042, 0.036, a) ; diffuseColor.rgb = mix(diffuseColor.rgb, a > -0.012 ? vec3(0.86, 0.85, 0.82) : vec3(0.66, 0.64, 0.59), hem); } }`; }).join("\n") : ""}
      if (vRP.z > ${z0}) {
        ${e.map((v) => `{ vec4 E = ${v}; vec2 d = (vRP.xy - E.xy) / E.zw; float r = dot(d, d);
          if (uBlink > 0.02 && r < 1.0) { float edge = 1.0 - 2.0 * uBlink * 0.96; float arc = edge * sqrt(max(0.0, 1.0 - d.x * d.x));
            float cov = smoothstep(arc - 0.08, arc + 0.08, d.y); vec3 L = vec3(${lid.r.toFixed(4)},${lid.g.toFixed(4)},${lid.b.toFixed(4)}) * (0.86 + 0.2 * smoothstep(-0.6, 0.8, d.y));
            L = mix(vec3(0.03, 0.02, 0.02), L, smoothstep(0.02, 0.2, abs(d.y - arc + 0.04))); diffuseColor.rgb = mix(diffuseColor.rgb, L, cov * smoothstep(1.0, 0.86, r)); } }`).join("\n")}
        if (uJaw > 0.03) { float w = ${mw.toFixed(5)} * (0.86 - 0.16 * uJaw), h = 0.0065 * smoothstep(0.0, 0.4, uJaw); vec2 d = vec2((vRP.x - ${mp[0].toFixed(5)}) / w, (vRP.y - ${mp[1].toFixed(5)} + h) / h);
          float r = dot(d, d); vec3 M = vec3(0.045, 0.008, 0.008); float th = smoothstep(0.18, 0.34, d.y) * step(abs(d.x), 0.74) * smoothstep(0.2, 0.4, uJaw); M = mix(M, vec3(0.62, 0.58, 0.5), th);
          M = mix(M, vec3(0.28, 0.06, 0.06), smoothstep(-0.35, -0.7, d.y) * (1.0 - th) * 0.7); diffuseColor.rgb = mix(diffuseColor.rgb, M, smoothstep(1.0, 0.8, r)); }
      }`);
  };
}
export { smooth };
