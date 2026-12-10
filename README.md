# AI Video Skills

A portable collection of AI agent skills for creating, editing, narrating, and rendering videos in code—works with **Claude Code**, **Antigravity**, **Codex**, **Gemini CLI**, **OpenCode**, **Cursor**, and **GitHub Copilot**.

## Included Skills

Everything lives in [`.agents/skills/`](.agents/skills/):

| Skill | What it does | Requirements |
|---|---|---|
| [`motion-styles`](.agents/skills/motion-styles/SKILL.md) | 62 code-drawn motion-graphics styles (16:9 & 9:16, Three.js 3D, kinetic type, hand-drawn, data, Shorts formats, overlays) + style cloning from screenshots | Browser (Chrome) + `npm install` for MP4 export |
| [`faceless-shorts`](.agents/skills/faceless-shorts/SKILL.md) | End-to-end narrated 9:16 Shorts (Deep Dive 3D, Night File 3D, Inside Out, Stick Story, Paper Atlas, Tall Tale 3D) with local Kokoro TTS + Whisper captions | Node 22+, Python 3.10+, ffmpeg, Chrome |
| [`ai-video-editor`](.agents/skills/ai-video-editor/SKILL.md) | Cuts silences and retakes from talking-head videos (English/Hindi) and adds code-drawn motion graphics | Python 3.10+, ffmpeg, Playwright |
| [`blender-story-shorts`](.agents/skills/blender-story-shorts/SKILL.md) | Automated 3D Pixar-style story videos in Blender with retargeted CC0 animations, captions, and voiceover | Blender 4.4+, ffmpeg, Python 3.10–3.12 |
| [`roblox-story-shorts`](.agents/skills/roblox-story-shorts/SKILL.md) | Timeline-driven Roblox Studio story cinematics via Roblox Studio MCP | Roblox Studio MCP, ffmpeg, Python 3.10–3.12 |
| [`stream-clips`](.agents/skills/stream-clips/SKILL.md) | Finds livestreams, detects highlights locally via Whisper + volume/chat spikes, and cuts vertical 9:16 clips | Python 3.10+, ffmpeg, deno/node |

---

## How Other Users Can Use These Skills

### Option 1: Install globally for all your projects

If you use the open `skills` CLI (`npx skills`), anyone can install directly from GitHub:

```bash
npx skills add Code-With-Akash-09/AI-Video-Skills
```

Or install a single skill (for example `motion-styles`):

```bash
npx skills add Code-With-Akash-09/AI-Video-Skills --skill motion-styles
```

Or clone this repository once and link all 6 skills into your local user directories (`~/.claude/skills`, `~/.agents/skills`, `~/.gemini/antigravity/skills`, `~/.codex/skills`, `~/.config/opencode/skills`):

```bash
git clone https://github.com/Code-With-Akash-09/AI-Video-Skills.git
cd AI-Video-Skills
npm run setup:skills:global
```

*(Pass `-- --copy` if you prefer copied folders instead of symlinks/junctions.)*

### Option 2: Use directly inside this repository

Clone the repo and open it in your AI coding agent:

```bash
git clone https://github.com/Code-With-Akash-09/AI-Video-Skills.git
cd AI-Video-Skills
```

- **Antigravity / Codex / OpenCode / Cursor:** Ready immediately—reads [`AGENTS.md`](AGENTS.md) and `.agents/skills/` automatically.
- **Gemini CLI:** Ready immediately—reads [`GEMINI.md`](GEMINI.md) + `AGENTS.md` + `.agents/skills/`.
- **GitHub Copilot:** Ready immediately—reads [`.github/copilot-instructions.md`](.github/copilot-instructions.md).
- **Claude Code:** Run the repo skill linker once (creates `.claude/skills` pointing to `.agents/skills`, works on macOS, Linux, and Windows):

  ```bash
  npm run setup:skills
  ```

  *(Or manually on macOS/Linux: `mkdir -p .claude && ln -s ../.agents/skills .claude/skills`.)*

Check skill status anytime with:

```bash
npm run check:skills
```

---

## Quick Setup for Voiceover & MP4 Rendering (`motion-styles`)

To generate narrated `motion-styles` MP4 videos using **only Node.js (20+) and Google Chrome** (no system `ffmpeg` or Python required):

```bash
npm install
```

This installs:
- `ffmpeg-static` — local `ffmpeg` binary inside `node_modules`
- `playwright-core` — headless Chrome frame capture
- `kokoro-js` — free local Kokoro-82M neural voice generator (English, downloads the ~86 MB quantized model once on first use)
- `msedge-tts` — neural TTS for Hindi (`hi-IN-MadhurNeural`, `hi-IN-SwaraNeural`) and multilingual voices with per-line pitch/rate control

### CLI helpers

1. **Generate voiceover audio + word timings (`scripts/voiceover.mjs`):**

   ```bash
   # From a JSON script:
   node scripts/voiceover.mjs --script output/script.json --out output/narration.wav --timing output/timing.json

   # Quick inline test (English Kokoro or Hindi Edge Neural):
   node scripts/voiceover.mjs --text "How big do black holes get?|Start with Earth." --out output/narration.wav
   node scripts/voiceover.mjs --voice hi-IN-MadhurNeural --text "हर हर महादेव!" --out output/narration.wav

   # List built-in narrator voices:
   node scripts/voiceover.mjs --list-voices
   ```

2. **Render any `motion-styles` HTML file to MP4 (`scripts/render.mjs`):**

   ```bash
   # Audio from built-in Web Audio SFX only:
   node scripts/render.mjs output/my-video.html

   # Mix voiceover narration over voiceover-ducked SFX:
   node scripts/render.mjs output/my-video.html --vo output/narration.wav --out output/my-video.mp4
   ```

> **Note for `faceless-shorts`, `ai-video-editor`, `blender-story-shorts`, `roblox-story-shorts`, and `stream-clips`:**
> Those skills include their own first-run setup scripts (`setup.sh` / `setup.py` / `streamclips setup`) and rely on system tools like Python, system `ffmpeg`, or Blender/Roblox Studio. Ask your agent to follow the skill's `SKILL.md` setup step.

---

## Example Prompts

Once opened in your agent, ask things like:
- *"Make a 9:16 short about black holes in the Cosmic Scale style, with spoken narration and MP4 output."*
- *"Edit my talking-head video `~/Desktop/raw.mp4`, cut silences and retakes, and add Clean Tech motion graphics."*
- *"Make a Deep Dive 3D faceless short: what happens if you never sleep?"*
- *"Clone the style from these 3 screenshots and build a 20-second short about compound interest."*

## Repository Layout

```text
.
├── AGENTS.md                 # Shared instructions for all agents
├── CLAUDE.md                 # Claude Code entry point
├── GEMINI.md                 # Gemini CLI entry point
├── .github/
│   └── copilot-instructions.md
├── .agents/
│   └── skills/               # All 6 self-contained agent skills
├── scripts/
│   ├── setup-skills.mjs      # Links .claude/skills and optional global installs
│   ├── voiceover.mjs         # Kokoro-82M local TTS + word timestamps
│   └── render.mjs            # Headless Chrome + ffmpeg-static MP4 renderer
├── output/                   # Generated HTML, WAV, and MP4 outputs (gitignored)
└── package.json
```
