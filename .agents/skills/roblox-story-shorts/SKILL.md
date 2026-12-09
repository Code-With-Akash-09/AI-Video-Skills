---
name: roblox-story-shorts
description: Make narrated Roblox story Shorts ("In this world, everyone..." style, 9:16, ~50s) end to end inside Roblox Studio - story script, free local AI voiceover with word timings, assets from ForgeGUI or free Roblox Creator Store/catalog assets, a full world and cast built through the Roblox Studio MCP, and a timeline-driven cinematic (camera moves, animations, effects, captions) that the user records once with OBS. Use this whenever someone wants to make a Roblox story short, Roblox animation, Roblox cinematic, "in this world" video, faceless Roblox channel content, or asks Claude to build a scene in Roblox Studio and animate a camera through it, even if they don't say "skill" or name every tool.
compatibility: Needs the Roblox Studio MCP (Studio open with a place), ffmpeg, Python 3.10-3.12. ForgeGUI MCP is optional (custom assets); without it the skill uses free Roblox assets and code-drawn faces. Voice is free and local (Kokoro TTS + faster-whisper), no API key.
---

# Roblox Story Shorts

You are directing a ~50 second vertical story Short that is acted out by Roblox characters inside Roblox Studio. You write the story, voice it, gather the props/clothes/faces (custom ones from ForgeGUI, or free Roblox ones), build the set and cast in Studio, and script every shot as a timeline. The user's only manual job is to press Play and record with OBS.

Why this design: Roblox Studio can render beautifully but nothing in the MCP can record smooth footage (its recorder gives ~10 fps and stops at 30 s). So the cinematic is **deterministic** - every camera position, pose, number and effect is a pure function of the voiceover time `t`. That lets you preview choppy test takes yourself, and lets the user get a perfect 60 fps take in one go.

Read `references/gotchas.md` before you touch Studio. Every item in it cost real time the first time.

## The pipeline

Work through these phases in order, keeping a task list. Show the user the script and the asset list before spending any credits.

### 1. Story script (the hook decides everything)

Format that performs: **"In this world, [everyone has X]" → [one rule/cost] → [others waste it, funny/fast] → [one person is different, mocked] → [high-stakes moment] → [sacrifice/twist] → [one-line moral that echoes the opening]**. 15-18 short narration lines, 110-130 words, ~50 s. Give the world a **visible device** (a number over every head, a glowing mark, a timer) - it becomes the visual thread in every shot and is cheap to render with a BillboardGui.

Keep it to **one map** with 3-4 areas (e.g. town street, a hill, a lake) - every extra location multiplies build time. Write `script.md` with: title, the numbered narration under a `## Narration` heading (wrap the 1-2 words per line that should pop in the captions in `*asterisks*`, e.g. "Most kids are born with *nine*."), cast (name, age, look, outfit colours, device value), and sets. Show it to the user and get a yes before generating anything.

### 2. Voiceover + timings (free, local)

The voice runs locally and costs nothing: **Kokoro-82M** (Apache-2.0, runs on CPU) speaks each line, and **faster-whisper** finds the word timings.

One-time setup (Python 3.10-3.12): make a venv so the user's Python stays clean, e.g. `python -m venv ~/.roblox-shorts-venv`, then `<venv python> -m pip install kokoro-onnx soundfile faster-whisper`. The first run downloads the Kokoro model (~350 MB) to `~/.cache/kokoro`.

Run `<venv python> scripts/voiceover.py script.md --out . --names Leo,Mia`. It strips the asterisks before speaking, adds natural pauses between lines, and writes:
- `vo.mp3` / `vo.wav`
- `vo_timing.json` (per line and per word)
- `CineCaps.lua` (2-3 word caption chunks; marked words and names in CAPS, which the template colours yellow)

A 120-word script takes about a minute on a laptop CPU.

Voices: `am_michael` (warm storyteller, default), `am_onyx` (deep), `am_fenrir`, `bm_george` (British narrator), `af_heart` (female). Blend voices with `--voice "am_michael:0.6,am_onyx:0.4"`, and list all 54 with `--list-voices`. `--speed` defaults to 1.12 (Shorts pace); aim for a total of 45-55 s. If the user prefers their own voice, they record it, and you transcribe it with faster-whisper (`word_timestamps=True`) into the same `vo_timing.json` shape.

The timings are the backbone: every shot starts on a line's start time.

### 3. Assets: ForgeGUI or free

Check which route you are on: if ForgeGUI tools are available (e.g. `publication_connections_list` works) and the user is happy to spend Forge credits, use **Route A**. Otherwise use **Route B**, which costs nothing. You can also mix them, e.g. free props with Forge faces. Tell the user which route you are taking. Save every asset id in `assets.json` as you go.

#### Route A: custom assets with ForgeGUI

Call `publication_connections_list` and pick the `active` Roblox connection. Then fire everything in parallel (jobs run in the background, about 1 min each):

- **3D props:** `generation_model_3d` with `delivery: {mode: "publish", platform: "roblox", connection_id}` and `game_style: "Roblox stylized low-poly, clean shapes, vibrant colors"`. 5-8 props that dress the sets (buildings, trees, the key story object). Describe a single centred object.
- **Clothing:** `generation_image` type `clothing_shirt` / `clothing_pants` (585x559 classic templates). One per main character, in distinct colours so viewers can track who is who.
- **Faces:** `generation_image` type `mixed`, prompting for "only eyes, eyebrows and mouth on a transparent background" and listing 6 expressions (laugh, scared, determined, smile, sad, shocked). It returns a **3x2 sheet per image**; crop it with `scripts/crop_faces.sh` and put the uploaded ids in `Kit.Faces`.
- **Story decals** (cracks, glows, symbols): `generation_image` type `mixed`.
- **Music:** `generation_music`, length = VO length + 10 s, describing the emotional arc in the order it happens.
- **SFX:** `generation_sound_effect` for the 3-5 story beats (impact, magic chime, whoosh).

Poll `generation_status` / `publication_status` until published asset ids appear, then download the previews and audio locally.

Images that Forge can't publish (cropped faces, edited decals) go up through Studio's `upload_image`, which only accepts http URLs. Serve the folder with `python -m http.server 8765 --bind 127.0.0.1` in the background, upload `http://127.0.0.1:8765/<file>`, then stop the server. Fresh uploads take a few minutes before they render ("Asset content representation is being generated"). If Forge reports `insufficient_credits`, stop paid calls and tell the user (https://forgegui.com/plans).

#### Route B: free Roblox assets (no Forge)

- **3D props:** Studio's `search_asset` with `scope: "creator_store"`, `assetType: "Model"`, `priceFilter: "free"`. Search by style plus object ("low poly snowy cabin", "stylized pine tree", "wooden dock"). Prefer packs that share one art style so the map looks consistent; check each result's `thumbnailUrl` before inserting. Insert with `insert_asset` into `ServerStorage.PropLibrary`. Then **delete every Script, LocalScript and ModuleScript inside free models** (they can carry junk or malicious code), anchor all parts, and scale and place them exactly as in step 4. If an insert fails, take the next result.
- **Clothing:** Roblox catalog Classic Shirts and Pants by keyword, e.g. `https://catalog.roblox.com/v1/search/items/details?Category=Clothing&Subcategory=ClassicShirts&Keyword=puffer%20jacket&Limit=10` (and `Subcategory=ClassicPants`). Pass the numeric ids to `Kit.make` as `shirtId` / `pantsId`. Space catalog calls a couple of seconds apart (it rate-limits). Or skip clothing and use bold body colours.
- **Faces:** install `assets/DrawFace.lua` as `ReplicatedStorage.DrawFace` and leave `Kit.Faces` empty. Every `Kit.setFace(model, "scared")` then draws a crisp classic face in code, with 6 expressions and no uploads.
- **Story decals:** build them from parts (thin neon or ice-coloured slabs make cracks, a neon sphere makes a glow), or find an image with `search_asset` `assetType: "Image"`.
- **Music and SFX:** these play in the edit, not in Roblox, so they must be local files. Ask the user to drop free tracks into `audio/` (YouTube Audio Library, Pixabay Music and Freesound are free), or make the preview with the voice only and leave music for their editor.

### 4. Build the world in Studio

`list_roblox_studios` → use the id (it can change after Studio reconnects; re-list on "not connected"). Build in small `execute_luau` chunks with `task.wait()` between them, and check each step with `screen_capture` (move the camera a little between captures - identical parameters can return a cached image).

1. **Terrain** - snow/grass plate, roads, hills (`FillWedge` ramps rounded with `FillBall`), water features. For a hole in ice/ground: fill **Air first, then Water** - water won't overwrite solid voxels.
2. **Lighting** - ClockTime ~16.5 (golden hour), Atmosphere with haze, Bloom, ColorCorrection named `Grade`, SunRays, a disabled DepthOfField. (`Lighting.Technology` can't be set from the MCP; tell the user to set it to Future in Properties if it isn't.)
3. **Props** - `InsertService:LoadAsset(id)` into `ServerStorage.PropLibrary`, anchor everything, then `Model:ScaleTo()` to real size (Forge models arrive ~1 stud). Place one of each in a row and screenshot to learn which way each faces before laying out the map. Put the map in `Workspace.World`, name the story-relevant pieces (`RoofHouse`, `Dock`, `IceLid`...), and give anything characters stand on (docks, roofs, lids, floors) the attribute `Walkable = true` so the template's ground raycast includes it.
4. **Cast** - install `assets/CastKit.lua` as `ReplicatedStorage.CastKit` (and `assets/DrawFace.lua` as `ReplicatedStorage.DrawFace` - always install it, it is the fallback whenever an expression has no image) and build characters with `Kit.make(name, {hair, hat, shirt | shirtId, pants | pantsId, skin, height, lives, face})` into `Workspace.Cast`. Hair/hat ids: search the catalog (`https://catalog.roblox.com/v1/search/items/details?Keyword=...&CreatorName=Roblox&Limit=10`, rate-limited - space the calls). Avoid hair that covers the face; check a lineup screenshot.
5. **Animations** - Roblox defaults cover idle/walk/run/jump/fall/sit/cheer/point (ids in `references/gotchas.md`). For story-specific acting use Studio's `generate_animation` with a vivid one-sentence prompt and `instance_path` of a cast rig ("kneel and reach down into the water, grab, pull back"). Record each published id.

### 5. The cinematic

On Route A fill `Kit.Faces` in CastKit with the uploaded face ids (Route B: leave it empty), add your custom animation ids to `ANIM` (and one-shots to `NOLOOP`), set `END_T` and the sad-beat window `SAD_FROM`/`SAD_TO`. Then copy `assets/Cinematic.template.lua`. It contains the engine (helpers, placement, animation cache, life-tag styling/pops with the UIScale fix, effects, snow, captions, colour grade, countdown slate, main loop) and two example shots. You write only the `shot(t0, enter, update)` list.

For each narration line, plan 1-2 shots in `shots.md` first (time, what we see, camera move, characters, events), then code them. Rules that make it look professional:

- **Every shot sets all of its own state in `enter`** (who is visible via `show{}`, positions, faces, tag values/styles, prop states, DOF). Shots must not depend on the previous shot - that is what makes `CineStartAt` previews and re-records reliable.
- **Every motion is a function of `lt`** (time since shot start): `camPath(fromPos, toPos, fromLook, toLook, smooth(lt/d))`, `put(name, x, z, yaw, y)` per frame, `once("key", fn)` for one-off events (pops, bursts, breaking things).
- **Frame for the centre 9:16 strip** of a 16:9 viewport - keep the subject on the look-at point. Base close-ups on `headPos(name)` and the character's `LookVector`, not hard-coded coordinates, so the camera is always in front of the face.
- Cut on the narration: line starts are shot starts; land the visual beat (a number dropping, a splash) on the stressed word's timestamp from `vo_timing.json`.
- Vary shot size: aerial establishing → mid → close-up on faces/numbers. Move the camera in almost every shot (push-in, orbit, dolly, track); add `shake` only on impacts.

Install it with the Studio `multi_edit` tool (create `StarterPlayer.StarterPlayerScripts.Cinematic` as a LocalScript, first edit with empty `old_string`); put the captions module from step 2 in `ReplicatedStorage.CineCaps`. Later fixes are small `multi_edit` replacements - keep your local copy in sync.

Workspace attributes drive it: `CineStartAt` (seconds), `Countdown` (seconds of black slate), `ShowCaptions`, `CineSpeed`.

### 6. Preview and polish loop

1. `start_stop_play` → `video_capture` start → wait with a **Server** `execute_luau` (`task.wait(29)`) → stop capture → stop play. Never run Client `execute_luau` during a take (it resets the camera).
2. The capture is capped at 30 s, so preview in halves: `CineStartAt=0` then `CineStartAt=<mid>` with `Countdown=4`.
3. `bash scripts/make_preview.sh preview.mp4 vo.mp3 music.mp3 "takeA.mp4:0" "takeB.mp4:25.4" -- "crack.mp3@25.8@0.9"` finds the end of each black slate, crops 9:16, joins the halves, mixes VO + music + SFX cues, and writes `preview_sheet.png`. (Copy takes out of the Roblox capture folder first. On Windows Git Bash, pass Windows-style paths to Python.) Read the sheet like a director: subject centred? faces visible? device readable? anything clipping through props? Fix, re-record only the affected half.
4. Two or three passes is normal. Send the user the preview mp4 (it is choppy - say so).

### 7. Hand-off for the real take

Set `CineStartAt=0`, `Countdown=5`, `ShowCaptions` per the user's preference (off if they caption in their editor), save the place (`save_place`). Tell the user exactly:

1. Press Play in Studio, start OBS during the countdown (record the Studio window or full screen at 60 fps).
2. In the editor, cut at the frame where black turns into the first shot - that is t = 0 of `vo.mp3`.
3. Crop to the centre 9:16, drop in `vo.mp3`, the music and SFX at the cue times you list.

Deliver: `script.md`, `vo.mp3`, `vo_timing.json`, any music/SFX files, `assets.json`, the cinematic source, the preview, and a short list of known rough spots.

## Files in this skill

- `references/gotchas.md` - Studio/MCP/Forge pitfalls and their fixes, default animation ids, coordinate conventions. **Read first.**
- `references/shot-recipes.md` - camera and event recipes for common story beats (hook aerial, number close-up, mockery over-the-shoulder, stunt, fall, sacrifice, reveal, ending pull-back).
- `assets/CastKit.lua` - character factory (classic head, image or drawn faces, clothing templates or catalog ids, life-number tag, ground placement).
- `assets/DrawFace.lua` - free code-drawn classic faces (smile, laugh, sad, scared, determined, shocked).
- `assets/Cinematic.template.lua` - the timeline engine with two example shots.
- `scripts/voiceover.py` - free local TTS (Kokoro) + Whisper word timings → `vo.mp3`, `vo_timing.json`, `CineCaps.lua`. Uses `scripts/vo_common.py`.
- `scripts/crop_faces.sh` - cut a Forge 3x2 face sheet into six 512px transparent face decals.
- `scripts/make_preview.sh` - turn MCP takes into a synced 9:16 preview with audio and a contact sheet.
