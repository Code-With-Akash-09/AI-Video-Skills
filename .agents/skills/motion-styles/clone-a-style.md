# Clone any style

Source: the "Clone any style" feature of the Nafay 3D Style Library (https://nafay3d.com/#clone).

Site description: "Found a look you love? Send Claude a screenshot and it rebuilds that look as a new animated style, sound included."
Steps on the site: 1. Pick a starting style (the closest to the look you want). 2. Copy the prompt and paste it into a new chat. 3. Attach 1 to 3 screenshots of the style you want, then send. The agent first explains how the animation engine works, then shows a test frame of the new style, and only builds the full video after the user says OK.

## How to run it here

- The "starting style" is one of `styles/<slug>/STYLE.md`. Its full prompt is the **LIBRARY PROMPT (reference only)** that goes at the end of the clone prompt below, i.e. paste/read the STYLE.md PROMPT A after the line "==================== LIBRARY PROMPT (reference only) ====================". Its "MY CONTENT", "VOICEOVER" and "BUILD DIRECTLY" instructions are ignored; only the instructions below count.
- Replace the `MY TOPIC` placeholder below with the user's topic, or leave it blank so the agent asks.

## Clone prompt (exact text from the site)

````text
I want you to learn how to make code-drawn animated videos, then use that to recreate a NEW visual style from the screenshot(s) I've attached.

Below this message is a prompt from the Nafay 3D Style Library. It contains a complete, working reference animation: a core helper block (CM), a synthesized sound kit (SFX), one style's scenes and sound score, and a player page. Treat it as a teaching example and as the engine you will build on. Do NOT build the style it describes, and ignore its "MY CONTENT", "VOICEOVER" and "BUILD DIRECTLY" instructions. Only my instructions here count.

MY TOPIC: [write your topic or script here, or leave blank and I'll ask you]

STEP 1: LEARN THE SYSTEM
Read the reference file closely and tell me in a few short bullets how it works:
- Every frame is a pure function of time t. Randomness comes only from CM.rng and CM.noise1, never Math.random.
- One timeline object (TL) drives both the picture and the sound score, so they stay in sync.
- How scenes, cuts, camera moves, easing, layers and the finishing pass (grain, glow, vignette) are built.
- How the SFX kit works: named sounds, k.voice and k.hiss, music, and the voiceover mix.
- What the player exposes: window.seek(t), window.DURATION, window.scoreSound and window.SFX.
Keep the CM block, the SFX block and the player unchanged in everything you build. Only the style part changes.

STEP 2: STUDY MY SCREENSHOT AND WRITE A STYLE CARD
Look at the attached image(s) and write a style card with:
- Palette: 4 to 7 colors as hex values, each with its role (background, text, accent, highlight, etc.).
- Surface: background treatment, textures, grain, gradients, glow, paper or film feel.
- Type: the closest free Google Fonts for each role (headline, body, labels, numbers), with weights, sizes, case and letter spacing.
- Shapes and layout: grid, margins, corner radius, stroke widths, shadows, icon style, how dense or airy it is.
- Emphasis: how this style makes one thing stand out (color, boxes, underlines, scale, arrows).
- Motion (inferred, since a screenshot is still): how elements enter, how emphasis animates, how scenes change, camera moves and pace. Explain why each choice fits the look.
- Sound: which SFX kit sounds match this style and when to use them.
Mark clearly what you saw in the image and what you inferred.
Recreate the STYLE, not the content: never copy logos, brand names, characters, mascots, real people or the exact artwork from the screenshot. Use original shapes, invented names and my topic.

STEP 3: PROVE THE MATCH BEFORE BUILDING
Make a quick test page (an artifact if you can) with:
- One still frame in the new style, drawn with the engine, next to a short description of how it compares to my screenshot.
- A 5 to 8 second looping sample with sound, so I can feel the motion.
Then list the 3 biggest differences between your frame and my screenshot, fix them, and show me the updated frame. Wait for my OK before the full build.

STEP 4: BUILD THE FULL ANIMATION
Once I approve, build one self-contained HTML file (an artifact if you can) on top of the reference file:
- Keep the page, player, CM and SFX blocks unchanged. Replace the style's timeline, scenes, helpers and sound score with the new style.
- 15 to 40 seconds about my topic, every frame fast (well under 50 ms), text big enough to read on a phone at 1280x720.
- Load the new fonts before the first draw, the same way the reference does.
- Double-check any facts and numbers you show.
If you can run code, also render it to an MP4: call window.seek(i / 30) for each frame, capture the canvas, pipe the frames into ffmpeg, and mux in the audio from SFX.render(window.scoreSound, window.DURATION, 48000, { voiceover: false }).

STEP 5: GIVE ME A REUSABLE STYLE PROMPT
Finally, write a prompt for this new style in the same format as the library prompt below (style card, the style rules, the sound rules, and what to replace or keep), so I can reuse the style for any topic in a new chat. Tell me to attach the finished HTML file as its reference source.

==================== LIBRARY PROMPT (reference only) ====================
````
