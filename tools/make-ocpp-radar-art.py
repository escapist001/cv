"""Предметные сцены OCPP и радара. Запуск через Blender 5.3 в фоне.

После разделителя -- передай папку для PNG, профиль (proof/site/master) и
одну или обе сцены (ocpp/radar). Исходники материалов собраны прямо в Blender:
при увеличении размера кадра фактура пересчитывается в мировых координатах.
"""

import argparse
from math import cos, radians, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector


def rgb(color):
    def decode(start):
        value = int(color[start:start + 2], 16) / 255
        return value / 12.92 if value < .04045 else ((value + .055) / 1.055) ** 2.4
    return (*(decode(start) for start in range(0, 6, 2)), 1)


def material(name, color, roughness, metallic=0, coat=0, tint=None,
             grain=160, stretch=(1, 1, 1), depth=.005, transmission=0, ior=1.46, emission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgb(color)
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    for key, value in {
        "Base Color": rgb(color),
        "Roughness": roughness,
        "Metallic": metallic,
        "Coat Weight": coat,
        "Coat Roughness": .27,
        "Transmission Weight": transmission,
        "IOR": ior,
        "Emission Color": rgb(color),
        "Emission Strength": emission,
    }.items():
        bsdf.inputs[key].default_value = value

    if tint is None:
        return mat

    # Мировой масштаб сохраняет ширину штрихов на деталях разного размера.
    tex = nodes.new("ShaderNodeNewGeometry")
    scale = nodes.new("ShaderNodeVectorMath")
    scale.operation = "MULTIPLY"
    scale.inputs[1].default_value = stretch
    links.new(tex.outputs["Position"], scale.inputs[0])
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = grain
    noise.inputs["Detail"].default_value = 2.25
    noise.inputs["Roughness"].default_value = .64
    links.new(scale.outputs["Vector"], noise.inputs["Vector"])

    color_range = nodes.new("ShaderNodeValToRGB")
    color_range.color_ramp.elements[0].position = .14
    color_range.color_ramp.elements[0].color = rgb(color)
    color_range.color_ramp.elements[1].position = .85
    color_range.color_ramp.elements[1].color = rgb(tint)
    links.new(noise.outputs["Fac"], color_range.inputs["Fac"])
    links.new(color_range.outputs["Color"], bsdf.inputs["Base Color"])

    variation = nodes.new("ShaderNodeMapRange")
    variation.inputs["To Min"].default_value = max(.035, roughness - .14)
    variation.inputs["To Max"].default_value = min(1, roughness + .14)
    links.new(noise.outputs["Fac"], variation.inputs["Value"])
    links.new(variation.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .22
    bump.inputs["Distance"].default_value = depth
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def palette():
    return {
        "metal": material("Алюминий · сатиновая шлифовка", "A8A59A", .29, .79,
                          tint="C1BEB4", grain=125, stretch=(.12, 1.15, 2.0), depth=.003),
        "anodized": material("Алюминий · тёмное анодирование", "454540", .35, .76,
                              tint="616058", grain=130, stretch=(.23, .95, 1.4), depth=.003),
        "ivory": material("Слоновая кость · порошковая краска", "DDD6C7", .34, .15, .16,
                           tint="EEE6D9", grain=150, depth=.005),
        "red": material("Терракота · запечённая эмаль", "9C341F", .30, .20, .38,
                        tint="BE4B2D", grain=138, depth=.003),
        "rubber": material("Графит · формованная резина", "232221", .51, .01,
                           tint="363330", grain=145, depth=.008),
        "plastic": material("Графит · литой полимер", "2C2B28", .38, .08, .10,
                            tint="42413B", grain=185, depth=.004),
        "ink": material("Графит · трафаретная печать", "37342F", .60),
        "muted": material("Серый · приглушённая разметка", "82786B", .64),
        "pale": material("Слоновая кость · краска для знаков", "EEE5D6", .58),
        "glass": material("Просветлённое стекло", "FBF5EA", .055, coat=.08, transmission=1, ior=1.46),
        "screen": material("Чёрное стекло дисплея", "171C20", .22, .08, .64),
        "screen-text": material("Подсветка ЖК-дисплея", "E3F3EB", .37, emission=.56),
        "paper": material("Бумага · тонкие целлюлозные волокна", "E2D9CA", .83,
                          tint="F1EBDE", grain=95, stretch=(.64, 1.7, 1), depth=.007),
        "floor": material("Бумажная подложка · студия", "C4B7A1", .84,
                          tint="D0C2AC", grain=104, stretch=(.83, 1.37, 1), depth=.009),
    }


def finish(obj, name, mat):
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def edge_bevel(obj, width, parts=8):
    if not width:
        return obj
    modifier = obj.modifiers.new("Мелкие грани дают непрерывный блик", "BEVEL")
    modifier.width = width
    modifier.segments = parts
    modifier.harden_normals = True
    obj.modifiers.new("Нормали широких граней", "WEIGHTED_NORMAL")
    return obj


def box(name, at, size, mat, radius=.025, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler = tuple(map(radians, rot))
    return edge_bevel(finish(obj, name, mat), radius)


def cylinder(name, at, radius, length, mat, bevel=.008, rot=(0, 0, 0), sides=96):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=length, location=at)
    obj = bpy.context.object
    obj.rotation_euler = tuple(map(radians, rot))
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return edge_bevel(finish(obj, name, mat), bevel)


def lathe(name, origin, profile, mat, rot=(0, 0, 0), sides=192):
    vertices, faces, rings = [], [], []
    for radius, height in profile:
        ring = []
        segments = sides if radius else 1
        for index in range(segments):
            theta = index * tau / segments
            ring.append(len(vertices))
            vertices.append((radius * cos(theta), radius * sin(theta), height))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        for index in range(sides):
            nxt = (index + 1) % sides
            if len(lower) == 1:
                faces.append((lower[0], upper[nxt], upper[index]))
            elif len(upper) == 1:
                faces.append((lower[index], lower[nxt], upper[0]))
            else:
                faces.append((lower[index], lower[nxt], upper[nxt], upper[index]))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = origin
    obj.rotation_euler = tuple(map(radians, rot))
    bpy.context.collection.objects.link(obj)
    for face in mesh.polygons:
        face.use_smooth = len(face.vertices) == 4
    return finish(obj, name, mat)


def curve(name, points, width, mat, handles="VECTOR"):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.bevel_depth = width
    data.bevel_resolution = 6
    data.resolution_u = 20
    data.use_fill_caps = True
    spline = data.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for knot, point in zip(spline.bezier_points, points):
        knot.co = point
        knot.handle_left_type = handles
        knot.handle_right_type = handles
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, mat)


def text(value, at, size, mat, rot=(0, 0, 0), align="LEFT"):
    data = bpy.data.curves.new(value, "FONT")
    data.body = value
    data.align_x = align
    data.size = size
    data.space_character = 1.10
    obj = bpy.data.objects.new(value, data)
    bpy.context.collection.objects.link(obj)
    obj.location = at
    obj.rotation_euler = tuple(map(radians, rot))
    return finish(obj, value, mat)


def mesh_lines(name, segments, width, mat):
    # Риски объединены в одну сетку, чтобы сотни штрихов не перегружали сцену.
    vertices, faces = [], []
    for start, end in segments:
        sx, sy, sz = start
        ex, ey, ez = end
        side = Vector((sy - ey, ex - sx)).normalized() * (width / 2)
        ix = len(vertices)
        vertices.extend([
            (sx + side.x, sy + side.y, sz), (sx - side.x, sy - side.y, sz),
            (ex - side.x, ey - side.y, ez), (ex + side.x, ey + side.y, ez),
        ])
        faces.append((ix, ix + 1, ix + 2, ix + 3))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, mat)


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def softbox(name, at, color, energy, size, length, target):
    data = bpy.data.lights.new(name, "AREA")
    data.shape = "RECTANGLE"
    data.energy = energy
    data.color = color
    data.size = size
    data.size_y = length
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = at
    aim(obj, target)


def studio(point, camera_at, lens, resolution, samples, threads):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    mats = palette()

    scene.world = bpy.data.worlds.new("Тёплое отражение студии")
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (.78, .76, .71, 1)
    background.inputs["Strength"].default_value = .45
    bpy.ops.mesh.primitive_plane_add(size=160, location=(0, 0, 0))
    finish(bpy.context.object, "Бесшовный лист студийной бумаги", mats["floor"])

    # Большой софтбокс проявляет полировку, узкий отражатель рисует края стекла.
    softbox("Широкий свет слева", (-3.4, -4.1, 6.0), (1, .95, .88), 970, 4.4, 5.2, point)
    softbox("Холодный край справа", (3.4, 2.7, 4.1), (.91, .96, 1), 890, 2.3, 5.3, point)
    softbox("Фронтальная карта", (1.7, -4.3, 5.1), (1, .96, .91), 250, 1.2, 4.2, point)

    camera_data = bpy.data.cameras.new("Предметная съёмка · 3/4")
    camera_data.lens = lens
    camera = bpy.data.objects.new(camera_data.name, camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = camera_at
    aim(camera, point)
    scene.camera = camera

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.adaptive_threshold = .055
    scene.cycles.adaptive_min_samples = 5
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 7
    scene.cycles.diffuse_bounces = 3
    scene.cycles.transmission_bounces = 4
    scene.render.threads_mode = "FIXED"
    scene.render.threads = threads
    scene.render.resolution_x, scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = .14
    return scene, mats


def screw(name, at, r, metal, slot):
    x, y, z = at
    cylinder(name, at, r, .022, metal, .005, sides=32)
    box("Шлиц", (x, y, z + .011), (r * 1.18, r * .27, .003), slot,
        .001, (0, 0, 38 + 18 * x))


def charger(m):
    # Монтажный планшет имеет отдельные слои, как у промышленного стенда.
    box("Резиновое основание", (.17, .02, .055), (4.32, 2.48, .102), m["rubber"], .049)
    box("Матовый монтажный планшет", (.17, .02, .133), (4.48, 2.58, .126), m["metal"], .048)
    for x in (-1.84, 2.18):
        for y in (-1.04, 1.08):
            screw("Монтажный винт", (x, y, .197), .038, m["anodized"], m["rubber"])

    x, y = -.83, .20
    box("Фланец монтажной ноги", (x, y, .23), (1.51, 1.15, .09), m["anodized"], .042)
    for dx in (-.61, .61):
        for dy in (-.43, .43):
            screw("Анкерный болт", (x + dx, y + dy, .28), .052, m["metal"], m["ink"])
    box("Нижняя юбка", (x, y, .438), (1.22, .87, .35), m["anodized"], .073)
    box("Литой корпус стойки", (x, y, 1.495), (1.23, .87, 2.21), m["metal"], .104)
    box("Уплотнитель передней двери", (x, -.240, 1.49), (1.174, .083, 2.121), m["rubber"], .039)
    box("Порошковая окраска передней двери", (x, -.298, 1.49), (1.135, .111, 2.086), m["ivory"], .049)
    box("Верхняя крышка с капельником", (x, .181, 2.613), (1.251, .899, .095), m["metal"], .045)
    box("Тонкий наружный стык крышки", (x, -.273, 2.588), (1.055, .014, .014), m["anodized"], .004)

    face = (90, 0, 0)
    box("Лицевая панель · фарфор", (x, -.357, 2.118), (.932, .058, .676), m["red"], .029)
    box("Резиновый уплотнитель под стеклом", (x, -.392, 2.157), (.779, .023, .468), m["rubber"], .011)
    box("Стеклянная панель терминала", (x, -.408, 2.157), (.747, .025, .436), m["screen"], .026)
    text("CHARGING", (x - .256, -.423, 2.274), .047, m["screen-text"], face)
    text("11.0 kW", (x - .262, -.423, 2.087), .114, m["screen-text"], face)
    for index in range(7):
        box("Индикатор заполнения", (x - .259 + index * .071, -.423, 2.035),
            (.055, .003, .009), m["screen-text"] if index < 5 else m["muted"], .001)
    for index in range(3):
        cylinder("Клавиша терминала", (x + (index - 1) * .17, -.394, 1.848),
                 .037, .017, m["plastic"], .005, face)

    text("AC / 22 kW", (x - .404, -.358, 1.637), .060, m["ink"], face)
    box("Окошко индикатора", (x + .399, -.365, 1.659), (.096, .016, .034), m["anodized"], .006)
    box("Линия рабочего статуса", (x + .399, -.375, 1.660), (.076, .006, .015),
        m["screen-text"], .004)
    box("Табличка станции", (x - .209, -.360, .723), (.389, .013, .113), m["metal"], .010)
    text("CP_01", (x - .35, -.369, .707), .044, m["ink"], face)
    for z in (.90, 1.00, 1.10, 1.20):
        box("Углубление для вентиляции", (x + .62, .30, z), (.018, .43, .045),
            m["rubber"], .006)
        box("Наклонная жалюзи", (x + .633, .30, z + .008), (.026, .40, .014),
            m["anodized"], .005, (-4, 0, 0))

    # Разъём построен из сопрягаемых деталей. Отдельный корпус заходит в штатную люльку.
    cx, cz = -.54, 1.236
    box("Основание держателя", (cx, -.382, cz), (.34, .10, .45), m["plastic"], .061)
    cylinder("Кольцо держателя", (cx, -.452, cz + .020), .161, .076, m["red"], .014, face)
    profile = [(0, 0), (.080, 0), (.098, .023), (.101, .081), (.112, .088),
               (.117, .113), (.121, .180), (.111, .245), (.086, .275), (0, .275)]
    lathe("Носик зарядного разъёма", (cx, -.46, cz + .020), profile, m["plastic"], face, 112)
    box("Лопатка фиксатора", (cx, -.625, cz + .137), (.119, .173, .058), m["red"],
        .024, (13, 0, 0))
    box("Рукоять зарядного кабеля", (cx, -.726, cz - .170), (.204, .169, .477),
        m["plastic"], .068, (-23, 0, 0))
    box("Мягкая вставка рукояти", (cx + .103, -.737, cz - .161), (.010, .075, .254),
        m["rubber"], .004, (-23, 0, 0))
    for index in range(6):
        cylinder("Гибкий ввод · рёбра", (cx, -.815 - index * .012, .903 - index * .023),
                 .059 - index * .002, .022, m["rubber"], .005, (-27, 0, 0), 48)
    cylinder("Ввод кабеля в станцию", (x + .643, .204, .906), .093, .150,
             m["anodized"], .015, (0, 90, 0), 64)
    cable = [(cx, -.878, .778), (-.46, -.966, .51), (-.07, -1.008, .29),
             (.36, -.872, .256), (.64, -.584, .284), (.67, -.23, .33),
             (.50, .09, .486), (.218, .195, .745), (-.114, .204, .906)]
    curve("Силовой кабель с естественным провисанием", cable, .043, m["rubber"], "AUTO")

    # Компактный блок подхвата телеметрии повторяет настольные промышленные шлюзы.
    gx, gy = 1.24, .33
    box("Резиновые ноги контроллера", (gx, gy, .220), (1.02, .68, .067), m["rubber"], .025)
    box("Рёбра шасси контроллера", (gx, gy, .358), (1.19, .83, .309), m["anodized"], .036)
    box("Верхняя пластина контроллера", (gx, gy, .517), (1.185, .814, .096), m["metal"], .034)
    for index in range(9):
        box("Ребро теплоотвода", (gx - .43 + index * .108, gy + .067, .578),
            (.053, .528, .047), m["metal"], .013)
    box("Торец входов контроллера", (gx, gy - .426, .348), (1.021, .049, .228), m["plastic"], .013)
    for px in (gx - .33, gx - .12):
        box("Разъём Ethernet", (px, gy - .458, .331), (.153, .022, .118), m["metal"], .009)
        box("Внутренность разъёма", (px, gy - .472, .329), (.119, .012, .081), m["rubber"], .003)
    text("DATA", (gx + .139, gy - .454, .327), .039, m["pale"], face)
    for index in range(3):
        cylinder("Контрольный светодиод", (gx + .145 + index * .079, gy - .456, .403),
                 .015, .021, m["red"] if index == 2 else m["screen-text"], .003, face, 32)
    curve("Шина телеметрии", [(gx + .24, .763, .35), (gx + .18, 1.00, .29),
                             (.38, 1.044, .24), (-.47, .963, .24), (-.65, .67, .39)],
          .021, m["muted"], "AUTO")


def at_angle(x, y, radius, theta, z):
    return x + radius * cos(theta), y + radius * sin(theta), z


def ring_segments(x, y, radius, z, count=256):
    points = [at_angle(x, y, radius, index * tau / count, z) for index in range(count)]
    return list(zip(points, points[1:] + points[:1]))


def papers(m):
    # Разворот карточек заметен по теням на отдельных тонких бумажных листах.
    layers = [
        (-1.276, -.060, .035, -9),
        (-1.405, -.135, .051, -13),
        (-1.511, -.227, .066, -18),
        (-1.460, -.307, .082, -15),
    ]
    for px, py, pz, angle in layers:
        box("Лист реестра", (px, py, pz), (1.61, 1.85, .020), m["paper"], .008,
            (0, 0, angle))
    px, py, z, angle = layers[-1]
    rz = radians(angle)

    def xy(x, y, height=z + .012):
        return px + cos(rz) * x - sin(rz) * y, py + sin(rz) * x + cos(rz) * y, height

    text("LOT REGISTER", xy(-.64, .574), .107, m["ink"], (0, 0, angle))
    text("REGION / LAW", xy(-.64, .410), .052, m["muted"], (0, 0, angle))
    marks = [(xy(-.63, .333), xy(.60, .333))]
    for row in (-.61, -.45, -.29, -.13, .03, .19):
        marks.append((xy(-.63, row), xy(.60, row)))
    for column in (-.42, .16):
        marks.append((xy(column, -.61), xy(column, .19)))
    mesh_lines("Линии реестра", marks, .0063, m["muted"])
    for index, value in enumerate(("44-FZ", "223-FZ", "44-FZ")):
        row = .075 - index * .159
        text(value, xy(-.35, row), .054, m["ink"], (0, 0, angle))
        box("Поле выбранного лота", xy(.343, row + .013), (.199 - index * .031, .025, .003),
            m["red"] if index == 1 else m["muted"], .001, (0, 0, angle))
        box("Отметка в реестре", xy(-.533, row + .013), (.060, .060, .003),
            m["red"] if index == 1 else m["ink"], .003, (0, 0, angle))
    for edge in (-1, 1):
        curve("Проволока скрепки", [
            xy(.38 + edge * .023, .821, z + .041), xy(.44 + edge * .023, .99, z + .035),
            xy(.56 + edge * .023, .976, z + .026), xy(.565 + edge * .023, .707, z + .028),
            xy(.47 + edge * .023, .702, z + .027), xy(.458 + edge * .023, .873, z + .028),
        ], .011, m["anodized"], "AUTO")


def radar(m):
    papers(m)
    x, y = .70, .125
    shell = [(0, .050), (1.07, .050), (1.174, .054), (1.22, .069),
             (1.252, .091), (1.273, .128), (1.285, .163), (1.285, .274),
             (1.278, .307), (1.262, .339), (1.236, .365), (1.225, .361),
             (1.208, .322), (.97, .281), (0, .281)]
    lathe("Точёный алюминиевый корпус", (x, y, 0), shell, m["metal"])
    cylinder("Фрикционное основание", (x, y, .052), 1.216, .092, m["rubber"], .024, sides=168)
    belt = [(1.277, .166), (1.289, .171), (1.291, .179), (1.290, .245),
            (1.280, .258), (1.271, .252), (1.277, .166)]
    lathe("Анодированный регулятор", (x, y, 0), belt, m["anodized"])
    teeth = [(at_angle(x, y, 1.291, index * tau / 156, .179),
              at_angle(x, y, 1.291, index * tau / 156, .245)) for index in range(156)]
    # Насечка от фрезы ориентирована вдоль оси; канавки ловят свет отдельными рисками.
    cut = bpy.data.curves.new("Тонкая насечка регулятора", "CURVE")
    cut.dimensions, cut.bevel_depth, cut.bevel_resolution = "3D", .004, 2
    for start, end in teeth:
        spline = cut.splines.new("POLY")
        spline.points.add(1)
        spline.points[0].co, spline.points[1].co = (*start, 1), (*end, 1)
    tooth_object = bpy.data.objects.new("Рифлёный поясок", cut)
    bpy.context.collection.objects.link(tooth_object)
    finish(tooth_object, tooth_object.name, m["metal"])

    rim = [(1.163, .354), (1.204, .347), (1.246, .350), (1.269, .374),
           (1.263, .417), (1.250, .445), (1.223, .461), (1.161, .465),
           (1.132, .451), (1.124, .437), (1.135, .405), (1.163, .354)]
    lathe("Светлая обойма объектива", (x, y, 0), rim, m["metal"], sides=224)
    gasket = [(1.106, .399), (1.141, .397), (1.157, .414), (1.155, .434),
              (1.129, .442), (1.106, .428), (1.106, .399)]
    lathe("Прокладка стекла", (x, y, 0), gasket, m["rubber"])
    cylinder("Керамическая шкала", (x, y, .326), 1.175, .058, m["ivory"], .013, sides=192)

    ticks = []
    level = .356
    for index in range(120):
        angle = index * tau / 120
        inner = .954 if index % 10 == 0 else .981 if index % 5 == 0 else 1.007
        ticks.append((at_angle(x, y, inner, angle, level), at_angle(x, y, 1.065, angle, level)))
    mesh_lines("Деления калибровки", ticks, .008, m["ink"])
    for radius in (.275, .475, .690, .861):
        mesh_lines("Кольцо координатной шкалы", ring_segments(x, y, radius, level), .006, m["muted"])
    for angle in range(0, 360, 45):
        theta = radians(angle)
        grid = [(at_angle(x, y, .175 + .081 * index, theta, level),
                 at_angle(x, y, .207 + .081 * index, theta, level)) for index in range(9)]
        mesh_lines("Штрих оси", grid, .0055, m["muted"])
    for angle, value in ((0, "090"), (90, "000"), (180, "270"), (270, "180")):
        label_at = at_angle(x, y, .892, radians(angle), level)
        text(value, label_at, .081, m["ink"], align="CENTER")

    for radius, angle, selected in ((.53, 26, True), (.739, 55, True), (.445, 142, False),
                                    (.658, 196, False), (.720, 287, False), (.499, 324, False)):
        at = at_angle(x, y, radius, radians(angle), level + .001)
        dot = m["red"] if selected else m["anodized"]
        cylinder("Точка выборки", at, .034 if selected else .024, .010, dot, .004, sides=40)
        mesh_lines("Контур точки", ring_segments(*at[:2], .056, level, 64), .006, dot)

    angle = radians(42)
    pointer_at = at_angle(x, y, .401, angle, .385)
    box("Указатель выбранного сектора", pointer_at, (.816, .049, .024), m["red"], .011, (0, 0, 42))
    cylinder("Гайка оси указателя", (x, y, .389), .111, .049, m["anodized"], .014)
    cylinder("Сатинированный центр", (x, y, .411), .075, .029, m["metal"], .009)
    glass = [(0, .453), (1.119, .453), (1.139, .458), (1.143, .468),
             (1.140, .480), (1.124, .482), (.856, .487), (.470, .489), (0, .490)]
    lathe("Просветлённое защитное стекло", (x, y, 0), glass, m["glass"], sides=224)
    for angle in (18, 138, 248):
        screw("Винт обоймы", at_angle(x, y, 1.208, radians(angle), .467), .025,
              m["anodized"], m["rubber"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("profile", choices=("proof", "site", "master"))
    parser.add_argument("names", nargs="+", choices=("ocpp", "radar"))
    parser.add_argument("--threads", type=int, choices=(1, 2, 3), default=2)
    parser.add_argument("--samples", type=int)
    cli = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    cli.output.mkdir(parents=True, exist_ok=True)
    profiles = {
        "proof": ((960, 540), 12),
        "site": ((1920, 1080), 24),
        "master": ((3840, 2160), 28),
    }
    resolution, samples = profiles[cli.profile]
    scenes = {
        "ocpp": ((.13, -.05, .95), (4.64, -7.45, 4.20), 44, charger),
        "radar": ((-.10, -.04, .20), (3.48, -5.84, 6.25), 59, radar),
    }
    for name in cli.names:
        focus, camera, lens, build = scenes[name]
        scene, mats = studio(focus, camera, lens, resolution, cli.samples or samples, cli.threads)
        build(mats)
        scene.render.filepath = str(cli.output / f"{name}-{cli.profile}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
