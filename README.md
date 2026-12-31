# What If IShowSpeed Became President for One Day?

A 49-second vertical comedy short, made as a real 3D scene **entirely in code** with three.js and [Remotion](https://www.remotion.dev/). This repo holds the code, the script, the shot list, the captions and the editing style.

![Six shots from the finished video](docs/images/cover.jpg)

| | |
|---|---|
| **Length** | 49 seconds, 28 shots |
| **Size** | 1080x1920 (vertical), 30 fps |
| **Cast** | IShowSpeed, Trump, MrBeast, Elon Musk, Ronaldo, Messi, a robot butler |
| **Sets** | The Oval Office, the White House lawn, a money vault |
| **Made with** | three.js, Remotion, Blender, Python |
| **AI video generator** | None. Every frame is rendered from the 3D scene |

**Jump to:** [The story](#the-story) · [How it was made](#how-it-was-made) · [Run it](#run-it) · [Editing style](docs/STYLE.md) · [Script and shot list](docs/EPISODE.md) · [Titles and post captions](docs/POSTING.md) · [Subtitles](docs/captions.srt)

## The story

### 1. The hook
> What if IShowSpeed became president for one day? Trump hands him the keys.<br>
> **Trump:** "Just don't touch the red button."

![Speed in the president's chair, the keys, and Trump's warning](docs/images/1-hook.jpg)

The warning is the promise of the whole video: you now want to see that button pressed.

### 2. The SUI law
> Speed's first law: nobody says hello anymore. Everybody has to say, **"SUI!"**

![Speed stamps the SUI law and everyone jumps](docs/images/2-sui-law.jpg)

This sets up the running gag. One person will obey the law and another will break it.

### 3. MrBeast gets the money
> He puts MrBeast in charge of the money.<br>
> **MrBeast:** "Everybody gets a million dollars!"<br>
> By lunch, America is broke.

![The vault, the flying cash, the crowd](docs/images/3-mrbeast.jpg)

### 4. Elon rents the lawn
> So Speed rents the front lawn to Elon Musk, and Elon parks a rocket on it.<br>
> **Elon:** "I'll just leave this here."

![The handshake, the rocket landing, Elon beside it](docs/images/4-elon.jpg)

America is broke, so Speed needs rent. Each scene causes the next one.

### 5. Ronaldo flies in
> Ronaldo sees it on the news and flies in.<br>
> **Ronaldo:** "SUI!"<br>
> So Speed makes him vice president.

![Ronaldo falls from the sky, lands the SUI and gets the job](docs/images/5-ronaldo.jpg)

### 6. Messi breaks the law
> Then Messi walks in.<br>
> **Messi:** "Hello."<br>
> He broke the law! Speed panics, dives behind the desk...

![Messi walks in and says hello, Speed dives](docs/images/6-messi.jpg)

### 7. The red button
> ...and hits the red button. Everybody drops to the floor, but nothing blows up.

![Speed hits the button and everyone drops](docs/images/7-button.jpg)

The music almost disappears here. The silence makes the next joke land.

### 8. Diet Coke
> A butler walks in with one Diet Coke. That's all the button does. It orders Diet Coke. Then Trump comes back, takes his keys, and drinks it.

![The robot butler, the can, Trump drinking](docs/images/8-diet-coke.jpg)

### 9. The ending
> Should Speed get a second day? Comment **"SUI!"**

![Speed asks the question and all six do the SUI](docs/images/9-ending.jpg)

## How it was made

1. **Script.** One question, one warning, one running gag. Every scene causes the next.
2. **Voice.** One narrator and a different stock voice for each character. No real person's voice was cloned.
3. **Timing.** Each word's start and end frame is saved, and every action lands on its word.
4. **Sets.** The three places are built from code, with one main light direction in each and real shadows.
5. **Movement.** Moves were described in text, turned into human motion with NVIDIA Kimodo, then fitted to each character. Hands reach the real position of each object.
6. **Camera.** All 28 shots are written in one file. The camera is already moving on the first frame of every shot.
7. **Captions.** One or two words at a time, white with a black outline, placed so they stay off faces.
8. **Sound.** 103 recorded effects are placed on exact frames, with one quiet music bed under the voice.

## About the pictures

The pictures above are from the finished video, which uses third-party character models. **Those models are not in this repo**, because their licences don't clearly allow sharing them. The code draws simple stand-in characters instead, with the same motion, cameras and sets:

![The same shots drawn with the stand-in characters](docs/images/stand-ins.jpg)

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
| `docs/POSTING.md` | Titles, description, post captions and hashtags |
| `docs/captions.srt` | Subtitle file, ready to upload |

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
