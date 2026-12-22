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
    if not names:
        names=sorted(p.stem for folder in ('furniture','prop') for p in (OUT/folder).glob('*.glb') if p.stem!='armchair')+['floor','walls']
    if 'armchair' in names:raise ValueError("Use armchair.py")
    recipes=json.loads(subprocess.check_output(['node',str(HERE/'profiles.mjs'),*names]))
    rooms=[]
    for name,lods in recipes.items():
        models=[build(name,bool(i),commands) for i,commands in enumerate(lods)]
        if len(models)==1:
            rooms.append(models[0])
            export(OUT/'room'/f'{name}.glb',models,maps(1024 if name=="floor" else 512),coords(models[0]))
        else:
            small=(OUT/'prop'/f'{name}.glb').exists()
            directory='prop' if small else 'furniture'
            export(OUT/directory/f'{name}.glb',models,maps(128 if small else 256))
    if rooms:
        assert len(rooms)==2
        bake(rooms)
