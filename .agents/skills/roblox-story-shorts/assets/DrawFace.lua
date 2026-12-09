-- DrawFace: ModuleScript for ReplicatedStorage.DrawFace
-- Free classic faces drawn with UI shapes (no image assets, no uploads). Used by CastKit when no face image id is set.
-- A clear "FacePlate" part is welded just in front of the head and a SurfaceGui draws eyes, brows and a mouth on it.
-- Expressions: smile, laugh, sad, scared, determined, shocked
-- Note: in Studio's screen_capture a new SurfaceGui can need a frame before it shows up; capture again if a face looks blank.
local F = {}
local INK = Color3.fromRGB(20, 20, 24)

local function frame(parent, props)
	local f = Instance.new("Frame"); f.BorderSizePixel = 0; f.BackgroundColor3 = INK
	for k, v in pairs(props) do f[k] = v end
	f.Parent = parent; return f
end
local function round(f, r) local c = Instance.new("UICorner"); c.CornerRadius = r or UDim.new(1, 0); c.Parent = f; return f end

local function canvas(m)
	local head = m:FindFirstChild("FaceHead") or m:FindFirstChild("Head")
	local plate = m:FindFirstChild("FacePlate")
	if not plate then
		plate = Instance.new("Part"); plate.Name = "FacePlate"; plate.Size = Vector3.new(1.05, 1.0, 0.05)
		plate.Transparency = 1; plate.CanCollide = false; plate.CanQuery = false; plate.Massless = true; plate.CastShadow = false
		-- sits just outside the classic head mesh (FaceHead is 1.2 studs with a 1.25x Head mesh)
		plate.CFrame = head.CFrame * CFrame.new(0, -0.03, -(head.Size.Z * 0.5 + 0.13))
		local w = Instance.new("WeldConstraint"); w.Part0 = head; w.Part1 = plate; w.Parent = plate
		plate.Parent = m
		local sg = Instance.new("SurfaceGui"); sg.Name = "Face"; sg.Face = Enum.NormalId.Front
		sg.CanvasSize = Vector2.new(200, 190); sg.LightInfluence = 1; sg.Parent = plate
	end
	local d = head:FindFirstChild("face"); if d then d.Transparency = 1 end
	local sg = plate.Face; sg:ClearAllChildren(); return sg
end

local EXPR = {
	--           eye height, brow tilt, brow y, mouth
	smile =      {28, 0, -1, "smile"},
	laugh =      {10, 0, -4, "laugh"},
	sad =        {26, -18, 2, "frown"},
	scared =     {34, -16, -8, "open"},
	determined = {22, 20, 4, "flat"},
	shocked =    {36, 0, -10, "o"},
}

function F.draw(m, name)
	local e = EXPR[name] or EXPR.smile
	local sg = canvas(m)
	for side = -1, 1, 2 do
		local x = 100 + side * 34
		round(frame(sg, {AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(x, 72), Size = UDim2.fromOffset(17, e[1])}))
		frame(sg, {AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(x, 40 + e[3]), Size = UDim2.fromOffset(30, 7), Rotation = -e[2] * side})
	end
	local kind = e[4]
	if kind == "smile" or kind == "frown" then
		local clip = frame(sg, {AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, ClipsDescendants = true,
			Position = UDim2.fromOffset(100, kind == "smile" and 128 or 136), Size = UDim2.fromOffset(78, 26)})
		local ring = round(frame(clip, {BackgroundTransparency = 1, Size = UDim2.fromOffset(70, 52), Position = UDim2.fromOffset(4, kind == "smile" and -26 or 0)}))
		local s = Instance.new("UIStroke"); s.Thickness = 7; s.Color = INK; s.Parent = ring
	elseif kind == "laugh" then
		local clip = frame(sg, {AnchorPoint = Vector2.new(0.5, 0), BackgroundTransparency = 1, ClipsDescendants = true, Position = UDim2.fromOffset(100, 112), Size = UDim2.fromOffset(84, 42)})
		round(frame(clip, {Size = UDim2.fromOffset(84, 84), Position = UDim2.fromOffset(0, -42)}))
		frame(clip, {BackgroundColor3 = Color3.new(1, 1, 1), Size = UDim2.fromOffset(60, 9), Position = UDim2.fromOffset(12, 0)})
	elseif kind == "open" then
		round(frame(sg, {AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(100, 138), Size = UDim2.fromOffset(46, 34)}), UDim.new(0.5, 0))
	elseif kind == "o" then
		round(frame(sg, {AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(100, 140), Size = UDim2.fromOffset(24, 30)}))
	else
		round(frame(sg, {AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(100, 136), Size = UDim2.fromOffset(52, 8)}), UDim.new(0, 4))
	end
end

return F
