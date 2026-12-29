# Jom Belajar Nombor 1–10 Bersama Auni!

A 3D animated counting film for preschoolers in Bahasa Melayu (1920×1080, 24 fps, ~116 s).
Every shot is real 3D geometry with one rigged character, rendered with Three.js.

| Path | What it is |
|---|---|
| `tools/sculpt.py` | Sculpts Auni (head, hands, clothes, hair strands) as 3D volumes and exports `assets/auni.*` |
| `tools/voice.py`, `tools/retime.py` | Malay voice-over, transcription check, word timings and lip-sync → `voice.wav`, `timeline.json` |
| `tools/import_voice.py`, `tools/lipsync.py` | Swaps in a recorded voice-over of `skrip/skrip-elevenlabs.txt` and re-times the scenes and lip-sync to it |
| `tools/music.py` | Original music and sound effects, mixed under the voice → `mix.wav` (`--no-voice` → `music_fx.wav`) |
| `src/auni.js` | Character rig: skin, eyes, lids, lips, hair, arm IK, fingers |
| `src/props.js`, `src/worlds.js` | Counting objects, 3D numbers; classroom, garden, sea, sky, night sky |
| `src/director.js` | Timeline: acting, gaze, cameras, counting sync, transitions. **Edit this to change scenes** |
| `src/stage.js` | Lighting and film post-processing |
| `tools/render.cjs` | Headless frame renderer (resumable; run several copies in parallel) |

## Rebuild

```sh
npm i three esbuild playwright
npx esbuild src/main.js --bundle --minify --outfile=build/main.js
for i in 1 2 3; do node tools/render.cjs 1920 1080 24 build/frames $i & done; wait
ffmpeg -framerate 24 -i build/frames/%05d.jpg -i assets/mix.wav -c:v libx264 -crf 17 -preset slow \
  -pix_fmt yuv420p -c:a aac -b:a 224k -movflags +faststart -shortest auni.mp4
```

Regenerating the character or audio also needs Python with `numpy scipy scikit-image soundfile sherpa-onnx`, plus the
`supertonic-3` and `whisper-small` model archives from the sherpa-onnx GitHub releases.

## Credits

Voice: recorded with ElevenLabs (the first version used Supertonic 3, which `voice.py` still generates). Lettering: Fredoka (SIL OFL). 3D engine: Three.js (MIT). Music and effects are original.
