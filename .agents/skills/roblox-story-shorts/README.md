# Roblox Story Shorts with Claude

Make "In this world..." Roblox story Shorts where Claude writes the story, voices it, gathers or generates the assets, builds the world in Roblox Studio and animates every camera move. You press Play and record.

## What you need
- **Claude Code** (terminal) or the **Claude desktop app** (Code tab)
- **Roblox Studio** with the **Roblox Studio MCP** connected (Studio → Assistant → MCP settings)
- Optional: **ForgeGUI** connector with your Roblox account linked (forgegui.com → Forge MCP) and some credits, for custom-made props, clothes, faces, music and SFX. Without it, Claude uses free Roblox Creator Store models, catalog clothing and code-drawn faces, and you add your own free music.
- **ffmpeg** and **Python 3.10-3.12** on your PATH
- **OBS** to record the final take
- The voice is **free and runs on your own computer** (Kokoro TTS + Whisper, no account or API key). Claude installs it into its own Python environment the first time, and downloads a ~350 MB voice model once.

## Option A: install the skill (recommended)
1. Download `roblox-story-shorts.skill`.
2. Claude desktop app: open the file and click **Save skill**. Claude Code: unzip it into `~/.claude/skills/roblox-story-shorts/`.
3. Open Roblox Studio on a **Baseplate**, then ask Claude:
   > make me a roblox story short about a world where everyone can see how many days they have left

## Option B: just paste the prompt
Open `PROMPT.md`, fill in your idea, and paste it into Claude.

## How a run goes (about 1-2 hours of Claude working)
1. Claude shows you the script, cast and asset list → you approve.
2. Claude gathers the props, clothes and faces (custom from Forge, or free Roblox assets), and Kokoro speaks the narration locally. Pick a voice: `am_michael` (default), `am_onyx` (deep), `bm_george` (British) or `af_heart` (female).
3. Claude builds the town, the characters and the animations, and checks everything with screenshots.
4. Claude scripts the shots, records choppy previews (Roblox's recorder is about 10 fps), and fixes framing.
5. You press **Play**, start **OBS** during the 5-second countdown, and stop it after the last shot.
6. In your editor: cut where the black screen ends, crop to 9:16, and add `vo.mp3`, the music and the SFX.

## Tips
- Restart Studio before the final take if the Output window says "Assistant plugin version changed".
- Turn captions on or off with the `ShowCaptions` attribute on Workspace.
- Re-record one part with `CineStartAt` (seconds) without changing anything else.
- Set **Lighting → Technology → Future** by hand. Claude can't change it.
