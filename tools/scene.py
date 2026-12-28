# What the scripts that render places behind Chief share: Blender materials, shapes, lights and the camera.
import bpy,math,numpy as np
from mathutils import Vector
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
def light(p,e,r=.08,c=(1,.62,.3)):
    if e: l=C.lights.new('p','POINT');l.energy=e;l.color=c;l.shadow_soft_size=r;o=C.objects.new('p',l);o.location=p;sc.collection.objects.link(o)
def sun(col,e,el,az,angle=.03):
    s=C.lights.new('s','SUN');s.energy=e;s.color=col;s.angle=angle;o=C.objects.new('s',s);el,az=math.radians(el),math.radians(az)
    d=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el)*.8+.1,-math.sin(el)));o.rotation_euler=d.to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(o)
# The view behind him, out of focus as a phone would have it, saved as a picture.
def shoot(out,W,H,spp,ex,at=(0,-1.55,1.28),fstop=1.15,tilt=0,focus=.95):
    cam=C.cameras.new('c');cam.lens=31;cam.dof.use_dof=True;cam.dof.focus_distance=focus;cam.dof.aperture_fstop=fstop;o=C.objects.new('c',cam);o.location=at;o.rotation_euler=(math.radians(90+tilt),0,0);sc.collection.objects.link(o);sc.camera=o
    sc.render.engine='CYCLES';y=sc.cycles;y.samples=spp;y.use_denoising=True;y.denoiser='OPENIMAGEDENOISE';y.max_bounces=8;y.sample_clamp_indirect=6
    sc.render.resolution_x=W;sc.render.resolution_y=H;sc.view_settings.view_transform='AgX';sc.view_settings.exposure=ex;sc.render.image_settings.file_format='PNG';sc.render.threads_mode='AUTO';sc.render.filepath=out;bpy.ops.render.render(write_still=True)
