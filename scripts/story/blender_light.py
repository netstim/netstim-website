"""The light on what is solid in the phone's pictures of the brain, worked out once in Blender (4.5, Cycles).

    python3 scripts/story/prepare_scene.py WORK ATLAS MRI.nii.gz
    python3 scripts/story/prepare_wiring.py WORK data.mat
    blender -b --factory-startup -P scripts/story/blender_light.py -- NEURODEVICES/tools/render WORK
    python3 scripts/story/light_strands.py WORK
    python3 scripts/story/pack_scene.py WORK

The page draws the pictures itself, from wherever its camera stands (assets/js/story/scene.js); it only does not work out how light
falls on a nucleus, goes a little way into it, and is held back by its neighbours. That is done here, for the points of the
nuclei and for the plane of the MRI: the lamps stand still in the room while the camera goes round. NEURODEVICES is a checkout
of github.com/netstim/neurodevices, whose blender_scene.py has the electrode's materials and the studio it is lit in.

light.npz     two pictures' worth. A: the nuclei around the target, on the plane of the MRI. C: the left half of the atlas, seen from
              the middle of the brain, with its tracts, whose shadows they are in, and no MRI. For every nucleus of either: `A|name:V`, N, F, L, its points (thinned
              out for the page), normals and triangles, and its colour as it is seen. scanA: the light on the MRI's plane, bottom
              row first; ramp, seen: what the view transform makes of an amount of light
ball-*.png    a ball of each of the electrode's materials and of the stimulated volume in the studio's light. Whatever faces the
              way a point of the ball does, looks like that point
"""
import json
import math
import sys
import zlib
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector, kdtree

tools, work = (Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1:][:2])
sys.path.insert(0, str(tools))
import blender_scene as studio  # noqa: E402

SCAN, BOX = -15.0, (-72.0, -108.0, 72.0, 74.0)  # as in prepare_scene.py
SAMPLES, EXPOSURE = 192, -.25
TISSUE = .32  # how much of the light the brightest of the MRI gives back
# how far a colour of the atlas goes from gray here: the pallidum is almost gray there, and would be taken for silver
CLEARER = {"GPe": 2.3, "GPi": 2.1, "SN": 1.25, "RN": .66, "ST": 1.35}
DARKER = {"ST": .62, "GPe": .72, "GPi": .72}
POINTS = 15000  # of all nuclei of C together, shared out by their size

scene = bpy.context.scene
scene.render.engine = "CYCLES"
devices = bpy.context.preferences.addons["cycles"].preferences
devices.compute_device_type = "METAL"
devices.refresh_devices()
for device in devices.devices:
    device.use = device.type == "METAL"
scene.cycles.device = "GPU" if any(d.use for d in devices.devices) else "CPU"
studio.settings(SAMPLES, [256, 256], studio.DARK)
scene.cycles.max_bounces = 8
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = EXPOSURE
scene.render.film_transparent = True


def add(thing):
    scene.collection.objects.link(thing)
    return thing


def clear():
    for thing in list(bpy.data.objects):
        bpy.data.objects.remove(thing, do_unlink=True)
    for group in (bpy.data.materials, bpy.data.lights):
        for thing in list(group):
            group.remove(thing)
    world = bpy.data.worlds.new("dark")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1)
    scene.world = world


def material(name, **inputs):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    for key, value in inputs.items():
        m.node_tree.nodes["Principled BSDF"].inputs[key.replace("_", " ")].default_value = value
    return m


def amber():
    return material("amber", Base_Color=(1, .30, .012, 1), Roughness=.42, Coat_Weight=.35, Coat_Roughness=.25,
                    Subsurface_Weight=.8, Subsurface_Radius=(1, .45, .2), Subsurface_Scale=1.2)


def stone(name, colour, deep=(1, .8, .6)):
    return material(name, Base_Color=(*colour, 1), Roughness=.46, Coat_Weight=.25, Coat_Roughness=.35,
                    Subsurface_Weight=.5, Subsurface_Radius=deep, Subsurface_Scale=1.1)


def linear(colour):
    return np.where(colour <= .04045, colour / 12.92, ((colour + .055) / 1.055) ** 2.4)


def own(name, colour):
    """in the atlas's colour, as far as the light here can bear it. The parts of the thalamus, which are all ivory there, are a
    little darker and lighter, so that they can be told apart"""
    if name == "STN":
        return amber()
    c = linear(colour)
    most = c.max()
    if most > .9:
        c = c ** 1.35 * (.84 + .36 * (zlib.crc32(name.encode()) % 1000 / 1000))
    c = np.maximum(c.mean() + CLEARER.get(name, .9) * (c - c.mean()), .004) * .57 * most ** .75 / most * DARKER.get(name, 1)
    return stone(name, c.tolist(), tuple((.35 + .65 * c / c.max()).tolist()))


def tubes(radius=.2):
    """the tracts of the atlas's left half, for the shadows that they throw and the colour that they give to what is beside them"""
    data = np.load(work / "tracts.npz")
    left = np.array([str(name).endswith("-left") for name in data["names"]])[data["kinds"]]
    P, counts = data["points"].astype("f8")[np.repeat(left, data["counts"])], data["counts"][left]
    ends = np.cumsum(counts)
    last = np.zeros(len(P), bool)
    last[ends - 1] = True
    first = np.r_[True, last[:-1]]
    T = np.zeros_like(P)
    T[:-1] += np.where(last[:-1, None], 0, P[1:] - P[:-1])
    T[1:] += np.where(last[:-1, None], 0, P[1:] - P[:-1])
    T /= np.maximum(np.linalg.norm(T, axis=1), 1e-9)[:, None]
    U = np.cross(T, np.where(np.abs(T[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]]))
    U /= np.linalg.norm(U, axis=1)[:, None]
    W = np.cross(T, U)
    corners = np.stack([P + radius * (np.cos(a) * U + np.sin(a) * W) for a in np.arange(4) * math.pi / 2], 1).reshape(-1, 3)
    i = np.flatnonzero(~last)
    quads = np.stack([np.stack([4 * i + k, 4 * i + (k + 1) % 4, 4 * i + 4 + (k + 1) % 4, 4 * i + 4 + k], 1) for k in range(4)], 1).reshape(-1, 4)
    mesh = bpy.data.meshes.new("tracts")
    mesh.vertices.add(len(corners))
    mesh.vertices.foreach_set("co", corners.astype("f4").ravel())
    mesh.loops.add(quads.size)
    mesh.loops.foreach_set("vertex_index", quads.astype("i4").ravel())
    mesh.polygons.add(len(quads))
    mesh.polygons.foreach_set("loop_start", np.arange(0, quads.size, 4, dtype="i4"))
    mesh.update()
    colour = mesh.color_attributes.new("tract", "FLOAT_COLOR", "POINT")
    c = np.repeat(linear(data["colours"][data["kinds"][left]]) * .7, counts, 0).repeat(4, 0)
    colour.data.foreach_set("color", np.c_[c, np.ones(len(c))].astype("f4").ravel())
    m = material("tracts", Roughness=.6)
    node = m.node_tree.nodes.new("ShaderNodeVertexColor")
    node.layer_name = "tract"
    m.node_tree.links.new(node.outputs[0], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    mesh.materials.append(m)
    return add(bpy.data.objects.new("tracts", mesh))


def towards(azimuth, elevation):
    a, e = math.radians(azimuth), math.radians(elevation)
    return Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))


def lamp(azimuth, elevation, far, size, power, colour, at=Vector((2, -12, -6))):
    light = bpy.data.lights.new("lamp", "AREA")
    light.shape = "RECTANGLE"
    light.size, light.size_y = size
    light.energy, light.color = power, colour
    o = add(bpy.data.objects.new("lamp", light))
    o.location = at + towards(azimuth, elevation) * far
    o.rotation_euler = (-towards(azimuth, elevation)).to_track_quat("-Z", "Y").to_euler()
    return light


def applied(o):
    """its modifiers applied"""
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    new = add(bpy.data.objects.new(o.name, mesh))
    bpy.data.objects.remove(o, do_unlink=True)
    mesh.shade_smooth()
    return new


def nucleus(name, V, F, near, colour):
    """its surface, evened out: the atlas's export has it in a few hundred corners"""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(V.tolist(), [], F.tolist())
    kind = name.split("_")[0]
    mesh.materials.append(own(kind, colour))
    o = add(bpy.data.objects.new(name, mesh))
    fine = o.modifiers.new("fine", "REMESH")
    fine.mode, fine.voxel_size = "VOXEL", .28 if near else .5 if kind == "ST" else .36
    soft = o.modifiers.new("soft", "LAPLACIANSMOOTH")
    soft.iterations, soft.lambda_factor, soft.use_volume_preserve = 18 if near else 14, 1.2, True
    return applied(o)


def values(collection, name, n, width):
    a = np.zeros(n * width, "f4")
    collection.foreach_get(name, a)
    return a.reshape(-1, width)


def pick(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def seen(light):
    """an amount of light (linear) as the view transform shows it"""
    light = np.asarray(light, "f4").reshape(-1, 3)
    w, h = 1024, -(-len(light) // 1024)
    pixels = np.ones((w * h, 4), "f4")
    pixels[:len(light), :3] = light
    image = bpy.data.images.new("light", w, h, float_buffer=True, alpha=False)
    image.colorspace_settings.name = "Linear Rec.709"
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    settings = scene.render.image_settings
    settings.file_format, settings.color_mode, settings.color_depth = "PNG", "RGB", "16"
    image.save_render(str(work / "seen.png"), scene=scene)
    back = bpy.data.images.load(str(work / "seen.png"))
    back.colorspace_settings.name = "Non-Color"
    out = np.array(back.pixels[:], "f4").reshape(-1, 4)[:len(light), :3]
    for i in (image, back):
        bpy.data.images.remove(i)
    (work / "seen.png").unlink()
    return out


def scene_light():
    clear()
    data = np.load(work / "nuclei.npz")
    names, near = [str(n) for n in data["names"]], int(data["near"])
    colours = dict(zip(names, data["colours"]))
    things = {n: nucleus(n, data[n + ":V"], data[n + ":F"], i < near, colours[n]) for i, n in enumerate(names)}
    area = {n: sum(f.area for f in things[n].data.polygons) for n in names}
    fibres = tubes()
    # the MRI's plane
    left, back, right, front = BOX
    mesh = bpy.data.meshes.new("scan")
    mesh.from_pydata([(left, back, SCAN), (right, back, SCAN), (right, front, SCAN), (left, front, SCAN)], [], [(0, 1, 2, 3)])
    for i, uv in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
        (mesh.uv_layers.active or mesh.uv_layers.new()).data[i].uv = uv
    m = material("scan", Roughness=1, Specular_IOR_Level=0)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    picture = nodes.new("ShaderNodeTexImage")
    picture.image = bpy.data.images.load(str(work / "scan.png"))
    picture.image.colorspace_settings.name = "Non-Color"
    dark = nodes.new("ShaderNodeMix")
    dark.data_type, dark.blend_type = "RGBA", "MULTIPLY"
    dark.inputs[0].default_value, dark.inputs[7].default_value = 1, (TISSUE, TISSUE, TISSUE * 1.05, 1)
    links.new(picture.outputs[0], dark.inputs[6])
    links.new(dark.outputs[2], nodes["Principled BSDF"].inputs["Base Color"])
    mesh.materials.append(m)
    scan = add(bpy.data.objects.new("scan", mesh))
    size = round((right - left) * 4), round((front - back) * 4)
    sheet = bpy.data.images.new("sheet", *size, float_buffer=True, alpha=False)
    sheet.colorspace_settings.name = "Non-Color"
    target = nodes.new("ShaderNodeTexImage")
    target.image = sheet
    nodes.active = target
    scene.render.bake.margin = 2
    # A: a lamp at the right, high; one low behind, for the edges; and a wide one from where the camera sets out
    # C: from the front and the right, warmer (light_strands.py: KEY); the edges from behind; and a wide one from where one looks
    lamps = {"A": [lamp(95, 50, 260, (70, 70), 1.25e6, (.99, .985, .97)), lamp(260, 16, 240, (40, 150), 4e5, (.86, .93, 1)),
                   lamp(0, 24, 300, (220, 160), 1.6e5, (.9, .95, 1))],
             "C": [lamp(130, 52, 260, (60, 60), 1.3e6, (1, .96, .89)), lamp(310, 22, 240, (60, 150), 5e5, (.8, .9, 1)),
                   lamp(92, 8, 300, (240, 180), 4.2e5, (.95, .97, 1))]}

    out = {}
    for state in "AC":
        shown = [n for n in names if n.endswith("_left")] if state == "C" else names[:near]
        for n in names:
            things[n].hide_render = n not in shown
        for thing in scene.objects:
            if thing.type == "LIGHT":
                thing.hide_render = thing.data not in lamps[state]
        scan.hide_render, fibres.hide_render = state == "C", state == "A"
        for n in shown:
            mesh = things[n].data
            mesh.color_attributes.active_color = mesh.color_attributes.new(state, "FLOAT_COLOR", "POINT")
            pick(things[n])
            bpy.ops.object.bake(type="DIFFUSE", target="VERTEX_COLORS", pass_filter={"DIRECT", "INDIRECT", "COLOR"})
        if state == "A":
            pick(scan)
            bpy.ops.object.bake(type="DIFFUSE", target="IMAGE_TEXTURES", pass_filter={"DIRECT", "INDIRECT"})
            out["scanA"] = np.array(sheet.pixels[:], "f4").reshape(size[1], size[0], -1)[..., :3]

    out["ramp"] = np.geomspace(2 ** -12, 2 ** 5, 2048)
    out["seen"] = seen(np.repeat(out["ramp"][:, None], 3, 1))[:, 1]
    share = sum(area[n] ** .8 for n in names if n.endswith("_left"))
    for n in names:
        mesh = things[n].data
        count = len(mesh.vertices)
        P, N = values(mesh.vertices, "co", count, 3), values(mesh.vertices, "normal", count, 3)
        tree = kdtree.KDTree(count)
        for k, p in enumerate(P):
            tree.insert(p, k)
        tree.balance()
        for state, few_ in (("A", max(760, 9.5 * area[n] ** .75)), ("C", max(120, POINTS * area[n] ** .8 / share))):
            if state not in mesh.color_attributes:
                continue
            few = add(bpy.data.objects.new("few", mesh.copy()))
            less = few.modifiers.new("less", "DECIMATE")
            less.ratio = min(1, few_ / count)
            few = applied(few).data
            few.calc_loop_triangles()
            V = values(few.vertices, "co", len(few.vertices), 3)
            F = np.array([t.vertices[:] for t in few.loop_triangles], "i4")
            # what is around each of the points that are left
            around = [tree.find_n(p, 5) for p in V]
            mean = lambda a: np.array([np.average([a[k] for _, k, _ in r], 0, [1 / (d + .08) for _, _, d in r]) for r in around], "f4")
            M = mean(N)
            out |= {f"{state}|{n}:V": V, f"{state}|{n}:F": F, f"{state}|{n}:N": M / np.linalg.norm(M, axis=1)[:, None],
                    f"{state}|{n}:L": seen(mean(values(mesh.color_attributes[state].data, "color", count, 4)[:, :3]))}
            print("say", state, n, count, len(V), len(F))
    np.savez_compressed(work / "light.npz", names=np.array(names), near=near, **out)


def balls():
    """from the front, in the studio that lights the electrode's pictures, with a narrow lamp at either side"""
    out = towards(66, 10)
    across = Vector((0, 0, 1)).cross(out).normalized()
    up = out.cross(across)
    scene.view_settings.exposure = -.05
    scene.cycles.samples = 400
    for kind in ("contact", "insulation", "stripe", "body"):
        clear()
        bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=128, radius=.68)
        ball = bpy.context.object
        ball.data.shade_smooth()
        if kind == "body":
            m = material("body", Base_Color=(1, .07, .03, 1), Roughness=.32, Coat_Weight=.6, Coat_Roughness=.12,
                         Subsurface_Weight=.5, Subsurface_Radius=(1, .3, .2), Subsurface_Scale=.25,
                         Emission_Color=(1, .10, .04, 1), Emission_Strength=.30)
        else:
            m = studio.MATERIALS[kind](studio.DARK, .68)
        if kind == "insulation":
            m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.17, .20, .245, 1)
            m.node_tree.nodes["Principled BSDF"].inputs["Subsurface Weight"].default_value = .3
        ball.data.materials.append(m)
        studio.studio_dark(Vector(), 34, out * 400)
        for thing in list(scene.objects):
            if thing.is_shadow_catcher:
                bpy.data.objects.remove(thing, do_unlink=True)
        for light in bpy.data.lights:
            light.energy *= .8
        # (its surroundings are mirrored, and not seen)
        nodes, links = scene.world.node_tree.nodes, scene.world.node_tree.links
        mix = nodes.new("ShaderNodeMixRGB")
        links.new(nodes.new("ShaderNodeLightPath").outputs["Is Camera Ray"], mix.inputs[0])
        mix.inputs[1].default_value, mix.inputs[2].default_value = (1, 1, 1, 1), (0, 0, 0, 1)
        links.new(mix.outputs[0], nodes["Background"].inputs["Color"])
        for offset, size, colour in (((-30, 24, 26), (9, 60), (.95, .98, 1)), ((34, -10, 14), (5, 60), (1, .93, .86))):
            light = bpy.data.lights.new("lamp", "AREA")
            light.shape, light.energy, light.color = "RECTANGLE", 1.3e4, colour
            light.size, light.size_y = size
            o = add(bpy.data.objects.new("lamp", light))
            o.location = across * offset[0] + up * offset[1] + out * offset[2]
            o.rotation_euler = (-o.location).to_track_quat("-Z", "Y").to_euler()
            o.visible_camera = False
        camera = bpy.data.cameras.new("camera")
        camera.angle = 2 * math.atan(.68 / 400)
        camera.clip_end = 2000
        scene.camera = add(bpy.data.objects.new("camera", camera))
        scene.camera.matrix_world = Matrix([[across[i], up[i], out[i], out[i] * 400] for i in range(3)] + [[0, 0, 0, 1]])
        settings = scene.render.image_settings
        settings.file_format, settings.color_mode, settings.color_depth = "PNG", "RGBA", "8"
        scene.render.filepath = str(work / f"ball-{kind}.png")
        bpy.ops.render.render(write_still=True)


scene_light()
balls()
print("say", json.dumps({p.name: p.stat().st_size for p in work.iterdir()}))
