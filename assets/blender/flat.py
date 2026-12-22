"""blender -b --factory-startup --python-exit-code 1 -P assets/blender/flat.py -- floor walls"""
import sys
import subprocess
import json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from static_mesh import HERE,OUT,export,maps,bpy
from room_light import bake,coords
from furnish import build


if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    names=sys.argv[sys.argv.index('--')+1:]
    if 'armchair' in names:raise ValueError("Use armchair.py")
    recipes=json.loads(subprocess.check_output(['node',str(HERE/'profiles.mjs'),*names]))
    rooms=[]
    for name,recipe in recipes.items():
        models=[build(name,bool(i),commands) for i,commands in enumerate(recipe['lods'])]
        if len(models)==1:
            rooms.append(models[0])
            export(OUT/'room'/f'{name}.glb',models,maps(1024,floor=True) if name=="floor" else maps(512),coords(models[0]))
        else:
            small=recipe['small']
            directory='prop' if small else 'furniture'
            export(OUT/directory/f'{name}.glb',models,maps(128 if small else 256))
    if rooms:
        assert len(rooms)==2
        bake(rooms)
