// Props, all real 3D: desk, chair, red button, keys, stamp and law paper, can, tray, rocket, sign, phone, cash, sticker.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { canvasTex, noiseFill, patch } from "../engine/materials";
import { rng, V3, hash1, clamp01, lerp, smooth, fbm } from "../engine/util";

export const mat = (c: number | string, r = 0.6, m = 0, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
export const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], p: number[] = [0, 0, 0], r: number[] = [0, 0, 0], sh = true) => { const x = new THREE.Mesh(g, m); x.position.set(p[0], p[1], p[2]); x.rotation.set(r[0], r[1], r[2]); x.castShadow = sh; x.receiveShadow = true; return x; };
export const box = (w: number, h: number, d: number, rad = 0.006) => new RoundedBoxGeometry(w, h, d, 2, Math.min(rad, w / 2.1, h / 2.1, d / 2.1));
export const cyl = (a: number, b: number, h: number, n = 32) => new THREE.CylinderGeometry(a, b, h, n);
export const wood = (() => { let c: Record<string, THREE.Texture> = {}; return (base: number[], key: string) => (c[key] ??= canvasTex(512, 1024, (x, w, h) => {
  noiseFill(x, w, h, base, 0.22, 5, 3); const r = rng(77);
  for (let i = 0; i < 260; i++) { const X = r() * w; x.strokeStyle = r() < 0.6 ? `rgba(30,12,4,${0.05 + r() * 0.16})` : `rgba(255,200,140,${0.03 + r() * 0.07})`; x.lineWidth = 0.6 + r() * 2.2; x.beginPath(); x.moveTo(X, 0); const a = 4 + r() * 10, k = 0.003 + r() * 0.006, q = r() * 6; for (let y = 0; y <= h; y += 24) x.lineTo(X + Math.sin(y * k + q) * a, y); x.stroke(); }
})); })();
export const textTex = (w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) => canvasTex(w, h, paint, false);
export const plane = (w: number, h: number, t: THREE.Texture, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide, ...o }));

export const DESK = { w: 1.83, d: 1.22, h: 0.826, z: -3.0, back: -3.61, front: -2.39 }; // the real Resolute desk: 72 x 48 x 32.5 in
export const BTN = V3(-0.42, DESK.h, -2.82); // the button box on the desk
export const buildDesk = () => {
  const g = new THREE.Group(), t = wood([112, 58, 30], "desk"), th = t.clone(); th.rotation = Math.PI / 2; th.needsUpdate = true;
  const m = mat(0xffffff, 0.34, 0, { map: t }), mt = mat(0xffffff, 0.26, 0, { map: th }), gold = mat(0xd9a441, 0.28, 1), dark = mat(0x5a2c16, 0.4, 0, { map: t }), lea = mat(0x2f4a35, 0.62);
  const { w, d, h, z } = DESK;
  g.add(mesh(box(w, 0.055, d, 0.014), mt, [0, h - 0.0275, z]), mesh(box(w - 0.06, 0.03, d - 0.06), dark, [0, h - 0.07, z]), mesh(new THREE.BoxGeometry(1.1, 0.003, 0.6), lea, [0, h + 0.0005, z - 0.12]));
  for (const s of [-1, 1]) { g.add(mesh(box(0.56, h - 0.14, d - 0.12), m, [s * (w / 2 - 0.32), (h - 0.14) / 2 + 0.05, z]), mesh(box(0.6, 0.07, d - 0.08), dark, [s * (w / 2 - 0.32), 0.035, z])); }
  g.add(mesh(box(w - 1.2, h - 0.2, 0.04), m, [0, (h - 0.2) / 2 + 0.06, z + d / 2 - 0.09])); // front panel between the pedestals
  const f = z + d / 2 - 0.06;
  for (const [x, ww] of [[-0.68, 0.44], [0, 0.66], [0.68, 0.44]]) { // carved frames with a gold bead on the front
    g.add(mesh(box(ww, 0.5, 0.02), dark, [x, 0.38, f + 0.004]), mesh(box(ww - 0.08, 0.42, 0.024), m, [x, 0.38, f + 0.006]));
    for (const y of [0.165, 0.595]) g.add(mesh(box(ww - 0.05, 0.008, 0.012, 0.003), gold, [x, y, f + 0.018])); for (const s of [-1, 1]) g.add(mesh(box(0.008, 0.43, 0.012, 0.003), gold, [x + s * (ww / 2 - 0.025), 0.38, f + 0.018]));
  }
  g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 40), gold, [0, 0.38, f + 0.024], [Math.PI / 2, 0, 0]), mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.024, 5), dark, [0, 0.38, f + 0.026], [Math.PI / 2, 0, 0]));
  return g;
};
export const buildChair = () => { // leather swivel chair, origin on the floor under the seat, facing +z
  const g = new THREE.Group(), l = mat(0x4a2114, 0.42), gold = mat(0xd9a441, 0.3, 1), w = mat(0xffffff, 0.4, 0, { map: wood([80, 40, 22], "chair") });
  g.add(mesh(box(0.62, 0.13, 0.58, 0.05), l, [0, 0.44, 0]));
  const back = new THREE.Group(); back.position.set(0, 0.5, -0.27); back.rotation.x = -0.16;
  back.add(mesh(box(0.6, 0.86, 0.13, 0.055), l, [0, 0.42, 0])); for (let i = 0; i < 9; i++) back.add(mesh(new THREE.SphereGeometry(0.012, 10, 8), gold, [((i % 3) - 1) * 0.15, 0.24 + Math.floor(i / 3) * 0.2, 0.067]));
  back.add(mesh(box(0.66, 0.06, 0.15, 0.02), w, [0, 0.86, 0])); g.add(back);
  for (const s of [-1, 1]) g.add(mesh(box(0.08, 0.05, 0.46, 0.02), l, [s * 0.34, 0.68, -0.02]), mesh(box(0.04, 0.22, 0.05), w, [s * 0.34, 0.56, 0.14]));
  g.add(mesh(cyl(0.035, 0.035, 0.26), gold, [0, 0.27, 0])); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; const b = mesh(box(0.05, 0.04, 0.32), w, [Math.sin(a) * 0.16, 0.12, Math.cos(a) * 0.16], [0, a, 0]); g.add(b, mesh(new THREE.SphereGeometry(0.035, 14, 10), mat(0x1c1a19, 0.4), [Math.sin(a) * 0.31, 0.035, Math.cos(a) * 0.31])); }
  return g;
};
/** wooden box with a big red button. push 0..1, glow 0..1 */
export class Button { g = new THREE.Group(); cap: THREE.Mesh; m = mat(0xd3120f, 0.22, 0, { emissive: 0xff1a10, emissiveIntensity: 0 }); label: THREE.Mesh; light = new THREE.PointLight(0xff3018, 0, 1.6);
  constructor() {
    const w = mat(0xffffff, 0.35, 0, { map: wood([104, 52, 26], "btn") }), gold = mat(0xe0ad4a, 0.25, 1);
    this.g.add(mesh(box(0.2, 0.075, 0.2, 0.012), w, [0, 0.0375, 0]), mesh(new THREE.TorusGeometry(0.066, 0.009, 14, 48), gold, [0, 0.077, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.064, 0.064, 0.006, 48), mat(0x181410, 0.5), [0, 0.076, 0]));
    const pts = [[0, 0.032], [0.03, 0.031], [0.047, 0.027], [0.055, 0.02], [0.057, 0.01], [0.057, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
    this.cap = mesh(new THREE.LatheGeometry(pts, 48), this.m, [0, 0.078, 0]); this.g.add(this.cap);
    this.label = plane(0.124, 0.03, textTex(1024, 248, (c, W, H) => { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#f3d58a"); gr.addColorStop(0.5, "#d9ab4c"); gr.addColorStop(1, "#b98630"); c.fillStyle = gr; c.fillRect(0, 0, W, H); c.strokeStyle = "#5b3a10"; c.lineWidth = 10; c.strokeRect(14, 14, W - 28, H - 28); c.fillStyle = "#2a1705"; c.font = "bold 140px Helvetica, Arial"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("DIET COKE", W / 2, H / 2 + 8); }), { roughness: 0.35, metalness: 0.3 });
    this.label.visible = false; this.label.position.set(0, 0.036, 0.1012); this.g.add(this.label); this.light.position.set(0, 0.2, 0.05); this.g.add(this.light); }
  set(push: number, glow: number) { this.cap.position.y = 0.078 - 0.017 * push; this.m.emissiveIntensity = 0.12 + 1.5 * glow; this.light.intensity = 0.9 * glow; }
}
export const buildKeys = () => { // big gold ring with three keys; origin = where a hand holds the ring (top), hangs down -y
  const g = new THREE.Group(), gold = mat(0xe8b23c, 0.24, 1), sil = mat(0xf0c65a, 0.3, 1);
  g.add(mesh(new THREE.TorusGeometry(0.052, 0.0062, 14, 48), gold, [0, -0.045, 0]));
  [-0.42, 0.02, 0.44].forEach((a, i) => { const k = new THREE.Group(); k.position.set(Math.sin(a) * 0.052, -0.045 - Math.cos(a) * 0.052, (i - 1) * 0.008); k.rotation.z = a * 0.6;
    k.add(mesh(new THREE.TorusGeometry(0.021, 0.0062, 10, 28), sil, [0, -0.024, 0]), mesh(cyl(0.0058, 0.0058, 0.1, 14), sil, [0, -0.094, 0]), mesh(box(0.026, 0.012, 0.007, 0.002), sil, [0.014, -0.134, 0]), mesh(box(0.02, 0.01, 0.007, 0.002), sil, [0.012, -0.116, 0]), mesh(new THREE.TorusGeometry(0.008, 0.003, 8, 16), gold, [0, -0.048, 0], [Math.PI / 2, 0, 0])); g.add(k); });
  return g; };
export const buildStamp = () => { const g = new THREE.Group(), w = mat(0xffffff, 0.3, 0, { map: wood([120, 50, 24], "stamp") }); // origin at the rubber face
  g.add(mesh(box(0.15, 0.022, 0.085, 0.006), w, [0, 0.022, 0]), mesh(box(0.142, 0.012, 0.078, 0.002), mat(0xa01414, 0.7), [0, 0.006, 0]));
  g.add(mesh(new THREE.LatheGeometry([[0.0, 0.17], [0.022, 0.168], [0.034, 0.152], [0.033, 0.132], [0.018, 0.112], [0.013, 0.075], [0.02, 0.045], [0.034, 0.032]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 32), w)); return g; };
const paper = (c: CanvasRenderingContext2D, w: number, h: number, t = "#fbf6e8") => { c.fillStyle = t; c.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(150,130,90,${r() * 0.05})`; c.fillRect(r() * w, r() * h, 2 + r() * 5, 1 + r() * 2); } };
export const lawTex = (stamped: boolean) => textTex(900, 1200, (c, w, h) => { paper(c, w, h); c.strokeStyle = "#b08a3a"; c.lineWidth = 10; c.strokeRect(34, 34, w - 68, h - 68); c.lineWidth = 3; c.strokeRect(54, 54, w - 108, h - 108);
  c.fillStyle = "#1d1a18"; c.textAlign = "center"; c.font = "bold 76px Georgia"; c.fillText("LAW No. 1", w / 2, 190); c.font = "44px Georgia"; c.fillText("Nobody says hello anymore.", w / 2, 300); c.fillText("Everybody has to say", w / 2, 372);
  c.strokeStyle = "rgba(40,36,30,0.35)"; c.lineWidth = 5; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(150, 900 + i * 52); c.lineTo(i === 3 ? 520 : w - 150, 900 + i * 52); c.stroke(); }
  if (stamped) { c.save(); c.translate(w / 2, 610); c.rotate(-0.09); c.strokeStyle = c.fillStyle = "#c4161c"; c.lineWidth = 18; c.strokeRect(-330, -135, 660, 270); c.font = "900 172px Arial Black, Helvetica"; c.textBaseline = "middle"; c.fillText("SUI LAW", 0, 10, 600); c.globalCompositeOperation = "destination-out"; const r = rng(8); c.restore(); void r; } });
export const scribble = (seed: number) => textTex(420, 560, (c, w, h) => { paper(c, w, h, "#f7f3ea"); const r = rng(seed); c.fillStyle = "#33302c"; c.fillRect(50, 50, 150 + r() * 120, 16); c.strokeStyle = "rgba(50,46,42,0.55)"; c.lineWidth = 5; for (let y = 105; y < h - 70; y += 27) { if (r() < 0.12) continue; c.beginPath(); c.moveTo(50, y); c.lineTo(w - 50 - r() * 120, y); c.stroke(); } });
export const billTex = () => textTex(640, 280, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#b9d6a4"); g.addColorStop(1, "#8fbb80"); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = "#2f6236"; c.lineWidth = 14; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 3; c.strokeRect(34, 34, w - 68, h - 68);
  for (let i = 0; i < 26; i++) { c.beginPath(); c.ellipse(w / 2, h / 2, 92 + i * 5, 60 + i * 2.6, 0, 0, 7); c.strokeStyle = "rgba(47,98,54,0.12)"; c.stroke(); } c.fillStyle = "#dcebcf"; c.beginPath(); c.ellipse(w / 2, h / 2, 86, 92, 0, 0, 7); c.fill(); c.strokeStyle = "#2f6236"; c.lineWidth = 6; c.stroke();
  c.fillStyle = "#2f6236"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "bold 130px Georgia"; c.fillText("$", w / 2, h / 2 + 6); c.font = "bold 52px Georgia"; for (const [x, y] of [[96, 76], [w - 96, 76], [96, h - 72], [w - 96, h - 72]]) c.fillText("100", x, y); });
export const buildRocket = () => { // stands on 4 legs, origin on the ground, ~21 m tall
  const g = new THREE.Group(); const steel = canvasTex(1024, 1024, (c, w, h) => { noiseFill(c, w, h, [208, 212, 218], 0.12, 7, 4); for (let i = 0; i < 9; i++) { c.fillStyle = "rgba(70,76,86,0.45)"; c.fillRect(0, i * h / 8, w, 3); c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(0, i * h / 8 + 3, w, 2); } for (let i = 0; i < 16; i++) { c.fillStyle = "rgba(80,86,96,0.18)"; c.fillRect(i * w / 16, 0, 2, h); } });
  steel.repeat.set(2, 2); const st = mat(0xffffff, 0.3, 0.85, { map: steel }), blk = mat(0x22252b, 0.5, 0.3), dk = mat(0x3a3f47, 0.38, 0.9), glass = mat(0x0d1b2c, 0.08, 0.5); patch(st, { key: "rk", bounce: true });
  const R = 1.35, prof = [[1.35, 0], [1.35, 12.5], [1.3, 14.2], [1.12, 15.9], [0.82, 17.4], [0.42, 18.5], [0.1, 18.95], [0, 19]].map(([x, y]) => new THREE.Vector2(x, y));
  const sp = new THREE.SplineCurve(prof.slice(1)).getPoints(28); g.add(mesh(new THREE.LatheGeometry([prof[0], ...sp], 64), st, [0, 1.7, 0]));
  g.add(mesh(cyl(1.37, 1.37, 0.32, 64), blk, [0, 1.86, 0]), mesh(cyl(1.365, 1.365, 0.1, 64), dk, [0, 8.4, 0]), mesh(cyl(1.365, 1.365, 0.1, 64), dk, [0, 13.4, 0]));
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, r = i ? 0.72 : 0; const b = a; g.add(mesh(new THREE.LatheGeometry([[0.13, 0.62], [0.2, 0.42], [0.31, 0.12], [0.36, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 28), new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.35, metalness: 0.9, side: THREE.DoubleSide }), [Math.cos(b) * r, 1.12, Math.sin(b) * r])); }
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.SphereGeometry(0.24, 24, 16), glass, [Math.sin(0.0 + (i - 1) * 0.42) * 1.24, 14.8, Math.cos((i - 1) * 0.42) * 1.24]));
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.785, d = V3(Math.sin(a), 0, Math.cos(a)); const leg = (p: THREE.Vector3, q: THREE.Vector3, r: number, m: THREE.Material) => { const v = q.clone().sub(p), x = mesh(cyl(r, r * 1.15, v.length(), 18), m); x.position.copy(p).addScaledVector(v, 0.5); x.quaternion.setFromUnitVectors(V3(0, 1, 0), v.normalize()); g.add(x); };
    const f = d.clone().multiplyScalar(2.35).setY(0.12); leg(d.clone().multiplyScalar(1.3).setY(4.4), f, 0.11, dk); leg(d.clone().multiplyScalar(1.3).setY(2.0), f, 0.07, st); g.add(mesh(cyl(0.34, 0.42, 0.12, 28), blk, [f.x, 0.06, f.z]));
    const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(1.1, -0.5); fin.lineTo(1.1, 0.5); fin.lineTo(0, 2.6); const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }); const fm = mesh(fg, blk, [Math.sin(a + 0.785) * 1.3, 11.9, Math.cos(a + 0.785) * 1.3], [0, a + 0.785 - Math.PI / 2, 0]); g.add(fm); }
  void R; return g; };
export const buildSign = () => { const g = new THREE.Group(), w = mat(0xffffff, 0.8, 0, { map: wood([170, 130, 88], "sign") }); patch(w, { bounce: true });
  const t = textTex(1000, 640, (c, W, H) => { c.fillStyle = "#c8261e"; c.fillRect(0, 0, W, H); c.strokeStyle = "#fff"; c.lineWidth = 16; c.strokeRect(30, 30, W - 60, H - 60); c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "900 250px Arial Black, Helvetica"; c.fillText("FOR", W / 2, 290, 760); c.fillText("RENT", W / 2, 540, 840); });
  g.add(mesh(box(0.09, 1.5, 0.09, 0.01), w, [0, 0.75, 0])); const p = plane(0.96, 0.62, t, { roughness: 0.55 }); p.position.set(0, 1.16, 0.062); p.castShadow = true; g.add(p, mesh(box(1.0, 0.66, 0.03, 0.01), w, [0, 1.16, 0.044])); return g; };
export const buildTray = () => { const g = new THREE.Group(), s = mat(0xe6e9ee, 0.14, 1); g.add(mesh(new THREE.LatheGeometry([[0, 0], [0.165, 0], [0.18, 0.004], [0.192, 0.016], [0.2, 0.017], [0.194, 0.01], [0.182, -0.004], [0, -0.006]].map(([x, y]) => new THREE.Vector2(x, y)), 64), new THREE.MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.16, metalness: 1, side: THREE.DoubleSide }))); void s; return g; };
export const buildBowtie = () => { const g = new THREE.Group(), m = mat(0x0c0c0f, 0.45), sh = new THREE.Shape(); sh.moveTo(0, 0.012); sh.quadraticCurveTo(0.04, 0.034, 0.066, 0.036); sh.quadraticCurveTo(0.058, 0, 0.066, -0.036); sh.quadraticCurveTo(0.04, -0.034, 0, -0.012); const e = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }); g.add(mesh(e, m, [0, 0, -0.007]), mesh(e, m, [0, 0, 0.007], [0, Math.PI, 0]), mesh(box(0.024, 0.032, 0.03, 0.006), mat(0xb3151b, 0.4))); return g; };
export const buildPhone = (screen: THREE.Texture) => { const g = new THREE.Group(); g.add(mesh(box(0.078, 0.162, 0.009, 0.004), mat(0x15161a, 0.3, 0.6))); const s = new THREE.Mesh(new THREE.PlaneGeometry(0.071, 0.153), new THREE.MeshBasicMaterial({ map: screen })); s.position.z = 0.0052; g.add(s); return g; };
export const newsTex = () => textTex(560, 1208, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#5aa3e8"); g.addColorStop(0.62, "#cfe6fa"); g.addColorStop(0.63, "#5f9a32"); g.addColorStop(1, "#3d7a1e"); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = "#f5f3ec"; c.fillRect(40, 640, w - 80, 130); c.beginPath(); c.moveTo(170, 640); c.lineTo(280, 585); c.lineTo(390, 640); c.fill(); c.fillStyle = "#7d8b9c"; for (let i = 0; i < 9; i++) c.fillRect(64 + i * 50, 670, 20, 44); c.fillStyle = "#fff"; for (let i = 0; i < 5; i++) c.fillRect(186 + i * 44, 640, 13, 130);
  c.fillStyle = "#d8dce2"; c.beginPath(); c.moveTo(250, 800); c.lineTo(250, 380); c.quadraticCurveTo(262, 280, 290, 240); c.quadraticCurveTo(318, 280, 330, 380); c.lineTo(330, 800); c.fill(); c.fillStyle = "#6d7683"; c.fillRect(306, 380, 24, 420); c.strokeStyle = "#3a3f47"; c.lineWidth = 9; c.beginPath(); c.moveTo(252, 720); c.lineTo(210, 815); c.moveTo(328, 720); c.lineTo(370, 815); c.stroke();
  c.fillStyle = "#c3161c"; c.fillRect(0, 900, w, 92); c.fillStyle = "#fff"; c.font = "900 54px Arial Black, Helvetica"; c.textAlign = "center"; c.fillText("BREAKING NEWS", w / 2, 965, w - 40); c.fillStyle = "#14161b"; c.fillRect(0, 992, w, 150); c.fillStyle = "#fff"; c.font = "bold 52px Helvetica"; c.fillText("Rocket parked on", w / 2, 1056); c.fillText("the front lawn", w / 2, 1116); });
export const stickerTex = () => textTex(900, 360, (c, w, h) => { c.fillStyle = "#1f4fa8"; c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 50); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.roundRect(34, 112, w - 68, h - 146, 30); c.fill(); c.textAlign = "center"; c.font = "bold 62px Helvetica"; c.fillText("HELLO, I AM THE", w / 2, 86); c.fillStyle = "#14161b"; c.font = "900 104px Arial Black, Helvetica"; c.fillText("VICE PRESIDENT", w / 2, 258, w - 120); });
/** loose sheets / bills: each one flies on its own closed-form path with drag and flutter, then rests on the floor */
export class Flyers { im: THREE.InstancedMesh; n: number; constructor(n: number, w: number, h: number, m: THREE.Material) { const g = new THREE.PlaneGeometry(w, h, 6, 2), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setZ(i, 0.12 * w * Math.sin((p.getX(i) / w) * 3.1)); g.computeVertexNormals(); this.n = n; this.im = new THREE.InstancedMesh(g, m, n); this.im.castShadow = this.im.receiveShadow = true; this.im.frustumCulled = false; }
  /** spawn(i) -> start point, velocity (m/s), start time (s); fall = terminal speed */
  set(t: number, spawn: (i: number) => { p: number[]; v: number[]; t0: number } | null, floor = 0.012, fall = 0.85, scale = 1) { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < this.n; i++) { const s = spawn(i); if (!s || t < s.t0) { this.im.setMatrixAt(i, m.makeScale(0, 0, 0)); continue; }
      const h = hash1(i * 7.7 + 1), k = 2.4, pos = (a: number) => { const E = (1 - Math.exp(-k * a)) / k; return [s.p[0] + s.v[0] * E + 0.16 * Math.sin(a * 3.4 + h * 9) * Math.min(1, a), s.p[1] + (s.v[1] + fall) * E - fall * a, s.p[2] + s.v[2] * E + 0.13 * Math.cos(a * 2.9 + h * 7) * Math.min(1, a)]; };
      let a = t - s.t0, lie = 0; if (pos(a)[1] < floor) { let lo = 0, hi = a; for (let j = 0; j < 14; j++) { const mid = (lo + hi) / 2; if (pos(mid)[1] < floor && mid > 0.15) hi = mid; else lo = mid; } lie = clamp01((a - hi) / 0.12); a = hi; }
      const P = pos(a); e.set(lerp(a * (3 + 3 * h) + h * 6, -Math.PI / 2 + 0.05 * (h - 0.5), lie), lerp(Math.sin(a * 2.7 + h * 5), 0, lie), lerp(a * 2 * (h - 0.5), h * 6.28, lie)); q.setFromEuler(e); m.compose(V3(P[0], Math.max(P[1], floor + i * 0.00012), P[2]), q, V3(scale, scale, scale)); this.im.setMatrixAt(i, m); }
    this.im.instanceMatrix.needsUpdate = true; } }
/** soft dust puffs that roll outward and fade (landing, rocket) */
export class Puffs { s: THREE.Sprite[] = []; g = new THREE.Group(); constructor(n: number, col: number) { const t = canvasTex(128, 128, (c, w, h) => { const im = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = Math.hypot(x - 64, y - 64) / 64, o = (y * w + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = 255 * smooth(clamp01((1 - r) * 1.5)) * (0.35 + 0.75 * fbm(x / 18, y / 18, 3)); } c.putImageData(im, 0, 0); }, false);
    for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: col, transparent: true, depthWrite: false })); s.material.rotation = hash1(i) * 6; this.s.push(s); this.g.add(s); } }
  set(t: number, c: THREE.Vector3, o: { sp: number; size: number; life: number; op: number; up: number }) { this.s.forEach((s, i) => { const h = hash1(i * 3.3 + 2), h2 = hash1(i * 5.1 + 9), a = i / this.s.length * 6.283 + h, L = o.life * (0.7 + 0.5 * h2); if (t <= 0 || t > L) { s.visible = false; return; } s.visible = true; const E = (1 - Math.exp(-3 * t)) / 3, d = o.sp * (0.6 + 0.8 * h) * E; s.position.set(c.x + Math.cos(a) * d, c.y + o.size * 0.25 + o.up * E * h2 * 2, c.z + Math.sin(a) * d); const z = o.size * (0.5 + 1.3 * (t / L)); s.scale.set(z, z, 1); s.material.opacity = o.op * Math.min(1, t * 14) * Math.pow(1 - t / L, 1.4); }); } }
