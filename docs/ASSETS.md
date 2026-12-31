# Assets you add yourself

These files are not in the repo because their licences don't clearly allow sharing them. Everything works without them: you get stand-in characters and a silent video. Check the licence of anything you add, especially before a public or paid post.

## Characters: `public/chars/<name>.glb`

Names: `speed`, `trump`, `beast`, `elon`, `ronaldo`, `messi`, `robot`, `man` (the crowd). Add one or all of them; any that are missing use the stand-in.

- Metres, standing on y = 0, facing +z.
- The skeleton must have the same bone names, axes and rest pose as `public/skeletons/<name>.json`.
- The motion files are fitted to those exact proportions. For a model with a different build, make new motion with `pipeline/rig/build_motion.py`.
- `FACE` in `src/episode/cast.ts` holds the eye and mouth positions of the original models. Change it to fit yours.

`public/props/can.glb` replaces the plain drinks can.

## Voice: `public/voice.wav`

48 kHz, starting on frame 0. `src/episode/words.json` holds `[word, first frame, last frame]`. `src/episode/jaw.json` holds how far the mouth is open on each frame, from 0 to 1.

## Sound effects

`audio/mix.py` reads them from the folder in `SFX`:

```bash
SFX="/path/to/sounds" python3 audio/mix.py
```

It needs numpy and ffmpeg (or set `FFMPEG` to its path), and writes `audio/mix_v1.wav`.

| Folder inside `SFX` | Source |
|---|---|
| `Stone Test 10s/impact/Audio` | [Kenney Impact Sounds](https://kenney.nl/assets/impact-sounds) (CC0) |
| `Stone Test 10s/rpg/Audio` | [Kenney RPG Audio](https://kenney.nl/assets/rpg-audio) (CC0) |
| `Gimli Glider/Freesound` | Freesound. The number at the start of each file name in `mix.py` is its Freesound ID. Check each licence there |
| `anime-hillside` | Any birds and soft wind loops, named `birds.mp3` and `wind-bed.mp3` |
| `Speed Shoes/music` | "Dark Tension Atmosphere" by Universfield, Pixabay 516336 |

## Included textures: `public/tex`

All from Poly Haven (CC0): lacquered_cherry_wood, old_wood_floor, rough_linen, cotton_jersey, white_plaster_rough_01, beige_wall_001, dirty_carpet, leafy_grass, brushed_concrete, concrete_pavement, kloofendal_48d_partly_cloudy_puresky.
