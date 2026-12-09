-- CastKit: ModuleScript for ReplicatedStorage.CastKit
-- Builds blocky R15 characters with classic heads (so face decals work), classic clothing,
-- and a floating "device" BillboardGui (LifeTag) above the head.
-- Faces: with ForgeGUI, fill Kit.Faces with your uploaded face decal ids. Without Forge, leave it empty and
-- faces are drawn in code by ReplicatedStorage.DrawFace (smile, laugh, sad, scared, determined, shocked).
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local Kit = {}

Kit.Faces = {
	-- smile = "rbxassetid://...", laugh = "...", sad = "...", scared = "...", determined = "...", shocked = "...",
}
local DrawFace = RS:FindFirstChild("DrawFace") and require(RS.DrawFace)

-- Replace the dynamic head (which ignores decals) with a classic head part carrying a face decal.
function Kit.classicHead(m, skin)
	local head = m:FindFirstChild("Head")
	if m:FindFirstChild("FaceHead") then return m.FaceHead end
	head.Transparency = 1
	local fc = head:FindFirstChildOfClass("FaceControls"); if fc then fc:Destroy() end
	local p = Instance.new("Part"); p.Name = "FaceHead"; p.Size = Vector3.new(1.2, 1.2, 1.2); p.Color = skin
	p.CanCollide = false; p.Massless = true; p.CFrame = head.CFrame
	local sm = Instance.new("SpecialMesh"); sm.MeshType = Enum.MeshType.Head; sm.Scale = Vector3.new(1.25, 1.25, 1.25); sm.Parent = p
	local face = Instance.new("Decal"); face.Name = "face"; face.Face = Enum.NormalId.Front; face.Texture = Kit.Faces.smile or ""; face.Parent = p
	local w = Instance.new("WeldConstraint"); w.Part0 = head; w.Part1 = p; w.Parent = p
	p.Parent = m
	return p
end

-- Image face if one is set for this expression, otherwise a code-drawn face
function Kit.setFace(m, name)
	local fh = m:FindFirstChild("FaceHead"); if not fh then return end
	if m:GetAttribute("Face") == name then return end -- safe to call every frame
	m:SetAttribute("Face", name)
	local id = Kit.Faces[name] or (tostring(name):find("rbxassetid") and name)
	if id then
		fh.face.Transparency = 0; fh.face.Texture = id
		local plate = m:FindFirstChild("FacePlate"); if plate then plate.Face.Enabled = false end
	elseif DrawFace then
		DrawFace.draw(m, name); m.FacePlate.Face.Enabled = true
	end
end

-- cfg: hair, hat, neck (catalog asset ids as strings),
--      shirt, pants (rbxassetid strings of uploaded 585x559 templates, e.g. from ForgeGUI)
--      or shirtId, pantsId (numeric Roblox catalog Classic Shirt / Classic Pants ids, free route),
--      skin (Color3), height/width/headScale, lives (device value), numColor
function Kit.make(name, cfg)
	local hd = Instance.new("HumanoidDescription")
	local skin = cfg.skin or Color3.fromRGB(234, 184, 146)
	hd.HeadColor = skin; hd.LeftArmColor = skin; hd.RightArmColor = skin; hd.TorsoColor = skin; hd.LeftLegColor = skin; hd.RightLegColor = skin
	hd.HairAccessory = cfg.hair or ""; hd.HatAccessory = cfg.hat or ""; hd.NeckAccessory = cfg.neck or ""
	hd.BodyTypeScale = 0; hd.ProportionScale = 0
	hd.HeightScale = cfg.height or 1; hd.WidthScale = cfg.width or 1; hd.HeadScale = cfg.headScale or 1; hd.DepthScale = 1
	if cfg.shirtId then hd.Shirt = cfg.shirtId end
	if cfg.pantsId then hd.Pants = cfg.pantsId end
	local m = Players:CreateHumanoidModelFromDescription(hd, Enum.HumanoidRigType.R15)
	m.Name = name
	if cfg.shirt then local s = Instance.new("Shirt"); s.ShirtTemplate = cfg.shirt; s.Parent = m end
	if cfg.pants then local s = Instance.new("Pants"); s.PantsTemplate = cfg.pants; s.Parent = m end
	local anim = m:FindFirstChild("Animate"); if anim then anim:Destroy() end
	Kit.classicHead(m, skin)
	Kit.setFace(m, cfg.face or "smile")
	m.HumanoidRootPart.Anchored = true
	local hum = m:FindFirstChildOfClass("Humanoid")
	hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	-- the device: a number floating above the head
	local bb = Instance.new("BillboardGui"); bb.Name = "LifeTag"; bb.Size = UDim2.fromScale(1.9, 1.9); bb.StudsOffset = Vector3.new(0, 1.9, 0)
	bb.LightInfluence = 0; bb.AlwaysOnTop = false; bb.Adornee = m.FaceHead; bb.MaxDistance = 400
	local t = Instance.new("TextLabel"); t.Name = "Num"; t.Size = UDim2.fromScale(1, 1); t.BackgroundTransparency = 1
	t.Font = Enum.Font.FredokaOne; t.TextScaled = true; t.Text = tostring(cfg.lives or 9); t.TextColor3 = cfg.numColor or Color3.new(1, 1, 1)
	local st = Instance.new("UIStroke"); st.Thickness = 3; st.Color = Color3.fromRGB(40, 60, 120); st.Transparency = 0.2; st.Parent = t
	local g = Instance.new("UIGradient"); g.Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromRGB(170, 230, 255)); g.Rotation = 90; g.Parent = t
	t.Parent = bb; bb.Parent = m
	return m
end

function Kit.ground(pos)
	local rp = RaycastParams.new(); rp.FilterType = Enum.RaycastFilterType.Include; rp.FilterDescendantsInstances = {workspace.Terrain}
	local r = workspace:Raycast(pos + Vector3.new(0, 80, 0), Vector3.new(0, -200, 0), rp)
	return r and r.Position.Y or 0
end

-- Stand a character on the terrain at pos, facing yawDeg (0 = facing -Z, 180 = facing +Z)
function Kit.place(m, pos, yawDeg)
	local hum = m:FindFirstChildOfClass("Humanoid")
	local y = Kit.ground(pos) + hum.HipHeight + m.HumanoidRootPart.Size.Y / 2
	m:PivotTo(CFrame.new(pos.X, y, pos.Z) * CFrame.Angles(0, math.rad(yawDeg or 0), 0))
end

return Kit
