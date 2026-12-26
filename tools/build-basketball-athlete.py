import bpy,json,gzip,math,os
from mathutils import Vector
from collections import defaultdict
from statistics import mean
ROOT=os.environ['MPFB_DATA_DIR']
def readjson(f):return json.load(open(ROOT+'/'+f))
raw=[];uv=[];faces=[]
for line in open(ROOT+'/3dobjs/base.obj'):
 p=line.split()
 if not p:continue
 if p[0]=='v':raw.append(Vector(tuple(map(float,p[1:4]))))
 elif p[0]=='vt':uv.append(tuple(map(float,p[1:3])))
 elif p[0]=='f':
  vs=[];ts=[]
  for x in p[1:]:
   a=x.split('/');vs.append(int(a[0])-1);ts.append(int(a[1])-1 if len(a)>1 and a[1] else -1)
  faces.append((vs,ts))
for name,scale in [(f'{e}-male-young',1/3) for e in ['african','asian','caucasian']]+[('universal-male-young-maxmuscle-averageweight',.65)]:
 for l in gzip.open(ROOT+'/targets/macrodetails/'+name+'.target.gz','rt'):
  p=l.split()
  if len(p)==4:raw[int(p[0])]+=Vector(tuple(float(x)*scale for x in p[1:]))
ground=min(v.y for v in raw[:13380])
verts=[Vector((v.x/10,-v.z/10,(v.y-ground)/10)) for v in raw]
groups=readjson('mesh_metadata/basemesh_vertex_groups.json')
def joint(spec):
 ids=spec.get('vertex_indices') or [i for a,b in groups[spec['cube_name']] for i in range(a,b+1)]
 return sum((verts[i] for i in ids),Vector())/len(ids)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
rigdata=readjson('rigs/standard/rig.game_engine.json')
armd=bpy.data.armatures.new('MPFB53');arm=bpy.data.objects.new('RimRivalsRig',armd);bpy.context.collection.objects.link(arm);bpy.context.view_layer.objects.active=arm;arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,j in rigdata.items():
 b=armd.edit_bones.new(name);b.head=joint(j['head']);b.tail=joint(j['tail']);b.roll=j['roll']
 if (b.tail-b.head).length<.001:b.tail=b.head+Vector((0,0,.01))
for name,j in rigdata.items():
 if j['parent']:armd.edit_bones[name].parent=armd.edit_bones[j['parent']]
bpy.ops.object.mode_set(mode='OBJECT')
mats=[]
for name,color,rough in [
 ('SKIN',(.43,.22,.12,1),.66),('JERSEY',(.55,.04,.09,1),.82),('TRIM',(.95,.65,.12,1),.68),
 ('SHORTS',(.28,.025,.05,1),.8),('SOCKS',(.9,.91,.89,1),.95),('SHOES',(.055,.065,.09,1),.65),
 ('HAIR',(.035,.022,.018,1),.87),('EYEWHITE',(.87,.83,.76,1),.54),('EYEIRIS',(.075,.042,.025,1),.28),
 ('LIPS',(.28,.075,.05,1),.65),('TEETH',(.75,.72,.62,1),.35)]:
 m=bpy.data.materials.new(name);m.diffuse_color=color;m.use_nodes=True;m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=color;m.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=rough;mats.append(m)
def region(v):
 x,y,z=v
 if z<.115: return 5
 if z<.23: return 4
 if .52<z<.96 and abs(x)<.32:return 3
 if .96<=z and z<1.35+.20*min(1,abs(x)/.2) and abs(x)<.215:return 1
 return 0
def rangeall(vs,a,b):return all(a<=i<=b for i in vs)
chosen=[]
for vs,ts in faces:
 center=sum((verts[i] for i in vs),Vector())/len(vs)
 mat=None
 if rangeall(vs,0,13379):
  mat=region(center)
  if mat==5:continue # replaced by the original enclosed athletic shoe below
  # Body is retained at exposed areas or covered by colored athletic clothing;
  # a separate loose-fitting tights helper overlays the uniform region.
 elif rangeall(vs,14598,14741):
  a=14598 if vs[0]<14670 else 14670;eye=sum(verts[a:a+72],Vector())/72
  delta=center-eye;mat=8 if delta.y<-.015 and abs(delta.x)<.011 and abs(delta.z)<.010 else 7
 elif rangeall(vs,14742,14991):mat=6
 elif rangeall(vs,14992,15127):mat=10
 if mat is not None:chosen.append((vs,ts,mat))
# Seamless continuous body surface with a tailored athletics silhouette.
# The uniform is baked into contiguous material slots; the runtime additionally
# uses continuous bind-space projection for smooth collars, hems and print.
# No duplicated body/tights or floating rings, which caused clothing intersections.
def smoothstep(lo,hi,v):
    t=max(0,min(1,(v-lo)/(hi-lo)));return t*t*(3-2*t)
for i in range(13380):
    v=verts[i];x,y,z=v
    # Shorts are slightly relaxed away from the thighs, with a full leg opening.
    w=smoothstep(.48,.52,z)*(1-smoothstep(.91,1.00,z))*(1-smoothstep(.27,.34,abs(x)))
    if w:
        cx=(1 if x>=0 else -1)*(.11+.042*(1-smoothstep(.52,.85,z)))
        v.x+=.45*w*(x-cx);v.y+=.43*w*(y+.022)
        drape=smoothstep(.73,.80,z)*(1-smoothstep(.91,.97,z))*(1-smoothstep(.045,.12,abs(x)))
        if y<-.02:v.y=min(v.y,v.y+drape*(-.14-v.y))
    # Slightly padded shoes with flat soles and a wider toe box.
    shoe=1-smoothstep(.10,.145,z)
    if shoe and abs(x)<.36:
        cx=(1 if x>=0 else -1)*.13
        v.x+=.15*shoe*(x-cx);v.y-=.013*shoe
        v.z=max(0,z+.007*shoe)
generated={}
# Closed original sneaker loft around the stock foot; no individual exposed
# toe topology. Each ring is weighted to the nearby foot/ball bones.
for side in [-1,1]:
    rows=[];seg=40
    for h,rx,ry,cy in [(0.006,.061,.135,-.093),(.022,.069,.141,-.093),(.037,.069,.142,-.093),(.063,.066,.139,-.088),(.100,.055,.104,-.065),(.143,.046,.055,-.020),(.147,.043,.049,-.020)]:
        row=[]
        for k in range(seg):
            th=2*math.pi*k/seg
            # Broader toe-box and flatter sole than the anatomical foot.
            xx=side*.216+rx*math.cos(th);yy=cy+ry*math.sin(th)
            row.append(len(verts));verts.append(Vector((xx,yy,h)));generated[row[-1]]=True
        rows.append(row)
    for level in range(len(rows)-1):
        a,b=rows[level],rows[level+1]
        for k in range(seg):
            k2=(k+1)%seg;chosen.append(([a[k],a[k2],b[k2],b[k]],[-1]*4,5))
    chosen.append((list(reversed(rows[0])),[-1]*seg,5))
ids=sorted({i for vs,ts,mat in chosen for i in vs});idmap={old:i for i,old in enumerate(ids)}
mesh=bpy.data.meshes.new('UniformedAthlete');mesh.from_pydata([verts[i] for i in ids],[],[[idmap[i] for i in vs] for vs,_,_ in chosen]);mesh.update()
obj=bpy.data.objects.new('UniformedAthlete',mesh);bpy.context.collection.objects.link(obj)
for m in mats:mesh.materials.append(m)
u=mesh.uv_layers.new(name='UVMap')
for poly,(_,tis,mat) in zip(mesh.polygons,chosen):
 poly.material_index=mat;poly.use_smooth=True
 for li,ti in zip(poly.loop_indices,tis):
  if ti>=0:u.data[li].uv=uv[ti]
weights=readjson('rigs/standard/weights.game_engine.json')['weights']
used=defaultdict(float)
from mathutils.kdtree import KDTree
kd=KDTree(13380)
for idx in range(13380):kd.insert(verts[idx],idx)
kd.balance()
gen_near={}
for idx in generated:
    co,near,d=kd.find(verts[idx]);gen_near.setdefault(near,[]).append(idx)

for name,entries in weights.items():
 g=obj.vertex_groups.new(name=name)
 for idx,w in entries:
  if idx in idmap and w>0:g.add([idmap[idx]],w,'REPLACE');used[idx]+=w
  if w>0:
   for gen in gen_near.get(idx,[]):
    g.add([idmap[gen]],w,'REPLACE');used[gen]+=w
# Guarantee helper geometry inherits reasonable skin weights when absent.
for i in ids:
 if used[i]>0:continue
 nearest=min((b for b in armd.bones if not b.name=='Root'),key=lambda b:(b.head_local-verts[i]).length)
 obj.vertex_groups[nearest.name].add([idmap[i]],1,'REPLACE')
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
dec=obj.modifiers.new('Mobile mesh optimization','DECIMATE');dec.ratio=.83;dec.use_collapse_triangulate=True
bpy.ops.object.modifier_apply(modifier=dec.name)
# Three independent fictional face composites using the official CC0 MPFB
# sculpt targets. Transfer their displacement onto the optimized clothed mesh
# after decimation, preserving the same skeleton/skin weights. Keep the scalp
# edge stable for original hairstyles and the neck stable for the stock rig.
face_composites={
 'angular':[('head/head-square',.53),('chin/chin-bones-incr',.45),('chin/chin-prominent-incr',.38),('nose/nose-scale-depth-incr',.48),('mouth/mouth-upperlip-volume-decr',.28)],
 'rounded':[('head/head-round',.42),('chin/chin-width-incr',.62),('nose/nose-width2-incr',.68),('mouth/mouth-upperlip-volume-incr',.35),('mouth/mouth-scale-horiz-incr',.30)],
 'long':[('head/head-rectangular',.38),('chin/chin-height-incr',.53),('nose/nose-scale-vert-incr',.55),('nose/nose-width2-decr',.36),('mouth/mouth-scale-horiz-decr',.37)]
}
face_indices=[i for i in ids if i not in generated and verts[i].z>1.45]
face_tree=KDTree(len(face_indices))
for i in face_indices:face_tree.insert(verts[i],i)
face_tree.balance()
basis=obj.shape_key_add(name='Basis',from_mix=False)
for name,parts in face_composites.items():
    delta={}
    for path,strength in parts:
        for l in gzip.open(ROOT+'/targets/'+path+'.target.gz','rt'):
            v=l.split()
            if len(v)==4:
                k=int(v[0]);dx,dy,dz=map(float,v[1:]);d=Vector((dx/10,-dz/10,dy/10))*strength
                if k in delta:delta[k]+=d
                else:delta[k]=d
    key=obj.shape_key_add(name=name,from_mix=False);changed=0
    for i,v in enumerate(obj.data.vertices):
        co=v.co
        if co.z<1.47 or co.z>1.73:continue
        w=smoothstep(1.47,1.51,co.z)*(1-smoothstep(1.67,1.73,co.z))
        # KD interpolation is exact on retained vertices, smooth on edge-collapse
        # positions that no longer match the original base topology.
        nearby=face_tree.find_n(co,3);tot=0.;d=Vector((0,0,0))
        for _,idx,distance in nearby:
            k=1/(distance*distance+1e-7);tot+=k;d+=delta.get(idx,Vector((0,0,0)))*k
        if tot and d.length>1e-7:key.data[i].co=co+d*(w/tot);changed+=1
    print('FACE MORPH',name,changed)
mod=obj.modifiers.new('Stock game-engine skin','ARMATURE');mod.object=arm;obj.parent=arm
# No nudity is exported as a separate asset; jersey, shorts, socks, shoes
# are baked material slots with original garment coverage.
# Export skeleton in Y-up glTF and allow the runtime to pick original team colors.
bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);arm.select_set(True);bpy.context.view_layer.objects.active=arm
bpy.ops.export_scene.gltf(filepath=os.environ.get('ATHLETE_OUTPUT','public/assets/tabletop-basketball/athlete.glb'),export_format='GLB',use_selection=True,export_animations=False,export_materials='EXPORT',export_texcoords=False,export_yup=True)
print('ATHLETE',len(mesh.vertices),len(mesh.polygons),len(armd.bones))
