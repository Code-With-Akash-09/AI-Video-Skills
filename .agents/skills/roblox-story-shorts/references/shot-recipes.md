# Shot recipes

All recipes use the template's helpers: `camPath(p0, p1, look0, look1, u)`, `smooth`, `easeOut`, `backOut`, `shake(cf, amp, t)`, `put(name, x, z, yaw, y)`, `headPos(name)`, `show{...}`, `play(name, anim, speed)`, `face(name, expr)`, `setLives(name, n, pop, t)`, `tagStyle(name, "dark"|"gold"|nil)`, `burst(pos, "sparkle"|"snow"|"splash", n)`, `once(key, fn)`, `setDOF(on, focus, radius)`.

A shot is `shot(t0, enter, update)`. `update(t, lt, d)` gets the global time, the local time and the shot length.

## Hook: aerial establishing (0 to 2 s)
Several townsfolk walk with their devices visible. The camera descends from high and wide toward the street.
```lua
cam.CFrame = camPath(V(-105,62,72), V(-52,22,30), V(-16,4,0), V(-14,5,0), smooth(lt/d))
```

## Device dolly (explaining the rule)
Lateral dolly at head height that passes over 2-3 heads. Check the path against lamp posts.
```lua
local x = lerp(-22, -11, lt/d); cam.CFrame = look(V(x, 7.4, 10.5), V(x + 4, 6.4, 0))
```

## Device close-up with pop
Frame relative to the head and pop the number on the stressed word.
```lua
local hp = headPos("Extra1")
cam.CFrame = camPath(hp+V(0.8,0.6,9), hp+V(0.3,1.2,5.2), hp+V(0,0.6,0), hp+V(0,1.3,0), smooth(lt/d))
if lt > 0.3 then once("pop", function() setLives("Extra1", 9, true, t) end) end
```

## Low-angle hero group ("most kids are born with nine")
Camera low (y about 1.5) looking up, group cheering, pops staggered by 0.15 s.

## Lonely protagonist
Character alone, sad animation and sad face, slow push-in toward the device, DOF focused on the head.

## Mockery (over the shoulder)
Camera 3-4 studs behind the hero's shoulder, the bullies across frame doing laugh-and-point. Then cut to a hero close-up taken from the front:
```lua
local f = C.Leo.FaceHead.CFrame.LookVector
cam.CFrame = camPath(hp+f*5.2+V(0,0.6,0), hp+f*4+V(0,0.7,0), hp+V(0,0.8,0), hp+V(0,0.9,0), smooth(lt/d))
```

## Stunt (jump off a roof, sled crash)
- Path: `p = A:Lerp(B, u)`, with an arc `+ h*math.sin(math.pi*u)` on y.
- Landing: `once` → a `burst` of snow at the feet, the device drops with a pop, and the camera shakes for 0.4 s.
- Sleds: orient along the slope by sampling the ground 2 studs ahead (`CFrame.lookAt(pos, pos + dir)`). Riders use the sit animation with the root about 1.35 above the sled. On the crash, tip the riders `-85°` around X over 0.45 s.
- Tracking camera: stay beside the riders (offset in x and z) until the crash, then cut to a static wide shot with shake.

## Danger beat (ice cracks, ground gives way)
1. Close/high angle on the victim. The crack decal plane fades in and grows from 4 to 15 studs. Shake while it spreads.
2. Low angle. The lid breaks (`once`): hide it, splash and snow bursts, ice chunks fly ballistically (`p0 + v*dt - 0.5*45*dt²`). The victim drops to head-above-water and plays a flail animation with a small bob.

## Crowd reaction
Everyone faces the danger (`yawTo` the hole), plays the gasp animation and uses the shocked face. Move the camera slowly sideways and clear any trees out of the line of sight.

## Decision close-up
The hero's scared face changes to determined at the stressed word, and the device pops. Tight lens (FOV about 45).

## The leap
Run along the deck (camera tracking beside it at deck height + 4.5, behind any dock geometry), then the dive animation with a pitch of `-85°*u` along an arc into the hole, ending in a splash and shake.

## Sacrifice / loss
Move the device onto an anchor part above the water. Flicker it (`math.noise` threshold on transparency), then `tagStyle(name,"dark")`. Grade toward desaturated blue and add bubbles. Very slow push-in on the lonely number.

## Gift / payoff
The giver's device drops (`9` → `8`) with a small sparkle. A neon orb with a Trail and PointLight arcs from the giver's tag to the receiver's tag (the camera pans with it). The receiver's tag relights gold with a pop, sparkle and a light on their head. Their face goes shocked → smile, and the grade returns to warm.

## Ending
The pair sit together (sit animation) facing the scenery. The camera starts close behind them and pulls back and up into a wide shot while ClockTime drifts toward sunset. Hold the last frame.
