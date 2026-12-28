# Renders the other places Chief takes your call from, with Blender (pip install bpy):
# python tools/places.py car|cafe|balcony day|sunset|night 1600 900 40 out.png
import sys
from scene import *
place,time_,W,H,spp=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5])
night=time_=='night';rng=np.random.default_rng(7)
def sky(top,low,k):
    w=C.worlds.new('w');sc.world=w;w.use_nodes=True;n=w.node_tree;g=n.nodes.new('ShaderNodeTexCoord');s=n.nodes.new('ShaderNodeSeparateXYZ');r=n.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color=(*low,1);r.color_ramp.elements[1].color=(*top,1);r.color_ramp.elements[1].position=.4
    n.links.new(g.outputs['Generated'],s.inputs[0]);n.links.new(s.outputs['Z'],r.inputs['Fac']);n.links.new(r.outputs['Color'],n.nodes['Background'].inputs[0]);n.nodes['Background'].inputs[1].default_value=k
S={'day':((.3,.5,.85),(.85,.88,.9),1.5),'sunset':((.3,.3,.5),(1,.5,.25),.8),'night':((.008,.012,.035),(.045,.045,.075),1)}[time_];sky(*S)
def area(p,rot,size,e,c):
    a=C.lights.new('a','AREA');a.shape='RECTANGLE';a.size,a.size_y=size;a.energy=e;a.color=c;o=C.objects.new('a',a);o.location=p;o.rotation_euler=rot;sc.collection.objects.link(o);o.visible_camera=False
def ball(p,r,m):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=p,segments=20,ring_count=12);bpy.context.object.data.materials.append(m)
GLOW={}
def glow(c,e):
    k=(c,e);GLOW.setdefault(k,mat('glow',c,emit=e));return GLOW[k]
WARM,COOL,WHITE=(1,.6,.28),(.6,.78,1),(1,.88,.7)
stone=mat('stone',(.62,.52,.4),.9,noise=.15);bark=mat('bark',(.2,.13,.08),.9,noise=.4);green=mat('green',(.05,.13,.035),.6,noise=.5);black=mat('black',(.02,.02,.022),.5);steel=mat('steel',(.6,.6,.62),.25,1);wood=mat('wood',(.2,.09,.035),.45,noise=.35)
def palm(x,y,h=5):
    lathe('trunk',(x,y,0),[(.2,0),(.15,h*.5),(.14,h)],bark)
    for i in range(16):
        a=i*2*math.pi/16+rng.uniform(-.2,.2);d=rng.uniform(-.1,.5)
        for k in range(5):
            t=.25+k*.42;z=h+.5*t*(1-d)-.42*t*t;bpy.ops.mesh.primitive_cube_add(size=1,location=(x+math.cos(a)*t,y+math.sin(a)*t,z),rotation=(0,.3+t*.45,a));o=bpy.context.object;o.scale=(.5,.3-.04*k,.015);o.data.materials.append(green)
def building(x,y,w,d,h,m=stone,lit=.35):
    box('b',(x,y,h/2),(w,d,h),m,0);front=y-d/2-.03
    for z in np.arange(1.6,h-.8,3):
        for i in np.arange(x-w/2+1,x+w/2-.6,1.9):
            on=night and rng.random()<lit;box('w',(i,front,z),(1,.05,1.5),glow([WARM,WHITE,COOL][rng.choice(3,p=[.6,.3,.1])],float(rng.choice([2,4]))) if on else black,0)
def car(x,y,col,rot=0):
    m=mat('paint',col,.25,.3);c,s=math.cos(rot),math.sin(rot);at=lambda a,b,z:(x+c*a-s*b,y+s*a+c*b,z)
    box('body',at(0,0,.62),(1.8,4.3,.6),m,.2,(0,0,rot));box('top',at(0,.2,1.15),(1.5,2.3,.6),black,.22,(0,0,rot));box('roof',at(0,.2,1.43),(1.35,1.8,.08),m,.04,(0,0,rot))
    for a in (-.65,.65): box('lamp',at(a,-2.14,.7),(.35,.06,.14),glow(WHITE,3) if night and rng.random()<.3 else steel,.02,(0,0,rot))
SUN={'day':((1,.95,.86),4.5,42,70),'sunset':((1,.45,.16),3,7,55),'night':((.4,.5,.8),.02,35,50)}[time_]

if place=='car':
    # He is in the driver's seat, on the left of a car in Kuwait, so his window is on the right of the picture.
    leather=mat('leather',(.05,.043,.04),.45,bump=.12);seam=mat('trim',(.09,.075,.065),.6);lining=mat('lining',(.5,.46,.4),.95,bump=.1);plastic=mat('plastic',(.035,.033,.033),.55);belt=mat('belt',(.03,.03,.032),.8,bump=.4)
    def seat(x,y):
        box('back',(x,y,.83),(.52,.15,.74),leather,.07,(-.16,0,0));box('mid',(x,y-.075,.83),(.3,.05,.64),seam,.025,(-.16,0,0))
        for a in (-.22,.22): box('side',(x+a,y-.06,.8),(.1,.17,.62),leather,.05,(-.16,0,0))
        box('head',(x,y+.1,1.31),(.29,.11,.19),leather,.05,(-.1,0,0))
        for a in (-.07,.07): lathe('post',(x+a,y+.09,1.17),[(.007,0),(.007,.1)],steel)
    seat(0,1.12);seat(-.78,1.12)
    box('bench',(-.39,2.05,.78),(1.45,.18,.72),leather,.08,(-.2,0,0))
    for x in (-.85,-.39,.07): box('rest',(x,2.16,1.2),(.26,.1,.15),leather,.045,(-.1,0,0))
    # roof, pillars and doors; the glass is left out
    box('roof',(-.39,1.1,1.66),(1.7,3,.06),lining,.02);box('shelf',(-.39,2.5,1.02),(1.5,.5,.05),plastic,.01);box('lip',(-.39,2.62,1.57),(1.6,.12,.14),lining,.04)
    for x,k in ((.5,1),(-1.28,-1)):
        box('door',(x,1.1,.62),(.1,3,.84),plastic,.03);box('sill',(x-k*.05,1.1,1.03),(.09,3,.05),seam,.02);box('rail',(x-k*.04,1.1,1.59),(.12,3,.1),lining,.04)
        box('B',(x-k*.03,1.32,1.3),(.07,.14,.6),lining,.03);box('C',(x-k*.06,2.45,1.3),(.12,.4,.62),lining,.05)
    box('belt',(.43,1.24,1.18),(.012,.05,.62),belt,.003);box('ring',(.43,1.23,1.45),(.02,.06,.05),plastic,.01);lathe('grab',(.42,1.7,1.52),[(.01,0),(.01,.02)],plastic)
    # outside: a street in Salmiya
    ground=mat('ground',(.2,.18,.16),.9,noise=.15);kerb=mat('kerb',(.6,.55,.46),.9);box('ground',(0,15,-.05),(90,60,.1),ground,0);box('walk',(0,14,.06),(90,3,.14),kerb,0)
    for x,w,h in ((-19,9,13),(-9,8,8),(-1,7,14),(8,9,9),(18,10,16)): building(x*1.7,36,w*1.4,8,h)
    for x,y in ((-9,14),(-4.2,13.6),(2.2,14.4),(5.6,13.4),(10.5,14)): palm(x,y,rng.uniform(4,5.5))
    for x,y,c,r in ((-3.6,8,(.7,.7,.7),.05),(-6.6,8.2,(.3,.03,.03),0),(3.9,7.2,(.75,.73,.68),-.04),(7,8,(.05,.07,.12),0),(-9.6,8.4,(.8,.8,.8),0),(.9,8.6,(.32,.33,.35),0)): car(x,y,c,r)
    for x in (-11,-4.8,1.4,6.2,12):
        lathe('pole',(x,12.6,0),[(.06,0),(.05,5)],steel);ball((x,12.4,3.4),.16,glow(WARM,40 if night else .1))
        if night: light((x,12.1,3.3),330,.15,WARM)
    if night:
        for x in (-14,-7,-1.8,4,11,17): box('sign',(x,31.8,3.4),(4,.1,.8),glow([(.1,.7,.5),(1,.2,.15),(.3,.5,1),WHITE][rng.integers(4)],4),.02)
        area((-.39,1.2,1.6),(0,0,0),(.5,.5),1.1,WHITE)
    else: area((-.39,.1,1.5),(.9,0,0),(1.3,.5),5 if time_=='day' else 2.4,(.95,.97,1) if time_=='day' else (1,.75,.6))
    sun(*SUN);shoot(sys.argv[6],W,H,spp,{'day':-.55,'sunset':.35,'night':.45}[time_],at=(0,0,1.3),fstop=1.3,focus=.75)

if place=='cafe':
    plaster=mat('plaster',(.56,.5,.42),.95,noise=.08,bump=.1);tile=mat('tile',(.055,.13,.11),.18,noise=.35);oak=mat('oak',(.36,.2,.1),.45,noise=.3);floor=mat('floor',(.3,.27,.24),.3,noise=.15);board=mat('board',(.022,.024,.024),.9);china=mat('china',(.85,.82,.75),.2);brass=mat('brass',(.83,.55,.2),.25,1);chalk=mat('chalk',(.75,.73,.68),.9);tan=mat('tan',(.32,.16,.08),.5)
    box('floor',(0,2,-.05),(12,10,.1),floor,0);box('ceil',(0,2,3.15),(12,10,.1),board,0);box('back',(0,5.6,1.5),(12,.2,3.2),plaster,0);box('right',(4.6,2,1.5),(.2,10,3.2),plaster,0)
    # counter, tiles, shelves of cups, a coffee machine and a board with the menu
    box('tiles',(1.5,5.47,1.25),(5.6,.05,1.5),tile,0);box('counter',(1.5,4.45,.55),(5.4,.7,1.1),oak,.02);box('top',(1.5,4.42,1.12),(5.6,.85,.05),china,.01)
    for x in np.arange(-1.1,4.2,.13): box('slat',(x,4.08,.55),(.06,.04,1.05),wood,.005)
    for z in (1.62,2.0):
        box('shelf',(1.4,5.32,z),(3.4,.28,.04),oak,.005)
        for x in np.arange(-.2,3,.17):
            if rng.random()<.85: lathe('cup',(x,5.32,z+.02),[(0,0),(.035,0),(.05,.05),(.052,.1)],[china,tan,tile,china][rng.integers(4)],rng.uniform(.9,1.5))
    box('machine',(1.05,4.5,1.38),(.85,.5,.42),steel,.05);box('mtop',(1.05,4.5,1.62),(.8,.45,.04),brass,.01);lathe('grinder',(1.75,4.5,1.15),[(.09,0),(.09,.28),(.05,.3),(.12,.52),(.12,.55)],black)
    lathe('dome',(2.5,4.4,1.15),[(.2,0),(.2,.03),(.03,.05),(.03,.08),(.17,.1)],brass)
    for i in range(6): ball((2.4+.09*(i%3),4.36+.08*(i//3),1.29),.05,tan)
    box('menu',(-1.15,5.46,2.0),(1.5,.05,1.05),wood,.01);box('slate',(-1.15,5.42,2.0),(1.4,.04,.95),board,0)
    for i in range(7): box('ln',(-1.35+.1*(i%2),5.395,2.36-.12*i),(rng.uniform(.4,.75),.01,.025),chalk,0);box('pr',(-.62,5.395,2.36-.12*i),(.12,.01,.025),chalk,0)
    # the window on the street, on the left
    for y0,y1 in ((-3,.2),(4.7,5.6)): box('l',(-3.6,(y0+y1)/2,1.5),(.2,y1-y0,3.2),plaster,0)
    box('l',(-3.6,2.45,.25),(.2,4.5,.5),oak,.01);box('l',(-3.6,2.45,2.95),(.2,4.5,.4),plaster,0)
    for y in (.2,1.7,3.2,4.7): box('fr',(-3.6,y,1.6),(.08,.06,2.4),black,.005)
    # tables, chairs, plants and lamps
    def table(x,y):
        lathe('t',(x,y,0),[(.2,0),(.2,.02),(.025,.04),(.025,.72),(.36,.73),(.36,.76)],oak);lathe('c',(x+.1,y-.05,.77),[(0,0),(.035,0),(.05,.06)],china)
        for a in (.5,2.7): 
            u,v=x+math.cos(a)*.62,y+math.sin(a)*.4;box('s',(u,v,.45),(.4,.4,.05),tan,.02);box('sb',(u+.18*math.cos(a),v+.1,.75),(.06,.4,.35),tan,.03)
            for i,j in ((-.16,-.16),(.16,-.16),(-.16,.16),(.16,.16)): box('leg',(u+i,v+j,.22),(.025,.025,.44),black,0)
    for p in ((-2.5,1.6),(-1.9,3.3),(2.9,1.9),(-2.7,4.5)): table(*p)
    for px,py,k in ((-3.05,4.9,1.2),(3.9,3.5,1.3)):
        lathe('pot',(px,py,0),[(0,0),(.17,0),(.22,.42),(.2,.42)],china)
        for i in range(34):
            a,l,t=rng.uniform(0,6.28),rng.uniform(.6,1)*k,rng.uniform(.1,.8);bpy.ops.mesh.primitive_uv_sphere_add(radius=.5,segments=12,ring_count=8,location=(px+math.cos(a)*math.sin(t)*l*.5,py+math.sin(a)*math.sin(t)*l*.5,.5+math.cos(t)*l*.6),rotation=(0,t,a));o=bpy.context.object;o.scale=(.1,.015,l*.9);o.data.materials.append(green)
    e={'day':5,'sunset':14,'night':18}[time_]
    for x,y,z in ((-1.7,2.9,2.05),(-.55,4.2,2.2),(.75,4.2,2.2),(2.05,4.2,2.2),(2.8,2.3,2.0)):
        lathe('shade',(x,y,z),[(.17,0),(.14,.09),(.03,.17)],brass);ball((x,y,z-.01),.05,glow(WARM,e*2.2));lathe('wire',(x,y,z+.17),[(.005,0),(.005,1)],black);light((x,y,z-.09),e*2.4,.06,WARM)
    light((0,.2,2.8),e*2.2,.5,WHITE);area((1.4,5.2,2.45),(0,0,0),(3.4,.1),e*.9,WARM)
    box('street',(-14,8,-.1),(20,40,.1),mat('road',(.25,.23,.21),.9),0)
    for y in (3,10,17): 
        box('b',(-14,y,4),(4,6,9),stone,0)
        for z in (1.8,4.6):
            for v in (-2,0,2): box('w',(-11.95,y+v,z),(.05,1.2,1.5),glow([WARM,WHITE,COOL][rng.integers(3)],3) if night and rng.random()<.5 else black,0)
    palm(-7,6,3.6);palm(-7.5,3,4)
    if night: ball((-6,4.2,2.6),.14,glow(WARM,30));ball((-7,8,2.7),.14,glow(WARM,30))
    else: area((-3.4,2.45,1.7),(0,-math.pi/2,0),(2.2,4.2),130 if time_=='day' else 55,(.92,.96,1) if time_=='day' else (1,.62,.4))
    sun(*SUN);shoot(sys.argv[6],W,H,spp,{'day':.1,'sunset':.15,'night':.15}[time_],fstop=1.0)

if place=='balcony':
    wall=mat('wall',(.6,.53,.44),.95,noise=.08,bump=.15);tilef=mat('tilef',(.42,.36,.29),.4,noise=.15);sea=mat('sea',(.02,.05,.07) if time_!='day' else (.045,.12,.15),.22,bump=.6);rope=mat('rope',(.42,.3,.17),.9,bump=.4);cloth=mat('cloth',(.65,.58,.47),.95,bump=.3);tower=mat('tower',(.6,.6,.58),.6);blue=mat('blue',(.08,.3,.38),.25,.4)
    box('floor',(0,.6,-.05),(8,5,.1),tilef,0);box('side',(2.75,.4,1.6),(.2,5.4,3.4),wall,0);box('slab',(0,.7,3.0),(8,4.6,.2),wall,.01)
    # a rail with thin bars, the sea past it and the city along the bay
    box('rail',(-.6,2.9,1.08),(6.8,.09,.06),wood,.02);box('low',(-.6,2.9,.12),(6.8,.05,.05),black,.005)
    for x in np.arange(-4,2.7,.13): box('bar',(x,2.9,.6),(.018,.018,.95),black,0)
    box('sea',(0,260,-9),(900,500,.1),sea,0);sand=mat('sand',(.5,.41,.3),.95);box('beach',(-10,16,-8.95),(120,14,.1),sand,0)
    for i in range(46):
        x=-150+i*7+rng.uniform(-2,2);far=rng.uniform(190,215);h=rng.uniform(10,34) if x<20 else rng.uniform(6,20)
        box('c',(x,far,-9+h/2),(rng.uniform(4,7),6,h),tower,0)
        if time_!='day':
            for _ in range(int(h/2.2)): box('cw',(x+rng.uniform(-2,2),far-3.2,-8+rng.uniform(1,h-1)),(.8,.1,.8),glow([WARM,WHITE,COOL][rng.choice(3,p=[.55,.3,.15])],float(rng.choice([6,14]))*(1 if night else .35)),0)
    # Kuwait Towers, across the water on the left
    def spike(x,y,h,balls):
        lathe('sp',(x,y,-9),[(3,0),(2,h*.3),(1.3,h*.6),(.15,h)],tower)
        for z,r in balls: ball((x,y,-9+z),r,blue)
        if night: ball((x,y,-9+h),.4,glow((1,.15,.1),30))
    spike(-60,178,54,((22,7),(37,4)));spike(-45,190,44,((20,6),));spike(-73,190,34,())
    if night:
        for x,y,z in ((-60,166,6),(-45,179,4)): light((x,y,z),30000,2,COOL)
    # what is on the balcony
    lathe('lamp',(2.5,1.9,1.75),[(.02,0),(.09,.03),(.09,.2),(.05,.24)],glow(WARM,14 if night else .4 if time_=='day' else 6));box('bk',(2.62,1.9,1.88),(.08,.1,.12),black,.01)
    if time_!='day': light((2.35,1.85,1.8),26 if night else 8,.08,WARM)
    pts=[(-3.8+.31*i,2.75-.1*math.sin(i*.8),2.56-.17*abs(math.sin(i*math.pi/7))) for i in range(21)]
    for i,p in enumerate(pts):
        ball(p,.026,glow(WARM,26 if night else 1 if time_=='day' else 14))
        if i:
            a,b=Vector(pts[i-1]),Vector(p);d=b-a;bpy.ops.mesh.primitive_cylinder_add(radius=.005,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler());bpy.context.object.data.materials.append(black)
    if night: light((-1.5,2.4,2.4),12,.6,WARM)
    box('sofa',(-2.4,2.1,.3),(1.5,.75,.3),rope,.06);box('sback',(-2.4,2.45,.68),(1.5,.14,.5),rope,.06);box('pad',(-2.4,2.05,.5),(1.4,.68,.14),cloth,.06);box('pil',(-2.8,2.3,.75),(.42,.15,.4),cloth,.07,(-.25,0,.15));box('pil',(-2.1,2.3,.75),(.42,.15,.4),blue,.07,(-.25,0,-.1))
    lathe('tbl',(-1.2,1.9,0),[(.18,0),(.02,.03),(.02,.44),(.26,.46),(.26,.48)],wood)
    for px,py,k in ((1.95,2.45,1.25),(-3.4,2.5,1.1)):
        lathe('pot',(px,py,0),[(0,0),(.17,0),(.21,.4),(.19,.4)],rope)
        for i in range(40):
            a,l,t=rng.uniform(0,6.28),rng.uniform(.6,1)*k,rng.uniform(.1,.85);bpy.ops.mesh.primitive_uv_sphere_add(radius=.5,segments=12,ring_count=8,location=(px+math.cos(a)*math.sin(t)*l*.5,py+math.sin(a)*math.sin(t)*l*.35,.5+math.cos(t)*l*.6),rotation=(0,t,a));o=bpy.context.object;o.scale=(.07,.012,l*.95);o.data.materials.append(green)
    if not night: area((0,2.6,2.2),(1.2,0,0),(5,1.5),40 if time_=='day' else 22,(.9,.95,1) if time_=='day' else (1,.7,.5))
    sun(*((SUN[0],SUN[1],SUN[2],-60 if time_=='sunset' else 40)));shoot(sys.argv[6],W,H,spp,{'day':-.6,'sunset':.35,'night':.7}[time_],fstop=1.6)
