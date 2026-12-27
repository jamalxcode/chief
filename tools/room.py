# Renders the diwaniya behind Chief with Blender (pip install bpy):
# python tools/room.py morning|day|sunset|night 1600 900 40 out.png
import bpy,math,sys,numpy as np
from mathutils import Vector
time_,W,H,spp=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4])
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;C=bpy.data
def mat(name,col,rough=.8,metal=0,img=None,scale=(1,1,1),bump=0,emit=0,noise=0):
    m=C.materials.new(name);m.use_nodes=True;n=m.node_tree;b=n.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*col,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    tc=n.nodes.new('ShaderNodeTexCoord');mp=n.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=scale;n.links.new(tc.outputs['Object'],mp.inputs['Vector'])
    if img:
        t=n.nodes.new('ShaderNodeTexImage');t.image=img;t.projection='BOX';t.projection_blend=.1;n.links.new(mp.outputs['Vector'],t.inputs['Vector']);n.links.new(t.outputs['Color'],b.inputs['Base Color'])
    if noise:
        z=n.nodes.new('ShaderNodeTexNoise');z.inputs['Scale'].default_value=3;z.inputs['Detail'].default_value=6;r=n.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].color=(*[c*(1-noise) for c in col],1);r.color_ramp.elements[1].color=(*[min(1,c*(1+noise)) for c in col],1);n.links.new(mp.outputs['Vector'],z.inputs['Vector']);n.links.new(z.outputs['Fac'],r.inputs['Fac']);n.links.new(r.outputs['Color'],b.inputs['Base Color'])
    if bump:
        z=n.nodes.new('ShaderNodeTexNoise');z.inputs['Scale'].default_value=60;u=n.nodes.new('ShaderNodeBump');u.inputs['Strength'].default_value=bump;n.links.new(z.outputs['Fac'],u.inputs['Height']);n.links.new(u.outputs['Normal'],b.inputs['Normal'])
    if emit: b.inputs['Emission Color'].default_value=(*col,1);b.inputs['Emission Strength'].default_value=emit
    return m
def image(name,a):
    h,w=a.shape[:2];i=C.images.new(name,w,h);i.pixels.foreach_set(np.dstack([a,np.ones((h,w))]).astype(np.float32).ravel());i.pack();return i
# Sadu: bands of small triangles in red, black, white and orange
def sadu():
    h,w=512,256;a=np.zeros((h,w,3));red,black,white,orange=[.32,.025,.03],[.02,.017,.017],[.75,.68,.55],[.6,.2,.04]
    y=0
    for th,bgc,fg,kind in [(70,red,red,0),(10,white,white,0),(60,black,white,1),(10,orange,orange,0),(44,red,black,2),(10,orange,orange,0),(60,black,white,1),(10,white,white,0),(70,red,red,0),(14,black,black,0),(80,red,orange,3),(14,black,black,0),(60,red,red,0)]:
        th=min(th,h-y);yy,xx=np.mgrid[0:th,0:w];p=32
        if kind==1: k=np.abs((xx%p)-p/2)/(p/2)<yy/th
        elif kind==2: k=((xx//16+yy//11)%2)==0
        elif kind==3: k=np.abs(((xx%64)-32)/32)+np.abs((yy-th/2)/(th/2))<.75
        else: k=np.zeros((th,w),bool)
        a[y:y+th]=np.where(k[...,None],fg,bgc);y+=th
    return a
S=image('sadu',sadu())
wall=mat('wall',(.62,.47,.33),.9,noise=.12,bump=.15);wood=mat('wood',(.13,.055,.022),.45,noise=.4);red=mat('red',(.27,.02,.025),.9,bump=.3);cream=mat('cream',(.6,.5,.36),.9,bump=.3)
sad=mat('sad',(1,1,1),.95,img=S,scale=(1.6,1.6,1.6),bump=.3);rug=mat('rug',(1,1,1),1,img=S,scale=(.55,.55,.55),bump=.3);brass=mat('brass',(.83,.55,.2),.22,1);floor=mat('floor',(.4,.32,.24),.35);ceil=mat('ceil',(.55,.46,.36),.9);dark=mat('dark',(.03,.025,.02),.6);china=mat('china',(.85,.82,.75),.2);green=mat('green',(.05,.13,.035),.6,noise=.5)
def box(n,loc,size,m,bev=.02,rot=(0,0,0),soft=False):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot);o=bpy.context.object;o.name=n;o.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
    if bev: b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=4
    if soft: s=o.modifiers.new('s','SUBSURF');s.levels=s.render_levels=2
    for f in o.data.polygons: f.use_smooth=True
    return o
def lathe(n,loc,prof,m,k=1):
    v,f=[],[];N=40
    for r,z in prof: v+=[(r*k*math.cos(2*math.pi*i/N),r*k*math.sin(2*math.pi*i/N),z*k) for i in range(N)]
    for j in range(len(prof)-1): f+=[(j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i) for i in range(N)]
    me=C.meshes.new(n);me.from_pydata(v,[],f);o=C.objects.new(n,me);sc.collection.objects.link(o);o.location=loc;me.materials.append(m)
    for p in me.polygons:p.use_smooth=True
    return o
# room: x -3..3, back wall y=3.4, camera at y=-1.6
box('floor',(0,1,-.05),(8,8,.1),floor,0);box('ceiling',(0,1,2.95),(8,8,.1),ceil,0);box('back',(0,3.5,1.45),(8,.2,3),wall,0);box('right',(3.6,1,1.45),(.2,8,3),wall,0);box('behind',(0,-3,1.45),(8,.2,3),wall,0)
box('rug',(0,1.2,.012),(5,3.6,.025),rug,.01)
for x in np.arange(-3.4,3.5,.62): box('beam',(x,1,2.85),(.12,8,.13),wood,.01)
box('rail',(0,3.38,2.35),(7.4,.04,.06),wood,.01);box('dado',(0,3.385,1.02),(7.4,.03,.045),wood,.005)
# left wall with a tall lattice window
wx=-3.3
for y0,y1 in ((-3,.55),(2.55,3.5)): box('l',(wx,(y0+y1)/2,1.45),(.2,y1-y0,3),wall,0)
box('l',(wx,1.55,.3),(.2,2,.6),wall,0);box('l',(wx,1.55,2.65),(.2,2,.5),wall,0)
for y in (.57,1.55,2.53): box('fr',(wx,y,1.5),(.12,.08,1.82),wood,.01)
for z in (.62,2.4,1.95): box('fr',(wx,1.55,z),(.12,2,.08),wood,.01)
for y in np.arange(.66,2.5,.11): box('lt',(wx,y,2.17),(.03,.018,.42),wood,0)
for z in np.arange(2.0,2.4,.1): box('lt',(wx,1.55,z),(.03,1.95,.018),wood,0)
# and one in the back wall, left of him, as a niche with a view
# seats round the walls
def seat(x,y,w,rot=0,cm=red):
    R=Vector((math.cos(rot),math.sin(rot)));P=Vector((-math.sin(rot),math.cos(rot)))
    def at(a,b,z): v=Vector((x,y))+R*a+P*b;return (v.x,v.y,z)
    box('base',at(0,0,.1),(w,.8,.2),wood,.02,(0,0,rot));box('seat',at(0,-.02,.3),(w-.02,.82,.24),cm,.08,(0,0,rot))
    box('backr',at(0,.33,.66),(w-.03,.2,.52),sad,.08,(-.12 if not rot else 0,0,rot))
for x in (-2.35,-1.15,.05,1.25,2.45): seat(x,2.95,1.18)
for y in (1.9,.7,-.5): seat(3.05,y,1.18,-math.pi/2)
for x in (-1.75,.65,1.86): box('arm',(x,2.82,.56),(.22,.6,.3),cream,.09)
for x,r in ((-2.5,.2),(-1.3,-.15),(1.05,.12),(2.3,-.2)): box('cush',(x,2.68,.66),(.46,.17,.44),[cream,sad][int(abs(x)*10)%2],.08,(-.25,0,r))
# niche of shelves with brass
for z in (1.32,1.72,2.12): box('shelf',(1.75,3.28,z),(1.35,.24,.035),wood,.005)
for x in (1.08,2.42): box('side',(x,3.28,1.72),(.04,.24,.86),wood,.005)
D=[(0,0),(.075,0),(.085,.03),(.06,.1),(.04,.17),(.045,.2),(.062,.24),(.05,.27),(.012,.33),(.014,.36),(0,.38)]
def dallah(p,k=1):
    lathe('d',p,D,brass,k);bpy.ops.mesh.primitive_cone_add(radius1=.03*k,radius2=.008*k,depth=.15*k,location=(p[0]-.1*k,p[1],p[2]+.22*k),rotation=(0,-1.0,0));bpy.context.object.data.materials.append(brass)
    bpy.ops.mesh.primitive_torus_add(major_radius=.055*k,minor_radius=.009*k,location=(p[0]+.075*k,p[1],p[2]+.15*k),rotation=(math.pi/2,0,0));bpy.context.object.data.materials.append(brass)
for x,k in ((1.3,.75),(1.62,.95),(1.98,.8),(2.25,.6)): dallah((x,3.25,1.74),k)
V=[(0,0),(.05,0),(.09,.08),(.075,.16),(.03,.22),(.045,.26)]
for x,m,k in ((1.3,china,1),(1.6,green,.9),(2.2,china,1.1)): lathe('v',(x,3.25,2.14),V,m,k)
for i,x in enumerate(np.arange(1.2,1.75,.045)): box('book',(x,3.27,1.45+.01*(i%3)),(.036,.16,.22+.02*(i%3)),[red,dark,cream,green][i%4],.003)
lathe('v',(2.15,3.25,1.34),V,brass,.9)
# framed pictures
for x,w,h in ((-1.05,.62,.8),(-.3,.46,.6)):
    box('fr',(x,3.38,1.85),(w,.04,h),wood,.01);box('pic',(x,3.355,1.85),(w-.1,.02,h-.1),[rug,sad][x>-.5],0)
# low table with coffee
box('top',(-1.55,1.75,.38),(.95,.6,.05),wood,.01)
for a in (-.4,.4):
    for b in (-.22,.22): box('leg',(-1.55+a,1.75+b,.18),(.06,.06,.36),wood,.01)
lathe('tray',(-1.55,1.75,.41),[(0,0),(.26,0),(.29,.03)],brass);dallah((-1.62,1.78,.42),1.1)
for i in range(3): lathe('cup',(-1.42+.1*i,1.66-.03*i,.42),[(0,0),(.02,0),(.036,.055)],china)
# plant by the window
lathe('pot',(-2.7,2.45,.42),[(0,0),(.13,0),(.17,.3),(.15,.3)],brass)
rng=np.random.default_rng(4)
for i in range(26):
    a=rng.uniform(0,6.28);l=rng.uniform(.5,.95);t=rng.uniform(.2,.95)
    bpy.ops.mesh.primitive_plane_add(size=1,location=(-2.7+math.cos(a)*math.sin(t)*l*.55,2.45+math.sin(a)*math.sin(t)*l*.35,.75+math.cos(t)*l*.55),rotation=(0,t,a));o=bpy.context.object;o.scale=(.06,.045,1);o.rotation_euler=(0,t,a);bpy.ops.transform.resize(value=(1,1,1));o.scale=(.07,l*.0+.09,1);o.data.materials.append(green)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.5,segments=12,ring_count=8,location=o.location,rotation=(0,t,a));q=bpy.context.object;q.scale=(.035,.012,l*1.0);q.data.materials.append(green);C.objects.remove(o)
T={'morning':dict(sun=(1,.86,.68),e=14,el=20,az=66,sky=(.75,.85,1),k=4.5,lamp=0,ex=.55),
   'day':dict(sun=(1,.95,.86),e=12,el=34,az=75,sky=(.86,.92,1),k=7,lamp=0,ex=.55),
   'sunset':dict(sun=(1,.42,.13),e=9,el=9,az=62,sky=(.85,.45,.35),k=.8,lamp=26,ex=.35),
   'night':dict(sun=(.3,.42,.8),e=.05,el=30,az=60,sky=(.03,.055,.16),k=.5,lamp=46,ex=.3)}[time_]
# lamps: a floor lamp, a wall lantern, a hanging one
shade=mat('shade',(1,.62,.3),.9,emit=T['lamp']*.13 if T['lamp'] else 0)
lathe('lamp',(2.75,2.35,1.42),[(.2,0),(.13,.3)],shade);lathe('pole',(2.75,2.35,0),[(.14,0),(.14,.02),(.012,.03),(.012,1.5)],brass)
lathe('lantern',(-2.05,3.0,1.72),[(.02,0),(.09,.05),(.1,.2),(.05,.28),(.01,.34)],shade);lathe('ch',(-2.05,3.0,2.06),[(.006,0),(.006,.8)],brass)
def light(p,e,r=.08,c=(1,.62,.3)):
    if e: l=C.lights.new('p','POINT');l.energy=e;l.color=c;l.shadow_soft_size=r;o=C.objects.new('p',l);o.location=p;sc.collection.objects.link(o)
light((2.75,2.35,1.55),T['lamp']);light((-2.05,2.8,1.8),T['lamp']*.4);light((0,-.5,2.6),T['lamp']*.7,.5,(1,.7,.42))
s=C.lights.new('s','SUN');s.energy=T['e'];s.color=T['sun'];s.angle=.03;o=C.objects.new('s',s);el,az=math.radians(T['el']),math.radians(T['az'])
d=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el)*.8+.1,-math.sin(el)));o.rotation_euler=d.to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(o)
a=C.lights.new('win','AREA');a.shape='RECTANGLE';a.size=2;a.size_y=1.8;a.energy=60*T['k'];a.color=T['sky'];o=C.objects.new('win',a);o.location=(-3.6,1.55,1.5);o.rotation_euler=(0,-math.pi/2,0);sc.collection.objects.link(o);o.visible_camera=False
f=C.lights.new('fill','AREA');f.size=3;f.energy=14*T['k'];f.color=[.5+.5*c for c in T['sky']];o=C.objects.new('fill',f);o.location=(0,-2,2.6);o.rotation_euler=(.5,0,0);sc.collection.objects.link(o);o.visible_camera=False
w=C.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(*T['sky'],1);bg.inputs[1].default_value=T['k']
cam=C.cameras.new('c');cam.lens=31;cam.dof.use_dof=True;cam.dof.focus_distance=.95;cam.dof.aperture_fstop=float(sys.argv[6]) if len(sys.argv)>6 else 1.15;o=C.objects.new('c',cam);o.location=(0,-1.55,1.28);o.rotation_euler=(math.radians(90),0,0);sc.collection.objects.link(o);sc.camera=o
sc.render.engine='CYCLES';y=sc.cycles;y.samples=spp;y.use_denoising=True;y.denoiser='OPENIMAGEDENOISE';y.max_bounces=8;y.sample_clamp_indirect=6
sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='AgX';sc.view_settings.exposure=T['ex'];sc.render.image_settings.file_format='PNG';sc.render.threads_mode='AUTO';sc.render.filepath=sys.argv[5];bpy.ops.render.render(write_still=True)
