# SPDX-License-Identifier: AGPL-3.0-or-later
# Makes the photographed surfaces and the models for what is close to the rider. Run it with Blender:
#   blender --background --python-exit-code 1 --python tools/close-up.py -- <folder with scans> <output folder>
# The scans are from Poly Haven (CC0), one folder for each, with 1k JPEG pictures and glTF models.
import math, os, random, subprocess, sys
import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

scans, out = sys.argv[sys.argv.index("--") + 1:][:2]
random.seed(7)


def pixels(path):
    image = bpy.data.images.load(os.path.join(scans, path))
    image.colorspace_settings.name = "Non-Color"  # the numbers as they are in the file
    width, height = image.size
    data = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    return data.reshape(height, width, 4)


def save(name, data, quality=80):
    """Rows go from the bottom up, as in Blender."""
    height, width = data.shape[:2]
    image = bpy.data.images.new(name, width, height, alpha=True)
    image.alpha_mode = "CHANNEL_PACKED"
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(np.clip(data, 0, 1).astype(np.float32).ravel())
    image.file_format = "PNG"
    image.filepath_raw = os.path.join(out, name + ".png")
    image.save()
    bpy.data.images.remove(image)
    subprocess.run(["cwebp", "-quiet", "-exact", "-q", str(quality), "-alpha_q", "70", os.path.join(out, name + ".png"), "-o", os.path.join(out, name + ".webp")], check=True)
    os.remove(os.path.join(out, name + ".png"))


def blurred(data, sigma):
    """The picture repeats, and so does what this makes of it."""
    y, x = np.fft.fftfreq(data.shape[0])[:, None], np.fft.fftfreq(data.shape[1])[None, :]
    keep = np.exp(-2 * (math.pi * sigma) ** 2 * (x * x + y * y))
    return np.stack([np.real(np.fft.ifft2(np.fft.fft2(data[..., k]) * keep)) for k in range(data.shape[2])], axis=2)


def surface(name, scan, color, even, half=False, ridge=0):
    """A picture that is grey on average, to multiply a colour with. Its height is in the clear part, from 0.5 to 1.
    `half` makes it half as large. The top `ridge` rows of points are replaced by those below them."""
    def part(kind):
        rows = pixels(f"{scan}/{kind}.jpg")
        if ridge:
            rows[-ridge:] = rows[-2 * ridge:-ridge]
        return rows

    seen = part("Diffuse")[..., :3]
    # What is lighter or darker over a large part would show that the picture repeats.
    seen = seen * (1 - even + even * seen.mean(axis=(0, 1)) / np.maximum(blurred(seen, 110), 0.02))
    grey = seen.mean(axis=2, keepdims=True)
    seen = grey + color * (seen - grey) / np.maximum(seen.mean(axis=(0, 1)), 0.05) * grey.mean()
    seen *= 0.5 / seen.mean(axis=(0, 1))
    high = part("Displacement")[..., :1]
    high = high - blurred(high, 110)
    high = np.clip(0.5 + high / (6 * high.std()), 0, 1)
    if name.endswith("iron"):  # its photograph has no shadows, so that one would not see its ribs
        seen *= 0.7 + 0.6 * high
        seen *= 0.5 / seen.mean(axis=(0, 1))
    made = np.concatenate([seen, 0.5 + 0.5 * high], axis=2)
    if half:
        made = (made[::2, ::2] + made[1::2, ::2] + made[::2, 1::2] + made[1::2, 1::2]) / 4
    save(name, made, 72)


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def scanned(scan):
    """The parts of a scan, upright and each with its foot at 0."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(scans, scan, scan + ".gltf"))
    parts = sorted((o for o in set(bpy.data.objects) - before if o.type == "MESH"), key=lambda o: o.name)
    for part in parts:
        part.data.transform(part.matrix_world)
        part.parent = None
        part.matrix_world = Matrix()
        # A file for games has each edge of the picture twice. One surface can be made simpler without tearing.
        whole = bmesh.new()
        whole.from_mesh(part.data)
        bmesh.ops.remove_doubles(whole, verts=whole.verts, dist=1e-5)
        whole.to_mesh(part.data)
        whole.free()
        places = corners(part.data)
        middle = (places.min(axis=0) + places.max(axis=0)) / 2
        part.data.transform(Matrix.Translation((-middle[0], -middle[1], -places[:, 2].min())))
    return parts


def corners(mesh):
    places = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", places)
    return places.reshape(-1, 3)


def simpler(mesh, triangles):
    thing = bpy.data.objects.new("simpler", mesh.copy())
    bpy.context.collection.objects.link(thing)
    decimate = thing.modifiers.new("decimate", "DECIMATE")
    decimate.ratio = min(1, triangles / sum(len(p.vertices) - 2 for p in mesh.polygons))
    made = bpy.data.meshes.new_from_object(thing.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(thing)
    return made


def joined(name, parts):
    """One mesh of many copies: pairs of a mesh and where it goes."""
    things = []
    for mesh, where in parts:
        thing = bpy.data.objects.new(name, mesh.copy())
        thing.data.transform(where)
        bpy.context.collection.objects.link(thing)
        things.append(thing)
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[0]
    if len(things) > 1:
        bpy.ops.object.join()
    things[0].name = things[0].data.name = name
    things[0].data.materials.clear()
    return things[0]


def block(size, look, is_round):
    """A rough block of stone, with the picture of limestone on all sides, two metres wide."""
    dice = random.Random(look)
    shape = bmesh.new()
    bmesh.ops.create_cube(shape, size=1)
    for corner in shape.verts:
        corner.co = Vector([side * (1 + dice.uniform(-0.2, 0.07)) * wide for side, wide in zip(corner.co, size)])
    if is_round:
        bmesh.ops.bevel(shape, geom=shape.edges[:], offset=0.17 * min(size), segments=1, affect="EDGES", profile=0.5)
    bmesh.ops.triangulate(shape, faces=shape.faces[:])
    on = shape.loops.layers.uv.new("UVMap")
    shift = (dice.random(), dice.random())
    for face in shape.faces:
        way = max(range(3), key=lambda k: abs(face.normal[k]))
        for loop in face.loops:
            place = [value for k, value in enumerate(loop.vert.co) if k != way]
            loop[on].uv = (place[0] / 2 + shift[0], place[1] / 2 + shift[1] + 0.31 * way)
    mesh = bpy.data.meshes.new("block")
    shape.to_mesh(mesh)
    shape.free()
    return mesh


def stones():
    """Six boulders, and a wall without mortar as in the west of Ireland. Both in two shapes: for near, and for further away."""
    fresh()
    rocks = []
    for part in scanned("rock_moss_set_01"):
        places = corners(part.data)
        low, high = places.min(axis=0), places.max(axis=0)
        middle = Vector(((low + high) / 2).tolist())
        rocks.append((part.data, middle, Vector((high - low).tolist())))
    models = []
    for i, (mesh, middle, size) in enumerate(rocks):
        scale = 2 / max(size.x, size.y)
        # A quarter is in the ground.
        where = Matrix.Scale(scale, 4) @ Matrix.Translation(-middle + Vector((0, 0, 0.25 * size.z)))
        for level, triangles in enumerate((700, 160)):
            models.append(joined(f"rock{i}_{level}", [(simpler(mesh, triangles), where)]))
    for form in range(2):
        blocks = []
        LONG, HIGH = 3.0, 1.0
        up = -0.35
        while up < HIGH:
            high = random.uniform(0.1, 0.19) if up > 0.2 else random.uniform(0.17, 0.26)
            along = random.uniform(-0.1, 0.0)
            while along < LONG - 0.05:
                long = high * random.uniform(1.1, 3.0)
                blocks.append(((along + long / 2, random.gauss(0, 0.012), up + high / 2), (long * 0.99, random.uniform(0.36, 0.44) - 0.1 * up, high * 1.02), random.gauss(0, 0.045)))
                along += long
            up += high * 0.97
        # The top row stands on its side.
        along = 0.0
        while along < LONG:
            long = random.uniform(0.07, 0.17)
            high = random.uniform(0.16, 0.3)
            blocks.append(((along + long / 2, random.gauss(0, 0.02), up + high / 2 - 0.03), (long, random.uniform(0.26, 0.36), high), random.gauss(0.16, 0.1)))
            along += long
        looks = [random.random() for _ in blocks]
        for level in range(2):
            models.append(joined(f"wall{form}_{level}", [(block(size, look, level == 0), Matrix.Translation(place) @ Matrix.Rotation(leans, 4, "Y")) for (place, size, leans), look in zip(blocks, looks)]))
    bpy.ops.object.select_all(action="DESELECT")
    for model in models:
        model.data.shade_smooth()
        model.select_set(True)
        print(model.name, len(model.data.polygons))
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, "stones.glb"), use_selection=True, export_materials="NONE", export_yup=True)
    seen = pixels("rock_moss_set_01/textures/rock_moss_set_01_diff_1k.jpg")[..., :3]
    grey = seen.mean(axis=2, keepdims=True)
    average = seen[grey[..., 0] > 0.02].mean()  # a part of the picture is not used, and black
    seen = np.where(grey > 0.02, seen, average)
    grey = seen.mean(axis=2, keepdims=True)
    # Limestone is pale and grey.
    save("stone", np.concatenate([(grey + 0.2 * (seen - grey)) * 0.55 / average, np.ones_like(grey)], axis=2), 78)
    save("stone-bends", pixels("rock_moss_set_01/textures/rock_moss_set_01_nor_gl_1k.jpg"), 78)


def leafy(scan, part="", alpha="alpha.png"):
    """The material of a scanned plant, as bright as in the photograph, whatever the light."""
    material = bpy.data.materials.new(scan)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    def picture(path, space):
        node = nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(os.path.join(scans, scan, path))
        node.image.colorspace_settings.name = space
        return node
    shown, clear, mix = nodes.new("ShaderNodeBsdfDiffuse"), nodes.new("ShaderNodeBsdfTransparent"), nodes.new("ShaderNodeMixShader")
    links.new(picture(f"textures/{scan}{part}_diff_1k.jpg", "sRGB").outputs[0], shown.inputs[0])
    if alpha:
        links.new(picture(alpha, "Non-Color").outputs[0], mix.inputs[0])
    else:
        mix.inputs[0].default_value = 1
    links.new(clear.outputs[0], mix.inputs[1])
    links.new(shown.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes.new("ShaderNodeOutputMaterial").inputs[0])
    return material


def photograph(name, wide, high, middle, turn, across):
    """What stands there now, on a clear ground: the colours, and how much of each point is covered."""
    scene = bpy.context.scene
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = across
    camera.location, camera.rotation_euler = middle, turn
    scene.collection.objects.link(camera)
    scene.camera = camera
    world = bpy.data.worlds.new("light")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    scene.world = world
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.transparent_max_bounces = 40
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = wide, high, 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = os.path.join(out, name + "-photo.png")
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(scene.render.filepath)
    image.alpha_mode = "CHANNEL_PACKED"
    image.colorspace_settings.name = "Non-Color"
    data = np.empty(wide * high * 4, dtype=np.float32)
    image.pixels.foreach_get(data)
    os.remove(scene.render.filepath)
    return data.reshape(high, wide, 4)


def without_edges(data):
    """Clear points get the colour of what is near, or leaves would have dark edges."""
    color, solid = data[..., :3] * data[..., 3:], data[..., 3:]
    filled = data[..., :3].copy()
    known = solid[..., 0] > 0.6
    for sigma in (2, 6, 20, 80):
        near, weight = blurred(color, sigma), blurred(solid, sigma)
        use = ~known & (weight[..., 0] > 0.02)
        filled[use] = (near / np.maximum(weight, 1e-4))[use]
        known |= use
    filled[~known] = color.sum(axis=(0, 1)) / solid.sum()
    return np.concatenate([filled, solid], axis=2)


def scattered(material, parts):
    for mesh, where in parts:
        thing = bpy.data.objects.new("part", mesh)
        thing.matrix_world = where
        bpy.context.collection.objects.link(thing)
        if material:
            mesh.materials.clear()
            mesh.materials.append(material)


# Where the leaves are in the picture of the shrub: left, right, foot and tip, all from its left bottom corner.
LEAVES = [(0.05, 0.27, 0.70, 0.94), (0.32, 0.52, 0.63, 0.89), (0.03, 0.32, 0.36, 0.69), (0.46, 0.6, 0.43, 0.63), (0.47, 0.76, 0.08, 0.39)]


def twig():
    """A twig with leaves like those of a hazel, seen from above: the left half of the picture of twigs in plants.ts."""
    fresh()
    leaf_material = leafy("shrub_03")
    shape = bmesh.new()
    on = shape.loops.layers.uv.new("UVMap")

    def leaf(foot, turn, long, up):
        left, right, low, high = random.choice(LEAVES)
        wide = long * (right - left) / (high - low)
        lies = Matrix.Translation((*foot, up)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(random.gauss(0, 0.45), 4, "X") @ Matrix.Rotation(random.gauss(0, 0.35), 4, "Y")
        rows = []
        for along in (0, 0.33, 0.67, 1):
            # Along its middle a leaf is folded a little, and its tip hangs.
            rows.append([(shape.verts.new(lies @ Vector((along * long, (0.5 - side) * wide, 0.12 * wide * abs(side - 0.5) * 2 - 0.22 * long * along ** 2))), (left + side * (right - left), low + along * (high - low))) for side in (0, 0.5, 1)])
        for one, two in zip(rows, rows[1:]):
            for k in (0, 1):
                four = (one[k], one[k + 1], two[k + 1], two[k])
                face = shape.faces.new([corner for corner, _ in four])
                for loop, (_, uv) in zip(face.loops, four):
                    loop[on].uv = uv

    for i in range(21):
        around = i * 2.39996 + random.uniform(-0.2, 0.2)
        reach = random.uniform(0.16, 0.43)
        for k in range(10):
            part = (k + 1) / 10
            side = 1 if k % 2 else -1
            bent = around + 0.35 * part * (1 if i % 2 else -1)
            foot = (math.cos(bent) * reach * part, math.sin(bent) * reach * part)
            leaf(foot, bent + side * random.uniform(0.35, 1.1) * (1 - 0.6 * part), random.uniform(0.07, 0.11), 0.02 * i + 0.012 * k)
    mesh = bpy.data.meshes.new("leaves")
    shape.to_mesh(mesh)
    shape.free()
    scattered(leaf_material, [(mesh, Matrix())])
    return photograph("twig", 512, 512, (0, 0, 3), (0, 0, 0), 1.0)


def young(scan, twigs, wood):
    """Young conifers, each lying along x with its foot at 0: seen from above, they look like a branch."""
    trees = scanned(scan)
    clear = f"{twigs}_alpha.png"
    looks = {"twig": leafy(scan, "_" + twigs, clear), "wood": leafy(scan, "_" + wood, None)}
    for tree in trees:
        bpy.context.collection.objects.unlink(tree)
        for slot in range(len(tree.data.materials)):
            tree.data.materials[slot] = looks["twig" if "twig" in tree.data.materials[slot].name else "wood"]
        tree.data.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
    return [tree.data for tree in trees]


def fir_branch():
    """The right half: a branch from its foot at the left to its tip, with side branches."""
    fresh()
    trees = young("fir_sapling", "twigs", "branches")
    parts = [(trees[0], Matrix.Diagonal((0.86, 1.15, 1, 1)))]
    for i in range(8):
        along, side = 0.05 + 0.075 * i, 1 if i % 2 else -1
        lies = Matrix.Rotation(side * random.uniform(0.55, 0.8), 4, "Z") @ Matrix.Rotation(random.uniform(0, 6), 4, "X") @ Matrix.Scale(random.uniform(0.6, 0.72) * (1 - 0.06 * i), 4)
        parts.append((trees[1 + i % 2], Matrix.Translation((along, 0, -0.03 * i)) @ lies))
    scattered(None, parts)
    return photograph("fir", 512, 512, (0.5, 0, 3), (0, 0, 0), 1.0)


def pine_tuft():
    """The end of a pine branch, seen from above: tufts in all directions."""
    fresh()
    trees = young("pine_sapling_small", "twig", "bark")
    parts = []
    for i in range(9):
        lies = Matrix.Rotation(i * 2.39996, 4, "Z") @ Matrix.Rotation(-random.uniform(0.1, 0.9), 4, "Y") @ Matrix.Rotation(random.uniform(0, 6), 4, "X") @ Matrix.Scale(random.uniform(0.42, 0.55), 4)
        parts.append((trees[i % 3], lies))
    scattered(None, parts)
    return photograph("pine", 512, 512, (0, 0, 3), (0, 0, 0), 1.0)


def twigs(name, left, right):
    halves = []
    for seen in (left, right):
        print(name, "covers", seen[..., 3].mean())
        seen = without_edges(seen)
        # Only a little of its own colour: that of the tree is multiplied with it.
        grey = seen[..., :3].mean(axis=2, keepdims=True)
        seen[..., :3] = (grey + 0.25 * (seen[..., :3] - grey)) * 0.76 / (grey * seen[..., 3:]).sum() * seen[..., 3:].sum()
        halves.append(seen)
    both = np.concatenate(halves, axis=1)
    both[:24, :24] = 1  # for trunks and other solid parts
    save(name, both, 82)


def grass():
    """Four clumps from the side, next to each other."""
    fresh()
    kinds = [(name, [m for m in scanned(name) if "LOD0" in m.name or name.endswith("02")]) for name in ("grass_medium_01", "grass_medium_02")]
    for _, plants in kinds:
        for plant in plants:
            bpy.context.collection.objects.unlink(plant)
    for name, plants in kinds:
        parts = []
        for clump in range(4):
            tall = 1.0 + 0.12 * clump
            for i in range(13):
                mesh = random.choice(plants).data
                x = random.gauss(0, 0.085)
                parts.append((mesh, Matrix.Translation((clump * 0.5 + 0.25 + max(-0.13, min(0.13, x)), random.uniform(-0.1, 0.1), -0.01)) @ Matrix.Rotation(random.uniform(0, 6.28), 4, "Z") @ Matrix.Diagonal((1, 1, tall, 1)) @ Matrix.Scale(random.uniform(0.7, 1.1), 4)))
        scattered(leafy(name), parts)
    seen = photograph("grass", 2048, 512, (1.0, -3, 0.25), (math.pi / 2, 0, 0), 2.0)
    seen = without_edges(seen)
    solid = seen[..., 3:]
    print("mean colour of grass", (seen[..., :3] * solid).sum(axis=(0, 1)) / solid.sum())
    # The land gives the green: only a little of its own is left.
    grey = seen[..., :3].mean(axis=2, keepdims=True)
    seen[..., :3] = grey + 0.4 * (seen[..., :3] - grey)
    seen[..., :3] *= 0.5 / ((seen[..., :3] * solid).sum(axis=(0, 1)) / solid.sum()).mean()
    save("grass", seen, 80)


for name, scan, color, even in (("ground", "leafy_grass", 0.25, 1), ("limestone", "rock_wall_02", 0.3, 0.7), ("road", "worn_asphalt", 0.2, 1), ("loose", "rocky_trail", 0.5, 1), ("bark", "bark_brown_02", 0.3, 1)):
    surface(name, scan, color, even)
# Roofs and walls of houses.
for name, scan, color, half, ridge in (
    ("barrel", "clay_roof_tiles_02", 0.5, False, 0), ("pantile", "roof_09", 0.4, False, 0), ("flat-tile", "clay_roof_tiles_03", 0.5, False, 0), ("slate", "roof_slates_03", 0.6, False, 70),
    ("shingle", "roof_slates_02", 0.5, False, 0), ("grey-tile", "grey_roof_tiles", 0.3, False, 0), ("thatch", "thatch_roof_angled", 0.4, True, 0), ("iron", "corrugated_iron", 0.5, True, 0),
    ("brick", "red_brick", 1, True, 0), ("plaster", "clay_plaster", 0.3, True, 0), ("thin-stone", "rustic_stone_wall_02", 0.7, False, 0), ("gold-stone", "yellow_stone_wall", 0.7, False, 0),
    ("grey-stone", "stone_wall_04", 0.7, False, 0), ("board", "brown_planks_05", 0.4, True, 0), ("beam", "dark_wooden_planks", 0.7, False, 0), ("dark-board", "japanese_wooden_wall", 0.5, False, 0), ("log", "wood_plank_wall", 0.5, True, 0),
):
    surface("../houses/" + name, scan, color, 0.8, half, ridge)
stones()
fir = fir_branch()
twigs("twigs", twig(), fir)
twigs("pines", pine_tuft(), fir)
grass()
