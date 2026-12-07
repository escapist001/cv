"""Предметные сцены для двух кейсов CV.

blender -b --threads 2 --python tools/make-pandarin-planner-art.py -- OUTPUT --width 3840

Модели и материалы строятся при запуске. Для надписей нужны Arial и FangSong из Windows.
"""
import argparse
import calendar
from math import cos, radians, sin, tau
import os
from pathlib import Path
import random
import sys

import bpy
from mathutils import Matrix, Vector


def linear_color(hex_value):
    channels = [int(hex_value[index:index + 2], 16) / 255 for index in (0, 2, 4)]
    return tuple(value / 12.92 if value < .04045 else ((value + .055) / 1.055) ** 2.4
                 for value in channels)


def matte(name, color, roughness=.5, metallic=0, coat=0, anisotropy=0):
    material = bpy.data.materials.new(name)
    if material.node_tree is None:
        material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*linear_color(color), 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Coat Weight"].default_value = coat
    shader.inputs["Coat Roughness"].default_value = .28
    shader.inputs["Anisotropic"].default_value = anisotropy
    return material, shader


def noise(tree, coordinates, scale, detail, stretch=None):
    if stretch:
        dimensions = tree.nodes.new("ShaderNodeVectorMath")
        dimensions.operation = "MULTIPLY"
        dimensions.inputs[1].default_value = stretch
        tree.links.new(coordinates, dimensions.inputs[0])
        coordinates = dimensions.outputs["Vector"]
    texture = tree.nodes.new("ShaderNodeTexNoise")
    texture.inputs["Scale"].default_value = scale
    texture.inputs["Detail"].default_value = detail
    tree.links.new(coordinates, texture.inputs["Vector"])
    return texture.outputs["Fac"]


def ramp(tree, source, shader_input, low, high):
    mapping = tree.nodes.new("ShaderNodeValToRGB")
    mapping.color_ramp.elements[0].position = .25
    mapping.color_ramp.elements[1].position = .75
    mapping.color_ramp.elements[0].color = low
    mapping.color_ramp.elements[1].color = high
    tree.links.new(source, mapping.inputs["Fac"])
    tree.links.new(mapping.outputs["Color"], shader_input)


def textured(name, colors, roughness, grain, strength, distance, *,
             stretch=None, metallic=0, coat=0, anisotropy=0):
    material, shader = matte(name, colors[0], roughness[0], metallic, coat, anisotropy)
    tree = material.node_tree
    coordinates = tree.nodes.new("ShaderNodeTexCoord").outputs["Object"]
    flecks = noise(tree, coordinates, grain, 2.5, stretch)
    grain_bump = tree.nodes.new("ShaderNodeBump")
    grain_bump.inputs["Strength"].default_value = strength
    grain_bump.inputs["Distance"].default_value = distance
    tree.links.new(flecks, grain_bump.inputs["Height"])
    tree.links.new(grain_bump.outputs["Normal"], shader.inputs["Normal"])
    ramp(tree, flecks, shader.inputs["Roughness"],
         (roughness[0],) * 3 + (1,), (roughness[1],) * 3 + (1,))
    color_noise = noise(tree, coordinates, 5.2, 2.2)
    ramp(tree, color_noise, shader.inputs["Base Color"],
         (*linear_color(colors[0]), 1), (*linear_color(colors[1]), 1))
    return material


def materials():
    # Масштабы задаются в координатах предмета. Риски в алюминии и волокна бумаги
    # выглядят одного размера на каждой детали, в том числе в кадре 3840 × 2160.
    return {
        "stone": textured("Тёплый шлифованный известняк", ("D5C9B9", "E4D9C9"), (.61, .78), 114, .21, .011),
        "alu": textured("Сатинированный алюминий", ("AEAFA8", "C4C5BD"), (.27, .42), 96, .29, .004,
                        stretch=(.075, 2.6, 3.4), metallic=.92, anisotropy=.34),
        "bright": textured("Полированная нержавеющая сталь", ("A7AAA7", "CCCDCA"), (.16, .29), 190, .12, .002,
                           stretch=(.16, 2.2, 2.8), metallic=.96, anisotropy=.24),
        "red": textured("Терракотовая порошковая эмаль", ("923922", "A74D35"), (.37, .49), 182, .23, .003,
                        metallic=.14, coat=.13),
        "paper": textured("Плотная немелованная бумага", ("E8E2D4", "F1EBDD"), (.51, .68), 175, .29, .005,
                          stretch=(.85, 1.4, 1)),
        "cream": textured("Тёплые бумажные срезы", ("D9CDB8", "E7DECB"), (.55, .7), 167, .27, .004,
                          stretch=(.9, 1.9, 1)),
        "felt": textured("Графитовый войлок и каучук", ("3D3B35", "535046"), (.68, .87), 144, .36, .009,
                         stretch=(.8, 1.3, 1)),
        "wood": textured("Неокрашенный кедр", ("B58154", "D6AB79"), (.43, .64), 96, .22, .005,
                         stretch=(2.6, .08, 3)),
        "ink": matte("Угольно-серая типографская краска", "3D3931", .68)[0],
        "faint": matte("Тонкая отметка", "978B78", .63)[0],
        "mark": matte("Пигмент оксида железа", "993D29", .61)[0],
    }


def rounded_outline(width, depth, corner, resolution=12):
    vertices = []
    for cx, cy, start in ((width / 2 - corner, depth / 2 - corner, 0),
                          (-width / 2 + corner, depth / 2 - corner, 90),
                          (-width / 2 + corner, -depth / 2 + corner, 180),
                          (width / 2 - corner, -depth / 2 + corner, 270)):
        for index in range(resolution + 1):
            angle = radians(start + 90 * index / resolution)
            vertices.append((cx + corner * cos(angle), cy + corner * sin(angle)))
    return vertices


def mesh_object(name, vertices, faces, material, origin=(0, 0, 0), orientation=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = origin
    if orientation is not None:
        obj.rotation_euler = orientation.to_euler()
    if material:
        obj.data.materials.append(material)
    return obj


def bevel(obj, width, segments=5):
    if width:
        edges = obj.modifiers.new("Мягкая кромка в масштабе детали", "BEVEL")
        edges.width = width
        edges.segments = segments
        edges.harden_normals = True
        normals = obj.modifiers.new("Чистые плоскости у скруглений", "WEIGHTED_NORMAL")
        normals.keep_sharp = True
    return obj


def slab(name, dimensions, origin, material, *, corner=.08, edge=.012, orientation=None):
    width, length, thickness = dimensions
    outline = rounded_outline(width, length, corner)
    size = len(outline)
    vertices = [(x, y, z) for z in (-thickness / 2, thickness / 2) for x, y in outline]
    faces = [tuple(reversed(range(size))), tuple(range(size, 2 * size))]
    faces.extend((index, (index + 1) % size, size + (index + 1) % size, size + index)
                 for index in range(size))
    obj = mesh_object(name, vertices, faces, material, origin, orientation)
    for face in list(obj.data.polygons)[2:]:
        face.use_smooth = True
    return bevel(obj, edge)


def tray_rim(name, dimensions, aperture, origin, material):
    width, depth, height = dimensions
    open_width, open_depth = aperture
    outside = rounded_outline(width, depth, .27)
    inside = rounded_outline(open_width, open_depth, .17)
    parts = [(outside, -height / 2), (outside, height / 2),
             (inside, height / 2), (inside, -height / 2)]
    vertices = [(x, y, z) for ring, z in parts for x, y in ring]
    count = len(outside)
    faces = []
    for side in range(4):
        begin, end = side * count, (side + 1) % 4 * count
        faces.extend((begin + j, begin + (j + 1) % count,
                      end + (j + 1) % count, end + j) for j in range(count))
    obj = mesh_object(name, vertices, faces, material, origin)
    for face in obj.data.polygons:
        face.use_smooth = face.index // count % 2 == 0
    return bevel(obj, .032, 6)


def cylinder(name, radius, depth, location, material, *, edges=.008, axis=None, vertices=64):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    if axis is not None:
        obj.rotation_euler = Vector(axis).to_track_quat("Z", "Y").to_euler()
    obj.data.materials.append(material)
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4 and vertices > 8
    return bevel(obj, edges)


def wire(name, points, radius, material, *, closed=False):
    profile = bpy.data.curves.new(name, "CURVE")
    profile.dimensions = "3D"
    profile.bevel_depth = radius
    profile.bevel_resolution = 6
    profile.use_fill_caps = not closed
    spline = profile.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for node, point in zip(spline.points, points):
        node.co = (*point, 1)
    spline.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, profile)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


def plane_frame(origin, tilt, yaw=0):
    transform = Matrix.Rotation(radians(yaw), 3, "Z") @ Matrix.Rotation(radians(90 - tilt), 3, "X")
    return Vector(origin), transform


def on(frame, u, v, w):
    origin, transform = frame
    return origin + transform @ Vector((u, v, w))


def sheet(name, frame, material, width, height, thickness, *, at=(0, 0, 0), corner=.065, edge=.004):
    return slab(name, (width, height, thickness), on(frame, *at), material, corner=corner,
                edge=edge, orientation=frame[1])


def font_file(name):
    fonts = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
    path = fonts / name
    if path.is_file():
        return bpy.data.fonts.load(str(path), check_existing=True)
    raise FileNotFoundError(path)


def print_text(name, text, frame, uvw, size, material, font, *, align="LEFT"):
    profile = bpy.data.curves.new(name, "FONT")
    profile.body = text
    profile.size = size
    profile.font = font
    profile.align_x = align
    profile.resolution_u = 16
    obj = bpy.data.objects.new(name, profile)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = on(frame, *uvw)
    obj.rotation_euler = frame[1].to_euler()
    obj.data.materials.append(material)
    return obj


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def softbox(name, xyz, energy, color, size, length, target):
    light = bpy.data.lights.new(name, "AREA")
    light.shape = "RECTANGLE"
    light.energy, light.color = energy, color
    light.size, light.size_y = size, length
    obj = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = xyz
    aim(obj, target)


def studio(args, kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    palette = materials()
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Светлая нейтральная студия")
    if scene.world.node_tree is None:
        scene.world.use_nodes = True
    background = scene.world.node_tree.nodes["Background"]
    background.inputs["Color"].default_value = (.78, .81, .87, 1)
    background.inputs["Strength"].default_value = .26

    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0))
    bpy.context.object.name = "Студийная поверхность"
    bpy.context.object.data.materials.append(palette["stone"])
    softbox("Рассеянный дневной свет", (-4.2, -3.2, 6.5), 890, (1, .95, .88), 4.5, 5.0, (0, 0, .6))
    softbox("Отражение в металле", (2.9, 1.8, 5.4), 565, (.90, .95, 1), 2.6, 5.6, (0, 0, .6))
    softbox("Слабое фронтальное заполнение", (1.0, -5.0, 3.2), 75, (1, .98, .93), 3, 4.5, (0, 0, 1))

    lens = bpy.data.cameras.new("Предметный портрет")
    lens.dof.use_dof = True
    lens.dof.aperture_fstop = 9
    camera = bpy.data.objects.new("Предметный портрет", lens)
    scene.collection.objects.link(camera)
    if kind == "queue-art":
        lens.lens = 52
        camera.location = (4.65, -8.7, 5.6)
        aim(camera, (.04, .03, .67))
        lens.dof.focus_distance = (camera.location - Vector((0, -.38, 1.07))).length
    else:
        lens.lens = 56
        camera.location = (5.0, -8.7, 4.65)
        aim(camera, (.04, -.04, 1.015))
        lens.dof.focus_distance = (camera.location - Vector((-.28, -.23, 1.18))).length
    scene.camera = camera
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = .31
    scene.render.engine = "BLENDER_EEVEE" if args.eevee else "CYCLES"
    if args.eevee:
        scene.eevee.taa_render_samples = args.samples
    else:
        scene.cycles.device = "CPU"
        scene.cycles.samples = args.samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = .045 if args.width < 2200 else .035
        scene.cycles.adaptive_min_samples = min(args.samples, 4)
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.max_bounces = 6
        scene.cycles.diffuse_bounces = 3
        scene.cycles.glossy_bounces = 4
    scene.render.threads_mode = "FIXED"
    scene.render.threads = args.threads
    scene.render.resolution_x = args.width
    scene.render.resolution_y = args.width * 9 // 16
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "16" if args.width >= 3840 else "8"
    return scene, palette


def build_queue(palette):
    alu, red, felt = (palette[key] for key in ("alu", "red", "felt"))
    paper, cream = palette["paper"], palette["cream"]
    ink, faint, mark = (palette[key] for key in ("ink", "faint", "mark"))
    latin = font_file("arial.ttf")
    hanzi = font_file("STFANGSO.TTF")

    for x in (-1.32, 1.32):
        for y in (-.87, .87):
            cylinder("Опорная резиновая ножка", .15, .043, (x, y, .022), felt)
    slab("Цельнофрезерованное основание", (3.77, 2.83, .195), (0, 0, .151), alu, corner=.29, edge=.036)
    tray_rim("Окантовка лотка с внутренней фаской", (3.76, 2.82, .325), (3.47, 2.53), (0, 0, .339), alu)
    slab("Вкладыш из плотного войлока", (3.43, 2.5, .046), (0, 0, .274), felt, corner=.18, edge=.012)
    for x in (-1.44, 1.44):
        slab("Продольная направляющая", (.085, 2.23, .055), (x, .04, .317), alu, corner=.041, edge=.012)
    slab("Утопленная эмалевая планка", (1.98, .225, .044), (-.34, -1.353, .427), red, corner=.054,
         edge=.011)
    # Маленькие шлицы и прорезь читаются на бликах. Они объясняют, как собран лоток.
    for x in (-1.43, 1.43):
        cylinder("Потайной винт направляющей", .055, .019, (x, -.93, .349), palette["bright"], edges=.005)
        slab("Шлиц винта", (.071, .013, .003), (x, -.93, .359), ink, corner=.005, edge=.001)

    rng = random.Random(12)
    for group, y in enumerate((-.20, .30, .80)):
        for index in range(6):
            height = 1.27 + rng.uniform(-.015, .015)
            frame = plane_frame((-.01 + rng.uniform(-.026, .026), y + index * .026, .313 + height * .48), 13,
                                rng.uniform(-.8, .8))
            sheet("Многослойная картотека", frame, paper if index % 3 else cream, 2.82, height, .018,
                  corner=.071, edge=.004)
        frame = plane_frame((.0, y + .17, .975 + group * .032), 13)
        sheet("Жёсткий разделитель", frame, alu, 2.97, 1.36, .042, corner=.07, edge=.012)
        tab_u = (-.94, 0, .94)[group]
        sheet("Вкладка разделителя", frame, red, .66, .315, .049, at=(tab_u, .744, .005), corner=.073, edge=.012)
        print_text("Номер секции", f"{group + 2:02}", frame, (tab_u, .736, .031), .09, paper, latin, align="CENTER")

    pulled = plane_frame((-.04, -.77, 1.11), 16, -3)
    sheet("Выдвинутая карточка А", pulled, paper, 2.88, 1.68, .049, corner=.105, edge=.010)
    sheet("Тонкая терракотовая линия", pulled, mark, 2.34, .011, .0011, at=(0, .42, .026),
          corner=.003, edge=0)
    print_text("Тип карточки", "P A N D A R I N", pulled, (-1.17, .53, .026), .125, ink, latin)
    print_text("Номер карточки", "01", pulled, (1.165, .53, .026), .114, mark, latin, align="RIGHT")
    print_text("Человек", "人", pulled, (.025, -.36, .027), .77, mark, hanzi, align="CENTER")
    print_text("Произношение", "rén", pulled, (.0, -.59, .026), .145, ink, latin, align="CENTER")
    print_text("Коллекция", "A", pulled, (-1.165, -.61, .026), .127, faint, latin)


def hole_cutter(frame, positions):
    # Общий шаблон пробивает настоящие отверстия во всех листах, включая картонную обложку.
    cutters = []
    for x in positions:
        cutter = sheet("Вырез под двойную петлю", frame, None, .155, .147, .8,
                       at=(x, .842, -.1), corner=.021, edge=0)
        cutters.append(cutter)
    bpy.ops.object.select_all(action="DESELECT")
    for cutter in cutters:
        cutter.select_set(True)
    bpy.context.view_layer.objects.active = cutters[0]
    bpy.ops.object.join()
    return cutters[0]


def perforate(page, cutter):
    mod = page.modifiers.new("Отверстия под переплёт", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.object = cutter
    page.modifiers.move(len(page.modifiers) - 1, 0)
    bpy.context.view_layer.objects.active = page
    bpy.ops.object.modifier_apply(modifier=mod.name)


def build_pencil(palette):
    axis = Vector((.928, .371, 0))
    body = Vector((.92, -1.08, .073))
    cylinder("Гранёный карандаш с эмалью", .077, 1.51, body, palette["red"],
             axis=axis, vertices=6, edges=.008)
    cylinder("Стальной ободок карандаша", .078, .094, body + axis * .721, palette["bright"], axis=axis)
    cylinder("Торец карандаша", .064, .059, body + axis * .774, palette["felt"], axis=axis)
    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=.069, radius2=.018, depth=.269,
                                     location=body - axis * .875)
    wood = bpy.context.object
    wood.name = "Открытое дерево заточки"
    wood.rotation_euler = (-axis).to_track_quat("Z", "Y").to_euler()
    wood.data.materials.append(palette["wood"])
    bevel(wood, .008, 4)
    cylinder("Графитовый кончик", .017, .06, body - axis * 1.009, palette["ink"], axis=axis, edges=.007)


def build_planner(palette):
    alu, red, paper = (palette[key] for key in ("alu", "red", "paper"))
    ink, faint, mark = (palette[key] for key in ("ink", "faint", "mark"))
    latin = font_file("arial.ttf")
    bold = font_file("arialbd.ttf")
    frame = plane_frame((-.15, -.235, 1.265), 14, -4)
    rings = (-1.26, -.76, -.255, .255, .76, 1.26)
    cutter = hole_cutter(frame, rings)

    backing = sheet("Терракотовая лицевая обложка", frame, red, 3.43, 2.315, .125,
                    at=(0, -.029, -.283), corner=.11, edge=.025)
    perforate(backing, cutter)
    rear_frame = plane_frame((-.20, .823, 1.17), -28, -4)
    sheet("Задняя стенка настольной подставки", rear_frame, red, 3.25, 2.52, .105, corner=.096, edge=.021)
    slab("Внутренний сгиб обложки", (3.17, .22, .09), (-.12, .28, 2.257), red,
         corner=.035, edge=.020, orientation=Matrix.Rotation(radians(-4), 3, "Z"))
    slab("Сатинированная опорная планка", (3.48, .34, .115), (-.14, -.534, .068), alu,
         corner=.095, edge=.024)

    page = sheet("Лицевой календарный лист", frame, paper, 3.195, 2.15, .017,
                 at=(0, .015, 0), corner=.058, edge=.0028)
    perforate(page, cutter)
    bpy.data.objects.remove(cutter, do_unlink=True)

    # У всех листов один контур штамповки. Незначительные сдвиги видны на срезе стопки.
    rng = random.Random(42)
    for index in range(1, 13):
        leaf = page.copy()
        leaf.name = "Календарный лист со срезом"
        leaf.location = on(frame, rng.uniform(-.009, .009), .015 + (index % 4) * .0075, -.018 * index)
        leaf.scale.x = 1 + rng.uniform(-.005, .005)
        if index % 3 == 0:
            leaf.material_slots[0].link = "OBJECT"
            leaf.material_slots[0].material = palette["cream"]
        bpy.context.scene.collection.objects.link(leaf)

    for x in rings:
        for shift in (-.032, .032):
            wire("Пружина двойного переплёта",
                 [on(frame, x + shift, 1.023 + cos(index * tau / 96) * .192,
                     -.119 + sin(index * tau / 96) * .296) for index in range(96)],
                 .018, palette["bright"], closed=True)

    face = .0098
    print_text("Месяц", "December", frame, (-1.29, .54, face), .319, ink, bold)
    print_text("Год", "2026", frame, (1.31, .56, face), .147, mark, bold, align="RIGHT")
    sheet("Отбивка сетки", frame, faint, 2.61, .009, .0016,
          at=(0, .426, face), corner=.003, edge=0)
    columns = [-1.12 + index * .371 for index in range(7)]
    for x, day in zip(columns, "M T W T F S S".split()):
        print_text("День недели", day, frame, (x, .26, face), .111, faint, bold, align="CENTER")
    weeks = calendar.Calendar(firstweekday=0).monthdayscalendar(2026, 12)
    for row, week in enumerate(weeks):
        for x, day in zip(columns, week):
            if not day:
                continue
            v = .053 - row * .199
            if day == 1:
                wire("Тонкое кольцо отметки 1 декабря",
                     [on(frame, x + cos(index * tau / 96) * .103,
                         v + .048 + sin(index * tau / 96) * .093, face)
                      for index in range(96)], .006, mark, closed=True)
            print_text("Число месяца", str(day), frame, (x, v, face), .138, mark if day == 1 else ink,
                       bold if day == 1 else latin, align="CENTER")
    sheet("Боковая закладка", frame, red, .51, .25, .039, at=(1.61, -.701, -.037), corner=.055, edge=.009)
    print_text("Метка закладки", "12", frame, (1.73, -.73, -.016), .098, paper, bold, align="CENTER")
    build_pencil(palette)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--scene", choices=("queue-art", "planner", "all"), default="all")
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--samples", type=int, default=24)
    parser.add_argument("--threads", type=int, choices=(1, 2, 3), default=2)
    parser.add_argument("--eevee", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    args.output.mkdir(parents=True, exist_ok=True)
    for kind, build in (("queue-art", build_queue), ("planner", build_planner)):
        if args.scene in (kind, "all"):
            scene, palette = studio(args, kind)
            build(palette)
            scene.render.filepath = str((args.output / f"{kind}.png").resolve())
            bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
