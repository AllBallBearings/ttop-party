#!/usr/bin/env python3
"""Original deterministic procedural city surface atlas (no third-party imagery).
Run: python tools/build-crashout-city-textures.py (Pillow and NumPy).
Atlas tiles combine aggregate, cracks, masonry, weathering, painted markings,
window reflection tint, height-derived tangent normals, roughness and metalness.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

N=256
rng=np.random.default_rng(20261228)
y,x=np.mgrid[0:N,0:N].astype(float)
def noise(size):
    a=(rng.random((size,size))*255).astype('uint8')
    return np.asarray(Image.fromarray(a).resize((N,N),Image.Resampling.BICUBIC)).astype(float)/127.5-1
def fnoise():
    return noise(3)*.61+noise(11)*.31+noise(37)*.16+noise(95)*.12
def rgb(base,field,amp=1):
    return np.clip(np.array(base)[None,None,:]+field[:,:,None]*amp,0,255)
def aggregate(base, amp, speck=18):
    f=fnoise(); n=rng.normal(0,1,(N,N))
    c=rgb(base,f,amp)+n[:,:,None]*speck
    return c, f*.7+n*.06
def crack_mask(num=3):
    im=Image.new('L',(N,N))
    d=ImageDraw.Draw(im)
    for j in range(num):
        px,py=rng.uniform(0,N,2); heading=rng.uniform(0,6.28)
        points=[(px,py)]
        for k in range(14):
            heading+=rng.uniform(-.5,.5)
            px+=np.cos(heading)*rng.uniform(7,16);py+=np.sin(heading)*rng.uniform(7,16)
            points.append((px,py))
        d.line(points,fill=int(rng.uniform(120,235)),width=int(rng.integers(1,3)))
    return np.asarray(im).astype(float)/255

tiles=[]
def add(c,h,rough,metal=0):
    c=np.clip(c,0,255)
    if np.ndim(rough)==0: rough=np.full((N,N),rough)
    if np.ndim(metal)==0: metal=np.full((N,N),metal)
    dy,dx=np.gradient(h)
    nx=-dx*1.9;ny=dy*1.9;nz=np.ones_like(nx);mag=np.sqrt(nx**2+ny**2+nz**2)
    normals=np.stack((nx/mag,ny/mag,nz/mag),-1)*127.5+127.5
    p=np.stack((np.full((N,N),255),rough*255,metal*255),-1)
    tiles.append((c,normals,p))

# 0 weathered asphalt: compressed small aggregate and seal lines, not painted grey
c,h=aggregate((79,81,80),13,13)
for j in range(540):
    a,b=rng.integers(1,N-2,2);v=rng.uniform(-22,38);c[b:b+1,a:a+2]+=v
cracks=crack_mask(2)
c-=cracks[:,:,None]*29;h-=cracks*.34
add(c,h,.91+.07*fnoise())
# 1 sidewalk concrete slabs: troweled texture and expansion joints
c,h=aggregate((159,154,145),25,8)
joint=(np.minimum(np.minimum(x,N-1-x),np.minimum(y,N-1-y))<2).astype(float)
c-=joint[:,:,None]*52;h-=joint*.5
cr=crack_mask(1);c-=cr[:,:,None]*30;h-=cr*.24
add(c,h,.84+.08*fnoise())
# 2 red/brown brick running bond
row=np.floor(y/32);qx=(x+row%2*32)%64
joint=(np.minimum(qx,64-qx)<2)|(np.minimum(y%32,32-y%32)<2)
variation=np.zeros_like(x)
for a in range(8):
    for b in range(5):
        mask=(row==a)&(np.floor((x+(a%2)*32)/64)==b)
        variation[mask]=rng.uniform(-22,22)
c=rgb((151,86,66),variation+fnoise()*17+rng.normal(0,7,(N,N)))
c[joint]=np.array([129,120,106])+rng.normal(0,6,(joint.sum(),1))
add(c,np.where(joint,-.5,.45)+fnoise()*.22,.84+.08*fnoise())
# 3 limestone panel: individual slabs, streaks
c,h=aggregate((188,176,155),21,5)
join=((x%128<2)|(y%128<2)).astype(float)
c-=join[:,:,None]*45;h-=join*.35
streak=noise(22).mean(axis=0)[None,:]*((y/N)**.8)*10
c+=streak[:,:,None];add(c,h,.78+.1*fnoise())
# 4 architectural glass, non-uniform reflections / shadow bands and micro grime
grad=1-y/N
stripe=np.exp(-((y-106-0.16*x)/32)**2)*.6
cloud=fnoise()*.13
val=grad*.5+stripe+cloud
c=rgb((78,102,120),val,84)+np.array([3,6,12])
# diffuse tint is real glass's sky reflectance impression; environment adds real reflections
add(c,fnoise()*.015,.18+.07*fnoise(),.34)
# 5 shadowed smoky storefront glass with subtle interior silhouettes
c=rgb((56,62,67),fnoise(),18)
for bx,width,height in [(24,21,125),(64,35,76),(121,54,120),(197,24,100)]:
    mask=(x>=bx)&(x<bx+width)&(y>=N-height)
    c[mask]*=.57
c+=np.exp(-((y-65-.12*x)/40)**2)[:,:,None]*np.array([13,20,25])
add(c,fnoise()*.015,.25+.07*fnoise(),.12)
# 6 anodized aluminum and painted dark steel trim
c=rgb((139,146,145),fnoise()*18+noise(60)*6)
c+=np.sin(y*2.8)[:,:,None]*2
add(c,noise(70)*.025,.37+.12*fnoise(),.66)
# 7 flat roof: bitumen seams, patching and dirt
c,h=aggregate((105,100,90),34,10)
j=(y%64<2)|(x%128<2)
c[j]*=.67;h[j]-=.4
add(c,h,.9+.06*fnoise())
# 8 galvanized standing seams
rib=(np.cos(x*2*np.pi/32)*.5+.5)**7
c=rgb((139,144,145),rib*38-11+fnoise()*24)
add(c,rib*.64+fnoise()*.07,.58+.11*fnoise(),.54)
# 9 freight/cargo enamel with corrugations and surface scuffs
rib=np.maximum(0,np.cos(x*2*np.pi/32))**3
c=rgb((176,170,144),rib*34-8+fnoise()*23)
rust=np.clip((noise(13)+.3)*(np.exp(-x/20)+np.exp(-(N-x)/20)+np.exp(-(N-y)/22)),0,1)
c=c*(1-rust[:,:,None]*.7)+np.array([112,61,29])*rust[:,:,None]*.7
add(c,rib*.58+fnoise()*.06,.67+.10*fnoise(),.24)
# 10 exposed fractured concrete with stone aggregate and hairline cracks
c,h=aggregate((150,147,141),31,15);cr=crack_mask(4)
c-=cr[:,:,None]*65;h-=cr*.62
add(c,h,.88+.08*fnoise())
# 11 worn white paint, visible aggregate chips
c,h=aggregate((217,217,208),30,9)
holes=noise(90)>.43;c[holes]*=.37
add(c,h,.78+.10*fnoise())
# 12 painted yellow asphalt stripe
c,h=aggregate((220,181,68),28,9);holes=noise(95)>.44;c[holes]*=.39
add(c,h,.78+.10*fnoise())
# 13 vegetation / dry soil under roots
c,h=aggregate((123,135,92),19,5)
leaf=Image.fromarray(np.clip(c,0,255).astype('uint8'));ld=ImageDraw.Draw(leaf)
height=Image.new('L',(N,N),60); hd=ImageDraw.Draw(height)
for k in range(880):
    xx,yy=rng.integers(-8,N+5,2);r=int(rng.integers(2,9));w=int(rng.integers(2,6))
    light=int(rng.integers(-34,38));col=(123+light,132+light,83+light//2)
    box=(xx-w,yy-r,xx+w,yy+r)
    ld.ellipse(box,fill=col)
    hd.ellipse(box,fill=int(65+light*.6))
c=np.asarray(leaf).astype(float)+rng.normal(0,4,(N,N,1));h=np.asarray(height).astype(float)/85
add(c,h,.95)
# 14 original commercial signs, eight independent two-column/4-row regions
sign=Image.new('RGB',(N,N))
draw=ImageDraw.Draw(sign)
names=[('MILL & MAIN','MARKET',(39,65,49)),('CORNER','COFFEE',(107,52,39)),
       ('NORTHLINE','PHARMACY',(25,62,78)),('OVERTURE','RECORDS',(43,41,46)),
       ('LOFT 52','OFFICES',(68,72,75)),('CROWN','HOTEL',(98,73,41)),
       ('VALLEY','SUPPLY',(73,69,53)),('DOCK 08','FREIGHT',(28,49,65))]
for i,(line,sub,bg) in enumerate(names):
    yy,xx=divmod(i,2);xx*=128; yy*=64
    draw.rectangle((xx,yy,xx+127,yy+63),fill=bg)
    draw.rectangle((xx+3,yy+3,xx+124,yy+60),outline=(203,194,165),width=1)
    f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',13)
    small=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',10)
    draw.text((xx+64,yy+22),line,font=f,anchor='mm',fill=(239,232,206))
    draw.text((xx+64,yy+42),sub,font=small,anchor='mm',fill=(226,219,201))
c=np.asarray(sign).astype(float)+rng.normal(0,1.2,(N,N,1))
add(c,noise(90)*.02,.65)
# 15 charred brick and broken faces
c,h=aggregate((115,98,85),43,13);cr=crack_mask(8);c-=cr[:,:,None]*52;h-=cr*.74
add(c,h,.94)

out=Path(__file__).resolve().parents[1]/'public/assets/crashout/realistic'
out.mkdir(parents=True,exist_ok=True)
for channel,name in enumerate(('city-color.jpg','city-normal.jpg','city-surface.jpg')):
    atlas=np.zeros((4*N,4*N,3),dtype=np.uint8)
    for i,t in enumerate(tiles):
        iy,ix=divmod(i,4);atlas[iy*N:(iy+1)*N,ix*N:(ix+1)*N]=np.clip(t[channel],0,255).astype('uint8')
    Image.fromarray(atlas).save(out/name,quality=94 if channel==0 else 89,optimize=True,subsampling=0)
print(out, [p.stat().st_size for p in sorted(out.glob('city-*.jpg'))])

# Transparent compound leaf spray for crossed, depth-tested 3D branch cards.
# Authored leaf polygons, twig network and actual individual leaf variation.
L=512
leaf=Image.new('RGBA',(L,L),(92,113,63,0))
ld=ImageDraw.Draw(leaf)
for branch in range(24):
    angle=branch*2.399+rng.uniform(-.2,.2)
    length=rng.uniform(115,245)
    bx=256+rng.uniform(-50,50);by=256+rng.uniform(-50,50)
    ex=bx+np.cos(angle)*length;ey=by+np.sin(angle)*length
    mx=bx+(ex-bx)*.55+np.cos(angle+1.57)*rng.uniform(-25,25)
    my=by+(ey-by)*.55+np.sin(angle+1.57)*rng.uniform(-25,25)
    ld.line([(bx,by),(mx,my),(ex,ey)],fill=(100,88,62,230),width=2)
    for i in range(8):
        t=.18+(i/8)*.81
        ox=(1-t)**2*bx+2*t*(1-t)*mx+t*t*ex;oy=(1-t)**2*by+2*t*(1-t)*my+t*t*ey
        for side in (-1,1):
            theta=angle+side*rng.uniform(.44,1.46)
            length=rng.uniform(17,37)*(1-.22*t);width=length*rng.uniform(.30,.49)
            dx=np.cos(theta)*length;dy=np.sin(theta)*length
            tx=-np.sin(theta)*width;ty=np.cos(theta)*width
            pts=[(ox,oy),(ox+dx*.20+tx*.64,oy+dy*.20+ty*.64),(ox+dx*.55+tx,oy+dy*.55+ty),(ox+dx*.83+tx*.52,oy+dy*.83+ty*.52),(ox+dx,oy+dy),(ox+dx*.76-tx*.62,oy+dy*.76-ty*.62),(ox+dx*.43-tx*.84,oy+dy*.43-ty*.84),(ox+dx*.14-tx*.37,oy+dy*.14-ty*.37)]
            shift=int(rng.integers(-25,36))
            col=(103+shift,126+shift,61+shift//2,255)
            ld.polygon(pts,fill=col)
            ld.line([(ox,oy),(ox+dx*.83,oy+dy*.83)],fill=(max(0,87+shift),max(0,103+shift),47,205),width=1)
leaf.save(out/'city-leaves.png',optimize=True)
