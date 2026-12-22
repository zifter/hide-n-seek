"""Sample Blender actions on the game's named local joint axes (Y up, -Z forward)."""
import json
from math import cos, sin, tau, pi, hypot, atan2, acos
import bpy
from mathutils import Euler


def running_legs(phase, duration, unit, turn, move):
    # Both avatars play the clip at actual speed / 3. The supporting ankle
    # therefore travels backward 3 metres per authored second on either rig.
    travel = 3 * duration / (30 * unit)
    contact = 150 / travel
    nearest = abs(phase % .5 - .25)
    air = max(0, (nearest - contact) / (.25 - contact))
    hip = 193 + 16 * min(1, nearest/contact)**2 + 72 * sin(pi*air/2)
    move("pose", 0, hip-262)

    # Pole is in front (-Z). The bind-pose knee is already 20 units forward.
    thigh, calf = hypot(138,20), hypot(124,20)
    for s in (-1,1):
        dt = (phase - s*.25 + .5) % 1 - .5
        if abs(dt) <= contact:
            z, height, pitch = travel*dt, hip, 0
        else:
            # Release, heel lift, passing pose, lead knee, then reach.
            f = (dt-contact) % 1 / (1-2*contact)
            points = [(0,150,209,0),(.09,194,139,-.29),(.26,146,91,-.79),
                      (.46,24,112,-.56),(.65,-135,121,-.15),
                      (.84,-192,140,.19),(.94,-185,169,.11),(1,-150,209,0)]
            for a,b in zip(points,points[1:]):
                if f <= b[0]:
                    u = (f-a[0])/(b[0]-a[0])
                    z,height,pitch = [p+(q-p)*u for p,q in zip(a[1:],b[1:])]
                    break
        length = hypot(z,height)
        axis = atan2(-z,height)
        upper = axis+acos((thigh**2+length**2-calf**2)/(2*thigh*length))-atan2(20,138)
        lower = axis-acos((calf**2+length**2-thigh**2)/(2*calf*length))+atan2(20,124)
        turn(f"leg{s}",upper)
        turn(f"shin{s}",lower-upper)
        turn(f"foot{s}",pitch-lower)


def performance(cat, name, duration):
    # Keep rig axes in glTF space. Sample the channels directly to avoid importing
    # and reskinning meshes or baking an extra root correction into either LOD.
    unit = .001 if cat else .00036
    action = bpy.data.actions.new(("cat" if cat else "mouse") + "." + name)
    slot = action.slots.new('OBJECT', "Rig")
    strip = action.layers.new("Performance").strips.new(type='KEYFRAME')
    curves = strip.channelbag(slot, ensure=True).fcurves
    tracks = {}
    frames = set()

    def key(bone, frame, xyz, path="rotation"):
        frames.add(frame)
        channel = bone + ":" + path
        prop = {"rotation": "rotation_euler", "translation": "location", "scale": "scale"}[path]
        if channel not in tracks:
            tracks[channel] = [curves.new(f'pose.bones["{bone}"].{prop}', index=i) for i in range(3)]
        for curve, value in zip(tracks[channel], xyz):
            point = curve.keyframe_points.insert(frame, value)
            point.handle_left_type = point.handle_right_type = 'AUTO_CLAMPED'

    def turn(bone, x=0, y=0, z=0):
        key(bone, frame, (x, y, z))

    def move(bone, x, y, z=0):
        key(bone, frame, (x*unit, y*unit, z*unit), "translation")

    # Preserve the gameplay timing of windup, contact and recovery.
    changing = name in ("transform", "revert")
    carrying = name in ("carry", "carryIdle")
    if changing:
        poses = [0, 1.5, 3, 5, 7, duration]
    elif name == "run":
        # Include contact edges and mid-stance explicitly on the Blender curves.
        span = 150*unit*30/3
        poses = sorted({i*duration/32 for i in range(33)} |
                       {duration*center + span*k/3 for center in (.25,.75)
                        for k in (-3,-2,-1,1,2,3)})
    elif name == "catch":
        poses = [0, 3, 4.5, 6, 8.25, 10, 12, 14, 17, 19.5, 22, duration]
    elif name == "caught":
        poses = [0, 2, 4, 7, 10, 13, 16, 18, 21, duration]
    else:
        poses = [i*duration/16 for i in range(17)]
    for i, frame in enumerate(poses):
        f = frame/duration
        t = tau*f
        w, c = sin(t), cos(t)
        arc = sin(pi*f)
        if changing:
            # Turn into the puff, or spring out of it and settle on both feet.
            scale = ([1, 1.04, .98, .76, .38, .045] if name == "transform"
                     else [.045, .38, .79, 1.07, .97, 1])[i]
            fold = 1-scale
            spin = (f if name == "transform" else f-1)*pi*1.35
            move("pose", 0, 96*arc)
            key("pose", frame, (scale,scale,scale), "scale")
            turn("pose", 0, spin, .17*arc)
            turn("torso", -.46*arc, .12*arc)
            turn("head", .19*arc, -.29*arc)
            for s in (-1,1):
                turn(f"arm{s}", .62*arc, 0, s*(1.71*arc-.18*fold))
                turn(f"leg{s}", (.42+s*.39)*arc)
                turn(f"shin{s}", -.63*arc)
                turn(f"ear{s}", .13*arc, 0, -s*.72*fold)
        elif carrying:
            # The gameplay mesh floats above the ears. Keep hands visible
            # outside their silhouette and brace the shoulders under the load.
            moving = name == "carry"
            stride = .53*c if moving else 0
            move("pose", 7*w, -262*(1-cos(stride))+(42*c**6 if moving else 0))
            move("torso", 0, 330+6*(1-cos(2*t)))
            turn("torso", -.075, .045*w, .056*w)
            turn("head", .31+.038*sin(2*t), -.1*w, -.065*w)
            for s in (-1,1):
                knee = .74*max(0,-s*w) if moving else 0
                turn(f"leg{s}", s*stride+.39*knee)
                turn(f"shin{s}", -knee)
                turn(f"foot{s}", -s*stride+.61*knee)
                move(f"arm{s}", s*178, 273+4*w, -11)
                turn(f"arm{s}", .08, -.04*s, s*(2.26+.055*sin(2*t)))
                turn(f"forearm{s}", -.18, 0, .71*s)
                turn(f"ear{s}", .11*w, 0, -.19*s)
                turn(f"brow{s}", 0, 0, -.24*s)
        elif name == "idle" or (name == "caught" and frame == duration):
            # Finish the spin with the exact first idle pose, including the
            # asymmetric hands and ear tilt. The game switches without a blend.
            if name == "caught":
                move("pose", 0,0)
                turn("pose", 0,tau)
                for s in (-1,1):
                    turn(f"leg{s}")
                    turn(f"shin{s}")
            breath = (1-c)/2
            glance = (.18 if cat else .28)*w**3
            move("torso", 4*w, 330+10*breath)
            turn("torso", -.03-.05*breath, .055*w, .018*w)
            turn("head", .06*breath+.032*sin(2*t), glance, -.07*sin(t-.4))
            turn("arm-1", .21+.12*sin(t-.4), 0, -.13-.056*breath)
            turn("forearm-1", .26+.15*breath)
            turn("arm1", -.038*w, .02*w, .054*breath)
            for s in (-1, 1):
                twitch = max(0, cos(2*t-s*.6-1.6))**9
                turn(f"ear{s}", .12*twitch, .09*s*w, s*(.08*breath+.23*twitch))
                turn(f"brow{s}", 0, 0, s*.12*w+.065*twitch)
        elif name in ("walk", "run"):
            run = name == "run"
            reach = .82 if run else .45
            if run:
                running_legs(f,duration,unit,turn,move)
            else:
                move("pose", 11*w, -262*(1-cos(reach*c)))
            turn("torso", (-.29 if run else -.08)+.032*sin(2*t), .18*c, .065*w)
            turn("head", (.22 if run else .06)-.031*sin(2*t-.38), -.145*c, -.046*w)
            for s in (-1, 1):
                stride = s*c*reach
                if not run:
                    bend = max(0,-s*w)*.53
                    turn(f"leg{s}", stride+.4*bend)
                    turn(f"shin{s}", -bend)
                    turn(f"foot{s}", -stride+.6*bend-.22*bend*max(0,-s*c))
                net = cat and s == 1
                turn(f"arm{s}", -stride*(.23 if net else 1.03), 0, s*(.21 if run else .09))
                turn(f"forearm{s}", 0 if net else (.72 if run else .25)+.19*s*w)
            if cat:
                turn("grip", .055*sin(2*t-.4), .05*c)
        elif name == "jump":
            # The simulation supplies vertical travel. Fold the knees and
            # spread the arms, with the feet opening ahead of the landing.
            fold = arc**2
            move("pose", 0, 14*arc)
            turn("torso", -.26*arc-.18*w, .12*arc, .085*arc)
            turn("head", .26*arc+.32*w, -.1*arc)
            for s in (-1,1):
                net = cat and s == 1
                turn(f"arm{s}", .24*arc+.37*w, 0, s*arc*(.24 if net else 1.43))
                turn(f"forearm{s}", .1*arc if net else .51*fold)
                turn(f"leg{s}", (.69+s*.48)*fold+.14*w)
                turn(f"shin{s}", -(1.15+s*.14)*fold)
                turn(f"foot{s}", -.26*arc+.28*w)
                turn(f"ear{s}", .27*w, 0, -.17*s*arc)
        elif name == "catch":
            sweep = [0,-.55,-.91,-.69,.06,.55,.88,1,.92,.72,.24,0][i]
            pitch = [0,.16,.25,.07,-.69,-1.34,-1.92,-1.97,-1.84,-1.65,-.55,0][i]
            drive = [0,-.08,-.14,-.07,.15,.25,.32,.34,.25,.16,.04,0][i]
            turn("torso", -drive, .67*sweep, -.11*arc)
            turn("head", .65*drive, -.41*sweep,-.065*arc)
            turn("arm1", .37*arc, .7*sweep, .14*arc)
            turn("grip", pitch, -.19*sweep, .14*sweep)
            turn("arm-1", -.61*arc, -.28*sweep, -.88*arc)
            turn("forearm-1", .64*arc)
            for s in (-1,1):
                turn(f"brow{s}", 0,0,-.26*s*arc)
        else:
            lift = [0,38,124,184,158,82,0,26,0][i]
            spin = [0,.02,.1,.38,.72,.96,1,1,1][i]
            slump = [0,-.09,.15,.25,.31,.36,.78,.34,.12][i]
            move("pose", 0,lift)
            turn("pose", 0,tau*spin)
            turn("torso", -slump, 0,.22*arc)
            recoil = min(1,(duration-frame)/7)
            turn("head", .32*arc-.12*f*recoil, -.16*arc,.16*f*recoil)
            turn("forearm-1",.26*(1-recoil))
            for s in (-1,1):
                turn(f"ear{s}", -.14*w,0,-s*(.86*f+.2*arc)*recoil)
                turn(f"arm{s}", .45*arc,0,s*(2.34*arc+.12*f)*recoil)
                turn(f"leg{s}", s*.65*lift/184)
                turn(f"shin{s}", -.52*lift/184)
        # Follow-through lags the body and travels from tail root to tip.
        turn("tail", .13*w, .29*w)
        turn("tip", .24*sin(t-.42), .34*sin(t-.76))
        if cat:
            turn("cap", .055*sin(2*t-.56), .066*w, .078*w)
        else:
            turn("pack", .11*sin(2*t-.5),0,.05*w)
            for s in (-1,1):
                turn(f"scarf{s}", .19*sin(2*t+s*.47), .11*w, .12*w)
    if name == "idle":
        for s in (-1,1):
            for frame, amount in [(0,1),(duration*.68-2,1),(duration*.68,.075),(duration*.68+2,1),(duration,1)]:
                key(f"eye{s}",frame,(1,amount,1),"scale")
    # Keep authored keys and add in-betweens where the fastest arcs need them.
    steps = 12 if changing else 16 if carrying or name in ("idle", "walk") else 32
    samples = sorted(frames.union(i*duration/steps for i in range(steps+1)))
    result = {}
    for channel, axes in tracks.items():
        values = []
        previous = None
        for frame in samples:
            v = [curve.evaluate(frame) for curve in axes]
            if channel.endswith(":rotation"):
                q = Euler(v, 'ZXY').to_quaternion()
                if previous is not None and previous.dot(q)<0:
                    q.negate()
                previous = q
                v = [q.x,q.y,q.z,q.w]
            values.extend(v)
        result[channel] = values
    return dict(name=name, times=[frame/30 for frame in samples], tracks=result)


for cat in (False, True):
    durations = dict(idle=90 if cat else 72, walk=24 if cat else 18,
                     run=14 if cat else 10, jump=20 if cat else 17)
    durations["catch" if cat else "caught"] = 24.9 if cat else 24
    if not cat:
        durations.update(transform=9, revert=9, carry=15, carryIdle=60)
    print("CLIPS " + json.dumps([performance(cat, k, v) for k,v in durations.items()]))
