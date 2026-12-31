import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, getInputProps, delayRender, continueRender, cancelRender } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree, useFrame } from "@react-three/fiber";
import { EffectComposer, EffectPass, RenderPass } from "postprocessing";
import { LensBlur, FinalEffect } from "./engine/post";
import { loadTex } from "./episode/tex";
import { loadCast, type Cast } from "./episode/cast";
import { Stage, type SetName } from "./episode/stage";
import { Show, shotAt } from "./episode/plan";
import WORDS from "./episode/words.json";

export const FRAMES = 1470;
type Look = { set: SetName; pos: number[]; at: number[]; fov: number; door?: number; vault?: number; crush?: number };
/** list: check pictures only, frame i of the job shows video frame list[i]. cam: a test camera that replaces the shot's own */
const P = getInputProps() as { noAudio?: boolean; looks?: Look[]; list?: number[]; cam?: Record<string, number[]> };
const useF = () => { const f = useCurrentFrame(); return P.list ? P.list[Math.min(f, P.list.length - 1)] : f; };

const Inner: React.FC<{ cast: Cast }> = ({ cast }) => {
  const f = useF(); const { camera, scene, gl } = useThree();
  const { stage, show } = useMemo(() => { gl.toneMapping = THREE.NoToneMapping; gl.shadowMap.type = THREE.PCFShadowMap; const st = new Stage(gl, scene); return { stage: st, show: new Show(st, cast) }; }, [gl, scene, cast]);
  const fx = useMemo(() => ({ lens: new LensBlur({ maxCoC: 22, nearScale: 1.0 }), fin: new FinalEffect() }), []);
  const composer = useMemo(() => { const c = new EffectComposer(gl, { multisampling: 4, frameBufferType: THREE.HalfFloatType }); c.addPass(new RenderPass(scene, camera)); c.addPass(new EffectPass(camera, fx.lens.pre)); c.addPass(new EffectPass(camera, fx.lens.main)); c.addPass(new EffectPass(camera, fx.fin)); return c; }, [gl, scene, camera, fx]);
  useFrame((_, d) => { const s = gl.getSize(new THREE.Vector2()); composer.setSize(s.x, s.y); composer.render(d); }, 1);
  const cam = camera as THREE.PerspectiveCamera, L = P.looks?.[f]; cam.near = 0.05; cam.far = 4000;
  if (L) { stage.light(L.set); stage.update(f, { crush: L.crush ?? 0, door: L.door ?? 0, vault: L.vault ?? 0 }); cam.position.fromArray(L.pos); cam.fov = L.fov; cam.updateProjectionMatrix(); cam.lookAt(new THREE.Vector3().fromArray(L.at)); cam.updateMatrixWorld(true); fx.lens.focus = 5; fx.lens.cInf = 0; }
  else {
    const o = show.frame(f), s = shotAt(f), T = P.cam?.[f]; const c = T ? { pos: new THREE.Vector3(T[0], T[1], T[2]), look: new THREE.Vector3(T[3], T[4], T[5]), fov: T[6] } : o.cam;
    stage.light(s.set, new THREE.Vector3(c.look.x * 0.5, 0, Math.min(2, Math.max(-9, s.id === 12 ? -11 : s.id === 11 ? -7 : -3)))); stage.update(f, { crush: o.crush ?? 0, door: o.door ?? 0, vault: o.vault ?? 0 });
    // a hand-held camera's tiny slow float
    const t = f / 30 + s.id * 7, fl = 0.0022; cam.position.copy(c.pos); cam.fov = c.fov; cam.updateProjectionMatrix(); cam.lookAt(c.look); cam.rotateX(fl * (Math.sin(t * 1.3) + 0.5 * Math.sin(t * 2.7 + 1))); cam.rotateY(fl * (Math.sin(t * 1.1 + 2) + 0.5 * Math.sin(t * 2.3))); cam.updateMatrixWorld(true);
    fx.lens.focus = T ? c.look.distanceTo(c.pos) : Math.max(0.3, o.focus.clone().sub(c.pos).dot(cam.getWorldDirection(new THREE.Vector3()))); fx.lens.cInf = T ? 0 : o.blur;
    const k = o.shake !== undefined ? f - o.shake : -1; if (k >= 0 && k < 16) { const e = Math.exp(-k / 3.2); fx.fin.setShake(0.0045 * e * Math.sin(k * 1.4 + 1.2), 0.0035 * e * Math.sin(k * 1.25 + 0.4), 0.003 * e * Math.sin(k * 1.15 + 2), 0.014); } else fx.fin.setShake(0, 0, 0, o.shake !== undefined ? 0.014 : 0);
  }
  return <primitive object={stage.root} dispose={null} />;
};

// captions: one or two words, on the voice, never over a face (height set per shot)
type W = { t: string; a: number; b: number };
const CAPS: W[] = (() => { const w = WORDS as [string, number, number][], out: W[] = []; for (let i = 0; i < w.length; i++) { const [t, a] = w[i], n = w[i + 1]; const two = n && !/[.,!?:]$/.test(t) && (t + n[0]).length <= 9 && n[1] - a < 14 && shotAt(a).id === shotAt(n[1]).id; const last = two ? i + 1 : i, nx = w[last + 1]; const e = Math.min(nx ? nx[1] : 1470, w[last][2] + 9, shotAt(a).f1); out.push({ t: two ? t + " " + n[0] : t, a, b: Math.max(a + 4, e) }); if (two) i++; } return out; })();
const Caption: React.FC = () => { const f = useF(), c = CAPS.find((x) => f >= x.a && f < x.b); if (!c || P.looks) return null; const s = shotAt(f), k = Math.min(1, (f - c.a + 1) / 3), size = Math.min(104, 900 / (c.t.length * 0.62));
  return <div style={{ position: "absolute", left: 60, right: 60, top: s.cap * 1920 - 70, textAlign: "center", fontFamily: "'Arial Black', Arial, Helvetica, sans-serif", fontWeight: 900, fontSize: size, lineHeight: 1.1, color: "#fff", WebkitTextStroke: "18px #000", paintOrder: "stroke fill", transform: `scale(${0.88 + 0.12 * k})`, whiteSpace: "nowrap" } as React.CSSProperties}>{c.t}</div>; };

export const EpisodeScene: React.FC = () => {
  const [cast, setCast] = useState<Cast | null>(null); const [h] = useState(() => delayRender("textures and characters", { timeoutInMilliseconds: 230000 }));
  useEffect(() => { Promise.all([loadCast(), loadTex()]).then(([c]) => { setCast(c); continueRender(h); }).catch((e) => cancelRender(e)); }, [h]);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ filter: "saturate(1.12) contrast(1.05)" }}>
        {cast && <ThreeCanvas width={1080} height={1920} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance" }} camera={{ fov: 44, near: 0.05, far: 4000 }}><Inner cast={cast} /></ThreeCanvas>}
      </AbsoluteFill>
      <Caption />
      {!P.noAudio && <Audio src={staticFile("voice.wav")} />}
    </AbsoluteFill>);
};
