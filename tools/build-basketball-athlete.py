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
  # Body is retained at exposed areas or covered by colored athletic clothing;
  # a separate loose-fitting tights helper overlays the uniform region.
 elif rangeall(vs,14598,14741):
  a=14598 if vs[0]<14670 else 14670;eye=sum(verts[a:a+72],Vector())/72
  delta=center-eye;mat=8 if delta.y<-.015 and abs(delta.x)<.011 and abs(delta.z)<.010 else 7
 elif rangeall(vs,14742,14991):mat=6
 elif rangeall(vs,14992,15127):mat=10
 elif rangeall(vs,15328,18001):
  mat=region(center)
  if mat not in [1,3,4,5]:continue
  # Original garment seam and waistband trim using the helper's larger surface.
  if mat==3 and .93<center.z<.97:mat=3
  if mat==3 and .50<center.z<.526:mat=2
  if mat==1 and 1.40<center.z<1.42:mat=1
 elif rangeall(vs,18722,19149):
  # Use only the scalp and crown portion of the supplied helper surface.
  if False:mat=6
 if mat is not None:chosen.append((vs,ts,mat))
# Smooth original athletic uniform overlays. These are made for this project;
# they hide triangulated color boundaries on the stock body and have clean hems.
generated={}
def ring_surface(rings,material,trimrings=()):
    # rings: list of functions theta -> xyz in Blender's Z-up coordinates.
    ids2=[];seg=32
    for fn in rings:
        row=[]
        for k in range(seg):
            th=2*math.pi*k/seg
            row.append(len(verts));verts.append(Vector(fn(th)));generated[row[-1]]=True
        ids2.append(row)
    for level in range(len(ids2)-1):
        a,b=ids2[level],ids2[level+1]
        for k in range(seg):
            nxt=(k+1)%seg
            chosen.append(([a[k],a[nxt],b[nxt],b[k]],[-1]*4,2 if level in trimrings else material))
def ellipse(rx,ry,z,cy=-.022,cx=0):return lambda t:(cx+rx*math.cos(t),cy+ry*math.sin(t),z)
# Original sleeveless tank with separate low side armhole and rounded neck.
ring_surface([ellipse(.176,.128,.94),ellipse(.18,.128,.952),ellipse(.165,.125,1.03),ellipse(.151,.122,1.15),ellipse(.185,.135,1.23),lambda t:(.228*math.cos(t),-.026+.116*math.sin(t),1.37-.10*abs(math.cos(t))**2),lambda t:(.223*math.cos(t),-.026+.114*math.sin(t),1.382-.10*abs(math.cos(t))**2)],1,())
# Loose shorts with smoothly circular hems. Underlying tights provide robust coverage.
for side in [-1,1]:
    ring_surface([ellipse(.125,.102,.518, -.022,side*.145),ellipse(.125,.102,.535,-.022,side*.145),ellipse(.127,.112,.68,-.022,side*.125),ellipse(.136,.124,.82,-.022,side*.096),ellipse(.118,.13,.935,-.022,side*.082)],3,(0,))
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
dec=obj.modifiers.new('Mobile mesh optimization','DECIMATE');dec.ratio=.55;dec.use_collapse_triangulate=True
bpy.ops.object.modifier_apply(modifier=dec.name)
mod=obj.modifiers.new('Stock game-engine skin','ARMATURE');mod.object=arm;obj.parent=arm
# No nudity is exported as a separate asset; jersey, shorts, socks, shoes
# are baked material slots with original garment coverage.
# Export skeleton in Y-up glTF and allow the runtime to pick original team colors.
bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);arm.select_set(True);bpy.context.view_layer.objects.active=arm
bpy.ops.export_scene.gltf(filepath=os.environ.get('ATHLETE_OUTPUT','public/assets/tabletop-basketball/athlete.glb'),export_format='GLB',use_selection=True,export_animations=False,export_materials='EXPORT',export_texcoords=False,export_yup=True)
print('ATHLETE',len(mesh.vertices),len(mesh.polygons),len(armd.bones))
