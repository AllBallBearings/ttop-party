#!/usr/bin/env python3
"""Original arena-bowl remix of CC0 isolated crowd field recordings.

The previous court bank remains unmodified. The source provenance and
independent crowd-layer design are documented in the audio README.
This script uses Python 3 + NumPy, SciPy and FFmpeg; no live API needed.
"""
import argparse,json,subprocess
from pathlib import Path
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve

p=argparse.ArgumentParser()
p.add_argument('--sources',required=True,type=Path)
p.add_argument('--out',type=Path,default=Path('public/assets/tabletop-basketball/audio'))
args=p.parse_args();out=args.out;out.mkdir(parents=True,exist_ok=True)
R=32000;rng=np.random.default_rng(71023)
def decode(name):
 data=subprocess.check_output(['ffmpeg','-v','error','-i',str(args.sources/(name+'.mp3')),'-ar',str(R),'-ac','2','-f','f32le','-'])
 return np.frombuffer(data,dtype='<f4').reshape(-1,2).copy()
def filt(x,f,kind='lowpass',order=2):
 return sosfilt(butter(order,f,fs=R,btype=kind,output='sos'),x,axis=0)
def rms(x,target):
 return x*target/max(1e-7,float(np.sqrt(np.mean(x*x))))
def section(x,start,sec):
 n=int(R*sec);ind=(np.arange(n)+int(start*R))%len(x)
 return x[ind].astype(np.float64)
def crossfade_loop(x,seconds=.75):
 n=int(R*seconds);theta=np.arange(n)/max(1,n-1)*np.pi/2
 cross=x[-n:]*np.cos(theta)[:,None]+x[:n]*np.sin(theta)[:,None]
 # The loop's last sample lies at the end of the original start segment.
 return np.concatenate([x[n:-n],cross],axis=0)
def wall_ir(rt,channel):
 """Frequency-dependent original model for a large occupied arena bowl.
 Approximate propagation taps are spread 35–245 ms, then a dense diffuse
 tail with faster high-frequency absorption. Not a measured NBA arena IR."""
 n=int(R*rt);t=np.arange(n)/R
 white=rng.normal(0,1,n);low=filt(white,850);hi=filt(white,3800)-low
 diffuse=(low*np.exp(-6.9*t/rt)+.68*hi*np.exp(-6.9*t/(rt*.68)))
 diffuse*=np.minimum(1,np.maximum(0,(t-.065)/.055))
 diffuse*=.70/max(1e-8,np.sqrt(np.sum(diffuse*diffuse)))
 for st,g in [(.037,.25),(.069,.27),(.112,.20),(.168,.16),(.244,.11)]:
  i=int((st+(.009 if channel else 0))*R)
  if i<n:diffuse[i]+=g*((-1)**channel if st==.168 else 1)
 return diffuse
def bowl(x,rt=.2,dry=.52,loop=False):
 """Two decorrelated channels. Crossfeed walls with separate impulse paths.
 Retain modest direct sound but remove the sensation of individual close
 speakers in a small room. Offline convolution means the mobile runtime
 just decodes assets; only court sends require a small realtime convolver."""
 n=len(x)
 x=np.asarray(x,dtype=np.float64)
 rt=max(1.05,rt)
 pad=int(R*rt)
 if loop:extended=np.concatenate([x[-pad:],x],axis=0)
 else:extended=np.concatenate([np.zeros((pad,2)),x],axis=0)
 wet=[]
 for c in range(2):
  wall=wall_ir(rt,c)
  own=extended[:,c]*.82+extended[:,1-c]*.18
  q=fftconvolve(own,wall,mode='full')[pad:pad+n+(0 if loop else pad)]
  wet.append(q)
 wet=np.stack(wet,axis=1)
 wet=rms(wet,float(np.sqrt(np.mean(x*x))))
 direct=np.pad(x,((0,len(wet)-n),(0,0)))
 return dry*direct+(1-dry)*wet
def sector(x,sec,start,weight,pan,lo,hi,delay):
 """A distant section of stands, different source-time and propagation
 delay for each sector. Focus on many-person low-mid aggregate energy,
 preserve enough clear high-frequency crowd texture for phones."""
 a=section(x,start,sec)
 a=filt(filt(a,lo,'highpass'),hi)
 # Attenuate close speech articulation, but don't lowpass to white noise.
 articulation=filt(filt(a,1800,'highpass'),3900)
 a-=.21*articulation
 m=a.mean(axis=1)
 left=np.sqrt((1-pan)*.5);right=np.sqrt((1+pan)*.5)
 z=np.stack([m*left,m*right],axis=1)
 # A little natural stereo survives orientation; all layers share no single
 # close mic, with distinct original sections in each seat block.
 z=.73*z+.27*a
 z=np.roll(z,int(delay*R),axis=0)
 return rms(z,weight)
def master(x,target,peak=.88):
 # Soft limiting preserves natural variation while retaining mix headroom.
 y=np.tanh(rms(x,target)*1.1)/1.1
 return y*min(1,peak/max(1e-8,float(np.max(np.abs(y)))))
def encode(name,a,rate='112k'):
 a=np.asarray(np.clip(a,-.98,.98),dtype='<f4')
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','f32le','-ar',str(R),'-ac','2','-i','-','-codec:a','libmp3lame','-b:a',rate,'-map_metadata','-1',str(out/name)],input=a.tobytes(),check=True)
# Actual 29,546-spectator recordings isolated as general sports stadium
# atmosphere and positive/negative reactions by their original recordist.
# The no-music larger audience recording supplements only the wide roar.
general=decode('stadium_general')
excited=decode('stadium_excited')
miss=decode('stadium_miss')
applause=decode('large_applause') # author explicitly states no music
idle=decode('stadium_idle')
secs=19.85
def base_bed(arcade):
 # Independent microphone/stand perspectives distributed in a big bowl.
 # No quiet concert-hall room or close-clapping source is used here.
 if arcade:
  choices=[(general,42.2,.087,-.86,105,4300,.051),(general,107.3,.081,.79,115,4600,.089),
    (general,184.8,.054,-.32,100,3200,.138),(general,232.5,.055,.26,125,3600,.192),
    (idle,1.4,.034,0,100,3000,.081),(applause,18.2,.031,.56,250,4100,.097)]
 else:
  choices=[(general,15.2,.092,-.68,95,3800,.064),(general,120.8,.085,.71,105,3600,.101),
    (general,209.4,.057,-.36,105,2800,.168),(general,319.6,.050,.34,130,3100,.212),
    (idle,3.4,.035,0,90,2500,.132),(applause,53.3,.023,.37,260,3700,.142)]
 z=sum(sector(src,secs,start,w,pan,lo,hi,d) for src,start,w,pan,lo,hi,d in choices)
 t=np.arange(len(z))/R
 z*= (1+.09*np.sin(2*np.pi*t/9.4)+.05*np.sin(2*np.pi*t/4.81))[:,None]
 z=bowl(z,rt=1.48 if arcade else 2.35,dry=.58 if arcade else .47,loop=True)
 return master(crossfade_loop(z,.85),.245 if arcade else .222)
encode('arena-real.mp3',base_bed(False),'112k')
encode('arena-arcade.mp3',base_bed(True),'112k')
# Independent higher-energy moving layer, not simultaneous fixed loops at
# a single volume. Runtime pressure crossfades this bed based on play.
sec=13.73
energy=sum(sector(src,sec,start,w,pan,lo,hi,d) for src,start,w,pan,lo,hi,d in [
 (general,83.1,.105,-.82,105,4400,.055),(general,160.2,.092,.76,100,3900,.105),
 (general,285.4,.065,.25,140,3700,.165),(applause,34.1,.039,-.30,210,4000,.215)])
energy=bowl(energy,rt=1.86,dry=.50,loop=True)
encode('arena-energy.mp3',master(crossfade_loop(energy,.63),.245),'112k')
# Crowd reactions: real home-score, big finish, miss and takeaway responses
# are drawn from isolated sports reactions, with contrasting event envelopes
# (normal short cheer vs sustained roar vs abrupt gasp). No repeated near-mic
# synthetic phrases. Arcade retains quicker, bigger impacts.
def reaction(source,start,seconds,kind,arcade,variant):
 a=section(source,start,seconds)
 # Captured stadium crowd original; distant high frequencies are physically
 # weaker. Retain the real rising/falling energy, reduce close articulation.
 a=filt(filt(a,90,'highpass'),4400 if arcade else 3400)
 a-=.19*filt(filt(a,1750,'highpass'),3800)
 a=rms(a,.25 if kind=='dunk' else .20)
 t=np.arange(len(a))/R
 if kind in ('cheer','dunk','defense'):
  # A different recorded group answers from a separate stand shortly
  # after the first wave. Big plays bloom for longer.
  secondary=sector(applause,seconds,5.3+variant*13.1,.069 if kind=='dunk' else .042,
      -.71 if variant%2 else .71,230,3900,.14)
  a+=secondary*(np.minimum(1,t/.23)*np.minimum(1,(seconds-t)/.70))[:,None]
 attack=.09 if kind=='gasp' else .15 if arcade else .20
 release=.30 if kind=='defense' else .50 if kind=='gasp' else .67
 env=np.minimum(1,t/attack)*np.minimum(1,(seconds-t)/release)
 a*=env[:,None]
 # Tail from the large roof/upper bowl, not an abrupt close applause cut.
 rt=1.15 if arcade else 1.95
 a=bowl(a,rt=rt,dry=.56 if arcade else .44,loop=False)
 # Trim the inaudible extreme tail but preserve ~1 s after the original.
 a=a[:int((seconds+(.63 if arcade else .94))*R)]
 n=min(len(a),int(R*.19));a[-n:]*=np.linspace(1,0,n)[:,None]
 return master(a,.24 if kind=='dunk' else .19,peak=.90)
clips={}
for arcade in (False,True):
 prefix='arcade_' if arcade else 'real_'
 params={
  'cheer':[(excited,.12,2.2),(excited,7.2,2.3)],
  'dunk':[(excited,22.1,3.3),(excited,34.1,3.5)],
  'gasp':[(miss,.24,1.8),(miss,14.7,2.05)],
  'defense':[(excited,15.05,1.45),(excited,53.15,1.6)],
 }
 for kind,regions in params.items():
  clips[prefix+kind]=[]
  for i,(src,start,sec) in enumerate(regions):
   sec*=.86 if arcade else 1
   clips[prefix+kind].append(reaction(src,start,sec,kind,arcade,i))
pad=np.zeros((int(.085*R),2));parts=[];manifest={};cursor=0
for key,variants in clips.items():
 manifest[key]=[]
 for x in variants:
  parts.append(pad);cursor+=len(pad)
  manifest[key].append([round(cursor/R,6),round(len(x)/R,6)])
  parts.append(x);cursor+=len(x)
  parts.append(pad);cursor+=len(pad)
bank=np.concatenate(parts)
encode('arena-reactions.mp3',bank,'112k')
(out/'bowlManifest.js').write_text('// Generated arena crowd regions, in seconds.\nexport const BOWL_EFFECTS = Object.freeze('+json.dumps(manifest,separators=(',',':'))+');\nexport const BOWL_SECONDS = '+str(round(len(bank)/R,6))+';\n')
print('Reaction bank:',len(bank)/R,'s',sum(map(len,manifest.values())),'regions')
for fname in ['arena-real.mp3','arena-arcade.mp3','arena-energy.mp3','arena-reactions.mp3']:
 print(fname,(out/fname).stat().st_size)
