# SPDX-License-Identifier: AGPL-3.0-or-later
"""Makes the riders of src/render/rider/ from Blender's Human Base Meshes (CC0), dressed and sitting on the bike.

blender --background --python-exit-code 1 --python tools/rider.py -- <human_base_meshes_bundle.blend> <out> [female or neutral]

The body is measured as it stands, then bent into the position on the bike while the clothes hang on it as real cloth.
In the game, the parts of rider-model.ts move it from there. Distances are in metres. In the game x is ahead, y up and z right.
"""
import gzip, json, math, struct, sys
import bmesh, bpy, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

BUNDLE, OUT, *LOOKS = sys.argv[sys.argv.index("--") + 1:]
LOOKS = ["male", *(LOOKS or ["female", "neutral"])]  # the others use his weights
LEG_M = 0.81  # from hip to ankle, which fits the bike
HIPS = np.array([-0.17, 0.97, 0])
HOLD = np.array([0.452, 0.992, 0.216])  # the right wrist, with the hand on the brake hood
TRUNK, BELLY, SEAT, ARM, FOREARM, HAND, THIGH, SHIN, FOOT, HEAD, FACE = 1, 19, 18, 21, 12, 9, 24, 15, 14, 17, 22
FINGERS = [(64, 65, 66, 67), (68, 69, 70, 71), (72, 73, 74, 75), (76, 77, 78, 79), (80, 81, 82, 83)]  # from the little one to the thumb
PARTS = ["pelvis", "torso", "head", "thigh0", "shin0", "foot0", "upper0", "lower0", "hand0", "thigh1", "shin1", "foot1", "upper1", "lower1", "hand1"]


def game(v):
    """From Blender's body, which looks along -y, to the game."""
    v = np.asarray(v)
    return np.stack([-v[..., 1], v[..., 2], -v[..., 0]], axis=-1)


def blender(v):
    v = np.asarray(v)
    return np.stack([-v[..., 2], -v[..., 0], v[..., 1]], axis=-1)


unit = lambda v: np.asarray(v) / np.linalg.norm(v)
slope = lambda low, high, v: np.clip((v - low) / (high - low), 0, 1)
smooth = lambda low, high, v: (lambda t: t * t * (3 - 2 * t))(slope(low, high, v))


def positions(data):
    flat = np.empty(len(data.vertices) * 3, np.float32)
    data.vertices.foreach_get("co", flat)
    return flat.reshape(-1, 3).astype(float)


def bodies():
    bpy.ops.wm.open_mainfile(filepath=BUNDLE, use_scripts=False)
    male, female = [bpy.data.objects[f"GEO-body_{name}_realistic"].data for name in ("male", "female")]
    zones = np.empty(len(male.polygons), int)
    male.attributes[".sculpt_face_set"].data.foreach_get("value", zones)
    faces = [tuple(p.vertices) for p in male.polygons]
    at = {"male": positions(male), "female": positions(female)}
    at["neutral"] = 0.5 * at["male"] + 0.5 * at["female"]
    # Both sides get the same zones: those of the left one.
    middles = np.array([at["neutral"][list(f)].mean(0) for f in faces])
    tree = KDTree(len(faces))
    for i, m in enumerate(middles):
        tree.insert(m, i)
    tree.balance()
    zones = np.array([z if m[0] >= 0 else zones[tree.find((-m[0], m[1], m[2]))[1]] for z, m in zip(zones, middles)])
    return at, faces, zones


def frame(along, towards):
    """Turns x to `along`, and y as much as possible to `towards`."""
    x = unit(along)
    y = unit(towards - x * np.dot(x, towards))
    return np.stack([x, y, np.cross(x, y)], axis=1)


def moved(turn, old, new):
    """A move that brings the place `old` to `new`."""
    made = np.eye(4)
    made[:3, :3] = turn
    made[:3, 3] = np.asarray(new) - turn @ np.asarray(old)
    return made


turned = lambda axis, angle: np.array(Matrix.Rotation(angle, 3, Vector(axis)))
put = lambda m, p: (m @ np.append(p, 1))[:3]


def joint(start, end, first, second, out):
    """The same as joint() in rider-model.ts."""
    along = end - start
    reach = min(np.linalg.norm(along), first + second)
    along = unit(along)
    middle = (first ** 2 - second ** 2 + reach ** 2) / (2 * reach)
    return start + along * middle + unit(out - along * np.dot(out, along)) * math.sqrt(max(0, first ** 2 - middle ** 2))


def skeleton(at, faces, zones):
    """The joints of the standing body, from rings of points that are the same in all three. Only for its left side."""
    zone_points = lambda z: {i for f, k in zip(faces, zones) if k == z for i in f if at["male"][i][0] > -1e-4}
    points = {z: zone_points(z) for z in set(zones)}
    ring = lambda a, b: sorted(points[a] & points[b])
    male = at["male"]
    slab = lambda z, low, high, half=0.018: [i for i, (x, y, h) in enumerate(male) if abs(h - z) < half and low < x < high]
    found = {
        "knee": slab(0.455, 0.05, 0.2), "ankle": slab(0.085, 0.1, 0.23, 0.02), "hip": slab(0.86, 0.02, 0.17), "elbow": slab(1.075, 0.24, 0.35), "wrist": slab(0.885, 0.33, 0.41),
        "shoulder": slab(1.36, 0.14, 0.22), "waist": slab(1.02, 0, 0.16), "ribs": slab(1.17, 0, 0.165), "collar": slab(1.34, 0, 0.1), "neck": slab(1.43, 0, 0.07), "skull": slab(1.50, 0, 0.065),
    }
    for f, (a, b, c, tip) in enumerate(FINGERS):
        found |= {f"f{f}0": ring(HAND, a), f"f{f}1": ring(a, b), f"f{f}2": ring(b, c), f"f{f}3": sorted(points[tip])}
    return found


# How thick each part of the female body becomes, compared with the scan: a light, trained cyclist with a BMI of about 19, as professionals have.
LEAN = {"pelvis": 0.87, "lumbar": 0.97, "chest": 1.0, "neck": 0.95, "head": 0.98, "thigh": 0.945, "shin": 1.0, "upper": 0.93, "lower": 0.97, "hand": 0.95, "foot": 0.97, "f": 0.95}

NARROW = 0.19  # how much closer to the middle her shoulders are, as part of their distance


def leaner(body, rings, names, weights):
    """The same body with less on its bones: every point comes closer to the line through the middle of its part."""
    J = {name: body[r].mean(0) for name, r in rings.items()}
    for name in ("waist", "ribs", "collar", "neck", "skull"):
        J[name][0] = 0
    lines = {"pelvis": (J["hip"] * [0, 1, 1], J["waist"]), "lumbar": (J["waist"], J["ribs"]), "chest": (J["ribs"], J["collar"]), "neck": (J["neck"], J["skull"]), "head": (J["skull"], J["skull"] + [0, 0, 0.1]),
             "thigh": (J["hip"], J["knee"]), "shin": (J["knee"], J["ankle"]), "foot": (J["ankle"], J["ankle"] - [0, 0.1, 0.05]), "upper": (J["shoulder"], J["elbow"]), "lower": (J["elbow"], J["wrist"]), "hand": (J["wrist"], J["f20"])}
    made = np.zeros_like(body)
    for g, name in enumerate(names):
        is_finger = name[0] == "f" and name[1].isdigit()
        part = "hand" if is_finger else name.rstrip("01")
        side = -1 if (name[1] if is_finger else name[-1]) == "1" else 1
        start, end = [p * [side, 1, 1] for p in lines[part]]
        along = unit(end - start)
        on_line = start + np.outer((body - start) @ along, along)
        line = on_line.copy()
        if part == "thigh":  # narrower hips too
            line[:, 0] *= 0.87 + 0.13 * slope(0, np.linalg.norm(end - start), (body - start) @ along)
        if part == "chest":  # narrower from the ribs up to the shoulders
            keep = 1 - NARROW * smooth(J["ribs"][2], J["shoulder"][2] - 0.03, body[:, 2])
            made += weights[:, g:g + 1] * (line + (body - on_line) * LEAN[part] * np.stack([keep, np.ones_like(keep), np.ones_like(keep)], axis=1))
            continue
        if part in ("upper", "lower", "hand"):
            line[:, 0] -= side * NARROW * J["shoulder"][0]
        thick = LEAN["f" if is_finger else part]
        if part == "upper":  # slim up to the top of the arm
            thick = (thick - 0.09 * (1 - slope(0, 0.6 * np.linalg.norm(end - start), (body - start) @ along)))[:, None]
        made += weights[:, g:g + 1] * (line + (body - on_line) * thick)
    return made


def dressed(look, body, faces, zones, rings, weights=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    J = {name: body[r].mean(0) for name, r in rings.items()}
    for name in ("waist", "ribs", "collar", "neck", "skull"):
        J[name][0] = 0
    J["hip"][0] *= 0.95
    J["hip"][1] = 0.5 * J["waist"][1]
    J["waist"][1] += 0.02
    size = LEG_M / (np.linalg.norm(J["hip"] - J["knee"]) + np.linalg.norm(J["knee"] - J["ankle"]))
    body, J = body * size, {k: v * size for k, v in J.items()}
    long = {k: np.linalg.norm(J[a] - J[b]) for k, a, b in (("thigh", "hip", "knee"), ("shin", "knee", "ankle"), ("upper", "shoulder", "elbow"), ("lower", "elbow", "wrist"))}
    whole = bpy.data.meshes.new("whole")
    whole.from_pydata([tuple(p) for p in body], [], faces)
    solid = bmesh.new()
    solid.from_mesh(whole)
    tall = body[:, 2].max()
    print(look, "height", round(float(tall), 2), "weight for that height (BMI)", round(abs(solid.calc_volume()) * 1040 / tall ** 2, 1))
    solid.free()
    wide = lambda low, high: np.abs(body[(body[:, 2] > low * size) & (body[:, 2] < high * size), 0])
    print(look, "shoulders, as part of the hips", round(float(wide(1.3, 1.42).max() / wide(0.8, 0.9)[wide(0.8, 0.9) < 0.24 * size].max()), 2))
    print(look, "size", round(size, 3), {k: round(float(v), 3) for k, v in long.items()}, "height", round(float(body[:, 2].max()), 3))

    # The bones, each from its name's joint to the next, and how each moves when the rider sits down.
    moves, bones = {}, {}
    seat = np.array([0, J["hip"][1], J["hip"][2]])
    X = (1, 0, 0)
    now = moved(turned(X, math.radians(33)), seat, blender(HIPS + [0, 0.005, 0]))
    bones["pelvis"], moves["pelvis"] = (seat, J["waist"], None), now
    last = "pelvis"
    for name, start, end, bent in (("lumbar", "waist", "ribs", 9), ("chest", "ribs", "collar", 9), ("neck", "neck", "skull", -22), ("head", "skull", None, -26)):
        now = moved(turned(X, math.radians(bent)) @ now[:3, :3], J[start], put(now, J[start]))
        bones[name], moves[name] = (J[start], J[end] if end else J[start] + [0, 0, 0.15 * size], last), now
        last = name
    joints = {"head": game(put(moves["head"], J["skull"]))}
    for side in (1, -1):  # 1 is the left one, as in Blender
        flip = np.array([side, 1, 1])
        part = lambda name: J[name] * flip
        s = 0 if side > 0 else 1
        hip, ankle = put(moves["pelvis"], part("hip")), blender([-0.165, 0.345, -side * 0.115])
        knee = joint(hip, ankle, long["thigh"], long["shin"], blender([1, 0.4, -side * 0.06]))
        ahead = np.array([0, -1, 0.0])
        for name, a, b, a2, b2 in ((f"thigh{s}", "hip", "knee", hip, knee), (f"shin{s}", "knee", "ankle", knee, ankle)):
            turn = frame(b2 - a2, blender([1, 0.6, 0])) @ frame(part(b) - part(a), ahead).T
            bones[name], moves[name] = (part(a), part(b), "pelvis" if a == "hip" else f"thigh{s}"), moved(turn, part(a), a2)
        bones[f"foot{s}"] = (part("ankle"), part("ankle") + [0, -0.12 * size, -0.05 * size], f"shin{s}")
        moves[f"foot{s}"] = moved(turned(X, 0), part("ankle"), ankle)
        # The shoulders come forward with the arms.
        shoulder = put(moves["chest"], part("shoulder")) + blender([0.03, -0.012, side * 0.012])
        wrist = blender(HOLD * [1, 1, -side])
        elbow = joint(shoulder, wrist, long["upper"], long["lower"], blender([-0.4, -0.6, -side * (0.12 if look == "female" else 0.55)]))
        bend, bend2 = [unit(w - a) - unit(e - a) for a, e, w in ((part("shoulder"), part("elbow"), part("wrist")), (shoulder, elbow, wrist))]
        for name, a, b, a2, b2, before in ((f"upper{s}", "shoulder", "elbow", shoulder, elbow, "chest"), (f"lower{s}", "elbow", "wrist", elbow, wrist, f"upper{s}")):
            bones[name] = (part(a), part(b), before)
            moves[name] = moved(frame(b2 - a2, bend2) @ frame(part(b) - part(a), bend).T, part(a), a2)
        # The hand lies on the hood from the outside, and the fingers go round it.
        across = part("f00") - part("f30")
        ahead = part("f20") - part("wrist")
        palm = np.cross(ahead, across) * side
        palm = palm * (1 if palm[0] * side < 0 else -1)
        hand = frame(blender([1, -0.2, side * 0.1]), blender([0, -0.72, side * 0.7])) @ frame(ahead, palm).T
        bones[f"hand{s}"], moves[f"hand{s}"] = (part("wrist"), part("f20"), f"lower{s}"), moved(hand, part("wrist"), wrist)
        for f in range(5):
            now, before = moves[f"hand{s}"], f"hand{s}"
            for k, curl in enumerate((18, 24, 18) if f == 4 else (30 + 3 * f, 58, 34)):
                start, end = part(f"f{f}{k}"), part(f"f{f}{k + 1}")
                axis = unit(np.cross(end - start, palm)) if f < 4 else unit(np.cross(end - start, palm + 0.9 * unit(across) * np.linalg.norm(palm)))
                now = moved(now[:3, :3] @ turned(axis, math.radians(curl)), start, put(now, start))
                name = f"f{s}{f}{k}"
                bones[name], moves[name] = (start, end, before), now
                before = name
        joints |= {f"{k}{s}": game(v) for k, v in (("hip", hip), ("knee", knee), ("ankle", ankle), ("shoulder", shoulder), ("elbow", elbow), ("wrist", wrist))}

    rig = bpy.data.objects.new("rig", bpy.data.armatures.new("rig"))
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (start, end, before) in bones.items():
        b = rig.data.edit_bones.new(name)
        b.head, b.tail = start, end
        if before:
            b.parent = rig.data.edit_bones[before]
    bpy.ops.object.mode_set(mode="OBJECT")

    def thing(name, at, faces):
        data = bpy.data.meshes.new(name)
        data.from_pydata([tuple(p) for p in at], [], faces)
        data.polygons.foreach_set("use_smooth", [True] * len(faces))
        made = bpy.data.objects.new(name, data)
        scene.collection.objects.link(made)
        return made

    skin = thing("skin", body, faces)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    skin.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    names = [g.name for g in skin.vertex_groups]
    first = weights
    if weights is None:
        weights = np.zeros((len(body), len(names)))
        for v in skin.data.vertices:
            for g in v.groups:
                weights[v.index, g.group] = g.weight
        assert weights.sum(1).min() > 0.01, "Blender found no bone for some points"
        weights /= weights.sum(1, keepdims=True)
        first = weights

    # Sits down in the first half of the time, and then the cloth comes to rest.
    SIT, REST = 36, 62
    for name in bones:
        rig.pose.bones[name].rotation_mode = "QUATERNION"
        for what in ("location", "rotation_quaternion"):
            rig.pose.bones[name].keyframe_insert(what, frame=1)
    for name in bones:  # from the trunk outwards
        b = rig.pose.bones[name]
        b.matrix = Matrix(moves[name]) @ b.bone.matrix_local
        bpy.context.view_layer.update()
    for name in bones:
        for what in ("location", "rotation_quaternion"):
            rig.pose.bones[name].keyframe_insert(what, frame=SIT)
    skin.modifiers[0].use_deform_preserve_volume = True

    zone_of = [set() for _ in body]
    for f, z in zip(faces, zones):
        for i in f:
            zone_of[i].add(int(z))
    beside = np.abs(body)[:, 0]
    up = body[:, 2] / size
    normals = np.array([v.normal for v in skin.data.vertices])
    sleeve = np.array([np.dot(p * [np.sign(p[0]) or 1, 1, 1] - J["shoulder"], unit(J["elbow"] - J["shoulder"])) for p in body]) / long["upper"]  # 0 at the shoulder and 1 at the elbow
    leg = (J["hip"][2] - body[:, 2]) / long["thigh"]
    on_arm = np.array([bool(z & {ARM, FOREARM, HAND, *(k for f in FINGERS for k in f)}) for z in zone_of]) & (beside > 0.15 * size)
    waist_up = J["waist"][2] / size

    # What is above the legs does not move with them, and a jersey hangs from the back.
    at_bone = {name: g for g, name in enumerate(names)}
    thighs = [at_bone["thigh0"], at_bone["thigh1"]]
    calm = (smooth(-0.07, 0.03, up - J["hip"][2] / size) * ~on_arm)[:, None]
    weights = weights.copy()
    weights[:, at_bone["pelvis"]] += (weights[:, thighs] * calm).sum(1)
    weights[:, thighs] *= 1 - calm
    hanging = weights.copy()
    hips = hanging[:, [at_bone["pelvis"], *thighs]].sum(1)
    hanging[:, thighs] = 0
    hanging[:, at_bone["pelvis"]], hanging[:, at_bone["lumbar"]] = 0.2 * hips, hanging[:, at_bone["lumbar"]] + 0.8 * hips

    for g, group in enumerate(skin.vertex_groups):
        group.remove(range(len(body)))
        for i in np.nonzero(weights[:, g] > 0.001)[0]:
            group.add([int(i)], weights[i, g], "REPLACE")

    def garment(name, keep, ease, smoothing, cut, weights):
        """Cloth over a part of the body. `cut` has planes (place, direction) at which it ends."""
        chosen = [f for f, z in zip(faces, zones) if keep(f, z)]
        used = sorted({i for f in chosen for i in f})
        new = {i: n for n, i in enumerate(used)}
        made = thing(name, body[used] + normals[used] * np.asarray(ease)[used][:, None], [tuple(new[i] for i in f) for f in chosen])
        for g, bone in enumerate(names):
            group = made.vertex_groups.new(name=bone)
            for n, i in enumerate(used):
                if weights[i, g] > 0.001:
                    group.add([n], weights[i, g], "REPLACE")
        b = bmesh.new()
        b.from_mesh(made.data)
        for f, z in zip(b.faces, [z for f, z in zip(faces, zones) if keep(f, z)]):
            f.material_index = int(z == ARM)
        for where, place, way in cut:
            those = [f for f in b.faces if where(f.calc_center_median(), f.material_index == 1)]
            geom = list({e for f in those for e in f.edges} | {v for f in those for v in f.verts}) + those
            bmesh.ops.bisect_plane(b, geom=geom, plane_co=place, plane_no=way, clear_outer=True, dist=1e-5)
        # Cloth goes straight over what is hollow.
        inside = [v for v in b.verts if not v.is_boundary]
        before = {v: v.co.copy() for v in inside}
        for _ in range(smoothing):
            bmesh.ops.smooth_vert(b, verts=inside, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        b.normal_update()
        for v in inside:
            under = (before[v] - v.co).dot(v.normal)
            if under > 0:
                v.co += v.normal * under
        b.to_mesh(made.data)
        b.free()
        return made

    def hangs(cloth, pins, stiff, shrink):
        made = cloth.modifiers.new("rig", "ARMATURE")
        made.object, made.use_deform_preserve_volume = rig, True
        group = cloth.vertex_groups.new(name="pins")
        for v in cloth.data.vertices:
            p = np.array(v.co)
            group.add([v.index], float(pins(p)), "REPLACE")
        fine = cloth.modifiers.new("fine", "SUBSURF")
        fine.levels = 1
        made = cloth.modifiers.new("cloth", "CLOTH")
        s = made.settings
        s.quality, s.mass, s.air_damping = 8, 0.18, 2
        s.tension_stiffness = s.compression_stiffness = stiff
        s.shear_stiffness, s.bending_stiffness = stiff / 3, 0.1
        s.shrink_min = shrink
        s.vertex_group_mass, s.pin_stiffness = "pins", 4
        made.collision_settings.distance_min, made.collision_settings.collision_quality = 0.002, 4
        made.point_cache.frame_end = REST

    arm_way = unit(J["elbow"] - J["shoulder"])
    hem, sleeve_end, short_end, collar = J["hip"][2] + 0.035 * size, 0.64, 0.68, J["neck"][2] + 0.012 * size
    cuts = lambda ends: [(where, tuple(place), tuple(way)) for where, place, way in ends]
    mirrored = np.array([-1, 1, 1])
    sleeves = [((lambda c, on_arm, k=k: on_arm and c.x * k > 0), (J["shoulder"] + arm_way * sleeve_end * long["upper"]) * [k, 1, 1], arm_way * [k, 1, 1]) for k in (1, -1)]
    everywhere = lambda c, on_arm: True
    ease = np.full(len(body), 0.007 if look != "female" else 0.006)
    jersey = garment("jersey", lambda f, z: z in (TRUNK, BELLY, SEAT, ARM, HEAD, 8, FACE) and up[list(f)].min() > hem / size - 0.1 and not (z == HEAD and up[list(f)].max() > collar / size + 0.05), ease, 14,
                     cuts([*sleeves, (lambda c, on_arm: not on_arm, (0, 0, hem), (0, -0.3, -1)), (lambda c, on_arm: not on_arm, (0, J["neck"][1], collar), (0, -0.45, 1))]), hanging)
    shorts = garment("shorts", lambda f, z: z in (SEAT, THIGH, BELLY, SHIN) and up[list(f)].max() < waist_up + 0.03 and leg[list(f)].min() < short_end + 0.1, np.full(len(body), 0.0035), 5,
                     cuts([(everywhere, (0, 0, J["hip"][2] - short_end * long["thigh"]), (0, 0, -1)), (everywhere, (0, 0, J["waist"][2]), (0, 0, 1))]), weights)
    shorts.modifiers.new("rig", "ARMATURE").object = rig
    shorts.modifiers["rig"].use_deform_preserve_volume = True
    shorts.modifiers.new("fine", "SUBSURF").levels = 1

    def pins(p):
        """How much the cloth stays where the body takes it: all of it at the edges, much on the back, and little at the waist and below the arms."""
        height = (p[2] - hem) / (collar - hem)
        a = np.dot(p * [np.sign(p[0]) or 1, 1, 1] - J["shoulder"], arm_way) / long["upper"]
        on_sleeve = abs(p[0]) > 0.15 * size and a > 0.1
        edge = smooth(sleeve_end - 0.2, sleeve_end - 0.02, a) if on_sleeve else max(smooth(0.9, 0.97, height), smooth(0.07, 0.01, height))
        loose = max(math.exp(-((height - 0.25) / 0.2) ** 2), math.exp(-((height - 0.72) / 0.14) ** 2) * smooth(0.09, 0.15, abs(p[0]) / size))
        return max(edge, 0.85 - 0.75 * loose)

    hangs(jersey, pins, 15, -0.02)
    skin.modifiers.new("collision", "COLLISION")
    skin.collision.thickness_outer, skin.collision.cloth_friction = 0.003, 8

    for frame_number in range(1, REST + 1):
        scene.frame_set(frame_number)

    def seen(o):
        data = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        return positions(data), [tuple(p.vertices) for p in data.polygons], [[(g.group, g.weight) for g in v.groups] for v in data.vertices], {i for p in data.polygons if p.material_index for i in p.vertices}

    def standing(o):
        """The same points before sitting down, which is how the print is on the cloth."""
        for m in o.modifiers:
            if m.type in ("CLOTH", "ARMATURE"):
                m.show_viewport = False
        bpy.context.view_layer.update()
        return seen(o)[0]

    skin_at = seen(skin)[0]
    parts = {}

    def add(name, at, faces, owners, before):
        """`before` is the standing place of each point."""
        used = np.unique([i for f in faces for i in f])
        new = {i: n for n, i in enumerate(used)}
        parts[name] = {"at": at[used], "faces": [tuple(new[i] for i in f) for f in faces], "owners": [owners[i] for i in used], "before": before[used], "used": used}

    skin_owners = [[(g, w) for g, w in enumerate(row) if w > 0.001] for row in weights]
    hidden = lambda f: (np.mean([sleeve[i] for i in f]) < sleeve_end - 0.1 if all(on_arm[i] for i in f) else
                        (min(up[i] for i in f) > hem / size - 0.02 and max(up[i] for i in f) * size < collar - 0.06 and max(beside[i] for i in f) < 0.3 * size and not any(sleeve[i] > sleeve_end - 0.1 and on_arm[i] for i in f)) or (leg[list(f)].max() < short_end - 0.07 and up[list(f)].max() < waist_up + 0.02 and not on_arm[list(f)].any()))
    gloves = {HAND, *(f[0] for f in FINGERS)}
    in_glove = lambda f, z: z in gloves or (z == FOREARM and np.mean([np.dot(body[i] * mirrored ** (body[i][0] < 0) - J["wrist"], unit(J["f20"] - J["wrist"])) for i in f]) > -0.012)
    sock = lambda f: J["ankle"][2] - 0.012 * size < body[list(f), 2].mean() < J["ankle"][2] + 0.115 * size and not on_arm[list(f)].any()
    shown = [(f, int(z)) for f, z in zip(faces, zones) if not hidden(f)]
    shoe = lambda f: body[list(f), 2].mean() <= J["ankle"][2] - 0.012 * size
    add("skin", skin_at, [f for f, z in shown if not in_glove(f, z) and not shoe(f) and not sock(f)], skin_owners, body)
    for name, thick, faces_of in (("gloves", 0.0016, [f for f, z in shown if in_glove(f, z)]), ("socks", 0.003, [f for f, z in shown if sock(f)])):
        b = thing(name, skin_at, faces)
        out = np.array([v.normal for v in b.data.vertices])
        add(name, skin_at + out * thick, faces_of, skin_owners, body)
    below = [seen(shorts)[:2], (skin_at, [f for f in faces if not all(on_arm[i] for i in f) or np.mean([sleeve[i] for i in f]) < sleeve_end + 0.1])]
    for cloth in (jersey, shorts):
        at, cloth_faces, owners, on_sleeve = seen(cloth)
        if cloth == jersey:
            at = ironed(at, cloth_faces, below, 0.004 + 0.002 * smooth(hem + 0.14, hem, standing(cloth)[:, 2]), 0.007 + 0.1 * smooth(hem + 0.01, hem + 0.11, standing(cloth)[:, 2]))
        before = standing(cloth)
        if cloth == jersey:
            # The sleeves get points of their own along the seam, because their print is another one.
            whole = [all(i in on_sleeve for i in f) for f in cloth_faces]
            seam = sorted({i for f, w in zip(cloth_faces, whole) if w for i in f} & {i for f, w in zip(cloth_faces, whole) if not w for i in f})
            twin = {i: len(at) + n for n, i in enumerate(seam)}
            cloth_faces = [tuple(twin.get(i, i) for i in f) if w else f for f, w in zip(cloth_faces, whole)]
            at, before, owners = np.concatenate([at, at[seam]]), np.concatenate([before, before[seam]]), owners + [owners[i] for i in seam]
            sleeve_points = {i for f, w in zip(cloth_faces, whole) if w for i in f}
        add(cloth.name, at, cloth_faces, owners, before)
    parts["jersey"]["sleeves"] = np.isin(parts["jersey"]["used"], list(sleeve_points))
    write(look, parts, names, joints, J, size, long, {"hem": hem, "collar": collar, "sleeve": sleeve_end, "short": short_end, "top": body[:, 2].max()})
    return names, first


def ironed(at, faces, below, lift, most):
    """Takes the sharpest folds out of cloth, and lifts it off what is below it: at least `lift` and, near an elastic hem, at most `most`."""
    near = [set() for _ in at]
    edges = {}
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            near[a].add(b)
            near[b].add(a)
            edges[frozenset((a, b))] = edges.get(frozenset((a, b)), 0) + 1
    fixed = {i for e, n in edges.items() if n == 1 for i in e}
    trees = [BVHTree.FromPolygons([Vector(p) for p in points], polygons) for points, polygons in below]
    for turn in range(9):
        if turn < 8:
            at = np.array([p if i in fixed else 0.5 * p + 0.5 * at[list(near[i])].mean(0) for i, p in enumerate(at)])
        if turn % 2 == 0:
            for tree in trees:
                for i, p in enumerate(at):
                    place, normal, _, away = tree.find_nearest(Vector(p), 0.06)
                    if place is None:
                        continue
                    out = (Vector(p) - place).dot(normal)
                    if out < lift[i]:
                        at[i] = np.array(Vector(p) + normal * (lift[i] - out))
                    elif tree is trees[0] and out > most[i]:
                        at[i] = np.array(Vector(p) + normal * (most[i] - out))
    return at


def in_game(bone):
    """Which part of rider-model.ts moves what belongs to a bone here."""
    if bone in ("lumbar",):
        return [("pelvis", 0.4), ("torso", 0.6)]
    if bone == "chest":
        return [("torso", 1)]
    if bone == "neck":
        return [("torso", 0.5), ("head", 0.5)]
    if bone[0] == "f" and bone[1].isdigit():
        return [(f"hand{bone[1]}", 1)]
    return [(bone, 1)]


def write(look, parts, names, joints, J, size, long, cut):
    """One small file: what is in it as text, and then the numbers, all pressed together."""
    everything = [(Vector(p), None) for part in parts.values() for p in part["at"]]
    all_faces, start = [], 0
    for part in parts.values():
        all_faces += [tuple(i + start for i in f) for f in part["faces"]]
        start += len(part["at"])
    tree = BVHTree.FromPolygons([p for p, _ in everything], all_faces)
    random = np.random.default_rng(3)
    ways = random.normal(size=(40, 3))
    ways /= np.linalg.norm(ways, axis=1, keepdims=True)
    header, numbers = {"joints": {k: [round(float(x), 4) for x in v] for k, v in joints.items()}, "parts": {}}, b""
    for name, part in parts.items():
        data = bpy.data.meshes.new("x")
        data.from_pydata([tuple(p) for p in part["at"]], [], part["faces"])
        normals = [v.normal.copy() for v in data.vertices]
        light = []
        for p, n in zip(part["at"], normals):
            from_here, free, all_of = Vector(p) + n * 0.004, 0.0, 0.0
            for w in ways:
                w = Vector(w)
                facing = w.dot(n)
                if facing < 0.05:
                    continue
                hit = tree.ray_cast(from_here, w, 0.16)
                all_of += facing
                free += facing * (1 if hit[0] is None else hit[3] / 0.16 * 0.7)
            light.append(free / all_of)
        before = part["before"]
        mirrored = before * np.stack([np.where(before[:, 0] < 0, -1, 1), np.ones(len(before)), np.ones(len(before))], axis=1)
        sleeve = (mirrored - J["shoulder"]) @ unit(J["elbow"] - J["shoulder"]) / long["upper"]
        angle = np.arctan2(before[:, 0], before[:, 1] + 0.0 - 0.5 * (J["waist"][1] + J["collar"][1]) + 0.03 * size)
        worn = np.stack([(before[:, 2] - cut["hem"]) / (cut["collar"] - cut["hem"]), np.cos(angle), np.abs(np.sin(angle))], axis=1)
        if name == "jersey":
            on_sleeve = part["sleeves"]
            worn[on_sleeve, 0] = 1.2 + 0.79 * np.clip(sleeve[on_sleeve], 0, 1) / cut["sleeve"]
        elif name == "shorts":
            worn[:, 0] = (J["hip"][2] - before[:, 2]) / long["thigh"] / cut["short"]
        elif name in ("socks", "skin"):
            worn[:, 0] = before[:, 2] / cut["top"]  # the height on the body, and where it is on the head
            worn[:, 1] = before[:, 1] / size * 4
            worn[:, 2] = before[:, 0] / size * 4 if name == "skin" else worn[:, 2]
        owners, shares = np.zeros((len(before), 4), np.uint8), np.zeros((len(before), 4))
        for i, groups in enumerate(part["owners"]):
            total = {}
            for g, w in groups:
                if g >= len(names):
                    continue
                for to, share in in_game(names[g]):
                    total[to] = total.get(to, 0) + w * share
            best = sorted(total.items(), key=lambda kv: -kv[1])[:4] or [("torso", 1)]
            whole = sum(w for _, w in best)
            for k, (to, w) in enumerate(best):
                owners[i, k], shares[i, k] = PARTS.index(to), w / whole
        shares = np.round(shares * 255).astype(int)
        shares[:, 0] += 255 - shares.sum(1)
        corners = np.array([t for f in part["faces"] for t in ((f[0], f[k], f[k + 1]) for k in range(1, len(f) - 1))], np.uint16)
        place = np.round(game(part["at"]) / 2 * 32767).astype(np.int16)
        header["parts"][name] = {"points": len(before), "triangles": len(corners)}
        for values in (place, np.round(np.clip(worn / 2, -1, 1) * 32767).astype(np.int16), corners, owners, shares.astype(np.uint8), np.round(np.array(light) * 255).astype(np.uint8)):
            # Columns together: that presses better.
            numbers += values.T.tobytes() if values.ndim > 1 and values is not corners else values.tobytes()
            numbers += b"\0" * (len(numbers) % 2)
        print(look, name, header["parts"][name])
    header["order"] = PARTS
    text = json.dumps(header, separators=(",", ":")).encode()
    text += b" " * (len(text) % 2)
    with open(f"{OUT}/{look}.bin", "wb") as file:
        file.write(gzip.compress(struct.pack("<I", len(text)) + text + numbers, 9, mtime=0))


at, faces, zones = bodies()
rings = skeleton(at, faces, zones)
names = weights = None
for look in LOOKS:
    body = leaner(at[look], rings, names, weights) if look == "female" else at[look]
    names, weights = dressed(look, body, faces, zones, rings, weights)
