// Shared helpers: canvas textures, tileable noise, and the wind + cloud-shadow patch for standard materials.
import * as THREE from "three";
import { CLOUD_GLSL, CLOUD_N, fbm, WIND_U, WIND_GLSL } from "./util";

export const canvasTex = (w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat = true) => {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  paint(cv.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
export const noiseFill = (c: CanvasRenderingContext2D, w: number, h: number, base: number[], amp: number, sc: number, seed = 0) => {
  const img = c.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // tileable: sample on a torus-ish wrap by blending
    const n = fbm((x / w) * sc + seed, (y / h) * sc + seed * 1.7, 5) - 0.5;
    const o = (y * w + x) * 4;
    img.data[o] = base[0] * (1 + n * amp); img.data[o + 1] = base[1] * (1 + n * amp); img.data[o + 2] = base[2] * (1 + n * amp); img.data[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
};


// ---------------- cloud-shadow + wind patch for standard materials ----------------
export const SH = { uCl: { value: Array.from({ length: CLOUD_N }, () => new THREE.Vector4()) }, uSunL: { value: new THREE.Vector3(0, 1, 0) }, uClAmt: { value: 0.55 }, uTime: { value: 0 }, ...WIND_U,
  // (13, 34) where his boots and knee press the grass flat: xz, radius, amount (fx.ts updatePress)
  uPress: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
  // (57) bounce light colour: sunlight off the grass (green) and the path dirt (warm), set per frame
  uBounce: { value: new THREE.Color() } };
/** how a kind of plant answers the shared wind: steady lean, extra lean in a gust (fractions of its height),
 *  its own bob (amount, speed), and how much the bent tips catch the light (the visible gust "waves") */
type PlantWind = { lean: number; gust: number; bob: number; hz: number; sheen: number; across: number };
export const PLANT_WIND: Record<string, PlantWind> = {
  grass: { lean: 0.06, gust: 0.4, bob: 0.07, hz: 3.1, sheen: 0.6, across: 0.05 }, // (r6) sheen 0.38 -> 0.6: the gust bands read
  wheat: { lean: 0.04, gust: 0.2, bob: 0.06, hz: 1.35, sheen: 0.18, across: 0.025 }, // heavy heads: slow, big nods
  stalk: { lean: 0.05, gust: 0.26, bob: 0.13, hz: 1.9, sheen: 0.1, across: 0.07 },   // tall seed heads bob above the grass
};
export const patch = (mat: THREE.Material, opts: { wind?: keyof typeof PLANT_WIND; key?: string; bounce?: boolean; extra?: (sh: THREE.WebGLProgramParametersWithUniforms) => void } = {}) => {
  const W = opts.wind ? PLANT_WIND[opts.wind] : null;
  const press = opts.wind === "grass";
  mat.customProgramCacheKey = () => "patch:" + (opts.wind ?? "") + ":" + (opts.key ?? "") + (opts.bounce ? ":b" : "");
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SH);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWP;\nvarying float vGust;\nuniform float uTime;\n${press ? "uniform vec4 uPress[16];" : ""}\n${WIND_GLSL}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n vGust = 0.0;");
    if (W) {
      // bend in WORLD space, so every blade leans the same way (one wind direction), harder as a gust front passes
      sh.vertexShader = sh.vertexShader.replace("#include <project_vertex>", `
        vec4 mvPosition = vec4(transformed, 1.0);
        float bladeH = 1.0; vec3 base = modelMatrix[3].xyz;
        #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        bladeH = length(instanceMatrix[1].xyz); base = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        #endif
        vec4 wposW = modelMatrix * mvPosition;
        { float ph = wHash(floor(base.xz * 37.0)) * 6.2832;
          float g = windGust(base.xz);
          float bob = sin(uWT * ${W.hz.toFixed(3)} * (0.85 + 0.3 * fract(ph)) + ph + dot(base.xz, uWDir) * 0.9);
          float lean = ${W.lean.toFixed(3)} + ${W.gust.toFixed(3)} * g + ${W.bob.toFixed(3)} * bob * (0.35 + g);
          float k = pow(max(position.y, 0.0), 1.6);
          float side = ${W.across.toFixed(3)} * sin(uWT * ${(W.hz * 0.7).toFixed(3)} + ph * 1.7) * (0.4 + g);
          wposW.xz += (uWDir * lean + vec2(-uWDir.y, uWDir.x) * side) * bladeH * k;
          wposW.y -= 0.5 * lean * lean * bladeH * k;
          vGust = g * k;
          ${press ? `// (13, 34) boots and knee push the blades flat and outward; they spring back slowly after
          float pr = 0.0; vec2 pd = vec2(0.0);
          for (int i = 0; i < 16; i++) { vec4 c = uPress[i]; if (c.w <= 0.0) continue;
            vec2 d = base.xz - c.xy; float dl = length(d) + 1e-4;
            float w = c.w * (1.0 - smoothstep(c.z * 0.55, c.z * 1.5, dl));
            if (w > pr) { pr = w; pd = d / dl; } }
          if (pr > 0.0) {
            float hh = max(wposW.y - base.y, 0.0);
            wposW.xz += pd * pr * 0.9 * hh;
            wposW.y = base.y + hh * (1.0 - 0.82 * pr);
            vGust -= 0.35 * pr * k; } ` : ""}}
        mvPosition = viewMatrix * wposW;
        gl_Position = projectionMatrix * mvPosition;`)
        .replace("#include <worldpos_vertex>", "vec4 worldPosition = wposW;\n vWP = wposW.xyz;");
    } else {
      sh.vertexShader = sh.vertexShader.replace("#include <worldpos_vertex>", `#include <worldpos_vertex>
        { vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
          #endif
          vWP = (modelMatrix * wp).xyz; }`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWP;\nvarying float vGust;\nuniform vec3 uBounce;\n${CLOUD_GLSL}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        { float cs = 1.0 - cloudSh(vWP); reflectedLight.directDiffuse *= cs; reflectedLight.directSpecular *= cs; }
        ${opts.bounce ? `// (57) light bounced up off the sunlit grass and dirt onto downward-facing sides
        { vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (clamp(-wn.y, 0.0, 1.0) + 0.25 * (1.0 - abs(wn.y))) * (1.0 - 0.6 * cloudSh(vec3(vWP.x, 0.0, vWP.z))); }` : ""}`);
    if (W) sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n diffuseColor.rgb *= 1.0 + ${W.sheen.toFixed(3)} * vGust; diffuseColor.rgb += vec3(0.04, 0.05, 0.0) * vGust;`);
    opts.extra?.(sh);
  };
};
