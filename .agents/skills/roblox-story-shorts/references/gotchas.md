# Gotchas (learned the hard way)

## Roblox Studio MCP

- **Recording:** `video_capture` records ~10 fps and stops at **30 s**. Fine for previews, never for the final video. Preview in halves using `CineStartAt`. Start recording right after `start_stop_play`, before the countdown ends.
- **Don't touch the client during a take.** Any `execute_luau` with `datamodel_type: "Client"` makes the Assistant reset `CameraType` to Custom. To wait, use a **Server** `execute_luau` with `task.wait(29)`.
- **Studio id changes** after Studio reconnects or reopens. On "studio_id is not connected", call `list_roblox_studios` again; the place and its contents are usually still there.
- **`screen_capture` can return a cached image** when called with the exact same camera parameters. Nudge the camera.
- **Plugin capability limits:** `Lighting.Technology` cannot be read or written ("lacking capability RobloxScript"). Ask the user to set Future lighting by hand.
- **No localhost HTTP from Studio:** `HttpService:GetAsync("http://127.0.0.1...")` is blocked by the Assistant allowlist. Install big scripts with `multi_edit` (create the script, first edit with `old_string: ""`). Keep the local file in sync after later edits.
- **`upload_image` needs http URLs.** Serve the folder with `python -m http.server 8765 --bind 127.0.0.1` (run in the background) and pass `http://127.0.0.1:8765/name.png`. New images take a few minutes to process before they render.
- **Console warning** "Assistant plugin version changed ... restart Studio" means the connection may drop. Tell the user to restart Studio before the final take.
- **Heavy builds:** do terrain and prop placement in chunks with `task.wait()`. Long single calls can freeze Studio and drop the MCP.

## Characters

- `Players:CreateHumanoidModelFromDescription(desc, R15)` works in Edit mode. Delete the `Animate` script, anchor the `HumanoidRootPart`, and drive the character yourself.
- **Default dynamic heads ignore face decals.** Make the real `Head` transparent, delete its `FaceControls`, weld a `Part` with a `SpecialMesh` (`MeshType = Head`, scale 1.25) and put a `Decal` named `face` on its Front. CastKit does this for you.
- **The rig joints are `AnimationConstraint`s**, so `Motor6D.C0` tricks fail ("Property is read only"). Pose with animations (built-in defaults or `generate_animation`) and move the whole model with `PivotTo`.
- **Facing:** at yaw 0 a character faces -Z. To face a target: `yaw = deg(atan2(-(tx-x), -(tz-z)))`.
- **Standing height:** root Y = ground + `Humanoid.HipHeight` + `HumanoidRootPart.Size.Y/2`. Raycast the ground against terrain plus any walkable props (dock, ice lid). For sitting, use the sit animation with root at about seat + 1.2.
- Hair that covers the face (long or anime hair) ruins close-ups. Check a lineup screenshot.
- Classic clothing: `Shirt.ShirtTemplate` and `Pants.PantsTemplate` accept the uploaded image id of a 585x559 template directly. Clothing can show grey for a few seconds while it loads, so screenshot again before you "fix" it.
- Animations play on anchored rigs from the client. Load one `Animator` track per character and animation and reuse it. Preload the ids with `ContentProvider:PreloadAsync`.

### Default animation ids (R15)
idle 507766388 · walk 913402848 · run 913376220 · jump 507765000 · fall 507767968 · sit 2506281703 · cheer 507770677 · point 507770453 · wave 507770239 · laugh 507770818 · swim 913384386

### `generate_animation` prompts that worked
"laughing hard, leaning back and holding belly with one hand while pointing forward with the other" · "standing sad and lonely, head down, shoulders slumped" · "kneel down on both knees and reach deep down in front with one arm, grabbing something, then pull back hard" · "push something heavy straight up above the head with both arms" · "shocked gasp, both hands grab the sides of the head, step back" · "running jump forward and dive head first" · "flailing arms wildly in panic while sinking" · "excited jump off a high ledge with arms up cheering, land in a crouch". Pass `instance_path` to a rig in `Workspace.Cast`; the result is published, so save the `rbxassetid`.

## BillboardGui "device" (numbers over heads)

- **`TextScaled` stops at 100 px**, so in close-ups the number looks tiny even when the billboard covers half the screen. Fix: `TextScaled = false`, `TextSize = 100`, a fixed 110x110 label, and a `UIScale` set every frame to `billboard.AbsoluteSize.Y / 110`. The template does this.
- To keep a number visible when its owner is underwater or off-screen, move its `Adornee` to an invisible anchored part where you want it.

## Terrain

- Water will not overwrite solid voxels. To make a hole: `FillCylinder(..., Air)` first, then `FillCylinder(..., Water)`. Check with `ReadVoxels`.
- Thin layers snap to 4-stud voxels. An ice sheet "1.6 thick" fills a whole voxel row (about y -4..0 plus surface smoothing).
- Hide a hole until the story needs it with an anchored "lid" part. When it breaks, set Transparency 1, CanCollide false and **CanQuery false**, otherwise your ground raycasts still hit it.
- Snow fills that cross a lake leave strips: refill ice afterwards.

## Forge assets

- Models arrive about 1 stud big inside a nested `Model`. Unwrap the single child model, anchor all parts, then `ScaleTo(currentScale * targetHeight / bboxHeight)`.
- A bounding box includes posts and railings, so the walkable deck is not the bbox top. Raycast for it.
- A face request returns a **3x2 sheet of expressions per image**. Crop it (`scripts/crop_faces.sh`).
- `mixed` decals can have colour fringes (green keying). Desaturate with ffmpeg (`hue=s=0`) and tint with `Decal.Color3`.
- Publishing goes through the user's own OAuth connection (`publication_connections_list`). Revoked API-key connections are listed too, so pick the `active` one.

## Camera, framing, look

- Keep subjects on the look-at point. The final video is the centre 9:16 strip of a 16:9 viewport, so anything off-centre is cut off.
- Street furniture eats cameras: check dolly paths against lamp posts, trees and dock geometry. Remove trees that block hero angles.
- Over-the-shoulder shots need about 3-4 studs behind the shoulder, otherwise the back fills the frame.
- Close-ups: compute the camera from `headPos` and the character's `LookVector` (plus a little `RightVector`) so it's always in front of the face.
- Keep sparkle bursts small (size about 0.3, LightEmission 0.5, 25-35 particles). Big bright ones bloom into white blobs.
- Golden hour (ClockTime about 16.6) with Atmosphere haze and a slight warm `TintColor` reads as cinematic. Drain saturation and tint blue for the sad beat, then return to warm for the payoff.

## Free route (no ForgeGUI)

- **Free Creator Store models can contain scripts** (sometimes junk or malicious). After `insert_asset`, delete every `Script`, `LocalScript` and `ModuleScript` descendant before using the model. Many free models aren't anchored or come in odd scales, so anchor everything and `ScaleTo` like Forge props.
- Mixed art styles look cheap. Prefer one pack, or several models from the same creator, and check `thumbnailUrl` before inserting.
- **Catalog clothing:** `catalog.roblox.com/v1/search/items/details?Category=Clothing&Subcategory=ClassicShirts&Keyword=...&Limit=10` works; `Subcategory=Faces` style queries return 400. Pass the numeric ids as `HumanoidDescription.Shirt` / `.Pants` (CastKit `shirtId` / `pantsId`). Allowed `Limit` values are small fixed numbers (10 works).
- **Drawn faces** (`DrawFace.lua`) are a SurfaceGui on a clear plate welded 0.13 studs in front of the classic head. In Studio's `screen_capture`, a freshly created SurfaceGui often shows up blank the first time, so wait a second and capture again before "fixing" it. Brow rotation is `-tilt * side`: positive tilt means angry or determined (inner ends down), negative means sad or scared (inner ends up).
- Roblox audio from the Creator Store can't be downloaded for the edit. Music and SFX for the final video must be local files the user supplies (YouTube Audio Library, Pixabay Music, Freesound), or the preview runs voice-only (`make_preview.sh ... -` for no music).

## Local voice (Kokoro + faster-whisper)

- Install into a venv on Python 3.10-3.12. Very new Python versions may lack onnxruntime wheels.
- `faster-whisper` can crash in `decode_audio` ("open() got an unexpected keyword argument 'metadata_errors'") with newer PyAV. `voiceover.py` avoids this by passing a 16 kHz numpy array instead of a file path.
- Kokoro adds a little silence around each line. The script trims it and inserts its own pauses (`--gap`, plus extra after full stops), so line starts are exact and the word timings come from Whisper.
- Too long or too slow? Raise `--speed` (1.12 default) or shorten lines rather than shrinking the gaps. Shots need the pauses to breathe.

## Audio sync

- The cinematic shows a black countdown slate and starts t = 0 on the first non-black frame. `ffmpeg -vf blackdetect=d=0.2:pix_th=0.05` returns `black_end`, which is t = 0 for `vo.mp3`.
