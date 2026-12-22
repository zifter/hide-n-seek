"""One diffuse bounce from the flat's fixed surfaces, no directional contribution."""
from static_mesh import Vector, BVHTree, FLAT, PALETTE, OUT, np, webp, rays


# Irradiance fields sampled by the independent UV islands.
# (horizontal axis, wall position, sign of inward normal, length).
WALLS=[(1,0,1,14),(1,10,-1,14),(0,0,1,10),(0,14,-1,10),
       (0,7.95,-1,6),(0,8.05,1,6),(1,5.95,-1,14),(1,6.05,1,14)]


def coords(m):
    # The source mesh splits every panel and turned profile at the UV seams.
    # Give each connected chart its own rectangle, even on backs and end caps.
    parent=list(range(len(m.p)))
    def find(i):
        while parent[i]!=i:
            parent[i]=parent[parent[i]]
            i=parent[i]
        return i
    for a,b,c in m.faces:
        parent[find(b)]=parent[find(c)]=find(a)
    from collections import defaultdict
    groups=defaultdict(list)
    for i in range(len(m.p)):groups[find(i)].append(i)
    normals=np.array(m.normals)
    xyz=np.array(m.p)
    uv=np.array(m.uv)
    patches=[]
    for group in groups.values():
        p=xyz[group]
        q=uv[group]
        q=(q-q.min(0))/np.ptp(q,axis=0)
        # Least-squares projection of the two panel axes onto the room field.
        transform=np.linalg.lstsq(np.c_[q,np.ones(len(q))],p,rcond=None)[0]
        length=np.maximum(.02,np.linalg.norm(transform[:2],axis=1))
        if length[1]>length[0]:
            q=q[:,::-1]
            transform=transform[[1,0,2]]
            length=length[::-1]
        normal=np.mean(normals[group],0)
        center=p.mean(0)+[7,5,0]
        def distance(c):
            axis,pos,sign,extent=c
            delta=center[axis]-pos
            return abs(delta)+max(0,center[1-axis]-extent)+.18*(1-normal[axis]*sign)+max(0,-sign*delta)
        wall=min(range(8),key=lambda j:distance(WALLS[j]))
        patches.append((group,q,length,transform,wall))
    patches.sort(key=lambda t:-t[2][1])
    for density in range(52,0,-1):
        rectangles=[]
        x=y=row=0
        for group,q,length,transform,wall in patches:
            w,h=np.maximum(3,np.rint(length*density)).astype(int)
            if x+w+16>1024:
                x=0
                y+=row
                row=0
            if y+h+16>1024:break
            rectangles.append((x+8,y+8,w,h))
            row=max(row,h+16)
            x+=w+16
        else:break
    else:raise ValueError('Room lightmap does not fit')
    print(m.name,len(patches),'charts at',density,'texels/m',flush=True)
    m.charts=[]
    result=np.zeros_like(uv)
    for (group,q,_,transform,wall),(x,y,w,h) in zip(patches,rectangles):
        result[group]=([x+.5,y+.5]+q*[w-1,h-1])/1024
        m.charts.append((x,y,w,h,transform,wall,group[0] in m.window_vertices))
    return result.tolist()


def atlas(m,fields):
    result=np.ones((1024,1024,3))
    for x,y,w,h,transform,wall,window in m.charts:
        v,u=np.mgrid[:h,:w]
        p=np.stack([u/(w-1),v/(h-1),np.ones_like(u)],-1)@transform
        if m.name=='floor':
            field=fields[0]
            a,b=(p[:,:,0]+7.1)/14.2,(p[:,:,1]+5.1)/10.2
        else:
            field=fields[wall]
            axis,_,_,length=WALLS[wall]
            a=(p[:,:,1-axis]+(7 if axis==1 else 5))/length
            b=1-p[:,:,2]/2.6
        sx=np.clip(a*field.shape[1]-.5,0,field.shape[1]-1)
        sy=np.clip(b*field.shape[0]-.5,0,field.shape[0]-1)
        i=np.minimum(sx.astype(int),field.shape[1]-2)
        j=np.minimum(sy.astype(int),field.shape[0]-2)
        f=(sx-i)[:,:,None]
        g=(sy-j)[:,:,None]
        data=(1-g)*((1-f)*field[j,i]+f*field[j,i+1])+g*((1-f)*field[j+1,i]+f*field[j+1,i+1])
        # A painted exterior sees the sky, not a deep recess in the plaster.
        # Leave headroom for WebP rounding before dilating the chart.
        if window:data=np.maximum(data,1.08)
        result[y-8:y+h+8,x-8:x+w+8]=np.pad(data,((8,8),(8,8),(0,0)),mode='edge')
    return result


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
                block[j,i]=np.clip(1-shade/48,.47,1.8)
        return block
    def write(name,data):
        pixels=255*(1.055*(data*.5)**(1/2.4)-.055)
        encoded=webp(pixels,96)
        print(name,'ambient',len(encoded),flush=True)
        assert len(encoded)<=150000
        (OUT/'room'/f'{name}-light.webp').write_bytes(encoded)
    floor=chart(280,200,(-.1,-.1,.013),(14.2,0,0),(0,10.2,0),(0,0,1))
    by_name={m.name:m for m in models}
    write('floor',atlas(by_name['floor'],[floor]))
    bands=[]
    for axis,pos,s,length in WALLS:
        origin=Vector((0,0,2.6))
        origin[axis]=pos+s*.068
        right=Vector()
        right[1-axis]=length
        normal=Vector()
        normal[axis]=s
        block=chart(int(length*18),48,origin,right,(0,0,-2.6),normal)
        bands.append(block)
    write('walls',atlas(by_name['walls'],bands))
