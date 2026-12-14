# Iso – Skelett (15 Knochen) + Animationen auf dem Entwurf v3
# Aufruf: python3 iso_rig.py <v3.blend> <out.glb> <out.blend>
import bpy, math, sys
from mathutils import Vector

SRC, OUT_GLB, OUT_BLEND = sys.argv[-3], sys.argv[-2], sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=SRC)
scn = bpy.context.scene
scn.render.fps = 30
iso = bpy.data.objects['Iso']
face = bpy.data.objects['Iso_Gesicht']

# ---------- Handy-Budget: Körper und Gesicht reduzieren ----------
def decimate(o, target):
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if tris <= target: return
    bpy.context.view_layer.objects.active = o
    for x in bpy.data.objects: x.select_set(x is o)
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = target / tris
    bpy.ops.object.modifier_apply(modifier='dec')
decimate(iso, 3600)
decimate(face, 700)

# ---------- Skelett (Z oben, vorne = -Y) ----------
arm_data = bpy.data.armatures.new('IsoRig')
rig = bpy.data.objects.new('IsoRig', arm_data)
scn.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
for x in bpy.data.objects: x.select_set(x is rig)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones

def bone(name, head, tail, parent=None, connect=False):
    b = eb.new(name); b.head = head; b.tail = tail; b.roll = 0
    if parent: b.parent = eb[parent]; b.use_connect = connect
    return b

bone('hips', (0, 0, 0.40), (0, 0, 0.62))
bone('spine', (0, 0, 0.62), (0, 0, 0.84), 'hips', True)
bone('head', (0, 0, 0.84), (0, 0, 1.50), 'spine', True)
for s, side in ((1, 'L'), (-1, 'R')):
    bone(f'upperarm.{side}', (s * 0.27, -0.005, 0.75), (s * 0.34, -0.01, 0.685), 'spine')
    bone(f'lowerarm.{side}', (s * 0.34, -0.01, 0.685), (s * 0.40, -0.02, 0.615), f'upperarm.{side}', True)
    bone(f'hand.{side}', (s * 0.40, -0.02, 0.615), (s * 0.43, -0.03, 0.48), f'lowerarm.{side}', True)
    bone(f'thigh.{side}', (s * 0.13, 0, 0.40), (s * 0.133, 0, 0.25), 'hips')
    bone(f'shin.{side}', (s * 0.133, 0, 0.25), (s * 0.135, 0, 0.12), f'thigh.{side}', True)
    bone(f'foot.{side}', (s * 0.135, 0, 0.12), (s * 0.14, -0.17, 0.06), f'shin.{side}', True)
bpy.ops.object.mode_set(mode='OBJECT')
print('BONES', len(arm_data.bones))

# Haut binden: Gewichte nach Nähe zu den Gliedmaßen-Kapseln (kein Auto-Gewicht,
# damit sich beim Armheben keine "Schwimmhaut" zwischen Arm und Körper bildet)
from mathutils.geometry import intersect_point_line
LIMB_R = {'upperarm': 0.10, 'lowerarm': 0.11, 'hand': 0.13, 'thigh': 0.13, 'shin': 0.13, 'foot': 0.14}
segs = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in arm_data.bones}
def seg_dist(p, a, b):
    q, t = intersect_point_line(p, a, b); t = min(1, max(0, t))
    return (p - (a + (b - a) * t)).length
groups = {b.name: iso.vertex_groups.new(name=b.name) for b in arm_data.bones}
def smooth(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
for v in iso.data.vertices:
    p = v.co
    w = {}
    for name, (a, b) in segs.items():
        kind = name.split('.')[0]
        if kind in LIMB_R:
            # für Arme/Beine erst ab dem Rumpfrand zählen
            w[name] = smooth((LIMB_R[kind] + 0.025 - seg_dist(p, a, b)) / 0.05)
    side = 'L' if p.x > 0 else 'R'
    # Rumpf bleibt Rumpf: Armgewicht erst außerhalb der Körperflanke
    flank = smooth((abs(p.x) - 0.25) / 0.05)
    for k in list(w):
        if k.startswith(('upperarm', 'lowerarm', 'hand')): w[k] *= flank
    w = {k: x for k, x in w.items() if k.endswith(side) and x > 0}
    # innerhalb einer Gliedmaße: Gewicht zwischen benachbarten Knochen nach Abstand teilen
    if w:
        d = {k: seg_dist(p, *segs[k]) for k in w}
        best = sorted(d, key=d.get)[:2]
        if len(best) == 2:
            d0, d1 = d[best[0]], d[best[1]]
            f = smooth((d1 - d0) / 0.04 + 0.5)
            limb = max(w.values())
            w = {best[0]: limb * f, best[1]: limb * (1 - f)}
        else:
            w = {best[0]: w[best[0]]}
    core = 1 - min(1, sum(w.values()))
    if core > 0:
        h = smooth((p.z - 0.80) / 0.08); sp = smooth((p.z - 0.55) / 0.1)
        w['head'] = core * h; w['spine'] = core * (1 - h) * sp; w['hips'] = core * (1 - h) * (1 - sp)
    tot = sum(w.values()) or 1
    for k, x in w.items():
        if x > 1e-4: groups[k].add([v.index], x / tot, 'REPLACE')
mod = iso.modifiers.new('rig', 'ARMATURE'); mod.object = rig
iso.parent = rig
# Gesicht folgt starr dem Kopfknochen
mw = face.matrix_world.copy()
face.parent = rig; face.parent_type = 'BONE'; face.parent_bone = 'head'
face.matrix_world = mw

# ---------- Animationen ----------
# Posen werden als Richtungen im Figurenraum angegeben (vorne = -Y, oben = +Z):
# jeder Knochen wird von seiner Ruherichtung auf die Zielrichtung gedreht.
from mathutils import Matrix, Quaternion
pb = rig.pose.bones
ORDER = ['hips', 'spine', 'head'] + [f'{b}.{s}' for s in 'LR' for b in ('upperarm', 'lowerarm', 'hand', 'thigh', 'shin', 'foot')]
for p in pb: p.rotation_mode = 'QUATERNION'

def mx(v): return Vector((-v.x, v.y, v.z))
def V(x, y, z): return Vector((x, y, z)).normalized()
def rest_dir(name):
    b = rig.data.bones[name]; return (b.tail_local - b.head_local).normalized()

def mirror(pose):
    """Linke Seite angeben, rechte gespiegelt ergänzen (x -> -x)."""
    out = dict(pose)
    for k, v in pose.items():
        if k.endswith('.L') and k[:-2] + '.R' not in pose:
            out[k[:-2] + '.R'] = Vector((-v.x, v.y, v.z)) if isinstance(v, Vector) else v
    return out

def apply_pose(pose):
    for p in pb:
        p.rotation_quaternion = Quaternion(); p.location = (0, 0, 0)
    bpy.context.view_layer.update()
    if 'lift' in pose: pb['hips'].location = (0, pose['lift'], 0)  # Knochen-Y = oben
    bpy.context.view_layer.update()
    for name in ORDER:
        if name not in pose: continue
        p = pb[name]
        rest = p.bone.matrix_local.to_3x3()
        q = rest_dir(name).rotation_difference(pose[name])
        m = (q.to_matrix() @ rest).to_4x4(); m.translation = p.head
        p.matrix = m
        bpy.context.view_layer.update()

def key(frame, pose):
    apply_pose(pose)
    for p in pb:
        p.keyframe_insert('rotation_quaternion', frame=frame)
        p.keyframe_insert('location', frame=frame)

def action(name, frames):
    rig.animation_data_create()
    act = bpy.data.actions.new(name); rig.animation_data.action = act
    for f, pose in frames: key(f, mirror(pose) if pose.get('_mirror', True) else pose)
    act.use_fake_user = True
    tr = rig.animation_data.nla_tracks.new(); tr.name = name
    tr.strips.new(name, int(frames[0][0]), act)
    rig.animation_data.action = None

ARM_REST = rest_dir('upperarm.L')
def arm(fwd, out=0.0, up=0.0):
    """Arm aus der Ruhe nach vorn (fwd>0) / hinten schwingen, seitlich (out) und hoch (up) anheben."""
    return V(ARM_REST.x + out, ARM_REST.y - fwd, ARM_REST.z + up)
def leg(angle):
    """Bein um angle (Grad) nach vorn (positiv) / hinten schwingen."""
    a = math.radians(angle); return V(0.02, -math.sin(a), -math.cos(a))

def walk(phase, leg_amp, arm_amp, bob, lean, knee):
    s = math.sin(phase)
    sw = lambda x: leg(x)
    return {'_mirror': False, 'lift': abs(math.cos(phase)) * bob,
            'spine': V(0, -math.sin(math.radians(lean)), 1),
            'thigh.L': sw(s * leg_amp), 'thigh.R': mx(sw(-s * leg_amp)),
            'shin.L': sw(s * leg_amp - max(0, -s) * knee), 'shin.R': mx(sw(-s * leg_amp - max(0, s) * knee)),
            'upperarm.L': arm(-s * arm_amp), 'upperarm.R': mx(arm(s * arm_amp))}

# Stehen: leichtes Atmen (2 s)
action('Idle', [(1, {}), (31, {'spine': V(0, 0.03, 1), 'upperarm.L': arm(0, 0.02)}), (61, {})])
# Gehen (1 s pro Doppelschritt) und Laufen (0,6 s)
action('Walk', [(1 + i * 7.5, walk(i * math.pi / 2, 28, 0.35, 0.02, 3, 35)) for i in range(5)])
action('Run', [(1 + i * 4.5, walk(i * math.pi / 2, 45, 0.7, 0.045, 10, 70)) for i in range(5)])
# Springen: kurz in die Knie, dann gestreckt mit Armen nach oben (einmalig)
UP = V(0.55, -0.15, 0.8)
action('Jump', [(1, {'lift': -0.06, 'thigh.L': leg(35), 'shin.L': leg(-25), 'upperarm.L': arm(-0.3)}),
                (6, {'thigh.L': leg(-5), 'shin.L': leg(-10), 'upperarm.L': UP}),
                (15, {'thigh.L': leg(20), 'shin.L': leg(-10), 'upperarm.L': UP})])
# Fallen: Arme seitlich ausgestreckt und rudernd, Beine leicht angewinkelt (0,5 s)
F1 = {'upperarm.L': V(1, -0.2, 0.35), 'upperarm.R': V(-1, 0.15, 0.05), 'thigh.L': leg(20), 'shin.L': leg(-15), 'thigh.R': mx(leg(-5)), '_mirror': False}
F2 = {'upperarm.L': V(1, 0.15, 0.05), 'upperarm.R': V(-1, -0.2, 0.35), 'thigh.L': leg(-5), 'thigh.R': mx(leg(20)), 'shin.R': mx(leg(-15)), '_mirror': False}
action('Fall', [(1, F1), (8, F2), (16, F1)])
# Sitzen (im Fahrzeug): Oberschenkel waagerecht nach vorn, Unterschenkel nach unten, Hände vorn
SIT = {'thigh.L': V(0.05, -1, -0.05), 'shin.L': V(0, -0.15, -1), 'foot.L': V(0, -1, -0.3), 'upperarm.L': arm(0.07, 0, 0.02), 'lowerarm.L': V(0, -1, -0.2)}
action('Sit', [(1, SIT), (31, dict(SIT, spine=V(0, 0.03, 1))), (61, SIT)])

print('ACTIONS', [a.name for a in bpy.data.actions])
tris = sum(len(p.vertices) - 2 for o in (iso, face) for p in o.data.polygons)
print('TRIS', tris)

bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
for x in bpy.data.objects: x.select_set(x in (iso, face, rig))
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', use_selection=True,
                          export_animations=True, export_animation_mode='ACTIONS',
                          export_skins=True, export_yup=True)
