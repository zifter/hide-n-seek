"""Model the flat in Blender. Dimensions in map metres, Blender Z up."""
import bpy
import ctypes as C
import ctypes.util
import json
import math
from math import sin, cos, pi
from pathlib import Path
import struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE=Path(__file__).parent
ROOT=HERE.parents[1]
OUT=ROOT/'public/assets'
FLAT=json.loads((ROOT/'assets/src/flat.json').read_text())
PALETTE=np.array([[int(code[i:i+2],16) for i in (0,2,4)] for code in (
    'ce9053','844931','ffe7bb','292435','f1b34f','23817f','cc503b','ffb62b',
    '72a64b','375377','fff4e0','c46a42','95d6ef','f1d9ae','a2d4c7','a6363c')],float)


def webp(rgb,quality):
    lib=C.CDLL(C.util.find_library("webp") or '/opt/homebrew/lib/libwebp.dylib')
    pixels=np.ascontiguousarray(np.clip(rgb,0,255),dtype=np.uint8)
    h,w,_=pixels.shape
    ptr=C.c_void_p()
    n=lib.WebPEncodeRGB(C.c_void_p(pixels.ctypes.data),w,h,3*w,C.c_float(quality),C.byref(ptr))
    assert n
    data=C.string_at(ptr,n)
    lib.WebPFree(ptr)
    return data


def tile_maps(out):
    # One square per UV island. Integrate the four quarter circles and grout
    # at 4x4 samples per pixel, including the bevel under the glaze.
    n=256
    axis=np.clip((np.arange(4*n,dtype=np.float32)+.5)/(4*n)-.048,0,.904)/.904
    distance=np.minimum(axis,1-axis)
    x,y=np.meshgrid(distance,distance)
    edge=np.minimum(x,y)
    def coverage(a):
        return a.reshape(n,4,n,4).mean(axis=(1,3))
    grout=coverage(edge<.026)
    inlay=coverage((x*x+y*y<.19**2)&(edge>=.026))
    glaze=1-grout-inlay
    colors=np.array([[247,235,201],[45,116,123],[162,212,199]],float)
    out[0][:n,768:]=np.sqrt(np.stack([grout,inlay,glaze],axis=-1)@(colors**2))
    dy,dx=np.gradient(coverage(.55*np.clip((edge-.022)/.015,0,1)))
    normal=np.stack([-dx,-dy,np.ones_like(dx)],axis=-1)
    out[1][:n,768:]=127.5+127.5*normal/np.linalg.norm(normal,axis=-1,keepdims=True)
    out[2][:n,768:]=np.stack([255-grout*12,82+grout*78,0*grout],axis=-1)


def rug_maps(out):
    """Use the lower three rows for one kilim."""
    # Supersample in strips and average with gamma 2. The 16 px gutters
    # repeat the outside colour so the wood and tile cannot bleed into a rug.
    for start in range(0,768,32):
        u=(np.arange(4096,dtype=np.float32)+.5)/4
        v=(np.arange(128,dtype=np.float32)+.5)/4 + start
        x,y=np.meshgrid(np.clip((u-16)/992,0,1),np.clip((v-16)/736,0,1))
        a,b=abs(x-.5),abs(y-.5)
        edge=.5-np.maximum(a,b)
        diamond=a+b
        # Eight full satellite diamonds sit clear of the inner and outer bands.
        petals=np.minimum(abs(a-.29)+abs(b-.23),abs(a-.23)+abs(b-.29))
        rgb=np.empty((*x.shape,3),np.float32)
        rgb[:]=[166,53,60]
        rgb[petals<.05]=[242,160,79]
        rgb[petals<.022]=[255,221,157]
        rgb[diamond<.32]=[246,197,122]
        rgb[diamond<.286]=[153,51,50]
        rgb[diamond<.25]=[255,221,157]
        rgb[diamond<.238]=[40,90,99]
        rgb[diamond<.16]=[222,102,57]
        rgb[diamond<.08]=[242,193,113]
        rgb[edge<.119]=[255,212,143]
        rgb[edge<.102]=[32,68,83]
        # Complete border lozenges instead of clipped fragments at the corners.
        along=np.where(a>b,y,x)
        repeat=np.where(a>b,12,16)
        motif=abs(((along-.068)/.864*repeat+.5)%1-.5)/.37+abs(edge-.068)/.026
        rgb[(edge<.102)&(motif<1)]=[251,197,98]
        rgb[edge<.033]=[255,212,143]
        rgb[abs(edge-.018)<.003]=[149,52,48]
        band=slice(256+start,288+start)
        out[0][band]=np.sqrt((rgb*rgb).reshape(32,4,1024,4,3).mean(axis=(1,3)))
        # A regular twill relief compresses without baking noise into the colour.
        v,u=np.mgrid[start:start+32,:1024]
        weave=np.sin((u+v)*pi/2)
        out[1][band]=np.stack([127+8*weave,127+8*weave,254+0*weave],axis=-1)
        out[2][band]=[255,204,0]


def tiled_floor(source,light_uv):
    # Subdivide only the flat upper quads, after the room bake. UV0 repeats
    # per tile while UV1 stays continuous across the original 1.5 m panel.
    m=Model('floor',False)
    for attr in ('p','uv','tiles','normals'):
        setattr(m,attr,getattr(source,attr).copy())
    baked=light_uv.copy()
    for i in range(0,len(source.faces),2):
        a,b,c=source.faces[i]
        if source.tiles[a]!=14 or source.normals[a][2]<.99:
            m.faces.extend(source.faces[i:i+2])
            continue
        d=source.faces[i+1][1]
        assert source.faces[i+1]==(b,d,c)
        def patch(values,x,y):
            start=Vector(values[a])
            return tuple(start+x*(Vector(values[b])-start)+y*(Vector(values[c])-start))
        for row in range(4):
            for col in range(4):
                first=len(m.p)
                for k,corner in enumerate((a,b,c,d)):
                    x,y=(col+k%2)/4,(row+k//2)/4
                    if row==col==0:
                        # Reuse the four original vertices for the first tile.
                        m.p[corner]=patch(source.p,x,y)
                        baked[corner]=patch(light_uv,x,y)
                    else:
                        m.vertex(14,patch(source.p,x,y),(0,0,1),k%2,k//2)
                        baked.append(patch(light_uv,x,y))
                m.quad(d if row==col==0 else first+3,2)
    m.finish()
    return m,baked


def surface_uv(m):
    if m.name!='floor':return m.uv
    result=[]
    for tile,(u,v) in zip(m.tiles,m.uv):
        if tile==15:
            x,y=[(4*t-3-.048)/.904 for t in (u,v)]
            result.append(((16+992*x)/1024,(272+736*y)/1024))
        elif tile==14:
            result.append((u+.25,v-.75))
        else:
            assert tile in (0,1,2)
            result.append((u,v))
    return result


def maps(size, floor=False):
    """Sixteen hand-authored surfaces. Derive relief from the same material height as the colour."""
    n=size//4
    y,x=np.mgrid[:n,:n]
    u,v=[np.clip(((a+.5)/n-.048)/.904,0,1) for a in (x,y)]
    rng=np.random.default_rng(42)
    edge=np.minimum.reduce([u,v,1-u,1-v])
    out=[np.zeros((size,size,3)) for _ in range(3)]
    for i,base in enumerate(PALETTE):
        noise=rng.standard_normal(x.shape)
        rgb=np.broadcast_to(base,(*u.shape,3)).copy()
        height=.019*noise
        tone=.98+.012*noise
        rough=143
        if i<2:
            grain=2*pi*(v*11+.36*np.sin(9*v+4*u)+.14*np.cos(17*u+36*v))
            rays=np.sin(grain)+.6*np.cos(2.16*grain)+.36*np.sin(4*grain+u*5)
            tone+=.034*rays+.033*np.sin(5*u+20*v)
            height+=rays*.031
        if i in (5,6,9,15):
            thread=np.sin(x*2.09)*np.cos(y*2.09)
            tone+=.04*thread
            height+=.18*thread
            rough=204
        if i in (3,4,10,12,14):rough=82
        if i==12:
            tone+=.078*(v-.5)
        if i==13:
            chain=np.cos(28*pi*u)*np.cos(28*pi*v)
            tone=1-.017*(chain>.53)-.008*(abs(chain-.48)<.1)+.004*noise
            height*=.14
        if i==14:
            s=np.minimum(abs(np.sin(u*pi*4)),abs(np.sin(v*pi*4)))
            rgb[s<.083]=[247,235,201]
            rgb[(abs(np.cos(u*pi*4))+abs(np.cos(v*pi*4))>1.82)&(s>.083)]=[45,116,123]
            height-=.25*(s<.083)
        if i==15:
            # Kilim with a stepped medallion, diamond flowers and double border.
            a,b=abs(u-.5),abs(v-.5)
            pattern=abs((u*8)%1-.5)+abs((v*5)%1-.5)
            diamond=np.round(a*28)/28+np.round(b*18)/18
            rgb[pattern<.22]=[242,160,79]
            rgb[(diamond<.32)&(diamond>.25)]=[246,197,122]
            rgb[diamond<.24]=[40,90,99]
            rgb[diamond<.16]=[222,102,57]
            rgb[diamond<.08]=[242,193,113]
            rgb[edge<.112]=[32,68,83]
            rgb[(edge<.088)&(edge>.05)&(pattern<.36)]=[251,197,98]
            rgb[(edge<.033)|(abs(edge-.11)<.009)]=[255,212,143]
        dy,dx=np.gradient(height)
        normal=np.stack([-dx,-dy,np.ones_like(u)],-1)
        normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
        orm=np.stack([244+11*np.minimum(1,edge*26),rough+u*0,(158 if i==4 else 0)+u*0],-1)
        for dest,part in zip(out,(rgb*tone[...,None],127.5+127.5*normal,orm)):
            dest[(i//4)*n:(i//4+1)*n,(i%4)*n:(i%4+1)*n]=part
    if floor:
        tile_maps(out)
        rug_maps(out)
    return [webp(m,q) for m,q in zip(out,(87,67,80))]


class Model:
    def __init__(self,name,low):
        self.name=name
        self.low=low
        self.p=[]
        self.uv=[]
        self.faces=[]
        self.normals=[]
        self.tiles=[]
        self.window_vertices=set()
        self.by_window=False

    def windowLight(self,on):
        self.by_window=on

    def vertex(self,t,p,normal,u,v):
        if self.by_window:self.window_vertices.add(len(self.p))
        self.p.append(tuple(p))
        self.normals.append(tuple(normal))
        self.uv.append(((t%4+.048+.904*u)/4,(t//4+.048+.904*v)/4))
        self.tiles.append(t)

    def quad(self,k,stride):
        self.faces.extend([(k-stride-1,k-stride,k-1),(k-stride,k,k-1)])

    def box(self,t,x,y,z,w,h,d,r=0,angle=0):
        half=Vector((w/2,d/2,h/2))
        r=min(r,min(half)*.86) if not self.low else 0
        def rot(v):
            return Vector((v.x*cos(angle)-v.z*sin(angle),v.y,v.x*sin(angle)+v.z*cos(angle)))
        def cuts(a):
            return [-a,-a+r,a-r,a] if r else [-a,a]
        for k in range(3):
            i=(k+1)%3
            j=(k+2)%3
            for sign in (-1,1):
                row=cuts(half[i])
                for b,bv in enumerate(cuts(half[j])):
                    for a,av in enumerate(row):
                        p=Vector()
                        p[i],p[j],p[k]=av,bv*sign,half[k]*sign
                        if r:
                            core=Vector([math.copysign(min(abs(v),l-r),v) for v,l in zip(p,half)])
                            normal=(p-core).normalized()
                            p=core+normal*r
                        else:
                            normal=Vector()
                            normal[k]=sign
                        # Align wood fibre with the longest edge.
                        u=.5+av/(2*half[i])
                        v=.5+bv/(2*half[j])
                        if t<2 and half[j]>half[i]:u,v=v,1-u
                        self.vertex(t,rot(p)+Vector((x,z,y)),rot(normal),u,v)
                        if a and b:self.quad(len(self.p)-1,len(row))

    def lathe(self,t,x,y,z,rows,n=20,axis=(0,1,0)):
        up=Vector((axis[0],axis[2],axis[1])).normalized()
        a=up.orthogonal().normalized()
        b=up.cross(a)
        count=max(5,round(n*.47)) if self.low else n
        for j,(height,r) in enumerate(rows):
            prev=rows[max(j-1,0)]
            after=rows[min(j+1,len(rows)-1)]
            for i in range(count+1):
                angle=2*pi*i/count
                radial=a*cos(angle)+b*sin(angle)
                p=Vector((x,z,y))+height*up+r*radial
                norm=(radial*(after[0]-prev[0])-up*(after[1]-prev[1])).normalized()
                self.vertex(t,p,norm,i/count,j/(len(rows)-1))
                q=len(self.p)-1
                if i and j:
                    if prev[1]:self.faces.append((q-count-2,q-count-1,q-1))
                    if r:self.faces.append((q-count-1,q,q-1))

    def cylinder(self,t,x,y,z,r,h,n=16,axis=(0,1,0),top=None):
        top=top or r
        a=h/2
        e=min(a*.25,r*.1,top*.1)
        rows=[(-a,0),(-a,r-e),(-a+e,r),(a-e,top),(a,top-e),(a,0)]
        if self.low:rows=[(-a,0),(-a,r),(a,top),(a,0)]
        self.lathe(t,x,y,z,rows,n,axis)

    def ball(self,t,x,y,z,r,h=None,n=12,axis=(0,1,0)):
        count=(4 if self.name=="teapot" else 3) if self.low else max(4,round(n/2))
        self.lathe(t,x,y,z, [(-(h or r)*cos(i*pi/count),0 if i in (0,count) else r*sin(i*pi/count))
                             for i in range(count+1)],n,axis)

    def rod(self,t,a,b,r,n=10,top=None):
        v=Vector(b)-Vector(a)
        self.cylinder(t,*((Vector(a)+Vector(b))*.5),r,v.length,n,v,top)

    def arc(self,t,x,y,z,r,tube,angle=pi,n=20):
        rings=n if not self.low else math.ceil(n/2)
        count=8 if not self.low else 4
        for i in range(rings+1):
            a=angle*(i/rings-.5)
            radial=Vector((cos(a),0,sin(a)))
            for j in range(count+1):
                b=j*2*pi/count
                normal=radial*cos(b)+Vector((0,sin(b),0))
                self.vertex(t,Vector((x,z,y))+r*radial+tube*normal,normal,i/rings,j/count)
                if i and j:self.quad(len(self.p)-1,count+1)

    def finish(self):
        # Discard unused duplicate vertices at the ends of closed lathe profiles.
        used=sorted({i for face in self.faces for i in face})
        index={v:i for i,v in enumerate(used)}
        self.window_vertices={index[i] for i in self.window_vertices if i in index}
        self.faces=[tuple(index[i] for i in f) for f in self.faces]
        self.p,self.uv,self.tiles,self.normals=([data[i] for i in used] for data in (self.p,self.uv,self.tiles,self.normals))
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.p,[],self.faces)
        mesh.update()
        for f in mesh.polygons:f.use_smooth=True
        mesh.normals_split_custom_set_from_vertices(self.normals)
        uv=mesh.uv_layers.new()
        for l in mesh.loops:
            u,v=self.uv[l.vertex_index]
            uv.data[l.index].uv=(u,1-v)
        mesh.calc_tangents()
        self.tangent=[None]*len(self.p)
        for l in mesh.loops:
            self.tangent[l.vertex_index]=(*l.tangent,-l.bitangent_sign)
        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        self.mesh=mesh

    def bake(self):
        tree=BVHTree.FromPolygons(self.p,self.faces,all_triangles=True)
        colors=[]
        for v,n in zip(self.mesh.vertices,self.normals):
            normal=Vector(n)
            start=v.co+normal*.001
            rot=normal.to_track_quat('Z','Y')
            shade=0
            for ray in rays(40):
                dist=tree.ray_cast(start,rot@ray,.28)[3]
                if dist is not None:shade+=(1-dist/.28)**2
            colors.append([max(100,255-round(145*shade/40))]*3+[255])
        return colors


from functools import lru_cache

@lru_cache(None)
def rays(n):
    dirs=[]
    for i in range(n):
        a=i*2.39996323
        r=math.sqrt((i+.5)/n)
        dirs.append(Vector((r*cos(a),r*sin(a),math.sqrt(1-r*r))))
    return dirs


def export(path,models,textures,light_uv=None):
    binary=bytearray()
    ext=['EXT_texture_webp','KHR_mesh_quantization']
    doc=dict(asset=dict(version='2.0',generator='Blender '+bpy.app.version_string+' / Nooks'),
             scenes=[dict(nodes=list(range(len(models))))],scene=0,nodes=[],meshes=[],accessors=[],bufferViews=[],
             extensionsRequired=ext,extensionsUsed=ext,images=[],textures=[])
    def view(data,**extras):
        start=len(binary)
        binary.extend(data)
        binary.extend(bytes(-len(data)%4))
        doc['bufferViews'].append(dict(buffer=0,byteOffset=start,byteLength=len(data),**extras))
        return len(doc['bufferViews'])-1
    def acc(data,kind,component,normalized=False,**extras):
        a=np.array(data,dtype={5126:'<f4',5123:'<u2',5120:'i1',5121:'u1'}[component])
        stride={'byteStride':4} if component==5120 and kind=='VEC3' else {}
        doc['accessors'].append(dict(bufferView=view(a.tobytes(),**stride),componentType=component,type=kind,
                                     count=len(a),normalized=normalized,**extras))
        return len(doc['accessors'])-1
    if models[0].name=="floor":
        floor,light_uv=tiled_floor(models[0],light_uv)
        models=[floor]
    for i,m in enumerate(models):
        def xyz(p):return (p[0],p[2],-p[1])
        p=[xyz(v.co) for v in m.mesh.vertices]
        attrs=dict(POSITION=acc(p,'VEC3',5126,min=np.min(p,0).tolist(),max=np.max(p,0).tolist()),
                   NORMAL=acc(np.rint(np.array([(*xyz(n),0) for n in m.normals])*127),'VEC3',5120,True),
                   TANGENT=acc(np.rint(np.array([(*xyz(t),t[3]) for t in m.tangent])*127),'VEC4',5120,True),
                   TEXCOORD_0=acc(np.rint(np.array(surface_uv(m))*65535),'VEC2',5123,True))
        if light_uv:
            attrs['TEXCOORD_1']=acc(np.rint(np.array(light_uv)*65535),'VEC2',5123,True)
        else:
            attrs['COLOR_0']=acc(m.bake(),'VEC4',5121,True)
        name=m.name+'_LOD'+str(i)
        doc['nodes'].append(dict(mesh=i,name=name))
        doc['meshes'].append(dict(name=name,primitives=[dict(attributes=attrs,indices=acc(np.ravel(m.faces),'SCALAR',5123),material=0)]))
    for i,encoded in enumerate(textures):
        doc['images'].append(dict(mimeType='image/webp',bufferView=view(encoded)))
        doc['textures'].append(dict(extensions=dict(EXT_texture_webp=dict(source=i))))
    doc['materials']=[dict(name=path.stem,normalTexture=dict(index=1),occlusionTexture=dict(index=2),
                           pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicRoughnessTexture=dict(index=2)))]
    doc['buffers']=[dict(byteLength=len(binary))]
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(binary),len(header),b'JSON')+header+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
    print(path.stem,[len(m.faces) for m in models],path.stat().st_size,flush=True)
