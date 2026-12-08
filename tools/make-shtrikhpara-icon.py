"""Render the R4 table icon from the GLB used by the case.

blender -b --python tools/make-shtrikhpara-icon.py -- icon.png
"""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

output = Path(sys.argv[sys.argv.index("--") + 1])
model = Path(__file__).resolve().parents[1] / "cases/shtrikhpara/table.glb"
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(model), import_scene_extras=False)

for part in bpy.context.scene.objects:
    mechanism = part.get("mechanism")
    if mechanism == "stand":
        part.scale.z *= 1.25
        part.location.z += .0025
    elif mechanism in ("screws", "board"):
        part.location.z += .005

def look_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

def light(location, power, size, color):
    bpy.ops.object.light_add(type="AREA", location=location)
    source = bpy.context.object
    source.data.energy = power
    source.data.size = size
    source.data.color = color
    look_at(source, (0, 0, .018))

bpy.ops.object.camera_add(location=(.174, -.239, .155))
camera = bpy.context.object
camera.data.type = "ORTHO"
camera.data.ortho_scale = .192
look_at(camera, (0, 0, .02))
light((-.16, -.16, .27), 10, .19, (1, .94, .81))
light((.18, .08, .2), 5, .12, (.79, .86, 1))
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, -.0032))
bpy.context.object.is_shadow_catcher = True

scene = bpy.context.scene
scene.camera = camera
scene.render.engine = "CYCLES"
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (.58, .58, .58, 1)
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .40
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.filepath = str(output.resolve())
bpy.ops.render.render(write_still=True)
