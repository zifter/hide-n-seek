"""Small indexed Blender mesh and GLB helpers. Run in Blender's bundled Python."""
import bpy
import ctypes as C
import ctypes.util
import json
import math
import os
import struct
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
MEDIA = Path.home() / 'nooks-media' / 'blender'
SIZE = 1024


def webp(pixels, quality):
    lib = C.CDLL(C.util.find_library("webp") or "/opt/homebrew/lib/libwebp.dylib")
    pixels = np.ascontiguousarray(np.clip(pixels,0,255), dtype=np.uint8)
    ptr = C.c_void_p()
    h,w,_ = pixels.shape
    n = lib.WebPEncodeRGB(C.c_void_p(pixels.ctypes.data), w,h,3*w,C.c_float(quality),C.byref(ptr))
    assert n
    data = C.string_at(ptr,n)
    lib.WebPFree(ptr)
    return data


class Mesh:
    def __init__(self, low):
        self.low = low
        self.faces, self.points, self.patches = [], [], []
        self.lookup = {}

    def grid(self, color, size, nx, ny, fn, flip=False):
        rows = []
        for j in range(ny+1):
            row=[]
            for i in range(nx+1):
                p=tuple(round(q,7) for q in fn(i/nx,j/ny))
                if p not in self.lookup:
                    self.lookup[p]=len(self.points)
                    self.points.append(p)
                row.append(self.lookup[p])
            rows.append(row)
        start=len(self.faces)
        for j in range(ny):
            for i in range(nx):
                quad=(rows[j][i],rows[j][i+1],rows[j+1][i+1],rows[j+1][i])
                if flip: quad=quad[::-1]
                for a,b,c in [(0,1,2),(2,3,0)]:
                    tri=quad[a],quad[b],quad[c]
                    if len(set(tri))==3: self.faces.append(tri)
        self.patches.append((color,size,rows,start,len(self.faces)))

    def finish(self,name,rects):
        data=bpy.data.meshes.new(name)
        data.from_pydata(self.points,[],self.faces)
        data.update()
        uv=data.uv_layers.new()
        weave=data.uv_layers.new(name="Linen")
        obj=bpy.data.objects.new(name,data)
        bpy.context.collection.objects.link(obj)
        for (color,size,rows,start,end),(x,y,w,h) in zip(self.patches,rects,strict=True):
            for f in data.polygons[start:end]:
                f.use_smooth=True
            # Explicit UV splits on each panel, including the wrap of turned parts.
            fi=start
            for j in range(len(rows)-1):
                for i in range(len(rows[0])-1):
                    corners=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
                    ids=[rows[b][a] for a,b in corners]
                    for _ in range(len(set(ids))-2):
                        f=data.polygons[fi];fi+=1
                        for idx in f.loop_indices:
                            a,b=corners[ids.index(data.loops[idx].vertex_index)]
                            fabric=not color.startswith(('wood','gold'))
                            scale=3.8 if fabric else .005
                            weave.data[idx].uv=(scale*size[0]*a/(len(rows[0])-1),scale*size[1]*b/(len(rows)-1))
                            uv.data[idx].uv=((x+w*a/(len(rows[0])-1))/SIZE,1-(y+h*b/(len(rows)-1))/SIZE)
            assert fi==end
        data.update()
        self.mesh=data
        return obj

    def occlusion(self):
        tree=BVHTree.FromPolygons(self.points,self.faces,all_triangles=True)
        values=[]
        samples=96
        dirs=[]
        for k in range(samples):
            t=k*2.39996323
            r=math.sqrt((k+.5)/samples)
            dirs.append(Vector((r*math.cos(t),r*math.sin(t),math.sqrt(1-r*r))))
        for v in self.mesh.vertices:
            normal=v.normal
            rotation=normal.to_track_quat('Z','Y')
            start=v.co+normal*.00045
            shade=0
            for d in dirs:
                dist=tree.ray_cast(start,rotation@d,.23)[3]
                if dist is not None: shade+=(1-dist/.23)**1.25
            values.append(1-.88*shade/samples)
        return np.array(values)


def pack(mesh):
    # Sort by height and use shelf packing. Keep a gutter for trilinear filtering.
    for scale in range(500,40,-5):
        rects=[None]*len(mesh.patches)
        x=y=row=0
        for i in sorted(range(len(rects)),key=lambda i:-mesh.patches[i][1][1]):
            w,h=[max(6,round(a*scale)) for a in mesh.patches[i][1]]
            if x+w+8>SIZE:
                y+=row
                x=row=0
            if y+h+8>SIZE or w+8>SIZE: break
            rects[i]=x+4,y+4,w,h
            x+=w+8
            row=max(row,h+8)
        else:
            print("Texels/m",scale)
            return rects
    raise ValueError("Atlas overflow")


def interpolate(values,u,v):
    x=u*(values.shape[1]-1)
    y=v*(values.shape[0]-1)
    i=np.minimum(x.astype(int),values.shape[1]-2)
    j=np.minimum(y.astype(int),values.shape[0]-2)
    a=x-i
    b=y-j
    return ((1-a)*values[j,i]+a*values[j,i+1])*(1-b)+((1-a)*values[j+1,i]+a*values[j+1,i+1])*b


def bake(mesh,rects,shader):
    ao=mesh.occlusion()
    maps=[np.zeros((SIZE,SIZE,3),float) for _ in range(3)]
    maps[1][:]=(128,128,255)
    maps[2][:]=(255,200,0)
    rng=np.random.default_rng(413)
    for (color,size,rows,_,_),(x,y,w,h) in zip(mesh.patches,rects):
        v,u=np.mgrid[:h,:w]
        u=(u+.5)/w;v=(v+.5)/h
        shade=interpolate(ao[rows],u,v)
        rgb,height,rough,metal=shader(color,size,u,v,shade,rng)
        dy,dx=np.gradient(height)
        n=np.stack((-dx,dy,np.ones_like(dx)),axis=-1)
        n/=np.linalg.norm(n,axis=-1,keepdims=True)
        orm=np.stack((shade*255,rough+0*u,metal+0*u),axis=-1)
        for dest,part in zip(maps,[rgb,127.5+127.5*n,orm]):
            dest[y-4:y+h+4,x-4:x+w+4]=np.pad(part,((4,4),(4,4),(0,0)),mode='edge')
    return maps


def export(path,models,maps,qualities=(78,64,78)):
    binary=bytearray()
    doc=dict(asset=dict(version="2.0",generator="Nooks / Blender "+bpy.app.version_string),
             scenes=[dict(nodes=list(range(len(models))))],scene=0,nodes=[],meshes=[],accessors=[],bufferViews=[],
             extensionsRequired=['EXT_texture_webp'],extensionsUsed=['EXT_texture_webp'],images=[],textures=[])
    def view(data):
        start=len(binary)
        binary.extend(data)
        binary.extend(bytes(-len(data)%4))
        doc['bufferViews'].append(dict(buffer=0,byteOffset=start,byteLength=len(data)))
        return len(doc['bufferViews'])-1
    def acc(data,kind,**bounds):
        t=kind=='SCALAR'
        a=np.array(data,dtype='<u2' if t else '<f4')
        doc['accessors'].append(dict(bufferView=view(a.tobytes()),componentType=5123 if t else 5126,type=kind,count=len(a),**bounds))
        return len(doc['accessors'])-1
    for model in models:
        mesh=model.mesh
        mesh.calc_tangents(uvmap=mesh.uv_layers[0].name)
        def xyz(p):return (p.x,p.z,-p.y)
        verts={}
        indices=[]
        for loop in mesh.loops:
            key=(xyz(mesh.vertices[loop.vertex_index].co),xyz(loop.normal),tuple(mesh.uv_layers[0].data[loop.index].uv),tuple(mesh.uv_layers[1].data[loop.index].uv),
                 (*xyz(loop.tangent),-loop.bitangent_sign))
            indices.append(verts.setdefault(key,len(verts)))
        p,n,uv,weave,t=zip(*verts)
        attrs=dict(POSITION=acc(p,'VEC3',min=np.min(p,0).tolist(),max=np.max(p,0).tolist()),
                   NORMAL=acc(n,'VEC3'),TEXCOORD_0=acc([(u,1-v) for u,v in uv],'VEC2'),TEXCOORD_1=acc([(u,1-v) for u,v in weave],'VEC2'),TANGENT=acc(t,'VEC4'))
        print(mesh.name,len(indices)//3,'triangles',len(p),'vertices')
        doc['nodes'].append(dict(mesh=len(doc['meshes']),name=mesh.name))
        doc['meshes'].append(dict(name=mesh.name,primitives=[dict(attributes=attrs,indices=acc(indices,'SCALAR'),material=0)]))
    for i,(pixels,quality) in enumerate(zip(maps,qualities)):
        encoded=webp(pixels,quality)
        print('webp',i,len(encoded))
        doc['images'].append(dict(mimeType='image/webp',bufferView=view(encoded)))
        doc['textures'].append(dict(extensions=dict(EXT_texture_webp=dict(source=i))))
    doc['materials']=[dict(name=path.stem,normalTexture=dict(index=1,texCoord=1),occlusionTexture=dict(index=2),
                           pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicRoughnessTexture=dict(index=2)))]
    doc['buffers']=[dict(byteLength=len(binary))]
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(binary),len(header),b'JSON')+header+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
    print(path,path.stat().st_size)


def studio(path,views,preview=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    scene=bpy.context.scene
    for o in scene.objects:o.hide_render=o.name.endswith('_LOD1')
    scene.render.engine='CYCLES'
    prefs=bpy.context.preferences.addons['cycles'].preferences
    if os.getenv('NOOKS_METAL') and 'METAL' in {a[0] for a in prefs.get_device_types(bpy.context)}:
        prefs.compute_device_type='METAL'
        prefs.refresh_devices()
        for d in prefs.devices:d.use=(d.type=='METAL')
        scene.cycles.device='GPU'
    scene.cycles.samples=6 if preview else 24
    scene.cycles.use_denoising=True
    scene.render.resolution_x=1600
    scene.render.resolution_y=1200
    scene.render.resolution_percentage=42 if preview else 100
    scene.render.image_settings.file_format='PNG'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.world=bpy.data.worlds.new("Studio")
    scene.world.color=(.28,.28,.28)
    bpy.ops.mesh.primitive_plane_add(size=200)
    floor=bpy.context.object
    mat=bpy.data.materials.new('Grey')
    mat.diffuse_color=(.185,.185,.185,1)
    floor.data.materials.append(mat)
    bpy.ops.object.camera_add()
    cam=scene.camera=bpy.context.object
    cam.data.lens=50
    cam.data.clip_start=.01
    def point(obj,pos,target):
        obj.location=pos
        obj.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    for pos,power,size in [((2,1.8,3.3),206,2.65),((-2,-1.2,2.4),107,2.5)]:
        bpy.ops.object.light_add(type='AREA')
        obj=bpy.context.object
        obj.data.energy=power
        obj.data.shape='DISK'
        obj.data.size=size
        point(obj,pos,(0,0,.4))
    MEDIA.mkdir(parents=True,exist_ok=True)
    for name,(pos,target) in views.items():
        point(cam,pos,target)
        scene.render.filepath=str((Path('/tmp') if preview else MEDIA)/f'{path.stem}-astra-{name}.png')
        bpy.ops.render.render(write_still=True)
