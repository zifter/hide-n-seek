from mathutils import Euler


def standing(name, bones):
    cat = name == "cat"
    pose = {}
    def turn(b, x=0, y=0, z=0):
        q = Euler((x, y, z), "ZXY").to_quaternion()
        pose[b] = ((q.x, q.y, q.z, q.w), (0, 0, 0))
    for s, n in ((1, "1"), (-1, "-1")):
        turn("arm" + n, 0.1, 0, -s * 0.42)
        turn("forearm" + n, 0.35, 0, -s * 0.12)
        turn("lid" + n, 0.45 if cat else 1.05)
        turn("low" + n, -0.25 if cat else -0.35)
        turn("fingers" + n, 0, 0, s * (0.0 if cat and s == 1 else 0.9))
    turn("jaw", 0.06 if cat else 0.02)
    turn("head", 0.02 if cat else -0.05, 0, 0.03 if cat else -0.05)
    turn("brow1", 0, 0, 0.0 if cat else -0.1)
    turn("brow-1", 0, 0, 0.0 if cat else 0.25)
    turn("tail", 0, 0.75)
    turn("tail2", 0.1, 0.5)
    turn("tail3", 0, 0, 0.5)
    if cat:
        turn("arm1", 0.35, -0.12, -0.36)
        turn("forearm1", 1.15, 0, -0.05)
    return pose


def clips(name, bones):
    p = standing(name, bones)
    return [{"name": n, "times": [0, 1], "tracks": {b + ":rotation": [*q, *q] for b, (q, _) in p.items()}} for n in ("idle", "walk", "run", "jump", "caught", "catch")]
