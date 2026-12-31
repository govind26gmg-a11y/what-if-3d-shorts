# What If 3D Shorts

The code behind a 49-second vertical comedy short: **"What If IShowSpeed Became President for One Day?"**

Everything is a real 3D scene written in code: three.js drawn inside [Remotion](https://www.remotion.dev/). The Oval Office, the White House lawn, the money vault, the rocket, the grass and the falling cash are all built from code. No AI video generator is used for the picture.

![Frames from the episode, drawn with the stand-in characters](docs/images/frames.jpg)

*These frames come straight from this repo. It ships with simple stand-in characters. The finished video uses third-party character models that can't be shared here.*

## What's inside

| Path | What it is |
|---|---|
| `src/episode/plan.ts` | **Start here.** All 28 shots: who does what on which word, and every camera move |
| `src/episode/actor.ts` | The character system: motion clips, hands that reach real objects, eye lines, fingers, blinks, a talking mouth |
| `src/episode/oval.ts`, `house.ts`, `vault.ts` | The three sets |
| `src/episode/props.ts` | Desk, red button, keys, stamp, cash, rocket, smoke |
| `src/episode/mannequin.ts` | The stand-in characters |
| `src/engine/` | Trees, wind, cloud shadows, lens blur, colour grade |
| `src/Scene.tsx` | Puts it together: camera float, impact shake, word captions |
| `public/motion/` | Body motion for each character |
| `audio/mix.py` | The sound mix: every effect placed on its exact frame |
| `pipeline/` | How the motion was made and moved onto the characters |
| `docs/STYLE.md` | The editing style, as rules you can follow |
| `docs/EPISODE.md` | The script and the shot list |

## Run it

You need [Node.js](https://nodejs.org/) 18 or newer. Rendering was tested on an Apple Silicon Mac.

```bash
npm install
```

Check a few frames (saved in `out/stills`):

```bash
npm run stills -- out/stills 40,310,600,1075 0.4
```

Render the full video (saved as `out/episode.mp4`):

```bash
npm run render
```

Render a quick, small test of the first two seconds:

```bash
npm run render -- out/test.mp4 0.3 0-59
```

Remotion downloads its own browser the first time. To use your own Chrome, put `CHROME="/path/to/chrome"` in front of the command.

## Add your own characters and voice

The repo runs without either. See [docs/ASSETS.md](docs/ASSETS.md) for the file names, the skeleton your models need and the sound list.

## Make your own episode

1. Write the script. Each scene should cause the next one.
2. Record the voice, then put each word's start and end frame in `src/episode/words.json`.
3. Change the shots in `src/episode/plan.ts`. Time every action to a word.
4. Check stills at the start, middle and end of each shot.
5. Render once, then run `python3 scripts/qa_check.py out/episode.mp4 out/qa` (needs ffmpeg, numpy and Pillow).

## Credits

- Based on the MIT-licensed `cartoon-3d-short` template by Mr omi
- Textures and sky: [Poly Haven](https://polyhaven.com/) (CC0)
- Body motion: generated with [NVIDIA Kimodo](https://github.com/nv-tlabs/kimodo)

## Licence

The code is under the MIT licence (see [LICENSE](LICENSE)). Remotion has [its own licence](https://www.remotion.dev/license), and some companies need a paid one.

This is a fan-made parody. It is not affiliated with or endorsed by anyone named or shown in it.
