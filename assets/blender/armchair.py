"""blender -b --factory-startup --python-exit-code 1 -P assets/blender/armchair.py"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from studio import Mesh,pack,export,bake,studio,ROOT
from math import pi,cos,sin,sqrt,exp
from mathutils import Vector
import bpy
from mathutils.bvhtree import BVHTree
import numpy as np

def chair(low):
    mesh=Mesh(low)
    def pillow(name,center,extent,r,divisions,deform=lambda p:p):
        half=[s/2 for s in extent]
        def surface(q):
            p=[];delta=[]
            for a,h in zip(q,half):
                b=h-r
                f=abs(a)
                core=min(f/.62,1)*b
                p.append(core if a>=0 else -core)
                delta.append((1 if a>=0 else -1)*max(0,f-.62))
            length=sqrt(sum(x*x for x in delta))
            return deform([c+x+d*r/length for c,x,d in zip(center,p,delta)])
        for k in range(3):
            i=(k+1)%3;j=(k+2)%3
            for sign in (-1,1):
                def fn(u,v):
                    q=[0,0,0]
                    q[k]=sign;q[i]=u*2-1;q[j]=v*2-1
                    return surface(q)
                label=name+str(k)+str(sign)
                mesh.grid(label,(extent[i],extent[j]),divisions[i],divisions[j],fn,sign<0)
    def back(p):
        x,y,z=p
        # The shoulders flare out from the base. A soft crown rolls into the button tufts.
        a=(z-.257)/.693
        x*=.94+.06*sin(pi*.69*a)
        z-=.032*(abs(x)/.45)**3*a**2
        if y>-.35:
            f=min(1,(y+.35)/.09)
            y-=f*(.013*(x/.45)**2+.013*((z-.64)/.36)**2)
            for bx in [-.212,0,.212]:
                y-=f*.029*exp(-((x-bx)**2+(z-.604)**2)/.0023)
        return x,y,z
    pillow('back',(0,-.35,.6035),(.9,.2,.693),.096,(6,3,6) if low else (16,6,12),back)
    back_tree=BVHTree.FromPolygons(mesh.points,mesh.faces,all_triangles=True)
    first=len(mesh.faces)
    def seat(p):
        x,y,z=p
        if z>.35:z-=.022*((x/.34)**4+((y-.09)/.36)**4)*min(1,(z-.35)/.07)
        return x,y,z
    pillow('seat',(0,.087,.355),(.674,.726,.19),.068,(5,5,3) if low else (10,10,6),seat)
    seat_tree=BVHTree.FromPolygons(mesh.points,mesh.faces[first:],all_triangles=True)
    pillow('rail',(0,.004,.216),(.878,.859,.125),.045,(5,5,3) if low else (6,6,4))
    pillow('wood',(0,.002,.148),(.84,.829,.047),.016,(3,3,2) if low else (5,5,3))
    for sign in (-1,1):
        def arm(p):
            x,y,z=p
            z-=.036*sin((y+.274)/.695*pi)*max(0,(z-.29)/.16)
            return x,y,z
        pillow('arm',(.391*sign,.072,.347),(.118,.704,.206),.055,(3,5,3) if low else (5,8,5),arm)
    def lathe(name,origin,axis,profile,n,size):
        axis=Vector(axis).normalized()
        a=axis.orthogonal().normalized()
        b=axis.cross(a)
        def fn(u,v):
            h,r=profile[round(v*(len(profile)-1))]
            return Vector(origin)+axis*h+r*(a*cos(u*pi*2)+b*sin(u*pi*2))
        mesh.grid(name,size,n,len(profile)-1,fn)
    for sx in [-1,1]:
        for sy in [-1,1]:
            axis=(-.155*sx,-.155*sy,1)
            lathe('wood',(.354*sx,.351*sy,.005),axis,
                  [(0,.001),(0,.023),(.153,.043),(.153,.001)] if low else
                  [(0,.001),(0,.022),(.006,.026),(.018,.026),(.108,.039),(.12,.043),(.133,.042),(.145,.037),(.145,.001)],
                  6 if low else 9,(.21,.17))
            if not low:
                lathe('gold',(.354*sx,.351*sy,.005),axis,[(.012,.026),(.014,.028),(.023,.028),(.025,.027)],8,(.14,.015))
    for x in (-.212,0,.212):
        lathe('button',(x,-.294,.604),(0,1,0),[(0,.018),(.021,.021),(.025,.001)] if low else
              [(0,.018),(.014,.024),(.02,.022),(.024,.017),(.026,.00008)],8 if low else 16,(.115,.037))
    if not low:
        def welt(c,w,h,r,plane,offset,thick=.004):
            pts=[]
            for side in range(4):
                for i in range(5):
                    a=(side+i/4)*pi/2
                    p=(w/2-r)*(1 if side in [0,3] else -1)+r*cos(a)
                    q=(h/2-r)*(1 if side<2 else -1)+r*sin(a)
                    pts.append((p,q,cos(a),sin(a)))
            if plane=='xz':
                for i in [14,4]:
                    x,y,nx,ny=pts[i]
                    pts[i+1:i+1]=[(x*.5,y,0,ny),(0,y,0,ny),(-x*.5,y,0,ny)]
                for i in [25,12]:
                    x,y,nx,ny=pts[i]
                    pts[i+1:i+1]=[(x,y/3,nx,0),(x,-y/3,nx,0)]
            snaps=[]
            for p,q,nx,ny in pts:
                if plane=='xz':
                    point=back([c[0]+p,c[1],c[2]+q])
                    tree=back_tree
                else:
                    point=seat([c[0]+p,c[1]+q,c[2]])
                    tree=seat_tree
                pos,n,_,_=tree.find_nearest(Vector(point))
                snaps.append(pos+n*.0023)
            def fn(u,v):
                p,q,nx,ny=pts[round(u*len(pts))%len(pts)]
                a=2*pi*v
                x=p+thick*nx*cos(a);y=q+thick*ny*cos(a)
                z=thick*sin(a)
                return snaps[round(u*len(pts))%len(pts)]+Vector((x-p,z,y-q) if plane=='xz' else (x-p,y-q,z))
            mesh.grid('cord',(.42,.026),len(pts),5,fn,plane=='xz')
        welt((0,-.285,.6035),.87,.666,.085,'xz',back,.0054)
        welt((0,-.415,.6035),.873,.665,.085,'xz',back,.005)
        welt((0,.087,.404),.663,.715,.065,'xy',seat,.0046)
        welt((0,.087,.291),.654,.706,.064,'xy',seat,.004)
        # Small leather maker’s tab with an inset brass stud at each end.
        pillow('tag',(-.248,-.450,.374),(.133,.008,.046),.003,(3,2,2))
        for x in (-.302,-.194):
            lathe('gold',(x,-.453,.374),(0,-1,0),[(0,.006),(.002,.006),(.003,.0001)],8,(.04,.01))
    return mesh

def fabric(name,size,u,v,ao,rng):
    noise=rng.standard_normal(u.shape)
    x=u*size[0];y=v*size[1]
    wood=name.startswith('wood')
    if wood:
        phase=165*y+2.6*np.sin(x*11+y*15)+np.sin(y*94+x*13)
        grain=np.sin(phase)+.39*np.sin(phase*3.35)
        tone=.96+.11*grain+.03*noise
        return np.array([139,75,39])*tone[...,None],grain*.09+noise*.025,123+grain*13,0
    if name.startswith('tag'):
        rgb=np.array([85,39,22])*(.94+.08*noise)[...,None]
        if name=='tag1-1':
            for cx,cy,r in [(0,0,.22),(.19,.12,.115),(-.19,.12,.115)]:
                rgb[((u-.5-cx)**2+((v-.5)*2.89-cy)**2)<r*r]=[246,172,78]
        return rgb,noise*.08,142,0
    if name=='gold':
        return np.array([226,157,72])*(.98+noise*.018)[...,None],noise*.035,83,202
    color=[179,64,35]
    if name.startswith('rail'):color=[159,54,31]
    if name.startswith('arm'):color=[158,49,26]
    if name=='button':color=[137,43,26]
    if name=='cord':color=[230,152,79]
    warp=np.sin(2*pi*(x*120+.07*np.sin(143*y)))
    weft=np.sin(2*pi*(y*127+.06*np.sin(200*x)))
    thread=warp*weft
    twill=np.cos(2*pi*(y*65+np.abs((x*26)%1-.5)*2.5))
    height=.165*thread+.055*noise+.064*twill
    tone=(.96+.037*noise+.018*thread+.021*twill)*(.62+.38*ao)
    if name=='back11':
        for a in [-.212,0,.212]:
            dx=y-.45-a*.79;dy=x-.3465
            d=np.hypot(dx,dy)
            ripple=np.sin(np.arctan2(dx,dy)*9+d*74)*np.exp(-d*34)
            height+=ripple*1.65
            tone+=.15*ripple
    return np.array(color)*tone[...,None],height,202+thread*3,0

views={'front':((1.54,2.28,1.44),(0,0,.467)),
       'back':((-1.59,-2.22,1.43),(0,0,.465)),
       'fabric':((.63,.28,.795),(.299,-.26,.548))}
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path=ROOT/'public/assets/furniture/armchair.glb'
    models=[chair(low) for low in (False,True)]
    rects=pack(models[0])
    for i,model in enumerate(models):
        if i:
            # LOD1 omits metal cuffs and welt tubes.
            rects=[r for r,p in zip(rects,models[0].patches) if p[0] not in ('gold','cord') and not p[0].startswith('tag')]
        model.finish('armchair_LOD'+str(i),rects)
    maps=bake(models[0],pack(models[0]),fabric)
    # A second, repeating UV set keeps yarn relief crisp on large cushions.
    v,u=np.mgrid[:256,:256]/256
    x=2*pi*u*64
    y=2*pi*v*64
    twill=2*pi*(v*16+np.abs((u*8)%1-.5)*2)
    height=.37*np.cos(x)*np.cos(y)+.19*np.cos(twill)+.053*np.sin(2*x+2*y)+.035*np.random.default_rng(551).standard_normal(x.shape)
    dy,dx=[(np.roll(height,-1,k)-np.roll(height,1,k))*.5 for k in (0,1)]
    normal=np.stack((-dx,dy,np.ones_like(dx)),axis=-1)
    maps[1]=127.5+127.5*normal/np.linalg.norm(normal,axis=-1,keepdims=True)
    export(path,models,maps,(83,88,65))
    studio(path,views,'--preview' in sys.argv)
