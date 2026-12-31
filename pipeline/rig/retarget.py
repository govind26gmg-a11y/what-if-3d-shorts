import math
# Retarget real motion capture (BVH) onto the UE-style IShowSpeed rig.
# Method: every mapped bone copies the WORLD rotation change of its mocap bone
# (delta from the mocap rest pose), after a one-off correction that bends the
# target's rest pose onto the mocap rest pose (A-pose arms -> T-pose arms etc.).
# Hips translation is scaled by the leg-length ratio. Unmapped bones keep their pose.
import bpy, math
from mathutils import Matrix, Vector, Quaternion

CMU_MAP = {
    'pelvis': 'Hips', 'spine_01': 'LowerBack', 'spine_02': 'LowerBack', 'spine_03': 'Spine',
    'spine_04': 'Spine', 'spine_05': 'Spine1', 'neck_01': 'Neck', 'neck_02': 'Neck1', 'head': 'Head',
}
for s, S in (('l', 'Left'), ('r', 'Right')):
    CMU_MAP.update({f'clavicle_{s}': f'{S}Shoulder', f'upperarm_{s}': f'{S}Arm', f'lowerarm_{s}': f'{S}ForeArm',
                    f'hand_{s}': f'{S}Hand', f'thigh_{s}': f'{S}UpLeg', f'calf_{s}': f'{S}Leg',
                    f'foot_{s}': f'{S}Foot', f'ball_{s}': f'{S}ToeBase'})
# bone -> child joint that defines its direction (target, source)
T_CHILD = {}; S_CHILD = {}
for s, S in (('l', 'Left'), ('r', 'Right')):
    T_CHILD.update({f'clavicle_{s}': f'upperarm_{s}', f'upperarm_{s}': f'lowerarm_{s}', f'lowerarm_{s}': f'hand_{s}',
                    f'thigh_{s}': f'calf_{s}', f'calf_{s}': f'foot_{s}', f'foot_{s}': f'ball_{s}'})
    S_CHILD.update({f'{S}Shoulder': f'{S}Arm', f'{S}Arm': f'{S}ForeArm', f'{S}ForeArm': f'{S}Hand',
                    f'{S}UpLeg': f'{S}Leg', f'{S}Leg': f'{S}Foot', f'{S}Foot': f'{S}ToeBase'})
# SMPL-style skeleton from video-to-motion (ExMR / GVHMR BVH)
EXMR_MAP = {'pelvis': 'pelvis', 'spine_01': 'spine1', 'spine_02': 'spine1', 'spine_03': 'spine2', 'spine_04': 'spine2',
            'spine_05': 'spine3', 'neck_01': 'neck', 'neck_02': 'neck', 'head': 'head'}
EXMR_CHILD = {}
for s, S in (('l', 'left'), ('r', 'right')):
    EXMR_MAP.update({f'clavicle_{s}': f'{S}_collar', f'upperarm_{s}': f'{S}_shoulder', f'lowerarm_{s}': f'{S}_elbow',
                     f'hand_{s}': f'{S}_wrist', f'thigh_{s}': f'{S}_hip', f'calf_{s}': f'{S}_knee',
                     f'foot_{s}': f'{S}_ankle', f'ball_{s}': f'{S}_foot'})
    EXMR_CHILD.update({f'{S}_collar': f'{S}_shoulder', f'{S}_shoulder': f'{S}_elbow', f'{S}_elbow': f'{S}_wrist',
                       f'{S}_hip': f'{S}_knee', f'{S}_knee': f'{S}_ankle', f'{S}_ankle': f'{S}_foot'})
EXMR_LEG = ('left_hip', 'left_knee', 'left_ankle')
C_FROM = {}   # bones that reuse their parent's correction
for s in 'lr': C_FROM[f'hand_{s}'] = f'lowerarm_{s}'; C_FROM[f'ball_{s}'] = f'foot_{s}'


def bone_order(arm):
    out = []
    def rec(b):
        out.append(b)
        for c in b.children: rec(c)
    for b in arm.data.bones:
        if b.parent is None: rec(b)
    return out


def load_bvh(path, scale=0.056444):
    before = set(bpy.data.objects)
    bpy.ops.import_anim.bvh(filepath=path, global_scale=scale, frame_start=1, update_scene_fps=False,
                            use_fps_scale=False, rotate_mode='NATIVE')
    src = [o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE'][0]
    return src


def sample_source(src, fps_src=120, fps_out=30, f0=1, f1=None):
    """world rotation (3x3) of every source bone + hips position, resampled to fps_out"""
    sc = bpy.context.scene
    n = int(src.animation_data.action.frame_range[1])
    f1 = f1 or n
    step = fps_src / fps_out
    frames = []; t = f0
    while t <= f1 + 1e-6:
        fi = int(math.floor(t)); sc.frame_set(fi, subframe=t - fi)
        W = src.matrix_world
        rots = {pb.name: (W.to_3x3() @ pb.matrix.to_3x3()).normalized() for pb in src.pose.bones}
        heads = {pb.name: (W @ pb.head).copy() for pb in src.pose.bones}
        frames.append((rots, heads))
        t += step
    return frames


class Retargeter:
    def __init__(self, man, src, cmap=CMU_MAP, s_child=S_CHILD, leg=('LeftUpLeg', 'LeftLeg', 'LeftFoot')):
        self.man = man; self.cmap = cmap
        self.bones = man.data.bones
        self.order = bone_order(man)
        self.REST = {b.name: b.matrix_local.copy() for b in self.bones}
        self.L = {b.name: (self.REST[b.parent.name].inverted() @ self.REST[b.name]) if b.parent else self.REST[b.name]
                  for b in self.bones}
        # unmapped bones go to their neutral bind pose. (The import carries an 'arms crossed' pose on the
        # twist bones and fingers; keeping it twisted/squeezed the arm, leg and hand mesh.)
        self.static = {pb.name: Matrix.Identity(4) for pb in man.pose.bones}
        self.set_grip('l', 0.45); self.set_grip('r', 0.45)
        sW = src.matrix_world.to_3x3()
        self.S0 = {b.name: (sW @ b.matrix_local.to_3x3()).normalized() for b in src.data.bones}
        sh = {b.name: src.matrix_world @ b.head_local for b in src.data.bones}
        th = {b.name: b.head_local for b in self.bones}
        self.C = {}
        for tb, sb in cmap.items():
            if tb in T_CHILD:
                td = (th[T_CHILD[tb]] - th[tb]).normalized(); sd = (sh[s_child[sb]] - sh[sb]).normalized()
                self.C[tb] = td.rotation_difference(sd).to_matrix()
        for tb, fb in C_FROM.items(): self.C[tb] = self.C[fb]
        # collarbones: the mocap skeleton's shoulder joint sits ~20 deg higher than this character's,
        # so copying its rest direction shrugged both shoulders. Keep the character's own collarbone
        # angle and apply only the motion's change.
        for s in 'lr': self.C.pop(f'clavicle_{s}', None)
        # leg-length ratio for the hips translation
        tl = (th['calf_l'] - th['thigh_l']).length + (th['foot_l'] - th['calf_l']).length
        sl = (sh[leg[1]] - sh[leg[0]]).length + (sh[leg[2]] - sh[leg[1]]).length
        self.k = tl / sl
        print("RETARGET leg ratio", round(self.k, 3))

    CURL = {1: 45, 2: 55, 3: 35}; TCURL = {1: 12, 2: 25, 3: 20}

    def set_grip(self, sd, g):
        """finger curl: 0 = flat, ~0.45 = relaxed hanging hand, 1 = closed grip (reins, mane)"""
        H = lambda n: self.bones[n].head_local.copy()
        def put(b, ang, ax):
            h = H(b); X = Matrix.Translation(h) @ Matrix.Rotation(ang, 4, ax) @ Matrix.Translation(-h)
            R = self.bones[b].matrix_local
            self.static[b] = R.inverted() @ X @ R
        n = Vector((-1, 0, 0)) if sd == 'l' else Vector((1, 0, 0))
        for fn in ('index', 'middle', 'ring', 'pinky'):
            spread = {'index': 0.85, 'middle': 1.0, 'ring': 1.08, 'pinky': 1.15}[fn]   # outer fingers curl a bit more
            for i in (1, 2, 3):
                b = f'{fn}_0{i}_{sd}'; h = H(b)
                nxt = H(f'{fn}_0{i+1}_{sd}') if i < 3 else h + (h - H(f'{fn}_0{i-1}_{sd}'))
                d = (nxt - h).normalized(); ax = d.cross(n).normalized()
                put(b, math.radians(self.CURL[i]) * g * spread, ax)
        tdir = (H('middle_01_' + sd) - H('thumb_02_' + sd)).normalized()
        for i in (1, 2, 3):
            b = f'thumb_0{i}_{sd}'; h = H(b)
            nxt = H(f'thumb_0{i+1}_{sd}') if i < 3 else h + (h - H(f'thumb_0{i-1}_{sd}'))
            d = (nxt - h).normalized(); ax = d.cross(tdir).normalized()
            put(b, math.radians(self.TCURL[i]) * g, ax)

    def pose(self, rots, hips, P=Matrix.Identity(4), Ostride=None):
        """armature-space matrices for every bone. rots: source world 3x3 per source bone (or a dict of
        ready target rotations in Ostride), hips: target pelvis position before P."""
        P3 = P.to_3x3()
        M = {}
        for b in self.order:
            n = b.name
            Mp = M[b.parent.name] if b.parent else Matrix.Identity(4)
            if n in self.cmap:
                if Ostride is not None and n in Ostride: O = Ostride[n]
                else:
                    sb = self.cmap[n]
                    Dl = rots[sb] @ self.S0[sb].transposed()
                    O = P3 @ Dl @ self.C.get(n, Matrix.Identity(3)) @ self.REST[n].to_3x3()
                pos = (P @ hips.to_4d()).to_3d() if n == 'pelvis' else (Mp @ self.L[n]).translation
                M[n] = Matrix.Translation(pos) @ O.to_4x4()
            else:
                M[n] = Mp @ self.L[n] @ self.static[n]
        return M

    def basis(self, M):
        out = {}
        for b in self.bones:
            n = b.name
            if n not in self.cmap: continue
            Mp = M[b.parent.name] if b.parent else Matrix.Identity(4)
            out[n] = self.L[n].inverted() @ Mp.inverted() @ M[n]
        return out

    def rebuild(self, M):
        """after rotations were changed (IK), recompute every joint position from its parent"""
        for b in self.order:
            n = b.name
            if not b.parent or n == 'pelvis': continue      # pelvis carries the body's own position
            Mp = M[b.parent.name]
            if n in self.cmap:
                M[n] = Matrix.Translation((Mp @ self.L[n]).translation) @ M[n].to_3x3().normalized().to_4x4()
            else:
                M[n] = Mp @ self.L[n] @ self.static[n]
        return M

    def ik(self, M, a, b, c, target, w=1.0, end_rot=None, pole_dir=None, pole_w=1.0):
        """two-bone IK in armature space: bend a/b so c's head reaches target (keeps the current bend plane).
        c keeps its world rotation unless end_rot is given. w blends from the current pose."""
        if w <= 0: return
        h, k, e = M[a].translation.copy(), M[b].translation.copy(), M[c].translation.copy()
        t = e.lerp(target, min(1.0, w))
        L1, L2 = (k - h).length, (e - k).length
        dv = t - h; d = max(abs(L1 - L2) + 1e-4, min(dv.length, L1 + L2 - 1e-4)); n = dv.normalized()
        pole = (k - h) - n * (k - h).dot(n)
        if pole_dir is not None:        # push the knee / elbow towards a chosen side (e.g. knees out around a horse)
            pd = pole_dir - n * pole_dir.dot(n)
            if pole.length > 1e-5: pole = pole.normalized().lerp(pd.normalized(), pole_w)
            else: pole = pd
        if pole.length < 1e-5: pole = Vector((0, -1, 0)) - n * n.y
        pole.normalize()
        ad = (L1 * L1 - L2 * L2 + d * d) / (2 * d); r = math.sqrt(max(L1 * L1 - ad * ad, 0))
        K = h + n * ad + pole * r; T = h + n * d
        R1 = (k - h).rotation_difference(K - h).to_matrix()
        R2 = (R1 @ (e - k)).rotation_difference(T - K).to_matrix()
        Rc = M[c].to_3x3().normalized() if end_rot is None else end_rot
        M[a] = Matrix.Translation(h) @ (R1 @ M[a].to_3x3().normalized()).to_4x4()
        M[b] = Matrix.Translation(K) @ (R2 @ R1 @ M[b].to_3x3().normalized()).to_4x4()
        M[c] = Matrix.Translation(T) @ Rc.to_4x4()

    # ---------- anatomical leg: hip = ball joint, knee = one-way hinge, ankle = limited
    def _frame(self, d, p):
        d = d.normalized(); p = p - d * p.dot(d)
        if p.length < 1e-6: p = Vector((0, 0, 1)) - d * d.z
        p.normalize(); return Matrix((d, p, d.cross(p))).transposed()

    HIP_ROLL = 35
    def legfix(self, M, sd, hx, flex_lim=(-0.80, 0.55), twist_lim=0.26, side_lim=0.35):
        """Rebuild thigh/calf/foot so the knee bends only about its own hinge (no sideways bend, no shin twist),
        the knee points the same way as the toes (never backwards), and the ankle stays inside human limits.
        Keeps hip, knee and ankle positions (unless the knee pointed backwards, then it is mirrored)."""
        th, ca, fo, ba = (f'{b}_{sd}' for b in ('thigh', 'calf', 'foot', 'ball'))
        R = self.REST
        h = M[th].translation.copy(); K = M[ca].translation.copy(); A = M[fo].translation.copy()
        Rf = M[fo].to_3x3().normalized()
        # hip is a ball joint with limited inward/outward roll: the knee must face roughly where the pelvis faces
        Lt = (R[ca].translation - R[th].translation).length; Lc = (R[fo].translation - R[ca].translation).length
        ha = A - h; d = min(ha.length, (Lt + Lc) * 0.999); ha_n = ha.normalized()
        lat = (M['pelvis'].to_3x3().normalized() @ (R['pelvis'].to_3x3().inverted() @ (R[th].to_3x3() @ hx))).normalized()
        ref = lat - ha_n * lat.dot(ha_n)
        if ref.length < 0.05:                                  # leg pointing along the hip axis: keep last frame's
            ref = getattr(self, "_last_ref", {}).get(sd, ref)
        ref.normalize(); self._last_ref = getattr(self, '_last_ref', {}); self._last_ref[sd] = ref.copy()
        aa = (Lt * Lt - Lc * Lc + d * d) / (2 * d); rr = math.sqrt(max(0.0, Lt * Lt - aa * aa)); P = h + ha_n * aa
        d0 = ha_n.cross(ref)
        if ((P + d0 * rr - h).cross(A - (P + d0 * rr))).dot(lat) < 0: d0 = -d0     # knee in front = flexion
        kf = K - P; kf = kf - ha_n * kf.dot(ha_n)
        phi = 0.0
        if kf.length > 1e-4:
            phi = math.atan2(ha_n.dot(d0.cross(kf)), d0.dot(kf))
            if abs(phi) > math.radians(100): phi = 0.0                               # backwards knee: no
        lim = math.radians(self.HIP_ROLL); phi = max(-lim, min(lim, phi))
        sw = max(0.0, min(1.0, (rr / Lt - 0.10) / 0.25)); phi *= sw * sw * (3 - 2 * sw)      # straight leg: roll is undefined, stay neutral
        K = P + (Matrix.Rotation(phi, 3, ha_n) @ d0) * rr
        A = h + ha_n * d
        t = (K - h).normalized(); c = (A - K).normalized()
        n = (Matrix.Rotation(phi, 3, ha_n) @ ref).normalized()                          # knee hinge axis, never flips
        lt = (R[th].inverted() @ R[ca].translation.to_4d()).to_3d().normalized()
        lc = (R[ca].inverted() @ R[fo].translation.to_4d()).to_3d().normalized()
        hx_c = (R[ca].to_3x3().inverted() @ R[th].to_3x3() @ hx).normalized()
        Rt = self._frame(t, n) @ self._frame(lt, hx).transposed()
        Rc = self._frame(c, n) @ self._frame(lc, hx_c).transposed()
        neutral = Rc @ (R[ca].to_3x3().inverted() @ R[fo].to_3x3())
        q = (Rf @ neutral.transposed()).to_quaternion()
        if q.w < 0: q.negate()
        ax, ang = q.to_axis_angle(); v = ax * ang
        side_ax = n.cross(c).normalized()
        fl = max(flex_lim[0], min(flex_lim[1], v.dot(n))); tw = max(-twist_lim, min(twist_lim, v.dot(c)))
        si = max(-side_lim, min(side_lim, v.dot(side_ax)))
        v2 = n * fl + c * tw + side_ax * si
        Rf2 = (Matrix.Rotation(v2.length, 3, v2.normalized()) if v2.length > 1e-6 else Matrix.Identity(3)) @ neutral
        M[th] = Matrix.Translation(h) @ Rt.to_4x4()
        M[ca] = Matrix.Translation(K) @ Rc.to_4x4()
        M[fo] = Matrix.Translation(A) @ Rf2.to_4x4()
