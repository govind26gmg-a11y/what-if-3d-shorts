// Code-built stand-in characters. The repo ships no character models, so each person whose .glb is missing is drawn as a
// simple mannequin on the same skeleton (public/skeletons/*.json). All motion, hand contact and cameras work the same.
import * as THREE from "three";
type Node = { n: string; p: string | null; t: number[]; q: number[]; s: number[] };
export type Look = { skin: number; shirt: number; pants: number; shoes: number; hair: number };
export const LOOKS: Record<string, Look> = {
  speed: { skin: 0x7a4a30, shirt: 0xc8202c, pants: 0x1b1d24, shoes: 0xf2f2f2, hair: 0x120d0a }, trump: { skin: 0xe0a17c, shirt: 0x1c2747, pants: 0x1c2747, shoes: 0x15120f, hair: 0xe2c078 },
  beast: { skin: 0xecc3a6, shirt: 0x38b6e8, pants: 0x23262e, shoes: 0xf2f2f2, hair: 0x4a3020 }, elon: { skin: 0xe9c0a4, shirt: 0x17181b, pants: 0x25272c, shoes: 0x17130f, hair: 0x3a2a1e },
  ronaldo: { skin: 0xc68e6a, shirt: 0xb5121b, pants: 0x0f6a3c, shoes: 0xf4e04a, hair: 0x17110d }, messi: { skin: 0xdba788, shirt: 0x86c5ea, pants: 0x1a1d26, shoes: 0xf0f0f0, hair: 0x4b2c1a },
  robot: { skin: 0xb9bec6, shirt: 0xe4e7ea, pants: 0xb9bec6, shoes: 0x3a3e45, hair: 0x2a2d33 } };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const buildMannequin = (nodes: Node[], L: Look, robot = false): THREE.Group => {
  const root = new THREE.Group(), by: Record<string, THREE.Object3D> = {};
  for (const n of nodes) { const o = n.n.endsWith("_rig") ? new THREE.Object3D() : new THREE.Bone(); o.name = n.n; o.position.fromArray(n.t); o.quaternion.fromArray(n.q); o.scale.fromArray(n.s); by[n.n] = o; (n.p ? by[n.p] : root).add(o); }
  root.updateMatrixWorld(true);
  const at = (n: string) => by[n].getWorldPosition(V()), M = (c: number, r = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: robot ? 0.35 : r, metalness: robot ? 0.6 : 0 });
  const skin = M(L.skin, 0.6), shirt = M(L.shirt), pants = M(L.pants), shoes = M(L.shoes, 0.5), hair = M(L.hair, 0.85), ink = M(0x111114, 0.3), white = M(0xffffff, 0.3);
  /** hang a shape, placed in world space at the rest pose, on a bone so that it follows it */
  const hang = (bone: string, g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Vector3, q = new THREE.Quaternion(), s = V(1, 1, 1)) => { const b = by[bone], x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; x.matrixAutoUpdate = false; x.matrix.copy(b.matrixWorld).invert().multiply(new THREE.Matrix4().compose(p, q, s)); b.add(x); };
  const limb = (bone: string, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => { const d = b.clone().sub(a); hang(bone, new THREE.CapsuleGeometry(r, d.length(), 8, 20), m, a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); };
  const ball = (bone: string, p: THREE.Vector3, x: number, y: number, z: number, m: THREE.Material) => hang(bone, new THREE.SphereGeometry(1, 32, 24), m, p, undefined, V(x, y, z));
  // torso: overlapping ellipsoids, one per spine bone, so it bends with the back
  const hip = at("pelvis"), neck = at("neck_01"), up = neck.y - hip.y; ball("pelvis", hip.clone().add(V(0, -0.01, 0)), 0.165, 0.13, 0.12, pants);
  ["spine_02", "spine_03", "spine_04", "spine_05"].filter((n) => by[n]).forEach((n, i, all) => { const u = (i + 0.7) / all.length; ball(n, V(hip.x, hip.y + up * u * 0.86, (hip.z + neck.z) / 2 + 0.01), 0.155 + 0.03 * u, 0.15, 0.115 + 0.012 * u, shirt); });
  limb("neck_01", neck, at("head"), 0.052, skin);
  // head, with a face that shows where it is looking
  const h = at("head").add(V(0, 0.095, 0.022)); ball("head", h, 0.082, 0.118, 0.1, skin); ball("head", h.clone().add(V(0, 0.028, -0.016)), 0.087, 0.105, 0.098, hair);
  for (const s of [-1, 1]) { ball("head", h.clone().add(V(s * 0.031, 0.006, 0.087)), 0.017, 0.013, 0.01, white); ball("head", h.clone().add(V(s * 0.031, 0.006, 0.095)), 0.008, 0.009, 0.005, ink); ball("head", h.clone().add(V(s * 0.031, 0.031, 0.09)), 0.019, 0.004, 0.006, hair); }
  ball("head", h.clone().add(V(0, -0.014, 0.1)), 0.011, 0.017, 0.012, skin); ball("head", h.clone().add(V(0, -0.052, 0.085)), 0.022, 0.005, 0.006, ink);
  for (const s of ["l", "r"]) {
    const j = (n: string) => at(`${n}_${s}`), S = j("upperarm"), E = j("lowerarm"), W = j("hand"), k = S.clone().lerp(E, 0.55);
    limb(`clavicle_${s}`, j("clavicle"), S, 0.06, shirt); limb(`upperarm_${s}`, S, E, 0.043, skin); limb(`upperarm_${s}`, S, k, 0.055, shirt); limb(`lowerarm_${s}`, E, W, 0.036, skin);
    const mid = j("middle_01"); limb(`hand_${s}`, W.clone().lerp(mid, 0.3), W.clone().lerp(mid, 0.8), 0.03, skin);
    for (const f of ["thumb", "index", "middle", "ring", "pinky"]) for (const i of [1, 2, 3]) { const n = `${f}_0${i}_${s}`, nx = `${f}_0${i + 1}_${s}`; if (!by[n]) continue; const a = at(n), pv = i > 1 ? at(`${f}_0${i - 1}_${s}`) : W, b = by[nx] ? at(nx) : a.clone().addScaledVector(a.clone().sub(pv).normalize(), 0.02); limb(n, a, b, 0.0088, skin); }
    const T = j("thigh"), K = j("calf"), A = j("foot"), B = j("ball"); limb(`thigh_${s}`, T, K, 0.075, pants); limb(`calf_${s}`, K, A, 0.054, pants);
    const heel = V(A.x, 0.04, A.z - 0.025), toe = V(B.x, 0.036, B.z); limb(`foot_${s}`, heel, toe, 0.038, shoes); limb(`ball_${s}`, toe, toe.clone().add(V(0, -0.004, 0.045)), 0.034, shoes);
  }
  return root;
};
export type { Node as SkeletonNode };
