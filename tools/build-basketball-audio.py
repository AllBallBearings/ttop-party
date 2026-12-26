#!/usr/bin/env python3
"""Build original basketball soundbank from explicitly CC0 foley + generated speech.

Usage: python tools/build-basketball-audio.py --sources /path/to/source-previews \
    --voice /path/to/piper/wav --out public/assets/tabletop-basketball/audio

Needs ffmpeg, NumPy, SciPy. Start with the source provenance in the audio README.
Original speech text and license/pinned model are in the README. No music.
"""
import argparse, json, subprocess
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly

P=argparse.ArgumentParser();P.add_argument('--sources',required=True,type=Path);P.add_argument('--voice',required=True,type=Path);P.add_argument('--out',type=Path,default=Path('public/assets/tabletop-basketball/audio'));args=P.parse_args()
R=32000; rng=np.random.default_rng(30219);out=args.out;out.mkdir(parents=True,exist_ok=True)
def decode(p,channels=1):
 a=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-ar',str(R),'-ac',str(channels),'-f','f32le','-']),dtype='<f4').copy()
 return a if channels==1 else a.reshape(-1,channels)
def filt(x,f,kind='lowpass',order=2):
 return sosfilt(butter(order,f,fs=R,btype=kind,output='sos'),x,axis=0)
def norm(x,peak=.84):
 return np.asarray(x)*peak/max(1e-8,np.max(np.abs(x)))
def fade(x,attack=.004,release=.05):
 x=np.array(x,dtype=float);n=len(x);a=min(n,int(R*attack));b=min(n,int(R*release))
 if a:x[:a]*=np.linspace(0,1,a).reshape((-1,)+(1,)*(x.ndim-1))
 if b:x[-b:]*=np.linspace(1,0,b).reshape((-1,)+(1,)*(x.ndim-1))
 return x
def pitch(x,scale):
 n=max(1,int(len(x)/scale));ix=np.arange(n)*scale
 if x.ndim==1:return np.interp(ix,np.arange(len(x)),x)
 return np.stack([np.interp(ix,np.arange(len(x)),x[:,k]) for k in range(x.shape[1])],axis=1)
def clip(x,drive=1.4):
 return np.tanh(x*drive)/np.tanh(drive)
raw={k:decode(args.sources/(k+'.mp3')) for k in ['bounce','bounce2','combo','swish','rim','squeak','catch','step','whistle','horn']}
bank={}
def add(key,x,peak=.84,attack=.003,release=.045):
 bank.setdefault(key,[]).append(norm(fade(x,attack,release),peak).astype(np.float32))
def crop(name,center,start_pre,tail,low=55,high=12500):
 x=raw[name];a=max(0,int((center-start_pre)*R));b=min(len(x),int((center+tail)*R));seg=x[a:b]
 return filt(filt(seg,low,'highpass'),high)
for a in [.30,.88,1.43,2.09,2.69,3.35,4.02]:
 x=crop('bounce',a,.036,.20,34,9500); x=.76*x+.28*filt(x,300)
 add('bounce',x,release=.065)
for a in [3.15,4.77,6.31,7.91,11.01,27.03]:
 x=crop('bounce2',a,.035,.24,38,9300);add('bounce_far',x,.78,release=.075)
for a in [1.77,3.04,5.85,7.39,10.75,19.62,29.18]:
 add('catch',crop('catch',a,.035,.14,75,11500),.84,release=.035)
for a in [.26,1.73,3.24,4.60,5.97]:
 add('rim',crop('rim',a,.036,.65,75,12500),.84,release=.12)
for a in [.28,.97,1.66,2.83,3.60,4.18,5.05]:
 add('net',crop('swish',a,.075,.23,160,13000),.78,attack=.007,release=.085)
# Last combo impact: a filmed shot hitting the backboard and swishing.
add('bankshot',crop('combo',6.25,.16,1.22,70,12500),.83,release=.11)
for a in [2.31,2.95,3.70,4.40,4.67,5.11,5.56,6.17,7.48,8.05]:
 add('squeak',crop('squeak',a,.045,.12,200,11500),.82,attack=.005,release=.035)
for a in [1.28,2.42,4.36,5.08,6.22,8.50,9.64,10.05,12.33,13.12]:
 add('step',crop('step',a,.032,.135,48,10500),.76,release=.05)
add('whistle',raw['whistle'][:int(R*1.6)],.79,release=.16)
add('buzzer',raw['horn'],.83,release=.09)
# Actual dry spoken phrases. The model's CC0 speaker/base and texts are
# documented. Speech remains intelligible, warm, dynamically compressed.
voice={}
for p in sorted(args.voice.glob('*.wav')):
 x=decode(p);a=np.flatnonzero(np.abs(x)>.008)
 if len(a):x=x[max(0,a[0]-int(R*.025)):min(len(x),a[-1]+int(R*.09))]
 x=filt(filt(x,85,'highpass'),8000);x=norm(x,.65)
 if p.stem.startswith('arc_'):
  x=pitch(x,.94);x=clip(x,1.7)
 elif p.stem.startswith('real_'):x=clip(x,1.28)
 voice[p.stem]=x
 if not p.stem.startswith('crowd_'):add(p.stem,x,.8,attack=.006,release=.045)
# A room of fans: actual quiet hall bed, stereo crossfaded and doubled with
# different time scale. No recorded game broadcasts, songs or real chants.
crowd=decode(args.sources/'crowd.mp3',2)
crowd=filt(filt(crowd,150,'highpass'),5500)
length=int(R*7.8);a=crowd[int(.6*R):int(.6*R)+length]
if len(a)<length:a=np.resize(a,(length,2))
b=pitch(crowd[::-1][::-1],.94)
b=b[int(.37*R):int(.37*R)+length]
b=np.resize(b,(length,2))[:,::-1]
room=.75*a+.32*b;room=clip(norm(room,.65),1.1)
# Equal-power cyclic seam to remove boundary clicks; cut at the middle of
# the overlap so loop start/end have compatible sample and slope.
def loopify(x,secs=.65):
 n=int(R*secs);theta=np.arange(n)/n*np.pi/2
 blend=x[-n:]*np.cos(theta)[:,None]+x[:n]*np.sin(theta)[:,None]
 return np.concatenate([x[n:-n],blend],axis=0)
def encode(p,x,channels,rate):
 f=np.asarray(np.clip(x,-.99,.99),dtype='<f4')
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','f32le','-ar',str(R),'-ac',str(channels),'-i','-','-codec:a','libmp3lame','-b:a',rate,'-map_metadata','-1',str(p)],input=f.tobytes(),check=True)
realbed=norm(loopify(room),.79);encode(out/'arena-real.mp3',realbed,2,'112k')
arcbed=norm(loopify(.75*room+.25*np.roll(room[:,::-1],int(R*.47),axis=0)),.82);encode(out/'arena-arcade.mp3',arcbed,2,'112k')
# Crowd reaction design: many differently timed/pitched original crowd
# exclamations layered far back over the real field-recorded crowd bed.
# This is designed foley, not a claim of a recording of thousands of fans.
def roar(sec,count,boo=False):
 n=int(R*sec);t=np.arange(n)/R;y=np.zeros(n);bed=np.resize(realbed.mean(axis=1),n);bed=norm(bed,.7)
 y+=bed*.36
 shouts=[x for k,x in voice.items() if k.startswith('crowd_')]
 if shouts:
  for i in range(count):
   x=pitch(shouts[i%len(shouts)],rng.uniform(.68,1.48))
   x=filt(filt(x,rng.uniform(230,500),'highpass'),rng.uniform(1800,6200))
   start=int(rng.uniform(0,sec*.73)*R);length=min(len(x),n-start)
   if length>0:y[start:start+length]+=x[:length]*rng.uniform(.018,.063)
 # Actual hand/ball contact makes a convincing distant wash of applause.
 for i in range(count*2):
  x=pitch(bank['catch'][i%len(bank['catch'])],rng.uniform(.78,1.6));x=filt(filt(x,650,'highpass'),4000)
  start=int(rng.uniform(0,sec*.9)*R);length=min(n-start,len(x));y[start:start+length]+=x[:length]*rng.uniform(.006,.03)
 env=np.minimum(1,t/(.30 if not boo else .15))*np.clip((sec-t)/(sec*.68),0,1)
 return y*env
for sec,n in [(1.7,90),(2.2,115),(3.0,160)]:add('cheer',roar(sec,n),.81,attack=.05,release=.25)
add('gasp',roar(.73,35,True),.63,attack=.025,release=.22)
# Cinematic arcade effects: shaped noise, modal impacts and material
# resonances. Non-musical, no copied notes or game cues.
def noise(sec,low,high):
 t=np.arange(int(sec*R))/R;x=rng.normal(0,1,len(t))
 return t,norm(filt(filt(x,low,'highpass'),high),1)
def modal(t,f,decay,g,drop=0):
 return g*np.sin(2*np.pi*(f*t+.5*drop*t*t))*np.exp(-t*decay)
def impact(sec=.65):
 t,n=noise(sec,45,7000);y=n*np.exp(-t*23)*.35
 y+=modal(t,83,12,.88,-105)+modal(t,153,18,.48,-130)+modal(t,355,25,.23,-70)
 for sec0 in [.065,.122,.17]:
  q=np.maximum(0,t-sec0);y+=((t>=sec0)*modal(q,530,19,.065))
 return clip(y,1.55)
def lay(y,x,start,gain):
 i=int(start*R);n=min(len(x),len(y)-i)
 if n>0:y[i:i+n]+=x[:n]*gain
for i in range(3):
 y=impact(.7);lay(y,pitch(bank['rim'][i],.85),.015,.63);lay(y,pitch(bank['bounce'][i],.72),.0,.38);lay(y,bank['net'][i],.07,.24)
 add('slam',clip(y,1.25),.86,release=.18)
for key,sec,slow,fast in [('dash',.26,300,4500),('charge',.54,100,3500),('fire',.7,90,6500),('whoosh',.23,380,5500)]:
 t,n=noise(sec,slow,fast);shape=(np.sin(np.pi*t/sec)**1.5)*(.8+.2*np.sin(t*2*np.pi*31))
 low=modal(t,124,3,.24,-150)*shape;crackle=np.zeros(len(t))
 for i in range(16):
  st=int(rng.uniform(0,sec)*R);l=min(len(t)-st,int(R*rng.uniform(.006,.025)))
  if l>0:crackle[st:st+l]+=rng.uniform(.03,.1)*rng.normal(0,1,l)*np.exp(-np.arange(l)/max(1,l*.18))
 add(key,clip(n*shape*.7+low+crackle,1.4),.79,attack=.008,release=.08)
# Physically motivated glass cascade: a sudden wideband crack, numerous
# decaying 1.7–8.7 kHz modes with sparse secondary impacts, then soft grit.
# Entire glass effect is synthesized, not taken from a game or audio library.
t,n=noise(1.28,500,14500);y=n*np.exp(-t*42)*.7
for i in range(125):
 st=rng.uniform(0,.94)**1.6;f=rng.uniform(1100,8700);stidx=int(st*R);q=t[:len(t)-stidx]
 if len(q):y[stidx:]+=modal(q,f,rng.uniform(16,90),rng.uniform(.012,.12)*(1-st))
y+=.35*n*np.exp(-t*5.8);y+=.31*impact(1.28);add('shatter',clip(y,1.12),.91,release=.27)
# One small MP3 sprite, padded to contain encoder/decode boundaries; no
# runtime third-party fetch or dependencies. Exact offsets in generated JS.
pieces=[];cursor=0;manifest={}
pad=np.zeros(int(.065*R),dtype=np.float32)
for key,variants in bank.items():
 manifest[key]=[]
 for x in variants:
  pieces.append(pad);cursor+=len(pad)
  manifest[key].append([round(cursor/R,6),round(len(x)/R,6)])
  pieces.append(x);cursor+=len(x)
  pieces.append(pad);cursor+=len(pad)
soundbank=np.concatenate(pieces);encode(out/'soundbank.mp3',soundbank,1,'96k')
(out/'manifest.js').write_text('// Generated by tools/build-basketball-audio.py; offsets in seconds.\nexport const EFFECTS = Object.freeze('+json.dumps(manifest,separators=(',',':'))+');\nexport const BANK_SECONDS = '+str(round(len(soundbank)/R,6))+';\n')
print('Bank',len(soundbank)/R,'seconds',sum(len(v) for v in manifest.values()),'regions')
for p in out.glob('*.mp3'):print(p.name,p.stat().st_size)
