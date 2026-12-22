"""Last modelling pass on the flat's dimensioned profiles."""
from math import sin,cos,pi
from static_mesh import Model


from math import copysign, exp
from mathutils import Vector


def sofa(m):
    # Local Blender axes are width, depth and height. The contact patch on
    # each pad rolls into a quarter-round edge. Seam loops use that same edge.
    def pad(center, size, r, axis, crown, buttons=False):
        half=Vector(size)*.5
        u,v=(axis+1)%3,(axis+2)%3
        core=half-Vector((r,r,r))
        def puff(p):
            x,y=p[u]/half[u],p[v]/half[v]
            rise=crown*max(0,1-x*x)*max(0,1-y*y)
            if buttons:
                rise-=.033*sum(exp(-((p.x-s*.143)**2+p.z**2)/.0027) for s in (-1,1))
            p[axis]+=rise*max(0,p[axis]/half[axis])
            return p+Vector(center)
        def cuts(k):
            if m.low:return [-1,-.58,.58,1]
            if k==axis:return [-1,-.79,-.58,.58,.79,1]
            if buttons and k==0:return [-1,-.79,-.58,-.455,-.33,0,.33,.455,.58,.79,1]
            return [-1,-.79,-.58,0,.58,.79,1]
        for k in range(3):
            i,j=(k+1)%3,(k+2)%3
            for sign in (-1,1):
                row=cuts(i)
                for b,bv in enumerate(cuts(j)):
                    for a,av in enumerate(row):
                        q=Vector()
                        q[i],q[j],q[k]=av,bv*sign,sign
                        p=Vector([copysign(min(1,abs(s)/.58)*h,s) for s,h in zip(q,core)])
                        n=Vector([copysign(max(0,abs(s)-.58),s) for s in q]).normalized()
                        p+=r*n
                        # Inverse transpose of the crown deformation.
                        gradient=Vector()
                        for dim in range(3):
                            step=Vector()
                            step[dim]=.0005
                            gradient[dim]=(puff(p+step)[axis]-puff(p-step)[axis])*1000
                        n[axis]/=gradient[axis]
                        n[u]-=gradient[u]*n[axis]
                        n[v]-=gradient[v]*n[axis]
                        m.vertex(5,puff(p),n.normalized(),.5+.49*p[i]/half[i],.5+.49*sign*p[j]/half[j])
                        if a and b:m.quad(len(m.p)-1,len(row))
        if m.low:return
        # Bias the cord into the cloth so it reads as a welt, not loose wire.
        for j in range(20):
            a=pi*.5*((j//5)+(j%5)/4)
            radial=Vector()
            radial[u],radial[v]=cos(a),sin(a)
            p=radial*r
            p[u]+=core[u]*(1 if j//5 in (0,3) else -1)
            p[v]+=core[v]*(1 if j//5<2 else -1)
            p[axis]=core[axis]-.004
            for k in range(5):
                normal=radial*cos(k*pi/2)
                normal[axis]=sin(k*pi/2)
                m.vertex(2,puff(p.copy())+.0038*normal,normal,j/20,k/4)
                if k:
                    start=len(m.p)-1
                    prev=start-5 if j else start+95
                    m.faces.extend([(prev-1,start-1,prev),(prev,start-1,start)])
    m.box(1,0,.114,0,2.32,.059,.928,.022)
    m.box(5,0,.206,0,2.393,.185,.998,.069)
    m.box(5,0,.523,-.464,2.397,.64,.071,.032)
    for s in (-1,1):
        for a in (-1,1):
            m.cylinder(1,1.103*s,.063,.409*a,.041,.126,9,(0,1,0),.059)
        m.box(5,s*1.1,.401,.097,.196,.328,.8,.075)
        pad((s*1.1,.098,.553),(.198,.8,.158),.074,2,.018)
    for i in (-1,0,1):
        x=i*.665
        pad((x,.114,.348),(.663,.77,.166),.071,2,.019)
        pad((x,-.383,.636),(.66,.216,.522),.103,1,.025,True)
        if not m.low:
            for a in (-1,1):
                m.ball(9,x+.143*a,.636,-.284,.021,.012,8,(0,0,1))


def cabinetry(m):
    if m.name=='wardrobe':
        for x in (-.6,0,.6):
            # Two recessed panels per door, with stepped rails and an elongated brass pull.
            for s in (-1,1):
                m.box(0,x+s*.232,1.1,.281,.038,1.958,.027,.009)
                m.box(0,x,1.1+s*.961,.281,.426,.037,.027,.009)
            m.box(0,x,.772,.28,.425,.047,.024,.008)
            m.box(4,x,.81,.278,.422,.009,.009)
            m.box(3,x+.163,1.1,.279,.055,.292,.016,.006)
            m.box(4,x+.163,1.1,.298,.026,.228,.018,.008)
            for s in (-1,1):
                m.box(4,x+.163,1.1+s*.104,.288,.038,.038,.019)
    elif m.name=='tv-stand':
        for s in (-1,1):
            x=s*.67
            for sign in (-1,1):
                m.box(0,x+sign*.243,.25,.225,.037,.368,.019,.008)
                m.box(0,x,.25+sign*.166,.225,.449,.036,.019,.008)
            for i in range(-4,5):
                m.box(0,x+.045*i,.25,.224,.017,.284,.012)
            m.box(3,x,.25,.233,.219,.066,.012)
            m.box(4,x,.25,.246,.18,.028,.014,.006)
            for sign in (-1,1):
                m.box(4,x+sign*.078,.25,.237,.018,.021,.013)


def finishes(m):
    # Three shallow opaline shades with brass rims, stepped collars and finials.
    for x,z in [(-3,-2),(3.7,-.5),(1.4,3)]:
        m.lathe(2,x,2.597,z,[(-.036,0),(-.035,.328),(-.022,.376),(0,.39),(0,0)],16)
        m.lathe(4,x,2.55,z,[(-.066,0),(-.06,.237),(-.042,.239),(-.034,.135),(.016,.11),(.016,0)],16)
        m.lathe(10,x,2.492,z,[(-.129,0),(-.113,.119),(-.084,.178),(-.044,.214),(0,.22),(0,0)],16)
        m.ball(4,x,2.364,z,.035,.027,8)
    # Interior stepped cornice. Keep exterior faces within the shell tolerance.
    for lo,hi,z in [(0,14,0),(0,14,6.05),(0,14,10),(0,14,5.95)]:
        sign=1 if z in (0,6.05) else -1
        m.box(10,(lo+hi)/2-7,2.569,z-5+.064*sign,hi-lo-.008,.055,.076)
    for x,z,d in [(0,5,10),(14,5,10),(7.95,3,6),(8.05,3,6)]:
        sign=1 if x in (0,8.05) else -1
        m.box(10,x-7+.064*sign,2.573,z-5,.077,.052,d-.008)
    # Keep the mirror and sconces in a thin relief against the hall wall.
    # A camera behind them only sees culled backs. There is no rear cap.
    for tile,r,d in [(1,.509,.007),(4,.478,.011),(12,.452,.015)]:
        m.lathe(tile,-.32,1.58,1.05+d,[(-.003,r),(.001,r-.004),(.001,0)],24,(0,0,1))
    for x,h in [(-.54,.48),(-.442,.38)]:
        m.box(10,x,1.617,1.069,.039,h,.002,0,-.52)
    # Half-moon opal glass, with a brass lip and walnut mounting ring.
    for x in (-1.28,.65):
        for tile,r,d in [(1,.158,.005),(4,.135,.009),(10,.116,.013)]:
            m.lathe(tile,x,2.1,1.05+d,[(-.003,r),(.001,r-.007),(.002,0)],20,(0,0,1))
        m.box(4,x,2.026,1.067,.229,.026,.004)
    # Diptych above the television, layered cut-paper harbours and a sail.
    for sign in (-1,1):
        z=-2+.526*sign
        m.box(1,-6.966,1.806,z,.068,.88,.918)
        m.box(2,-6.926,1.806,z,.016,.79,.832)
        m.box(12,-6.913,1.806,z,.016,.688,.74)
        m.cylinder(7 if sign==1 else 6,-6.9,1.935,z+sign*.17,.104,.018,12,(1,0,0))
        m.box(5,-6.897,1.547,z,.02,.166,.738)
        m.box(9,-6.883,1.512,z,.013,.09,.735)
        for i in range(5):
            m.box(10,-6.879,1.697+.052*i,z-sign*.023*i,.016,.052,.281-.046*i)
        m.box(6,-6.874,1.641,z,.023,.052,.377)


def detail(m):
    if m.name=="walls":finishes(m)
    cabinetry(m)
    if m.low:return
    if m.name=='bookcase':
        for j in range(5):
            side=-1 if j%2==0 else 1
            for k in range(8):
                x=side*(.09+k*.084)
                height=.21+.022*((j*7+k*3)%5)
                for frac in (.14,.21):
                    m.box(2,x,.06+.368*j+frac*height,.212,.064,.005,.004)
            for i in range(3):
                m.box(2,-side*.43,.092+j*.368+i*.065,.214,.42-.033*i,.033,.004)
    if m.name=='tv-stand':
        m.box(3,0,.117,.052,.548,.094,.343,.014)
        m.box(9,0,.124,.224,.358,.012,.007)
        m.cylinder(6,.224,.121,.226,.007,.006,8,(0,0,1))
        for i in range(3):
            m.box([5,2,6][i],-.082,.316+i*.049,.055,.412-.025*i,.048,.348)
    if m.name in ('bench','kitchen-table','coffee-table'):
        w,d,h={'bench':(1.4,.4,.45),'kitchen-table':(1.6,1,.77),'coffee-table':(1.2,.6,.45)}[m.name]
        for s in (-1,1):
            m.box(1,0,h-.038,s*d/2,w-.044,.009,.002)
            for a in (-1,1):
                x=s*(w/2-.025)
                z=a*(d/2-.025)
                m.box(4,x,h-.14,z,.053,.012,.053,.004)
    if m.name=='fridge':
        for x,y,t in [(.214,1.048,4),(.155,.96,6),(.233,.918,5)]:
            m.cylinder(t,x,y,.325,.031,.013,12,(0,0,1))
        for s in (-1,1):
            m.box(9,s*.219,.104,.321,.272,.009,.003)
    if m.name=='stove':
        for i in range(4):m.box(9,0,.318+i*.037,.339,.534,.004,.003)
        for s in (-1,1):
            for a in (-1,1):
                for i in range(4):
                    angle=i*pi/2
                    m.box(3,s*.201+.119*sin(angle),.896,a*.157+.119*cos(angle),.015 if i%2==0 else .06,.01,.06 if i%2==0 else .015)
    if m.name=='washer':
        for i in range(11):
            a=i*pi/7
            m.box(10,.137*sin(a),.38+.137*cos(a),.301,.014,.006,.002,0,-a)
        m.box(9,0,.059,.279,.464,.008,.009)
    if m.name=='shoe-rack':
        for s in (-1,1):
            for a in (-1,1):
                x=s*.318+.076*a
                m.box(2,x,.247,0,.128,.03,.254,.014)
                m.box(1,x,.28,0,.13,.057,.245,.027)
                m.box(3,x,.307,-.041,.076,.008,.107,.004)
    if m.name=='basket':
        for i in range(9):m.box(1,(i-4)*.036,.112,.14,.006,.143,.003)
    if m.name=='book':
        for i in range(3):m.box(1,.014,.095,-.018+i*.016,.092-i*.013,.002,.006)
    if m.name=='pillow':
        for s in (-1,1):
            for i in range(5):
                m.box(2,(i-2)*.037,.204,s*.068,.025,.002,.005)


def build(name,low,recipe):
    m=Model(name,low)
    if name=='sofa':sofa(m)
    else:
        for method,*args in recipe:getattr(m,method)(*args)
        detail(m)
    m.finish()
    return m
