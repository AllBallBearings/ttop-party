#!/usr/bin/env python3
"""Author Crashout's alternate vehicle asset pack (RCV1).
Source body contours are the repository owner's existing COV2-derived meshes.
Rebuild original wheel, running gear, plate and engine detail; preserve separate
body panel topology for physically meaningful localized damage in the renderer.
No external models, photographs, brand marks, or textures.
"""
from pathlib import Path
from collections import defaultdict
from math import sin, cos, pi, sqrt
import struct, gzip

ROOT = Path(__file__).resolve().parents[1]
OUT=ROOT/'public/assets/crashout-real'
SRC=ROOT/'public/assets/crashout'
# widths/lengths from crashoutCourses.js; y lift from original authored meshes.
SPECS = {
 'PlayerMuscle':(1.88,4.46,.56,5), 'Player':(1.82,4.35,.56,6),
 'PlayerBmw':(1.84,4.38,.56,10),'PlayerSuv':(1.96,4.58,.56,6),
 'Sedan':(1.70,4.15,.44,8),'Van':(1.83,4.45,.44,5),
 'Pickup':(1.86,4.65,.44,6),'Hatch':(1.60,3.65,.44,5),
 'Bus':(2.30,7.40,1.45,8),'Tanker':(2.30,8.00,1.55,8)
}
# Material roles 0–14 preserved from original body; 15–25 authored here.
TIRE,SIDEWALL,GROOVE,ROTOR,RIM,HUB,CALIPER,ENGINE,GRILLE,LENS,GASKET=range(15,26)
PI2=2*pi

def normal(v):
 s=sqrt(sum(x*x for x in v)) or 1
 return tuple(x/s for x in v)
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def sub(a,b): return tuple(x-y for x,y in zip(a,b))
def mix(a,b,t): return tuple(x+(y-x)*t for x,y in zip(a,b))

class Model:
 def __init__(self):
  self.verts=[];self.faces=[];self.parts=[(0,(0,0,0))]
  self.partsByKey={(0,(0,0,0)):0}
 def part(self,kind,pivot):
  key=(kind,tuple(round(v,3) for v in pivot))
  if key not in self.partsByKey:
   self.partsByKey[key]=len(self.parts);self.parts.append(key)
  return self.partsByKey[key]
 def v(self,p,n,r,part=0):
  i=len(self.verts);self.verts.append((p,normal(n),r,part));return i
 def f(self,a,b,c):
  # Establish winding consistent with the authored vertex normals.
  A,an,_,_=self.verts[a]; B,bn,_,_=self.verts[b]; C,cn,_,_=self.verts[c]
  direction=cross(sub(B,A),sub(C,A))
  if sum(x*(y+z+w) for x,y,z,w in zip(direction,an,bn,cn))<0:b,c=c,b
  self.faces.append((a,b,c))
 def quad(self,coords,r,part=0):
  n=normal(cross(sub(coords[1],coords[0]),sub(coords[2],coords[0])))
  v=[self.v(p,n,r,part) for p in coords]
  self.f(*v[:3]);self.f(v[0],v[2],v[3])
 def box(self,c,dim,role,part=0):
  x,y,z=c;a,b,d=(w/2 for w in dim)
  p=[(x+sx*a,y+sy*b,z+sz*d) for sx,sy,sz in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
  for ids in [(0,3,2,1),(4,5,6,7),(0,4,7,3),(1,2,6,5),(0,1,5,4),(3,7,6,2)]:self.quad([p[i] for i in ids],role,part)
 def lathe(self,c,profile,role,part=0,steps=44):
  # Wheel-axis X. A continuously curved section profile with analytic normals.
  rings=[]
  for j,(ax,r) in enumerate(profile):
   p0=profile[max(j-1,0)];p1=profile[min(j+1,len(profile)-1)]
   dx,dr=p1[0]-p0[0],p1[1]-p0[1]
   ring=[]
   for k in range(steps):
    t=PI2*k/steps;u,v=cos(t),sin(t)
    ring.append(self.v((c[0]+ax,c[1]+r*u,c[2]+r*v),(-dr,dx*u,dx*v),role,part))
   rings.append(ring)
  for a,b in zip(rings,rings[1:]):
   for k in range(steps):
    v=(k+1)%steps; self.f(a[k],a[v],b[v]);self.f(a[k],b[v],b[k])
 def rim_spoke(self,c,side,out,r0,r1,angle,width0,width1,role,part,twist=.12):
  # Tapered forged spoke with a bevel, not a flat radial disk.
  def p(a,r,x):return (c[0]+side*x,c[1]+r*cos(a),c[2]+r*sin(a))
  z0,z1=width0/2/r0,width1/2/r1
  coords=[p(angle-z0,r0,out-.014),p(angle+z0,r0,out-.014),p(angle+twist+z1,r1,out),p(angle+twist-z1,r1,out)]
  front=[mix(q,tuple(sum(v[i] for v in coords)/4 for i in range(3)),.14) for q in coords]
  front=[(q[0]+side*.018,q[1],q[2]) for q in front]
  if side<0:coords.reverse();front.reverse()
  self.quad(front,role,part)
  for j in range(4):self.quad([coords[j],coords[(j+1)%4],front[(j+1)%4],front[j]],role,part)
 def write(self,path):
  count=len(self.verts);assert count<65536 and len(self.parts)<256
  header=struct.pack('<4sIII',b'RCV1',count,len(self.faces)*3,len(self.parts))
  body=bytearray(header)
  for kind,p in self.parts:body.extend(struct.pack('<B3h',kind,*(round(x*1000) for x in p)))
  # packed positions (mm), normals 8-bit, role, component ID.
  for p,n,r,k in self.verts:body.extend(struct.pack('<3h3bBB',*(round(x*1000) for x in p),*(max(-127,min(127,round(x*127))) for x in n),r,k))
  for t in self.faces:body.extend(struct.pack('<3H',*t))
  path.with_suffix('.rcv.gz').write_bytes(gzip.compress(body,compresslevel=9,mtime=0))
  print(path.name, count, len(self.faces),len(self.parts),len(body))

def wheel(m,c,r,w,side,kind,nsp,heavy=False,suv=False,detail=True):
 part=m.part(kind,c); o=w*.50; steps=56 if detail else 32
 m.lathe(c,[(-o,r*.66),(-o,r*.72),(-o-.002,r*.81),(-w*.37,r*.94),(-w*.27,r),(-w*.12,r*1.008),(w*.12,r*1.008),(w*.27,r),(w*.37,r*.94),(o+.002,r*.81),(o,r*.72),(o,r*.66)],TIRE,part,steps)
 # Outer-side embossed radial sidewall bands; tiny edge/rim lip chamfers.
 m.lathe(c,[(side*(o+.003),r*.73),(side*(o+.004),r*.742),(side*(o+.003),r*.756)],SIDEWALL,part,steps)
 m.lathe(c,[(side*(o+.001),r*.81),(side*(o+.003),r*.824),(side*(o+.002),r*.84)],SIDEWALL,part,steps)
 # Longitudinal ribs and herringbone slots follow the rubber crown.
 for ax in [-w*.22,0,w*.22]:
  m.lathe(c,[(ax-.008,r*1.009),(ax+.008,r*1.009)],GROOVE,part,steps)
 def p(ax,a):
  rr=r*(1.010 if abs(ax)<w*.30 else .97)
  return c[0]+ax,c[1]+rr*cos(a),c[2]+rr*sin(a)
 for k in range(34 if detail else 20):
  a=PI2*k/(34 if detail else 20)
  for s in [-1,1]:
   for ax0,ax1,ang in [(s*.025*w,s*.22*w,.085),(s*.22*w,s*.37*w,-.048)]:
    m.quad([p(ax0,a),p(ax1,a+ang),p(ax1,a+ang+.023),p(ax0,a+.023)],GROOVE,part)
 # Rim barrel and outer lip.
 m.lathe(c,[(-o*.74,r*.675),(o*.74,r*.675),(o*.91,r*.68),(o*.99,r*.67),(o*.99,r*.615),(o*.75,r*.60)],RIM,part,steps)
 # Brake rotor sits behind the forged wheels; dark solid center and aluminum hub.
 m.lathe(c,[(side*o*.20,0.005),(side*o*.20,r*.48),(side*o*.25,r*.505),(side*o*.30,r*.48),(side*o*.30,.005)],ROTOR,part,48)
 m.lathe(c,[(side*o*.55,.005),(side*o*.55,r*.22),(side*o*.84,r*.22),(side*o*.90,r*.17),(side*o*.90,.005)],HUB,part,40)
 # Ventilation slots are not a repeating gray octagon.
 for k in range(20 if detail else 0):
  a=k*PI2/20; rr=r*.427
  p0=(c[0]+side*o*.308,c[1]+rr*cos(a),c[2]+rr*sin(a))
  m.lathe(p0,[(-.002,0.006),(+.001,0.006)],GROOVE,part,8)
 # Heavy haul steel wheel: recessed dish, lug ring and eight vent recesses.
 if heavy:
  m.lathe(c,[(side*o*.64,r*.14),(side*o*.66,r*.33),(side*o*.87,r*.51),(side*o*.88,r*.61)],RIM,part,steps)
  for k in range(8):
   a=k*PI2/8;rr=r*.43
   d=(c[0]+side*o*.89,c[1]+rr*cos(a),c[2]+rr*sin(a))
   m.lathe(d,[(-.003,r*.074),(.004,r*.074),(.006,.005)],HUB,part,12)
 else:
  # Tapered forged spokes per original wheel design.
  for k in range(nsp):
   a=k*PI2/nsp
   m.rim_spoke(c,side,o*.86,r*.19,r*.62,a,r*.12,r*.10,HUB if suv else RIM,part,.16)
   if detail and nsp==6:m.rim_spoke(c,side,o*.85,r*.23,r*.61,a+.21,r*.087,r*.07,RIM,part,-.06)
 # Center cap and individual lug nuts.
 m.lathe(c,[(side*o*.90,.005),(side*o*.92,r*.105),(side*o*.97,r*.115),(side*o*.99,.005)],RIM,part,32)
 for k in range(6 if nsp!=5 else 5):
  a=k*PI2/(6 if nsp!=5 else 5);rr=r*.155
  d=(c[0]+side*o*.93,c[1]+rr*cos(a),c[2]+rr*sin(a))
  m.lathe(d,[(-.012,r*.034),(.012,r*.034),(.015,r*.023),(.015,.005)],RIM,part,8)
 if not heavy:
  # Fixed caliper (its separate component follows caster/damage but not wheel spin).
  cal=m.part(kind+8,c)
  a=2.2; p0=(c[0]+side*o*.48,c[1]+r*.45*cos(a),c[2]+r*.45*sin(a))
  m.box(p0,(w*.30,r*.29,r*.20),CALIPER,cal)

def classify(vs,role,L,W,r,body_height,mod):
 x,y,z=[(min(p[i] for p in vs),max(p[i] for p in vs)) for i in range(3)]
 c=tuple((a+b)/2 for a,b in [x,y,z]);dx=x[1]-x[0];dy=y[1]-y[0];dz=z[1]-z[0]
 front=c[2]<0
 # Actual components have separate indexed panels in the source.
 if role in [0,2,3,6,9,10,11,12,13,14] and abs(c[2])>L*.413 and dz<L*.23 and dy<1.1:
  return (3 if front else 4,(0,c[1],c[2]+(.15 if front else -.15)))
 if mod not in ('Bus','Tanker'):
  if role in [0,2] and len(vs)>100 and dx>W*.6 and dy<.44 and dz>L*.16 and c[2]<-L*.27 and y[0]>r*.90:
   return (1,(0,y[0],z[1]-.04))
  if role==0 and len(vs)>100 and dx>W*.58 and dy<.32 and dz>L*.09 and c[2]>L*.28 and y[0]>r:
   return (2,(0,y[0],z[0]+.04))
  if role==0 and len(vs)>80 and dx<W*.32 and abs(c[0])>W*.31 and abs(c[2])<L*.19 and dy>.35 and dz>.46:
   return (5 if c[0]<0 else 6,(c[0]*.93,c[1],z[0]+.05))
  if role==0 and dx<W*.38 and abs(c[0])>W*.31 and abs(c[2])>L*.22 and dy>.35 and dz>.55:
   return (7 if c[0]<0 else 8,(c[0]*.88,c[1],c[2]))
 return (0,(0,0,0))

FONT={
 'A':["01110","10001","10001","11111","10001","10001","10001"],
 'C':["01111","10000","10000","10000","10000","10000","01111"],
 'R':["11110","10001","10001","11110","10100","10010","10001"],
 'S':["01111","10000","10000","01110","00001","00001","11110"],
 'H':["10001","10001","10001","11111","10001","10001","10001"],
 '0':["01110","10001","10011","10101","11001","10001","01110"],
 '1':["00100","01100","00100","00100","00100","00100","01110"],
 '2':["01110","10001","00001","00010","00100","01000","11111"],
 '3':["11110","00001","00001","01110","00001","00001","11110"],
 '4':["00010","00110","01010","10010","11111","00010","00010"],
 '5':["11111","10000","10000","11110","00001","00001","11110"],
 '6':["01110","10000","10000","11110","10001","10001","01110"],
 '7':["11111","00001","00010","00100","01000","01000","01000"],
 '8':["01110","10001","10001","01110","10001","10001","01110"],
 '9':["01110","10001","10001","01111","00001","00001","01110"]
}
def plate(m,coords,part,label):
 if len(coords)<4:return
 ymin,ymax=min(p[1] for p in coords),max(p[1] for p in coords)
 xmin,xmax=min(p[0] for p in coords),max(p[0] for p in coords)
 zmin,zmax=min(p[2] for p in coords),max(p[2] for p in coords)
 front=(zmax+zmin)<0; side=-1 if front else 1
 # Letter pixels combine into the asset's single PBR draw, with no floating texture.
 yc=(ymin+ymax)/2; xc=(xmin+xmax)/2
 if xmax-xmin<.15 or ymax-ymin<.055:return
 z=(zmin if front else zmax)+side*.004
 unit=min((xmax-xmin)*.80/(len(label)*6),(ymax-ymin)*.68/7)
 x0=xc-len(label)*6*unit/2;y0=yc+3.5*unit
 for q,ch in enumerate(label if not front else label[::-1]):
  rows=FONT.get(ch)
  if not rows:continue
  for j,row in enumerate(rows):
   for i,on in enumerate(row if not front else row[::-1]):
    if on=='1':
     x=x0+(q*6+i)*unit;y=y0-j*unit
     points=[(x,y,z),(x+unit*.91,y,z),(x+unit*.91,y-unit*.91,z),(x,y-unit*.91,z)]
     if not front:points.reverse()
     m.quad(points,23,part)

def build(mod,idx):
 W,L,lift,nsp=SPECS[mod]
 lift -= .19 if mod in ('Bus','Tanker') else .042 if mod=='PlayerSuv' else .085
 data=(SRC/(mod+'.bin')).read_bytes()
 n,r,track,tyre=struct.unpack_from('<I3f',data,0)
 r += .094 if mod in ('Bus','Tanker') else .042 if mod=='PlayerSuv' else .035
 vertices=[struct.unpack_from('<3hB3b',data,16+i*10) for i in range(n)]
 faces=list(struct.iter_unpack('<3H',data[16+n*10:]))
 # Scale the source horizontally to collision dimensions, not toy proportions.
 # Mirrors can extend beyond nominal width; use large body surfaces for measured width.
 source_half=max(abs(v[0])/1000 for v in vertices if v[3]==0)
 sx=W/(source_half*2);sl=L/(max(abs(v[2])/1000 for v in vertices)*2)
 pts=[(v[0]*sx/1000,v[1]/1000+lift,v[2]*sl/1000) for v in vertices]
 norms=[normal((v[4]/sx,v[5],v[6]/sl)) for v in vertices]
 # Recover disconnected original components without welding material seams.
 root=list(range(n))
 def find(i):
  while i!=root[i]:
   root[i]=root[root[i]];i=root[i]
  return i
 def union(a,b):root[find(a)]=find(b)
 for a,b,c in faces:union(a,b);union(a,c)
 mp={}
 for i,v in enumerate(vertices):
  k=v[:4]
  if k in mp:union(i,mp[k])
  else:mp[k]=i
 groups=defaultdict(list)
 for i in range(n):groups[find(i)].append(i)
 m=Model()
 kparts={}
 for k,ids in groups.items():
  v=[pts[i] for i in ids];role=vertices[ids[0]][3]
  ctype,pivot=classify(v,role,L,W,r,lift,mod)
  kparts[k]=m.part(ctype,pivot)
 for i,v in enumerate(vertices):m.v(pts[i],norms[i],v[3],kparts[find(i)])
 # Preserve source winding and authored panel boundaries.
 for tri in faces:m.f(*tri)
 # Add genuinely modeled wheel assemblies. Wheel axes measured from authored arches.
 axes=(-L*.312,L*.312)
 if mod=='Tanker':axes=(-L*.375,L*.24,L*.375)
 for k,z in enumerate(axes):
  for side in (-1,1):
   wheel(m,(side*(track*sx+.045),r,z),r,tyre*sx,side,16+2*k+(side>0),nsp,mod in ('Bus','Tanker'),mod=='PlayerSuv',mod.startswith('Player'))
 # Engine bay and sacrificial crash rails only visible after the hood separates.
 if mod not in ('Bus','Tanker'):
  front=-L*.32
  # Height stays below the source hood; engine silhouettes become visible after folding.
  hoodY=min((pts[i][1] for i in range(n) if m.parts[m.verts[i][3]][0]==1),default=.78)
  engineY=max(r*.80,min(hoodY-.16,.62))
  m.box((0,engineY,front),(W*.44,.22,L*.16),ENGINE)
  m.box((0,engineY+.13,front),(W*.31,.075,L*.095),HUB)
  for i in range(7):
   m.box((0,engineY+.177,front+(i-3)*L*.011),(W*.28,.018,.016),ENGINE)
  for side in (-1,1):
   m.box((side*W*.31,r*.92,front),(W*.085,.16,L*.27),ENGINE)
   m.box((side*W*.22,engineY-.08,front),(W*.1,.15,L*.15),7)
  radZ=-L*.43
  m.box((0,engineY-.055,radZ),(W*.65,.20,.07),GRILLE)
  for i in range(8):m.box((0,engineY-.142+i*.021,radZ-.041),(W*.61,.007,.011),ENGINE)
 # Authored license plates: place recessed gaskets, metallic face, raised type
 # and mounting bolts at the actual outer bumper surface, not behind the body.
 for side in (-1,1):
  pids=[i for i,v in enumerate(vertices) if v[3]==14 and side*pts[i][2]>0]
  if not pids:continue
  cy=sum(pts[i][1] for i in pids)/len(pids)
  pw=.38 if mod in ('Bus','Tanker') else .31
  ph=.107
  near=[side*q[2] for i,q in enumerate(pts) if vertices[i][3] in (0,2,6,9,10,14) and abs(q[0])<pw*.58 and abs(q[1]-cy)<ph*.7 and side*q[2]>L*.3]
  z=side*((max(near) if near else max(side*pts[i][2] for i in pids))+.008)
  part=kparts[find(pids[0])]
  m.box((0,cy,z),(pw+.028,ph+.028,.016),GASKET,part)
  m.box((0,cy,z+side*.013),(pw,ph,.012),14,part)
  coords=[(-pw/2,cy-ph/2,z+side*.019),(pw/2,cy+ph/2,z+side*.019),(-pw/2,cy+ph/2,z+side*.019),(pw/2,cy-ph/2,z+side*.019)]
  plate(m,coords,part,f"CR{idx+21}")
  for x in [-pw*.42,pw*.42]:m.box((x,cy+ph*.37,z+side*.023),(.012,.009,.005),9,part)
 # Additional compacted rear detail on muscle, with individually segmented red lenses.
 if mod=='PlayerMuscle':
  z=L*.487; part=m.part(4,(0,.485,z-.15))
  m.box((0,.585,z),(W*.19,.15,.012),GRILLE,part)
  for side in (-1,1):
   for i in range(3):
    x=side*(W*.22+i*W*.07)
    m.box((x,.595,z+.021),(W*.062,.11,.019),12,part)
    for j in range(3):m.box((x,.56+j*.032,z+.033),(W*.048,.007,.003),LENS,part)
 if mod=='Tanker':
  # Original utility cab: stacked metal louvers and attached amber side reflectors.
  z=-L*.465
  m.box((0,1.15,z),(W*.49,.72,.055),GRILLE)
  for j in range(13):m.box((0,.83+j*.05,z-.036),(W*.47,.013,.018),10)
  for side in (-1,1):
   x=side*W*.48
   m.box((x,.62,-L*.15),(W*.085,.12,L*.18),ENGINE)
   for j in range(8):m.box((x,.694,-L*.22+j*L*.02),(W*.08,.008,.026),GRILLE)
   for z in (-L*.04,L*.15,L*.37):m.box((side*W*.492,.76,z),(.025,.064,.13),13)
   # Hazard placard (generic, no carrier branding), riveted to the side.
   p=(side*W*.435,1.82,L*.22);d=.22
   verts=[(p[0],p[1]+d,p[2]),(p[0],p[1],p[2]+d),(p[0],p[1]-d,p[2]),(p[0],p[1],p[2]-d)]
   if side<0:verts.reverse()
   m.quad(verts,13)
 if mod=='Bus':
  for side in (-1,1):
   x=side*W*.498
   z=L*.28
   m.box((x,1.08,z),(.017,.32,L*.12),GRILLE)
   for j in range(7):m.box((x+side*.012,.94+j*.041,z),(.009,.012,L*.117),10)
   for pz in (-L*.34,-L*.06,L*.18,L*.37):m.box((side*W*.5,1.07,pz),(.022,.055,.14),13)
 # Save independently packaged application asset.
 m.write(OUT/(mod+'.rcv'))

if __name__=='__main__':
 OUT.mkdir(parents=True,exist_ok=True)
 for idx,mod in enumerate(SPECS):build(mod,idx)
