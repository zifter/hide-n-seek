"""One diffuse bounce from the flat's fixed surfaces, no directional contribution."""
from static_mesh import Vector, BVHTree, FLAT, PALETTE, OUT, np, webp, rays


# Shared planar charts: mouldings sample the same irradiance field as their wall.
# (horizontal axis, wall position, sign of inward normal, length).
WALLS=[(1,0,1,14),(1,10,-1,14),(0,0,1,10),(0,14,-1,10),
       (0,7.95,-1,6),(0,8.05,1,6),(1,5.95,-1,14),(1,6.05,1,14)]


def coords(m):
    if m.name=='floor':
        return [(.02+.96*(x+7.1)/14.2,.02+.96*(y+5.1)/10.2) for x,y,z in m.p]
    result=[]
    # Classify each vertex by its position and normal to avoid interpolating between charts at corners.
    for p,n in zip(m.p,m.normals):
        xy=(p[0]+7,p[1]+5)
        def distance(c):
            axis,pos,sign,length=c
            d=xy[axis]-pos
            return abs(d)+max(0,xy[1-axis]-length)+.18*(1-n[axis]*sign)+max(0,-sign*d)
        i=min(range(8),key=lambda j:distance(WALLS[j]))
        result.append(i)
    # One connected island must stay within a single band, including curved frames.
    parent=list(range(len(m.p)))
    def find(i):
        while parent[i]!=i:
            parent[i]=parent[parent[i]]
            i=parent[i]
        return i
    for a,b,c in m.faces:
        parent[find(b)]=parent[find(c)]=find(a)
    from collections import Counter,defaultdict
    votes=defaultdict(Counter)
    for j,k in enumerate(result):votes[find(j)][k]+=1
    charts={i:v.most_common(1)[0][0] for i,v in votes.items()}
    uv=[]
    for j,(x,y,z) in enumerate(m.p):
        i=charts[find(j)]
        axis,_,_,length=WALLS[i]
        u=(x+7,y+5)[1-axis]/length
        uv.append(((12+1000*min(1,max(0,u)))/1024,(128*i+12+104*(1-z/2.6))/1024))
    return uv


def bake(models):
    points=[]
    faces=[]
    albedo=[]
    # Trace the actual wall and floor faces. Static furniture proxies leave all openings clear.
    for model in models:
        base=len(points)
        points.extend((x+7,y+5,z) for x,y,z in model.p)
        faces.extend(tuple(i+base for i in tri) for tri in model.faces)
        albedo.extend(model.tiles[t[0]] for t in model.faces)
    for b in FLAT['boxes']:
        if b['slot'] in ('walls','floor'):continue
        l,h=b['min'],b['max']
        first=len(points)
        points.extend((x,y,z) for x in (l[0],h[0]) for y in (l[2],h[2]) for z in (l[1],h[1]))
        for side in [(0,2,6,4),(1,3,7,5),(0,1,5,4),(2,3,7,6),(0,1,3,2),(4,5,7,6)]:
            faces.append(tuple(i+first for i in side))
            albedo.append({'sofa':5,'armchair':6,'fridge':10}.get(b['slot'],0))
    tree=BVHTree.FromPolygons(points,faces)
    reflectance=(PALETTE/255)**2.2
    def chart(width,height,origin,right,up,normal):
        rot=Vector(normal).to_track_quat('Z','Y')
        dirs=[rot@d for d in rays(48)]
        block=np.ones((height,width,3))
        for j in range(height):
            start=Vector(origin)+Vector(up)*((j+.5)/height)
            for i in range(width):
                p=start+Vector(right)*((i+.5)/width)
                shade=0.
                for ray in dirs:
                    _,_,idx,dist=tree.ray_cast(p,ray,2.4)
                    if idx is not None:
                        shade+=(1-dist/2.4)**2*(1-.52*reflectance[albedo[idx]])
                block[j,i]=np.clip(1-shade/48,.38,1.8)
        return block
    def resample(data,w,h):
        # Bilinear reconstruction then edge extension into each chart's gutter.
        def resize(a,n):
            x=np.linspace(0,len(a)-1,n)
            i=np.minimum(x.astype(int),len(a)-2)
            f=(x-i)[:,None,None]
            return a[i]*(1-f)+a[i+1]*f
        return resize(resize(data,h).swapaxes(0,1),w).swapaxes(0,1)
    def write(name,data):
        pixels=255*(1.055*(data*.5)**(1/2.4)-.055)
        encoded=webp(pixels,92)
        print(name,'ambient',len(encoded),flush=True)
        assert len(encoded)<=150000
        (OUT/'room'/f'{name}-light.webp').write_bytes(encoded)
    floor=chart(280,200,(-.1,-.1,.013),(14.2,0,0),(0,10.2,0),(0,0,1))
    write('floor',np.pad(resample(floor,984,984),((20,20),(20,20),(0,0)),mode='edge'))
    bands=[]
    for axis,pos,s,length in WALLS:
        origin=Vector((0,0,2.6))
        origin[axis]=pos+s*.068
        right=Vector()
        right[1-axis]=length
        normal=Vector()
        normal[axis]=s
        block=chart(int(length*18),48,origin,right,(0,0,-2.6),normal)
        bands.append(np.pad(resample(block,1000,104),((12,12),(12,12),(0,0)),mode='edge'))
    write('walls',np.concatenate(bands))
