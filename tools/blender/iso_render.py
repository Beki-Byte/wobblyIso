# Studio-Renders eines Iso-Entwurfs: vorne, 3/4, Seite, hinten
import bpy, math, sys
from mathutils import Vector
src, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=src)
scn = bpy.context.scene
scn.render.engine = 'CYCLES'
scn.cycles.device = 'CPU'; scn.cycles.samples = 48; scn.cycles.use_denoising = True
try: scn.cycles.denoiser = 'OPENIMAGEDENOISE'
except Exception: pass
scn.render.resolution_x = 700; scn.render.resolution_y = 860
scn.view_settings.view_transform = 'Standard'; scn.view_settings.look = 'None'
w = bpy.data.worlds.new('w'); scn.world = w
bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.62, 0.78, 0.95, 1); bg.inputs['Strength'].default_value = 0.55
# Boden
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
fl = bpy.context.object; fm = bpy.data.materials.new('floor'); fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.22, 0.42, 0.16, 1); fl.data.materials.append(fm)
def area(loc, energy, size):
    bpy.ops.object.light_add(type='AREA', location=loc); l = bpy.context.object
    l.data.energy = energy; l.data.size = size
    l.rotation_euler = (Vector((0, 0, 0.8)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area((-2.2, -3.0, 3.2), 300, 3)   # Hauptlicht
area((3.0, -1.5, 1.8), 90, 3)    # Aufhellung
area((0.5, 3.0, 2.8), 160, 2)     # Kante von hinten
bpy.ops.object.camera_add(); cam = bpy.context.object; scn.camera = cam; cam.data.lens = 60
target = Vector((0, 0, 0.78))
for name, ang, el in (('vorne', 0, 0.12), ('dreiviertel', 35, 0.18), ('seite', 90, 0.1), ('hinten', 180, 0.15)):
    a = math.radians(ang); d = 4.6
    cam.location = target + Vector((math.sin(a) * d, -math.cos(a) * d, el * d))
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scn.render.filepath = f'{out}_{name}.png'
    bpy.ops.render.render(write_still=True)
