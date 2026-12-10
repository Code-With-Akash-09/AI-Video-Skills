# Agent instructions (Videos project)

This project makes videos with AI agents. Everything an agent needs lives in `.agents/skills/`.

## Where things are

- **Skills:** `.agents/skills/<skill-name>/SKILL.md`
  - `ai-video-editor`: edits talking-head videos (cuts silences and mistakes, adds motion graphics)
  - `faceless-shorts`: narrated faceless Shorts/TikToks/Reels in code, free local voice
  - `blender-story-shorts`: Pixar-style 3D story videos in Blender
  - `roblox-story-shorts`: "In this world..." Roblox story Shorts in Roblox Studio
  - `stream-clips`: turns long streams into vertical clips with captions
  - `motion-styles`: **the style library** (62 motion-graphics styles + a clone-a-style workflow)
- **Styles:** `.agents/skills/motion-styles/styles/<style-slug>/STYLE.md` (index in `.agents/skills/motion-styles/SKILL.md`)
- **Clone a new style from screenshots:** `.agents/skills/motion-styles/clone-a-style.md`
- **Render & Voiceover helpers (Node.js):** `scripts/voiceover.mjs` (local Kokoro-82M for English + Edge Neural TTS via `msedge-tts` for Hindi and multilingual narration + word timings) and `scripts/render.mjs` (headless Chrome + `ffmpeg-static` MP4 export for any `motion-styles` HTML file)

## Rules

1. Before doing anything, find the skill that matches the request and read its `SKILL.md` fully. Follow it. Skills can run a one-time setup the first time; let them.
2. **Every video must use a style from `motion-styles`.**
   - If the user names a style, use it. Otherwise pick the best fit from the index in `.agents/skills/motion-styles/SKILL.md`, say which one you chose and why, and offer 2 or 3 alternatives.
   - Open `styles/<slug>/STYLE.md`, replace `{{TOPIC}}` (and `{{VOICEOVER_TIMING}}` if there is narration) and follow the prompt. Never invent or paraphrase a style prompt from memory.
   - When creating narrated videos (English via Kokoro-82M or Hindi/multilingual via Edge Neural voices such as `hi-IN-MadhurNeural` / `hi-IN-SwaraNeural`), generate the `.wav` + `.timing.json` with `scripts/voiceover.mjs` into `output/`, align `TL` and scene beats to the timing JSON, and pre-load the generated `.wav` in the HTML player (`voAudio = new Audio('/output/...')`) so voiceover + ducked SFX play immediately.
   - If the user wants a look that is not in the library, use the clone-a-style workflow.
3. Styles 01 to 07 are 16:9; styles 08 to 62 are 9:16 vertical. Match the format to the video (Shorts/Reels/TikTok are vertical).
4. Do not put real logos, brand names or real people in generated videos. Double-check facts and numbers shown on screen.
5. Ask the user before installing system software (ffmpeg, Python, Node, Blender, etc.) unless the skill's setup says it does it for them.
6. Work files and outputs go in an `output/` folder at the project root (create it if missing); do not write into `.agents/`.
