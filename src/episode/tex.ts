// photo textures (Poly Haven, CC0) loaded once before the sets are built
import * as THREE from "three";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { staticFile } from "remotion";
const T: Record<string, THREE.Texture> = {};
export const loadTex = async () => {
  const L = new THREE.TextureLoader(); const names = ["cherry", "floor", "linen", "jersey", "plaster", "wall", "carpet", "grass", "concrete", "pave"].flatMap((n) => ["d", "n", "r"].map((k) => n + "_" + k));
  await Promise.all([...names.map(async (n) => { const t = await L.loadAsync(staticFile(`tex/${n}.jpg`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (n.endsWith("_d")) t.colorSpace = THREE.SRGBColorSpace; T[n] = t; }),
    L.loadAsync(staticFile("tex/sky.jpg")).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; t.wrapS = THREE.RepeatWrapping; T.sky = t; }),
    new RGBELoader().loadAsync(staticFile("tex/env.hdr")).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; T.env = t; })]);
};
export const tex = (n: string) => T[n];
/** a photo material: colour tint x photo, with its own normal and roughness maps. rep = repeats per uv unit */
export const photo = (n: string, tint: number | [number, number, number], rep: [number, number] = [1, 1], o: { rough?: number; metal?: number; nor?: number; rot?: number; side?: THREE.Side; map?: boolean } = {}) => {
  const c = (k: string) => { const t = T[n + "_" + k].clone(); t.repeat.set(rep[0], rep[1]); t.rotation = o.rot ?? 0; t.needsUpdate = true; return t; };
  const col = typeof tint === "number" ? new THREE.Color(tint) : new THREE.Color().setRGB(tint[0], tint[1], tint[2]);
  return new THREE.MeshStandardMaterial({ map: o.map === false ? null : c("d"), normalMap: c("n"), normalScale: new THREE.Vector2(o.nor ?? 1, o.nor ?? 1), roughnessMap: c("r"), roughness: o.rough ?? 1, metalness: o.metal ?? 0, color: col, side: o.side ?? THREE.FrontSide });
};
