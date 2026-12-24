"""Render a transparent 12 x 10 character sheet with Blender 4.5 LTS.
blender -b -t 8 --factory-startup --python-exit-code 1 -P artwork/mooncat.py -- desktop/obj/moon [preview]
The four loops meet in the same resting pose. Coordinates are in character space.
"""
import bpy, sys, math
from pathlib import Path
from math import sin,cos,pi,exp,radians
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0]).resolve()
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=14
scene.cycles.use_denoising=True
scene.cycles.max_bounces=3
scene.cycles.use_adaptive_sampling=True
scene.render.film_transparent=True
scene.render.resolution_percentage=100
scene.render.resolution_x=scene.render.resolution_y=144
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.fps=30
scene.render.use_persistent_data=True
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new('Twilight')
scene.world.color=(.52,.54,.76)
def material(name,rgb,rough=.55,emission=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1);m.use_nodes=True
    node=m.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value=(*rgb,1)
    node.inputs['Roughness'].default_value=rough
    if emission:
        node.inputs['Emission Color'].default_value=(*rgb,1)
        node.inputs['Emission Strength'].default_value=emission
    return m
cream=material('Milk',(.95,.89,.79))
white=material('Frost',(1,.98,.95))
plum=material('Periwinkle',(.30,.28,.55))
peach=material('Velvet ears',(1,.30,.30))
rose=material('Nose',(.56,.07,.10))
blush=material('Blush',(1,.35,.29))
ink=material('Ink',(.007,.003,.020),.38)
blue=material('Blue iris',(.015,.13,.31),.32)
gold=material('Bell',(1,.40,.028),.27,.16)
band=material('Ribbon',(.15,.09,.43))
gleam=material('Starlight',(1,.97,.77),.26,2.4)
def group(name,xyz,parent=None):
    node=bpy.data.objects.new(name,None);scene.collection.objects.link(node)
    node.parent=parent;node.location=xyz;return node
def smooth(obj,parent,mat,name,xyz):
    obj.name=name;obj.parent=parent;obj.location=xyz;obj.data.materials.append(mat)
    for p in obj.data.polygons:p.use_smooth=True
    return obj
def ball(parent,name,xyz,r,mat,angle=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=20)
    obj=smooth(bpy.context.object,parent,mat,name,xyz)
    obj.scale=r;obj.rotation_euler.y=radians(angle)
    return obj
def arc(parent,name,points,r,mat):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D'
    c.resolution_u=10;c.bevel_depth=r;c.bevel_resolution=4;c.use_fill_caps=True
    b=c.splines.new('BEZIER');b.bezier_points.add(len(points)-1)
    for v,x in zip(b.bezier_points,points):
        v.co=x;v.handle_left_type=v.handle_right_type='AUTO'
    obj=bpy.data.objects.new(name,c);scene.collection.objects.link(obj)
    obj.parent=parent;c.materials.append(mat);return obj
def ear(parent,side,inner=False):
    verts=[];faces=[];steps=20
    rows=[(0,.0,.12),(.12,.01,.36),(.30,.04,.53),(.57,.11,.41),(.96,.24,.22),(1.13,.30,.12),(1.18,.32,.02)]
    for j,(z,shift,w) in enumerate(rows):
        for i in range(steps):
            a=i*2*pi/steps
            x=shift+w*cos(a)
            verts.append(((.78+x*(.68 if inner else 1))*side,(-.24 if inner else .025)+w*sin(a)*(.35 if inner else .82)+z*.066,.34+z*(.73 if inner else 1)+(.25 if inner else 0)))
            k=j*steps+i
            if j:
                n=j*steps+(i+1)%steps
                face=(k-steps,n-steps,n,k)
                faces.append(face if side==1 else face[::-1])
    mesh=bpy.data.meshes.new('Ear');mesh.from_pydata(verts,[],faces)
    obj=bpy.data.objects.new('Ear',mesh);scene.collection.objects.link(obj)
    smooth(obj,parent,peach if inner else cream,'Ear lining' if inner else 'Ear',(0,0,0))
    sub=obj.modifiers.new('Rounded','SUBSURF');sub.levels=2;sub.render_levels=2
root=group('Bounce',(0,0,0))
cat=group('Turn',(-.16,0,0),root)
head=group('Look',(0,-.045,1.86),cat)
ball(cat,'Body',(0,0,.73),(.78,.59,.77),cream)
ball(cat,'Chest',(0,-.36,.75),(.58,.34,.60),white)
ball(cat,'Collar',(0,-.07,1.06),(.76,.72,.19),band)
ball(cat,'Bell',(0,-.82,.90),(.185,.16,.185),gold)
ball(cat,'Glint',(-.045,-.967,.95),(.042,.018,.042),gleam)
ball(head,'Head',(0,0,0),(1.24,.91,1.04),cream)
eyes=[];lids=[];paws=[]
for s in [-1,1]:
    ear(head,s);ear(head,s,True)
    ball(head,'Tuft',(.24*s,-.58,.74),(.085,.054,.183),plum,16*s)
    ball(head,'Cheek',(.74*s,-.43,-.205),(.50,.33,.435),cream)
    ball(head,'Pink',(.825*s,-.758,-.255),(.17,.042,.092),blush,-7*s)
    ball(head,'Muzzle',(.164*s,-.858,-.32),(.247,.102,.18),white)
    eye=group('Blink',(.51*s,-.81,.02),head)
    eye.rotation_euler.z=radians(16*s)
    eyes.append(eye)
    ball(eye,'Eye',(0,0,0),(.231,.117,.284),ink)
    ball(eye,'Iris',(0,-.081,-.106),(.157,.035,.112),blue)
    ball(eye,'Pupil',(0,-.099,.014),(.156,.039,.204),ink)
    ball(eye,'Sparkle',(-.064,-.14,.103),(.072,.025,.076),gleam)
    ball(eye,'Sparkle',(.078,-.136,-.070),(.029,.015,.029),gleam)
    lids.append(arc(head,'Lid',[(s*.30,-.90,-.04),(s*.50,-.868,.038),(s*.70,-.789,-.044)],.037,ink))
    arc(head,'Smile',[(0,-.972,-.27),(.104*s,-.976,-.36),(.22*s,-.958,-.302)],.024,ink)
    for n in range(2):
        arc(head,'Whisker',[(.98*s,-.59,-.245-.12*n),(1.39*s,-.57,-.15-.26*n)],.018,plum)
    paw=group('Paw',(.55*s,-.56,.43),cat);paws.append(paw)
    ball(paw,'Paw',(0,0,0),(.306,.33,.273),white)
    for n in (-1,0,1):ball(paw,'Toe',(.125*n,-.21,-.035),(.122,.14,.14),white)
ball(head,'Nose',(0,-.966,-.225),(.120,.065,.078),rose)
ball(head,'Tuft',(0,-.667,.735),(.084,.056,.214),plum)
tail=arc(cat,'Tail',[(0,0,0)]*6,.196,plum)
tip=ball(cat,'Tail tip',(0,0,0),(.21,.212,.225),cream)
for v,r in zip(tail.data.splines[0].bezier_points,[.72,.8,.99,1.12,1.14,.99]):v.radius=r
bpy.ops.object.camera_add(location=(0,-10,3.05))
cam=bpy.context.object;scene.camera=cam
cam.data.type='ORTHO';cam.data.ortho_scale=3.98
cam.rotation_euler=(Vector((0,0,1.78))-cam.location).to_track_quat('-Z','Y').to_euler()
def softbox(x,y,z,energy,size,color):
    bpy.ops.object.light_add(type='AREA',location=(x,y,z))
    a=bpy.context.object;a.data.energy=energy;a.data.color=color;a.data.shape='DISK';a.data.size=size
    a.rotation_euler=(Vector((0,0,1.6))-a.location).to_track_quat('-Z','Y').to_euler()
softbox(-3,-4,6,355,4,(1,.88,.79))
softbox(3,-3,3,146,4,(.59,.78,1))
softbox(2,3,5,460,3,(.67,.58,1))
def pose(f):
    a=b=w=t=0
    if 2<=f<=25:a=(f-2)/23
    if 26<=f<=38:b=(f-26)/12
    if 39<=f<=72:w=(f-39)/33
    if 73<=f<=120:t=(f-73)/47
    wave=sin(w*pi);lift=sin(pi*t)**2
    pop=0 if f==1 or f>25 else -3.55*max(0,1-a*2.15)**2+.24*sin(3*pi*a)*(1-a)
    root.location.z=pop+.14*lift
    root.scale.z=1+.045*sin(4*pi*a)*(1-a)-.043*sin(pi*2*t)-.03*lift
    root.scale.x=1-.09*lift
    cat.rotation_euler.z=2*pi*(t-sin(2*pi*t)/(2*pi))
    head.rotation_euler=(radians(4-7*sin(pi*a)+5*wave),radians(-4+15*wave+7*sin(2*pi*a)-11*lift),radians(2+6*sin(w*2*pi)-12*sin(t*2*pi)))
    blink=1-min(1,1.40*sin(pi*b)**4+.95*max(0,sin(2*pi*(a-.13)))**12)
    for i in range(2):
        eyes[i].scale.z=max(.018,blink);lids[i].hide_render=blink>.15
        paws[i].location.z=.43+(.40 if i else .05)*wave+.16*lift
    sw=.46*sin(4*pi*w)*wave+.19*sin(2*pi*a)
    pts=[(.32,.40,.52),(.98,.42,.44),(1.48,.36,.70),(1.68+.15*sw,.37,1.14),(1.67+.45*sw,.42,1.48+.16*sw),(1.52+.54*sw,.50,1.72+.29*sw)]
    for bp,xyz in zip(tail.data.splines[0].bezier_points,pts):bp.co=xyz
    tip.location=pts[-1]
    for obj,attr in [(root,'location'),(root,'scale'),(cat,'rotation_euler'),(head,'rotation_euler'),(tip,'location')]:
        obj.keyframe_insert(data_path=attr,frame=f)
    for e,p,l in zip(eyes,paws,lids):
        for part in e.children:
            part.hide_render=blink<=.15;part.keyframe_insert(data_path='hide_render',frame=f)
        e.keyframe_insert(data_path='scale',frame=f);p.keyframe_insert(data_path='location',frame=f);l.keyframe_insert(data_path='hide_render',frame=f)
    for bp in tail.data.splines[0].bezier_points:bp.keyframe_insert(data_path='co',frame=f)
for f in range(1,121):pose(f)
scene.frame_start=1;scene.frame_end=120
for name,start in [('Rest',1),('Peek',2),('Blink',26),('Tail',39),('Turn',73)]:scene.timeline_markers.new(name,frame=start)
scene.frame_set(1);scene.render.filepath=str(out/'cat-')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Mooncat.blend'),compress=True)
if 'preview' in args:
    scene.render.resolution_percentage=200
    for f in [1,32,55,96]:
        scene.frame_set(f);scene.render.filepath=str(out/('preview-%d.png'%f))
        bpy.ops.render.render(write_still=True)
else:bpy.ops.render.render(animation=True)
