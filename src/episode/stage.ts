// The stage: three sets (one visible at a time), their light, reflections and long-distance shadows.
import * as THREE from "three";
import { SH } from "../engine/materials";
import { setWindFrame, cloudsAt, V3 } from "../engine/util";
import { Oval, OV } from "./oval";
import { Lawn, LAWN_SUN } from "./house";
import { Vault } from "./vault";
import { tex } from "./tex";

export type SetName = "oval" | "lawn" | "vault";
/** a one-time shadow picture of the still world (house, trees) from the sun, for everything outside the sharp 28 m shadow box */
const farShadow = (gl: THREE.WebGLRenderer, g: THREE.Group, L: THREE.Vector3, skip: (o: THREE.Object3D) => boolean) => {
  const rt = new THREE.WebGLRenderTarget(4096, 4096, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), W = 64, cam = new THREE.OrthographicCamera(-W, W, W, -W, 1, 260), c = V3(0, 0, -34); cam.position.copy(c).addScaledVector(L, 130); cam.lookAt(c); cam.updateMatrixWorld(true);
  const s = new THREE.Scene(), par = g.parent; s.add(g); const hid: THREE.Object3D[] = []; g.traverse((o) => { const m = o as THREE.Mesh; if (o.visible && ((m.isMesh && !m.castShadow) || skip(o))) { hid.push(o); } }); hid.forEach((o) => (o.visible = false));
  s.overrideMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); const old = gl.getRenderTarget(), cc = gl.getClearColor(new THREE.Color()), ca = gl.getClearAlpha(); gl.setRenderTarget(rt); gl.setClearColor(0xffffff, 1); gl.clear(); gl.render(s, cam); gl.setRenderTarget(old); gl.setClearColor(cc, ca); hid.forEach((o) => (o.visible = true)); if (par) par.add(g);
  const U = { uFS: { value: rt.texture }, uFM: { value: new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse) } }, seen = new Set<THREE.Material>();
  g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.receiveShadow) return; for (const mt of [m.material].flat() as THREE.MeshStandardMaterial[]) { if (seen.has(mt) || !mt.isMeshStandardMaterial) continue; seen.add(mt); const prev = mt.onBeforeCompile.bind(mt), key = mt.customProgramCacheKey.call(mt);
    mt.onBeforeCompile = (sh, r) => { prev(sh, r); Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFS; uniform mat4 uFM;").replace("#include <fog_vertex>", "#include <fog_vertex>\n { vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n q = uFM * modelMatrix * q; vFS = q.xyz * 0.5 + 0.5; }");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vFS; uniform sampler2D uFS;").replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      if (vFS.x > 0.0 && vFS.x < 1.0 && vFS.y > 0.0 && vFS.y < 1.0) { float s = 0.0; float rot = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) * 6.28; for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + 0.5) / 12.0) * 2.2 / 4096.0, a = float(i) * 2.4 + rot; s += step(vFS.z - 0.0009, unpackRGBAToDepth(texture2D(uFS, vFS.xy + vec2(cos(a), sin(a)) * r))); } s /= 12.0; reflectedLight.directDiffuse *= s; reflectedLight.directSpecular *= s; }`); };
    mt.customProgramCacheKey = () => "fs:" + key + (mt.onBeforeCompile ? "" : ""); mt.needsUpdate = true; } });
};
export class Stage { root = new THREE.Group(); oval = new Oval(); lawn = new Lawn(); vault = new Vault(); env: Record<SetName, THREE.Texture>; sun = new THREE.DirectionalLight(0xfff4e2, 3.4); hemi = new THREE.HemisphereLight(0xcfe0f4, 0x6a7a48, 0.5); key = new THREE.SpotLight(0xfff6ea, 60, 16, 0.75, 0.8, 1.5); fill = new THREE.PointLight(0xfffaf2, 5, 12, 1.6); cur: SetName = "oval"; fog = new THREE.Fog(0xcfe0ee, 90, 1500);
  constructor(gl: THREE.WebGLRenderer, public scene: THREE.Scene) { const R = this.root; this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096); const sc = this.sun.shadow.camera as THREE.OrthographicCamera; sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 160; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.025; this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.bias = -0.0005; this.key.shadow.normalBias = 0.02; this.key.shadow.camera.near = 0.3;
    R.add(this.sun, this.sun.target, this.hemi, this.key, this.key.target, this.fill, this.oval.g, this.lawn.g, this.vault.g);
    farShadow(gl, this.lawn.g, LAWN_SUN, (o) => o === this.lawn.sky || o === this.lawn.jets || o === this.lawn.flowers);
    const pm = new THREE.PMREMGenerator(gl), room = (n: SetName, y: number, z: number) => { this.light(n); const s = new THREE.Scene(); s.add(R); R.position.set(0, -y, -z); R.updateMatrixWorld(true); const t = pm.fromScene(s, 0.015, 0.1, 400).texture; R.position.set(0, 0, 0); return t; };
    this.env = { lawn: pm.fromEquirectangular(tex("env")).texture, oval: tex("env"), vault: tex("env") }; this.env.oval = this.env.lawn; this.env.vault = this.env.lawn; this.env.oval = room("oval", 1.7, 0.4); this.env.vault = room("vault", 1.6, -1.2); }
  /** switch the set and its light. c = centre of the action (the sharp shadow box follows it) */
  light(n: SetName, c = V3()) { this.cur = n; const S = this.scene; this.oval.g.visible = n === "oval"; this.lawn.g.visible = n === "lawn"; this.vault.g.visible = n === "vault"; this.vault.key.visible = n === "vault"; S.fog = n === "lawn" ? this.fog : null;
    S.environment = this.env?.[n] ?? null; S.environmentRotation.set(0, n === "lawn" ? this.lawn.sky.rotation.y : 0, 0); S.environmentIntensity = n === "lawn" ? 0.75 : n === "oval" ? 0.85 : 0.9;
    this.sun.visible = n !== "vault"; this.key.visible = this.fill.visible = n === "oval"; this.hemi.visible = n !== "vault";
    if (n === "oval") { const L = V3(0.42, 0.62, -0.78).normalize(); this.sun.position.copy(L).multiplyScalar(60); this.sun.target.position.set(0, 0, 0); this.sun.intensity = 4.2; this.sun.color.set(0xfff0d8); this.hemi.color.set(0xf6f8ff); this.hemi.groundColor.set(0xbdb4a6); this.hemi.intensity = 0.95; this.key.position.set(-2.4, 4.3, 1.6); this.key.target.position.set(0.1, 0.9, -3.0); this.fill.position.set(1.8, 2.6, 0.6); }
    else { this.sun.position.copy(c).addScaledVector(LAWN_SUN, 70); this.sun.target.position.copy(c); this.sun.intensity = 3.5; this.sun.color.set(0xfff2dc); this.hemi.color.set(0xcfe0f4); this.hemi.groundColor.set(0x6a7a48); this.hemi.intensity = 0.35; } this.sun.target.updateMatrixWorld(true); }
  update(f: number, o: { crush: number; door: number; vault: number }) { SH.uSunL.value.copy(LAWN_SUN); SH.uTime.value = f / 30; setWindFrame(f); cloudsAt(f).forEach((c, i) => SH.uCl.value[i].set(c[0], c[1], c[2], c[3])); SH.uClAmt.value = 0.3; if (this.cur === "lawn") this.lawn.update(f, o.crush); if (this.cur === "oval") this.oval.door(o.door); if (this.cur === "vault") this.vault.set(o.vault); }
}
void OV;
