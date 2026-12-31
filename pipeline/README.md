# Motion pipeline

These are the working scripts from the episode, kept as a reference. They need your own rigged character, [Blender](https://www.blender.org/) and [Kimodo](https://github.com/nv-tlabs/kimodo) with its [Qwen adapter](https://github.com/ubaada/kimodo-qwen-adapter).

1. `motion/jobs.json`: a text description of each move, with key poses from `motion/poses.py`
2. `motion/gen.py jobs.json`: turns the text into motion (saved in `motion/raw`)
3. `rig/build_motion.py`: moves it onto a character, locks the feet and writes `public/motion`
4. `rig/export_char.py`: exports the character to `public/chars`

`motion/clips.json` says which clip each character uses. Run the Blender scripts like this:

```bash
blender -b -P pipeline/rig/build_motion.py -- my_character.blend speed
```
