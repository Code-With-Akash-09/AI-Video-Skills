-- Cinematic timeline engine (LocalScript in StarterPlayer.StarterPlayerScripts)
-- Everything is a pure function of t = voiceover seconds, so any shot can be previewed or re-recorded.
-- Workspace attributes: CineStartAt (0), Countdown (3), ShowCaptions (true), CineSpeed (1), Snowfall (true)
-- Needs: ReplicatedStorage.CastKit, ReplicatedStorage.CineCaps, Workspace.Cast (characters), Workspace.World (map)
-- ONLY EDIT the "SHOTS" section (and END_T). Keep every shot self-contained: set all state in enter().

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Lighting = game:GetService("Lighting")
local StarterGui = game:GetService("StarterGui")
local ContentProvider = game:GetService("ContentProvider")
local Debris = game:GetService("Debris")

local player = Players.LocalPlayer
local cam = workspace.CurrentCamera
local SPEED = workspace:GetAttribute("CineSpeed") or 1
local START_AT = workspace:GetAttribute("CineStartAt") or 0
local SHOW_CAPS = workspace:GetAttribute("ShowCaptions"); if SHOW_CAPS == nil then SHOW_CAPS = true end
local COUNTDOWN = workspace:GetAttribute("Countdown") or 3
local SNOWFALL = workspace:GetAttribute("Snowfall"); if SNOWFALL == nil then SNOWFALL = true end
local END_T = 51.0 -- set to voiceover length + ~0.8

local Kit = require(game.ReplicatedStorage:WaitForChild("CastKit"))
local castF = workspace:WaitForChild("Cast")
local world = workspace:WaitForChild("World")
local C = {}
for _, m in ipairs(castF:GetChildren()) do C[m.Name] = m end

pcall(function() StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.All, false) end)
local char = player.Character or player.CharacterAdded:Wait()
char:WaitForChild("HumanoidRootPart").Anchored = true
char:PivotTo(CFrame.new(0, -400, 400))

----------------------------------------------------------------- helpers
local function clamp01(x) return math.clamp(x, 0, 1) end
local function smooth(x) x = clamp01(x) return x * x * (3 - 2 * x) end
local function easeOut(x) x = clamp01(x) return 1 - (1 - x) ^ 3 end
local function backOut(x) x = clamp01(x) local c = 1.70158 return 1 + (c + 1) * (x - 1) ^ 3 + c * (x - 1) ^ 2 end
local function lerp(a, b, u) return a + (b - a) * u end
local function V(x, y, z) return Vector3.new(x, y, z) end
local function look(from, at) return CFrame.lookAt(from, at) end
local function nz(s) return math.noise(s, 0.37, 0.91) end
local function shake(cf, amp, t, f) f = f or 22 return cf * CFrame.new(nz(t * f) * amp, nz(t * f + 40) * amp, 0) * CFrame.Angles(0, 0, nz(t * f + 80) * amp * 0.06) end
local function camPath(p0, p1, a0, a1, u) return look(p0:Lerp(p1, u), a0:Lerp(a1, u)) end

-- ground = terrain + anything walkable you tag with the attribute Walkable=true (docks, lids, floors)
local rpG = RaycastParams.new(); rpG.FilterType = Enum.RaycastFilterType.Include
local walk = {workspace.Terrain}
for _, d in ipairs(world:GetDescendants()) do if d:GetAttribute("Walkable") then table.insert(walk, d) end end
rpG.FilterDescendantsInstances = walk
local function groundAt(x, z) local r = workspace:Raycast(V(x, 80, z), V(0, -200, 0), rpG) return r and r.Position.Y or 0 end

local HIP = {}
for n, m in pairs(C) do local h = m:FindFirstChildOfClass("Humanoid"); HIP[n] = h.HipHeight + m.HumanoidRootPart.Size.Y / 2 end
local function yawTo(x, z, tx, tz) return math.deg(math.atan2(-(tx - x), -(tz - z))) end
local function put(n, x, z, yaw, y, extra)
	y = y or (groundAt(x, z) + HIP[n])
	C[n]:PivotTo(CFrame.new(x, y, z) * CFrame.Angles(0, math.rad(yaw or 0), 0) * (extra or CFrame.new()))
end
local function headPos(n) return C[n].FaceHead.Position end
local function face(n, f) Kit.setFace(C[n], f) end

----------------------------------------------------------------- animation
local ANIM = {
	idle = "rbxassetid://507766388", run = "rbxassetid://913376220", walk = "rbxassetid://913402848",
	jump = "rbxassetid://507765000", fall = "rbxassetid://507767968", sit = "rbxassetid://2506281703",
	cheer = "rbxassetid://507770677", point = "rbxassetid://507770453", wave = "rbxassetid://507770239",
	-- add generate_animation results here, e.g. laughPoint = "rbxassetid://...",
}
local NOLOOP = {jump = true} -- add one-shot custom animations here
local cache, tracks = {}, {}
local function animatorOf(m)
	local h = m:FindFirstChildOfClass("Humanoid")
	local a = h:FindFirstChildOfClass("Animator"); if not a then a = Instance.new("Animator"); a.Parent = h end
	return a
end
local function track(n, key)
	cache[n] = cache[n] or {}
	if not cache[n][key] then
		local a = Instance.new("Animation"); a.AnimationId = ANIM[key]
		local tr = animatorOf(C[n]):LoadAnimation(a); tr.Looped = not NOLOOP[key]; cache[n][key] = tr
	end
	return cache[n][key]
end
local function play(n, key, speed, fade)
	local cur = tracks[n]
	if cur and cur.key == key then return cur.tr end
	if cur then cur.tr:Stop(fade or 0.15) end
	local tr = track(n, key)
	tr:Play(fade or 0.15); tr:AdjustSpeed((speed or 1) * SPEED)
	tracks[n] = {key = key, tr = tr}
	return tr
end
do
	local list = {}
	for _, id in pairs(ANIM) do local a = Instance.new("Animation"); a.AnimationId = id; table.insert(list, a) end
	pcall(function() ContentProvider:PreloadAsync(list) end)
	for n in pairs(C) do for k in pairs(ANIM) do track(n, k) end end
end

----------------------------------------------------------------- device tags (numbers over heads)
local TAGS, TAGSCALE, popT = {}, {}, {}
local BASE = 1.9
for n, m in pairs(C) do
	local tg = m:WaitForChild("LifeTag"); TAGS[n] = tg
	local num = tg.Num -- TextScaled caps at 100px, so render at 100px and scale with UIScale instead
	num.TextScaled = false; num.TextSize = 100; num.AnchorPoint = Vector2.new(0.5, 0.5); num.Position = UDim2.fromScale(0.5, 0.5); num.Size = UDim2.fromOffset(110, 110)
	local us = Instance.new("UIScale"); us.Parent = num; TAGSCALE[n] = us
end
local function tagStyle(n, style)
	local num = TAGS[n].Num; local st = num:FindFirstChildOfClass("UIStroke"); local g = num:FindFirstChildOfClass("UIGradient")
	if style == "dark" then
		num.TextColor3 = Color3.fromRGB(70, 72, 82); num.TextTransparency = 0.45; st.Transparency = 0.85; g.Enabled = false
	elseif style == "gold" then
		num.TextColor3 = Color3.fromRGB(255, 214, 90); num.TextTransparency = 0; st.Color = Color3.fromRGB(150, 70, 0); st.Transparency = 0; g.Enabled = false
	else
		num.TextColor3 = Color3.new(1, 1, 1); num.TextTransparency = 0; st.Color = Color3.fromRGB(40, 60, 120); st.Transparency = 0.2; g.Enabled = true
	end
end
local function setLives(n, v, pop, t) TAGS[n].Num.Text = tostring(v); if pop then popT[n] = t end end
local fx = Instance.new("Folder"); fx.Name = "CineFX"; fx.Parent = workspace
-- move a tag onto an invisible anchor (e.g. hovering over water while its owner is submerged)
local function tagAnchor(n, pos)
	local a = fx:FindFirstChild("Anchor_" .. n)
	if not pos then TAGS[n].Adornee = C[n].FaceHead; TAGS[n].StudsOffset = V(0, 1.9, 0); return end
	if not a then a = Instance.new("Part"); a.Name = "Anchor_" .. n; a.Anchored = true; a.CanCollide = false; a.CanQuery = false; a.Transparency = 1; a.Size = V(0.2, 0.2, 0.2); a.Parent = fx end
	a.Position = pos; TAGS[n].Adornee = a; TAGS[n].StudsOffset = V(0, 0, 0)
end

local PARK = V(0, -300, 0)
local function show(list)
	local keep = {}; for _, n in ipairs(list) do keep[n] = true end
	for n, m in pairs(C) do
		TAGS[n].Enabled = keep[n] or false
		if not keep[n] then m:PivotTo(CFrame.new(PARK + V(#n * 8, 0, 0))) end
	end
end

----------------------------------------------------------------- fx
local function emitter(kind)
	local e = Instance.new("ParticleEmitter"); e.Rate = 0; e.TimeScale = SPEED; e.LightInfluence = 0.4
	if kind == "sparkle" then
		e.Texture = "rbxasset://textures/particles/sparkles_main.dds"; e.Color = ColorSequence.new(Color3.fromRGB(255, 225, 120)); e.LightEmission = 0.5
		e.Size = NumberSequence.new({NumberSequenceKeypoint.new(0, 0.3), NumberSequenceKeypoint.new(1, 0)}); e.Speed = NumberRange.new(4, 9)
		e.SpreadAngle = Vector2.new(180, 180); e.Lifetime = NumberRange.new(0.4, 0.9); e.Drag = 4; e.LightInfluence = 0
	elseif kind == "snow" or kind == "dust" then
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"; e.Color = ColorSequence.new(kind == "snow" and Color3.fromRGB(248, 251, 255) or Color3.fromRGB(190, 170, 140)); e.LightEmission = 0.15
		e.Size = NumberSequence.new({NumberSequenceKeypoint.new(0, 1.2), NumberSequenceKeypoint.new(1, 3)})
		e.Transparency = NumberSequence.new({NumberSequenceKeypoint.new(0, 0.05), NumberSequenceKeypoint.new(1, 1)})
		e.Speed = NumberRange.new(6, 14); e.SpreadAngle = Vector2.new(70, 70); e.Acceleration = V(0, -22, 0); e.Lifetime = NumberRange.new(0.6, 1.2); e.Drag = 2
	elseif kind == "splash" then
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"; e.Color = ColorSequence.new(Color3.fromRGB(215, 238, 255)); e.LightEmission = 0.3
		e.Size = NumberSequence.new({NumberSequenceKeypoint.new(0, 0.9), NumberSequenceKeypoint.new(1, 0.2)})
		e.Transparency = NumberSequence.new({NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(1, 1)})
		e.Speed = NumberRange.new(12, 24); e.SpreadAngle = Vector2.new(35, 35); e.Acceleration = V(0, -70, 0); e.Lifetime = NumberRange.new(0.6, 1.0)
	end
	return e
end
local function burst(pos, kind, n)
	local p = Instance.new("Part"); p.Anchored = true; p.CanCollide = false; p.CanQuery = false; p.Transparency = 1; p.Size = V(1, 1, 1); p.Position = pos; p.Parent = fx
	local e = emitter(kind); e.EmissionDirection = Enum.NormalId.Top; e.Parent = p; e:Emit(n or 40)
	Debris:AddItem(p, 4 / SPEED)
end
local fired = {}
local function once(key, fn) if not fired[key] then fired[key] = true; fn() end end

local snowPart = Instance.new("Part"); snowPart.Anchored = true; snowPart.CanCollide = false; snowPart.CanQuery = false; snowPart.Transparency = 1
snowPart.Size = V(80, 1, 80); snowPart.Parent = fx
local snow = Instance.new("ParticleEmitter"); snow.Shape = Enum.ParticleEmitterShape.Box; snow.ShapeStyle = Enum.ParticleEmitterShapeStyle.Volume
snow.EmissionDirection = Enum.NormalId.Bottom; snow.Rate = 160; snow.Lifetime = NumberRange.new(7, 9); snow.Speed = NumberRange.new(2, 4)
snow.Size = NumberSequence.new(0.16); snow.LightEmission = 0.4; snow.LightInfluence = 0.5; snow.Acceleration = V(0.6, -0.6, 0.3)
snow.Texture = "rbxasset://textures/particles/sparkles_main.dds"; snow.TimeScale = SPEED; snow.Enabled = SNOWFALL; snow.Parent = snowPart

----------------------------------------------------------------- grade
local grade = Lighting:FindFirstChild("Grade") -- ColorCorrectionEffect named Grade
local dof = Lighting:FindFirstChildOfClass("DepthOfFieldEffect")
local function setDOF(on, focus, radius) if dof then dof.Enabled = on; if on then dof.FocusDistance = focus or 10; dof.InFocusRadius = radius or 4; dof.FarIntensity = 0.35 end end end
local BASE_CLOCK = Lighting.ClockTime
-- EDIT: set SAD_FROM / SAD_TO to the voiceover window of the sad beat (or leave nil)
local SAD_FROM, SAD_TO = nil, nil
local function gradeAt(t)
	if not grade then return end
	local dark = 0
	if SAD_FROM then dark = smooth((t - SAD_FROM) / 2) * (1 - smooth((t - SAD_TO) / 1.4)) end
	grade.Saturation = 0.12 - 0.55 * dark; grade.Brightness = -0.07 * dark; grade.Contrast = 0.12 + 0.08 * dark
	grade.TintColor = Color3.fromRGB(255, 244, 232):Lerp(Color3.fromRGB(195, 212, 255), dark)
	Lighting.ClockTime = BASE_CLOCK + 0.65 * smooth((t - (END_T - 4.5)) / 4)
end

----------------------------------------------------------------- captions + slate
local gui = Instance.new("ScreenGui"); gui.IgnoreGuiInset = true; gui.ResetOnSpawn = false; gui.DisplayOrder = 10; gui.Parent = player.PlayerGui
local cap = Instance.new("TextLabel"); cap.AnchorPoint = Vector2.new(0.5, 0.5); cap.Position = UDim2.fromScale(0.5, 0.64); cap.Size = UDim2.fromScale(0.3, 0.075)
cap.BackgroundTransparency = 1; cap.Font = Enum.Font.GothamBlack; cap.TextScaled = true; cap.RichText = true; cap.TextColor3 = Color3.new(1, 1, 1); cap.Text = ""; cap.Parent = gui
local cst = Instance.new("UIStroke"); cst.Thickness = 3.5; cst.Parent = cap
local black = Instance.new("Frame"); black.Size = UDim2.fromScale(1, 1); black.BackgroundColor3 = Color3.new(0, 0, 0); black.BorderSizePixel = 0; black.Visible = false; black.Parent = gui
local cd = Instance.new("TextLabel"); cd.Size = UDim2.fromScale(1, 0.25); cd.Position = UDim2.fromScale(0, 0.375); cd.BackgroundTransparency = 1; cd.Font = Enum.Font.GothamBlack
cd.TextScaled = true; cd.TextColor3 = Color3.new(1, 1, 1); cd.Text = ""; cd.Parent = black
local CAPS = require(game.ReplicatedStorage:WaitForChild("CineCaps"))
local function capAt(t)
	if not SHOW_CAPS or t < 0 or t > END_T - 0.6 then return "", 0 end
	local idx = 0
	for i, c in ipairs(CAPS) do if c[1] <= t then idx = i else break end end
	if idx == 0 then return "", 0 end
	return (CAPS[idx][2]:gsub("(%u[%u%-']+)", '<font color="#FFE14D">%1</font>')), t - CAPS[idx][1]
end

----------------------------------------------------------------- SHOTS (edit here)
local shots = {}
local function shot(t0, enter, update) table.insert(shots, {t0 = t0, enter = enter, update = update}) end

-- Example 1: aerial establishing shot over the map while two townsfolk walk
shot(0.0, function()
	show({"Extra1", "Extra2"})
	for _, n in ipairs({"Extra1", "Extra2"}) do play(n, "walk", 0.9); tagStyle(n); face(n, "smile") end
	setLives("Extra1", 9); setLives("Extra2", 4); setDOF(false)
end, function(t, lt, d)
	put("Extra1", -24 + 3.2 * t, 4, -90); put("Extra2", -18 + 3.0 * t, -2.5, -90)
	cam.FieldOfView = 55
	cam.CFrame = camPath(V(-105, 62, 72), V(-52, 22, 30), V(-16, 4, 0), V(-14, 5, 0), smooth(lt / d))
end)

-- Example 2: close-up on a device with a pop on the stressed word
shot(3.4, function()
	show({"Extra1"}); put("Extra1", -20, 3, 180); play("Extra1", "idle"); face("Extra1", "smile"); setLives("Extra1", 9)
	setDOF(true, 6, 2)
end, function(t, lt, d)
	if lt > 0.3 then once("pop2", function() setLives("Extra1", 9, true, t) end) end
	local hp = headPos("Extra1")
	cam.FieldOfView = 50
	cam.CFrame = camPath(hp + V(0.8, 0.6, 9), hp + V(0.3, 1.2, 5.2), hp + V(0, 0.6, 0), hp + V(0, 1.3, 0), smooth(lt / d))
end)

----------------------------------------------------------------- main loop (no edits needed)
table.sort(shots, function(a, b) return a.t0 < b.t0 end)
cam.CameraType = Enum.CameraType.Scriptable
local cur = nil
local t0 = os.clock()
local startT = START_AT - (COUNTDOWN + 0.35)
local doneFlag = false

RunService.RenderStepped:Connect(function()
	local t = startT + (os.clock() - t0) * SPEED
	if t < START_AT then -- black slate: the first non-black frame is t = START_AT
		black.Visible = true
		cd.Text = (t < START_AT - 0.35) and tostring(math.ceil(START_AT - t - 0.35)) or ""
		return
	end
	black.Visible = false
	if t > END_T then if not doneFlag then doneFlag = true; print("CINE_DONE") end; return end
	local i = 1
	for k, s in ipairs(shots) do if s.t0 <= t then i = k end end
	if i ~= cur then
		cur = i
		if shots[i].enter then shots[i].enter() end
		print(string.format("CINE_SHOT %d at %.2f", i, t))
	end
	local s = shots[i]
	local d = (shots[i + 1] and shots[i + 1].t0 or END_T) - s.t0
	s.update(t, t - s.t0, d)
	for n, tg in pairs(TAGS) do if tg.Enabled then TAGSCALE[n].Scale = tg.AbsoluteSize.Y / 110 end end
	for n, pt in pairs(popT) do
		local k = (t - pt) / 0.4
		local sc = (k >= 0 and k < 1) and (1 + 0.7 * (1 - backOut(k))) or 1
		TAGS[n].Size = UDim2.fromScale(BASE * sc, BASE * sc)
		if k >= 1 then popT[n] = nil end
	end
	local txt, age = capAt(t)
	cap.Text = txt
	local p = backOut(age / 0.16)
	cap.Size = UDim2.fromScale(0.3 * (1.15 - 0.15 * p), 0.075 * (1.15 - 0.15 * p))
	gradeAt(t)
	snowPart.Position = cam.CFrame.Position + V(0, 22, 0)
end)
