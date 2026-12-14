# Iso – 3D-Entwurf (nur Optik, noch ohne Skelett)
# Weiche Grundformen -> Voxel-Vereinigung -> Glätten (weiche Übergänge) -> reduzieren
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

OUT_GLB = sys.argv[-2]
OUT_BLEND = sys.argv[-1]

bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene

def ellipsoid(name, c, r, seg=48):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=1, location=c)
    o = bpy.context.object; o.name = name; o.scale = r
    bpy.ops.object.transform_apply(scale=True)
    return o

def capsule(name, a, b, r):
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object; o.name = name
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.ops.object.transform_apply(rotation=True)
    parts = [o]
    for p in (a, b):
        parts.append(ellipsoid(name + '_end', p, (r, r, r), 32))
    return parts

# ---------------- Proportionen (Meter, Z oben, vorne = -Y) ----------------
HEAD_C, HEAD_R = (0, 0, 1.16), (0.385, 0.35, 0.37)
parts = []
parts.append(ellipsoid('head', HEAD_C, HEAD_R, 64))
# Körper: Birnenform, sitzt ohne Hals direkt unter dem Kopf
# ein einziger runder Rumpf (keine Wülste), unten etwas breiter
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=(0, -0.01, 0.58))
body = bpy.context.object; body.name = 'body'
for v in body.data.vertices:
    z = v.co.z                      # -1 .. 1
    w = 1.0 + 0.10 * (-z)           # unten breiter, oben schmaler (Birne)
    v.co.x *= 0.285 * w; v.co.y *= 0.24 * w; v.co.z *= 0.31
parts.append(body)
for s in (-1, 1):
    # Arme: kurz und rund, leicht abstehend (für das Skelett etwas weiter vom Körper,
    # damit Arm und Rumpf nur an der Schulter verschmelzen)
    parts += capsule('arm', (s * 0.25, 0.0, 0.76), (s * 0.40, -0.02, 0.615), 0.088)
    parts.append(ellipsoid('hand', (s * 0.425, -0.03, 0.55), (0.105, 0.1, 0.108), 32))  # Fäustling
    # Beine: kurz und dick
    parts += capsule('leg', (s * 0.13, 0.0, 0.30), (s * 0.135, 0.0, 0.13), 0.1)
    parts.append(ellipsoid('foot', (s * 0.14, -0.05, 0.072), (0.12, 0.165, 0.075), 32))

for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
iso = bpy.context.object; iso.name = 'Iso'

# zu einer Haut verschmelzen und weiche, "knautschige" Übergänge erzeugen
m = iso.modifiers.new('remesh', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.008
bpy.ops.object.modifier_apply(modifier='remesh')
m = iso.modifiers.new('smooth', 'CORRECTIVE_SMOOTH'); m.iterations = 60; m.factor = 0.5; m.smooth_type = 'LENGTH_WEIGHTED'; m.use_only_smooth = True
bpy.ops.object.modifier_apply(modifier='smooth')
m = iso.modifiers.new('dec', 'DECIMATE'); m.ratio = 1.0
tris = sum(len(p.vertices) - 2 for p in iso.data.polygons)
m.ratio = min(1.0, 6000 / tris)
bpy.ops.object.modifier_apply(modifier='dec')
bpy.ops.object.shade_smooth()

def mat(name, rgb, rough, coat=0.0):
    mt = bpy.data.materials.new(name)
    b = mt.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.15
    return mt

def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

YELLOW = mat('Iso_Gelb', srgb('FFC814'), 0.4, coat=0.2)
BLACK = mat('Iso_Augen', srgb('15161C'), 0.18, coat=0.6)
WHITE = mat('Iso_Glanz', srgb('FFFFFF'), 0.3)
iso.data.materials.append(YELLOW)

# ---------------- Gesicht: Punkt auf der Kopfoberfläche ----------------
def head_point(x, z, inset=0.0):
    cx, cy, cz = HEAD_C; rx, ry, rz = HEAD_R
    t = 1 - (x / rx) ** 2 - ((z - cz) / rz) ** 2
    y = cy - ry * math.sqrt(max(t, 0))
    p = Vector((x, y, z))
    n = Vector(((x - cx) / rx ** 2, (y - cy) / ry ** 2, (z - cz) / rz ** 2)).normalized()
    return p - n * inset, n

face = []
for s in (-1, 1):
    p, n = head_point(s * 0.105, 1.15, 0.016)
    e = ellipsoid('eye', p, (0.05, 0.02, 0.08), 32)
    e.rotation_euler = n.to_track_quat('Y', 'Z').to_euler(); e.rotation_euler.rotate_axis('Z', math.pi)
    e.data.materials.append(BLACK); bpy.ops.object.shade_smooth(); face.append(e)
    hp, hn = head_point(s * 0.105 - 0.016, 1.18, -0.002)
    h = ellipsoid('glint', hp, (0.011, 0.006, 0.014), 16)
    h.rotation_euler = e.rotation_euler; h.data.materials.append(WHITE); bpy.ops.object.shade_smooth(); face.append(h)

# Lächeln: flacher Bogen aus einer Kurve mit runder Kante
cu = bpy.data.curves.new('smile', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.011; cu.bevel_resolution = 4
sp = cu.splines.new('POLY'); N = 16
sp.points.add(N - 1)
for i in range(N):
    t = i / (N - 1)
    x = (t - 0.5) * 0.17
    z = 1.03 - 0.035 * math.cos((t - 0.5) * math.pi)
    p, _ = head_point(x, z, 0.006)
    sp.points[i].co = (*p, 1)
smile = bpy.data.objects.new('mouth', cu); scn.collection.objects.link(smile)
smile.data.materials.append(BLACK)
bpy.context.view_layer.objects.active = smile; smile.select_set(True)
bpy.ops.object.convert(target='MESH'); bpy.ops.object.shade_smooth(); face.append(smile)

for o in bpy.data.objects: o.select_set(o in face)
bpy.context.view_layer.objects.active = face[0]
bpy.ops.object.join(); face_obj = bpy.context.object; face_obj.name = 'Iso_Gesicht'
face_obj.parent = iso

total = sum(len(p.vertices) - 2 for o in (iso, face_obj) for p in o.data.polygons)
dims = iso.dimensions
print('ISO tris', total, 'dims', tuple(round(d, 3) for d in dims))

bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
for o in bpy.data.objects: o.select_set(o in (iso, face_obj))
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', use_selection=True)
