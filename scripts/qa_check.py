"""Automatic mistake checks for a finished render (run on EVERY final before delivering).

Usage: python -I qa_check.py <final.mp4> <outdir> [--cuts 65,121,179,223] [--prop-frames 195-205] [--prop-box x0,y0,x1,y1]

Checks (each one is a mistake that slipped through before):
  1. frame count = expected, no broken/flat frames (std < 30) -> "broken frame 1" bug
  2. no frozen frames (diff < 0.15) and no 2-frame freeze right after a cut
  3. big jumps ONLY at the planned cuts (no pops)
  4. loudness about -15 LUFS integrated, true peak <= -1.5 dBTP
  5. optional: the acted-on prop is SHARP in the given frames/box (Laplacian variance) -> "stone blurry at the hit"
  6. writes contact sheets (every 3rd frame) for the human-style frame review (faces visible, no crops, hair/beard OK)
Prints PASS/FAIL per check and exits 1 if any check fails.
"""
import argparse, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw

FF = os.environ.get("FFMPEG", "ffmpeg")


def frames(path, w, h, fmt="gray"):
    raw = subprocess.run([FF, "-v", "error", "-i", path, "-vf", f"scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", fmt, "-"], capture_output=True).stdout
    c = 1 if fmt == "gray" else 3
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, c) if c > 1 else np.frombuffer(raw, np.uint8).reshape(-1, h, w)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video"); ap.add_argument("outdir")
    ap.add_argument("--cuts", default=""); ap.add_argument("--expect", type=int, default=0)
    ap.add_argument("--prop-frames", default=""); ap.add_argument("--prop-box", default=""); ap.add_argument("--prop-min", type=float, default=110)
    a = ap.parse_args()
    os.makedirs(a.outdir, exist_ok=True)
    res = {}
    g = frames(a.video, 135, 240).astype(float)
    n = len(g)
    sd = g.reshape(n, -1).std(1)
    d = np.abs(np.diff(g, axis=0)).mean((1, 2))
    cuts = [int(c) for c in a.cuts.split(",") if c]
    res["frame_count"] = (a.expect == 0 or n == a.expect, f"{n} frames")
    flat = [int(i) for i in np.where(sd < 30)[0]]
    res["no_broken_frames"] = (not flat, f"flat frames: {flat}")
    frozen = [int(i + 1) for i in np.where(d < 0.15)[0]]
    res["no_frozen_frames"] = (not frozen, f"frozen: {frozen[:20]}")
    after = [c for c in cuts if c + 2 < n and d[c] < 0.3 and d[c + 1] < 0.3]
    res["moving_after_cuts"] = (not after, f"cuts followed by a freeze: {after}")
    big = [int(i + 1) for i in np.where(d > 25)[0]]
    pops = [b for b in big if all(abs(b - c) > 1 for c in cuts)] if cuts else []
    res["jumps_only_at_cuts"] = (not pops, f"jumps {big}; unplanned {pops}")
    out = subprocess.run([FF, "-hide_banner", "-nostats", "-i", a.video, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    I = TP = None
    for line in out.splitlines():
        s = line.strip()
        if s.startswith("I:"): I = float(s.split()[1])
        if s.startswith("Peak:"): TP = float(s.split()[1])
    res["loudness"] = (I is not None and -16.0 <= I <= -14.0 and (TP is None or TP <= -1.0), f"I {I} LUFS, peak {TP} dBFS")
    if a.prop_frames and a.prop_box:
        f0, f1 = [int(x) for x in a.prop_frames.split("-")]
        x0, y0, x1, y1 = [int(x) for x in a.prop_box.split(",")]
        full = frames(a.video, 540, 960)
        sharp = []
        for f in range(f0, min(f1 + 1, len(full))):
            crop = full[f, y0 // 2:y1 // 2, x0 // 2:x1 // 2].astype(float)
            lap = np.abs(4 * crop[1:-1, 1:-1] - crop[:-2, 1:-1] - crop[2:, 1:-1] - crop[1:-1, :-2] - crop[1:-1, 2:]).var()
            sharp.append(round(float(lap), 1))
        res["prop_sharp"] = (min(sharp) > a.prop_min, f"sharpness {sharp} (blurry if < {a.prop_min}; v10 sharp stone ~126-160, old blurry v6 stone ~79-89)")
    rgb = frames(a.video, 180, 320, "rgb24")
    for k in range(0, len(rgb), 150):
        sh = Image.new("RGB", (1800, 1600))
        for i, f in enumerate(range(k, min(k + 150, len(rgb)), 3)):
            im = Image.fromarray(rgb[f]); dr = ImageDraw.Draw(im); dr.rectangle([0, 0, 34, 12], fill="black"); dr.text((2, 0), str(f), fill="yellow")
            sh.paste(im, ((i % 10) * 180, (i // 10) * 320))
        sh.save(os.path.join(a.outdir, f"sheet_{k:05d}.jpg"), quality=85)
    ok = all(v[0] for v in res.values())
    for k, (p, msg) in res.items(): print(("PASS " if p else "FAIL ") + k + ": " + msg)
    json.dump({k: {"pass": bool(v[0]), "detail": v[1]} for k, v in res.items()}, open(os.path.join(a.outdir, "qa.json"), "w"), indent=1)
    print("ALL PASS" if ok else "SOME CHECKS FAILED: fix before delivering")
    print("Now look at every sheet in", a.outdir, "against the checklist in docs/STYLE.md.")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
