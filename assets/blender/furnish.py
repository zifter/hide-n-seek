"""Last modelling pass on the flat's dimensioned profiles."""
from math import sin,cos,pi
from static_mesh import Model


def sofa(m):
    # Three individually crowned cushions, contrast piping, rolled arm pads and button pulls.
    m.box(1,0,.114,0,2.32,.059,.928,.022)
    m.box(5,0,.206,0,2.393,.185,.998,.069)
    m.box(5,0,.551,-.411,2.397,.66,.178,.065)
    for s in (-1,1):
        for a in (-1,1):
            m.cylinder(1,1.103*s,.063,.409*a,.041,.126,10,(0,1,0),.059)
            if not m.low:m.cylinder(4,1.103*s,.021,.409*a,.046,.017,9)
        m.box(5,s*1.1,.443,.097,.2,.34,.8,.075)
        m.box(5,s*1.1,.592,.113,.2,.116,.766,.056)
        if not m.low:
            m.box(2,s*1.1,.59,.495,.112,.006,.006)
            m.box(2,s*1.199,.59,.111,.005,.006,.665)
    for i in (-1,0,1):
        x=i*.665
        m.box(5,x,.366,.12,.663,.168,.759,.057)
        m.box(5,x,.659,-.373,.663,.482,.244,.09)
        if not m.low:
            for a in (-1,1):
                m.ball(9,x+.133*a,.664,-.252,.024,.01,12,(0,0,1))
            for y in (.337,.399):
                m.box(2,x,y,.498,.565,.005,.006)
                for s in (-1,1):
                    for j in range(4):
                        angle=(j+.5)*pi/8
                        m.box(2,x+s*(.28+.048*sin(angle)),y,.448+.05*cos(angle),.019,.005,.009)
            for s in (-1,1):
                m.box(2,x+s*.329,.368,.12,.005,.006,.672)


def detail(m):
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
    if m.name=='wardrobe':
        for x in (-.6,0,.6):
            m.cylinder(4,x,1.002,.277,.021,.014,14,(0,0,1))
            m.box(3,x,.992,.287,.007,.02,.004)
    if m.name=='basket':
        for i in range(9):m.box(1,(i-4)*.036,.112,.14,.006,.143,.003)
    if m.name=='book':
        for i in range(3):m.box(1,.014,.095,-.018+i*.016,.092-i*.013,.002,.006)
    if m.name=='pillow':
        for s in (-1,1):
            for i in range(5):
                m.box(2,(i-2)*.037,.203,s*.068,.025,.002,.005)


def build(name,low,recipe):
    m=Model(name,low)
    if name=='sofa':sofa(m)
    else:
        for method,*args in recipe:getattr(m,method)(*args)
        detail(m)
    m.finish()
    return m
