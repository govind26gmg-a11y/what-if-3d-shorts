// full video: node scripts/render.mjs [out.mp4] [scale] [first-last]     CHROME=/path/to/chrome uses your own browser
// Frames are rendered one at a time on purpose: two heavy WebGL pages at once made shadows and textures flicker.
import { bundle } from "@remotion/bundler"; import { renderMedia, selectComposition } from "@remotion/renderer"; import path from "node:path"; import fs from "node:fs";
const [out = "out/episode.mp4", scale = "1", range] = process.argv.slice(2), browserExecutable = process.env.CHROME || null, chromiumOptions = { gl: "angle" }; fs.mkdirSync(path.dirname(out), { recursive: true });
const noAudio = !fs.existsSync("public/voice.wav"); if (noAudio) console.log("public/voice.wav not found: rendering without sound (see docs/ASSETS.md)");
const inputProps = { noAudio }, serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") }), composition = await selectComposition({ serveUrl, id: "Episode", browserExecutable, chromiumOptions, inputProps, timeoutInMilliseconds: 280000 });
let last = -1; await renderMedia({ composition, serveUrl, inputProps, codec: "h264", crf: 16, outputLocation: out, browserExecutable, chromiumOptions, concurrency: 1, frameRange: range ? range.split("-").map(Number) : null, imageFormat: "jpeg", jpegQuality: 95, scale: Number(scale), timeoutInMilliseconds: 280000, onProgress: ({ progress }) => { const p = Math.floor(progress * 20) * 5; if (p !== last) console.log((last = p) + "%"); } });
console.log("done", out); process.exit(0);
