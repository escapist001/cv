"""Разрез с фрезерованными кромками. Экспорт геометрии и студийные кадры."""
from math import cos, hypot, pi, radians, sin, sqrt, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
media, work = map(Path, args[:2])
frames = args[2:]
media.mkdir(parents=True, exist_ok=True)
work.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new("Studio Small 09")
world_nodes = scene.world.node_tree
environment = world_nodes.nodes.new("ShaderNodeTexEnvironment")
environment.image = bpy.data.images.load(str(work / "studio.hdr"))
world_nodes.links.new(environment.outputs["Color"], world_nodes.nodes["Background"].inputs["Color"])
world_nodes.nodes["Background"].inputs["Strength"].default_value = .51


def surface(name, color, metallic=0, roughness=.35, transmission=0, coat=0):
    material = bpy.data.materials.new(name)
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Transmission Weight"].default_value = transmission
    shader.inputs["Coat Weight"].default_value = coat
    shader.inputs["Coat Roughness"].default_value = .13
    shader.inputs["IOR"].default_value = 1.47
    material.diffuse_color = (*color, 1)
    return material


aluminium = surface("Satin aluminium", (.64, .64, .61), .96, .34, coat=.10)
glass = surface("Optical glass", (.96, .99, .98), roughness=.033, transmission=1)
enamel = surface("Burnt orange enamel", (.40, .037, .017), .03, .22, coat=.59)
titanium = surface("Dark titanium", (.087, .069, .050), .7, .31)
steel = surface("Polished steel", (.51, .48, .42), .96, .18)
bronze = surface("Machined bronze", (.41, .255, .115), .84, .29)
rubber = surface("Black gasket", (.018, .016, .014), .02, .59)
angle = radians(51)
direction = (cos(angle), sin(angle))


def group(name, parent=None, location=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    return obj


def apply_material(obj, parent, material, location):
    obj.parent = parent
    obj.location = location
    obj.data.materials.append(material)
    return obj


def outline_at(theta, width, height, radius):
    c, s = cos(theta), sin(theta)
    bx, bz = width / 2 - radius, height / 2 - radius
    low, high = 0, hypot(width, height)
    for _ in range(23):
        mid = (low + high) / 2
        qx, qz = max(0, abs(c * mid) - bx), max(0, abs(s * mid) - bz)
        if qx * qx + qz * qz <= radius * radius:
            low = mid
        else:
            high = mid
    x, z = c * low, s * low
    dx = (abs(x) - bx) if abs(x) > bx else 0
    dz = (abs(z) - bz) if abs(z) > bz else 0
    length = max(hypot(dx, dz), .00001)
    return x, z, (dx if x > 0 else -dx) / length, (dz if z > 0 else -dz) / length


def hole_at(theta, length, radius):
    # Лучи от центра дают согласованную сетку наружного контура и паза.
    delta = theta - angle
    c, s = cos(delta), sin(delta)
    lateral = radius / max(abs(s), .000001)
    if abs(c) * lateral <= length:
        r = lateral
    else:
        r = length * abs(c) + sqrt(max(0, radius * radius - (length * s) ** 2))
    x, z = r * cos(theta), r * sin(theta)
    t = max(-length, min(length, r * c))
    return x, z, -(x - t * direction[0]) / radius, -(z - t * direction[1]) / radius


def milled_shell(name, material, parent, location, size, edge, slot, uv_center):
    width, thickness, height = size
    hole_width, hole_height = slot
    bevel_steps, samples = 12, 256
    coords, normals, faces = [], [], []

    bevel_angles = [i * pi / (2 * bevel_steps) for i in range(bevel_steps + 1)]
    contours = [(-1, value) for value in bevel_angles]
    contours.extend((1, value) for value in reversed(bevel_angles))

    for inner in (False, True):
        for side, chamfer in contours:
            inset = edge * (1 - sin(chamfer))
            y = side * (thickness / 2 - edge + edge * cos(chamfer))
            for sample in range(samples):
                theta = sample * tau / samples
                x, z, nx, nz = hole_at(theta, (hole_width - hole_height) / 2, hole_height / 2 + inset) if inner else outline_at(
                    theta, width - 2 * inset, height - 2 * inset, .31 - inset
                )
                coords.append((x, y, z))
                normals.append((nx * sin(chamfer), side * cos(chamfer), nz * sin(chamfer)))

    band = len(contours)
    for ring in range(band - 1):
        for i in range(samples):
            j = (i + 1) % samples
            a, b = ring * samples, (ring + 1) * samples
            faces.append((a + i, b + i, b + j, a + j))
            inner = band * samples
            faces.append((inner + a + j, inner + b + j, inner + b + i, inner + a + i))
    for sample in range(samples):
        j = (sample + 1) % samples
        faces.append((sample, j, band * samples + j, band * samples + sample))
        edge_back = (band - 1) * samples
        faces.append((edge_back + j, edge_back + sample,
                      edge_back + band * samples + sample, edge_back + band * samples + j))

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(coords, [], faces)
    mesh.update()
    mesh.normals_split_custom_set_from_vertices(normals)
    for face in mesh.polygons:
        face.use_smooth = True
    uv = mesh.uv_layers.new(name="Finish")
    for loop in mesh.loops:
        x, _, z = coords[loop.vertex_index]
        uv.data[loop.index].uv = (.50 + .37 * x, uv_center + .168 * z)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return apply_material(obj, parent, material, location)


def smooth_part(obj, edge, segments=8):
    modifier = obj.modifiers.new("Machined radius", "BEVEL")
    modifier.width = edge
    modifier.segments = segments
    modifier.harden_normals = True
    mod = obj.modifiers.new("Face normals", "WEIGHTED_NORMAL")
    mod.keep_sharp = True
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return obj


def box(name, parent, material, location, size, rounding=.024, rotation=0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name, obj.dimensions = name, size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.y = rotation
    return apply_material(smooth_part(obj, rounding), parent, material, location)


def ring(name, parent, material, x, y, z, radius, bore):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=64, minor_segments=20, major_radius=radius, minor_radius=bore, rotation=(pi / 2, 0, 0),
    )
    obj = bpy.context.object
    obj.name = name
    for face in obj.data.polygons:
        face.use_smooth = True
    return apply_material(obj, parent, material, (x, y, z))


assembly = group("Cut")
assembly.rotation_euler.y = radians(14)
front = group("Aluminium", assembly, (0, -.62, 0))
middle = group("Glass", assembly)
rear = group("Enamel", assembly, (0, .59, 0))
milled_shell("Milled cover", aluminium, front, (0, 0, 0), (2.24, .24, 2.45), .067, (1.66, .34), .75)
milled_shell("Optical spacer", glass, middle, (0, 0, 0), (2.33, .28, 2.50), .071, (1.52, .33), .75)
milled_shell("Fired enamel housing", enamel, rear, (0, 0, 0), (2.27, .33, 2.44), .083, (1.52, .38), .25)

# Паз остаётся сквозным. Две дорожки поддерживают каретку по обеим сторонам.
normal = (-direction[1], direction[0])
for sign in (-1, 1):
    x, z = (component * .176 * sign for component in normal)
    box("Rail bed", rear, titanium, (x, -.181, z), (1.57, .048, .074), .018, -angle)
    x, z = (component * .218 * sign for component in normal)
    box("Polished rail", rear, steel, (x, -.214, z), (1.45, .046, .044), .016, -angle)

for x, z in ((-.79, -.91), (-.79, .91), (.79, -.91), (.79, .91)):
    ring("Recess gasket", rear, rubber, x, -.172, z, .065, .012)
    ring("Flanged insert", rear, bronze, x, -.185, z, .047, .013)
    ring("Glass sleeve", middle, steel, x, .135, z, .063, .011)
    ring("Sleeve seat", middle, titanium, x, -.135, z, .059, .009)

shuttle = group("Shuttle", rear, (-.32, -.255, -.39))
shuttle.rotation_euler.y = -angle
box("Shuttle body", shuttle, titanium, (0, 0, 0), (.35, .074, .26), .032)
box("Shuttle cap", shuttle, steel, (0, -.058, 0), (.28, .054, .198), .024)
for x in (-.079, .079):
    ring("Tool recess", shuttle, rubber, x, -.087, 0, .021, .005)

bpy.ops.object.select_all(action="DESELECT")
for obj in [assembly, *assembly.children_recursive]:
    obj.select_set(True)
bpy.context.view_layer.objects.active = assembly
bpy.ops.export_scene.gltf(
    filepath=str(media / "cut.glb"), export_format="GLB",
    use_selection=True, export_animations=False,
    export_meshopt_compression_enable=True, export_meshopt_extension="EXT_meshopt_compression",
)

# В браузере версии карт выбираются при загрузке, поэтому GLB хранит только UV и геометрию.
normal_map = bpy.data.images.load(str(work / "cut-normal-4096.webp"))
roughness_map = bpy.data.images.load(str(work / "cut-roughness-4096.webp"))
normal_map.colorspace_settings.name = "Non-Color"
roughness_map.colorspace_settings.name = "Non-Color"
for material, strength in [(aluminium, .23), (enamel, .26)]:
    nodes = material.node_tree
    rough = nodes.nodes.new("ShaderNodeTexImage")
    rough.image = roughness_map
    shader = nodes.nodes["Principled BSDF"]
    nodes.links.new(rough.outputs["Color"], shader.inputs["Roughness"])
    detail = nodes.nodes.new("ShaderNodeTexImage")
    detail.image = normal_map
    convert = nodes.nodes.new("ShaderNodeNormalMap")
    convert.inputs["Strength"].default_value = strength
    nodes.links.new(detail.outputs["Color"], convert.inputs["Color"])
    nodes.links.new(convert.outputs["Normal"], shader.inputs["Normal"])


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def softbox(name, source, color, power, size, size_y):
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.energy, data.color, data.size, data.size_y = "RECTANGLE", power, color, size, size_y
    light = bpy.data.objects.new(name, data)
    scene.collection.objects.link(light)
    light.location = source
    aim(light, (0, 0, 0))


softbox("Длинный отражатель", (-3.5, -4.4, 3.8), (1, .95, .89), 450, 4.8, 1.8)
softbox("Холодный край", (3.3, 1.9, 3.1), (.81, .89, 1), 540, 4.3, 1.6)
softbox("Низкий софтбокс", (.9, -4.2, -.8), (1, .88, .78), 108, 4.5, 1.5)

data = bpy.data.cameras.new("Editorial camera")
data.type, data.ortho_scale = "ORTHO", 4.15
camera = bpy.data.objects.new("Editorial camera", data)
scene.collection.objects.link(camera)
camera.location = (4.25, -8.0, 3.30)
aim(camera, (0, .03, -.025))
scene.camera = camera

scene.render.engine = "CYCLES"
scene.cycles.samples = 18
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 7
scene.cycles.transmission_bounces = 5
scene.cycles.adaptive_threshold = .085
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 1680
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "AgX"
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(work / "cut.blend"), compress=True)

for name in frames:
    open_ = name == "open"
    front.location.y = -.62 - .54 * open_
    rear.location.y = .59 + .54 * open_
    shuttle.location.x = -.32 + .64 * open_
    shuttle.location.z = -.39 + .78 * open_
    scene.render.filepath = str(work / f"cut-{name}.png")
    bpy.ops.render.render(write_still=True)
