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
raw={k:decode(args.sources/(k+'.mp3')) for k in ['bounce','bounce2','combo','swish','rim','squeak','catch','step','whistle','horn','hardwood','hardwood2','hardwood3','ballgym']}
bank={}
def add(key,x,peak=.84,attack=.003,release=.045):
 bank.setdefault(key,[]).append(norm(fade(x,attack,release),peak).astype(np.float32))
def crop(name,center,start_pre,tail,low=55,high=12500):
 x=raw[name];a=max(0,int((center-start_pre)*R));b=min(len(x),int((center+tail)*R));seg=x[a:b]
 return filt(filt(seg,low,'highpass'),high)
# Direct parquet bounce takes, not just a distant room mic. Transient-align
# the first sharp edge to ~5 ms so pressing/moving sounds immediate, extract
# the natural hollow ball shell resonance and reinforce the short hardwood
# contact in the mids plus the air-pressure pulse in the lows. Each take
# retains its own physical recorded spectrum and timing.
def transient_take(name,center,tail=.18):
 x=raw[name]
 a=max(0,int((center-.085)*R));b=min(len(x),int((center+.055)*R))
 window=x[a:b]
 if len(window)==0:raise ValueError(name)
 smooth=np.convolve(window*window,np.ones(72)/72,mode='same')**.5
 peak=int(np.argmax(smooth))
 eligible=np.flatnonzero(smooth[:peak+1]>.13*max(1e-6,smooth[peak]))
 onset=a+int(eligible[0] if len(eligible) else peak)
 st=max(0,onset-int(R*.005));en=min(len(x),st+int(R*tail))
 y=np.pad(x[st:en],(0,max(0,int(R*tail)-(en-st))))
 return filt(filt(y,36,'highpass'),14000)
def hollow_bounce(name,center,variant,far=False):
 sec=.22 if far else .165
 raw_take=transient_take(name,center,sec)
 t=np.arange(len(raw_take))/R
 low=filt(filt(raw_take,49,'highpass'),210)
 hollow=filt(filt(raw_take,150,'highpass'),680)
 attack=filt(filt(raw_take,980,'highpass'),5900)
 # Tight, speaker-audible low-mid energy around an actual mic'd rubber
 # ball, then short decay. The brief unpitched contact layer is from the
 # recorded ball itself, never a canned oscillator bleep.
 dry=norm(raw_take,.56)+norm(low,.25)+norm(hollow,.18)
 dry+=norm(attack,.26)*np.exp(-t*48)
 # A tiny pressure-cavity resonance reinforces the 90-130 Hz membrane
 # mode on phone speakers while remaining strictly subordinate to foley.
 f=94+variant*2.4
 pressure=.105*np.sin(2*np.pi*(f*t-17*t*t))*np.exp(-t*32)*np.minimum(1,t/.002)
 y=dry+pressure
 if far:
  delayed=np.roll(y,int(.026*R));delayed[:int(.026*R)]=0
  y=.88*filt(y,6700)+.14*delayed
 else:
  y=y*(.18+.82*np.exp(-t*14.5))
 return clip(y,1.22)
near=[('hardwood',.1),('hardwood2',.12),('hardwood3',4.54),('hardwood3',7.36),
 ('hardwood3',14.87),('ballgym',.10),('ballgym',1.11),('ballgym',1.82),
 ('ballgym',2.81),('bounce',.30),('bounce',1.43)]
for i,(name,center) in enumerate(near):
 add('bounce',hollow_bounce(name,center,i),.90,attack=.0015,release=.045)
for i,a in enumerate([3.15,4.77,6.31,7.91,11.01,27.03]):
 add('bounce_far',hollow_bounce('bounce2',a,i,True),.84,attack=.002,release=.075)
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
# Actual basketball audience recordings (generic isolated human cheers,
# claps and excited shouts), mixed in stereo rather than imitating a stadium
# with repeated synthetic individual voices. Derived crowd sections provide
# ambience, moving pressure and escalating reactions without music.
crowd=decode(args.sources/'crowd.mp3',2)
cheers=decode(args.sources/'arena_cheer.mp3',2)
claps=decode(args.sources/'arena_clap.mp3',2)
wild=decode(args.sources/'crowd_wild.mp3',2)
yay=decode(args.sources/'crowd_yay.mp3',2)
oh=decode(args.sources/'ohcrowd.ogg',2)
applause=decode(args.sources/'applause.ogg',2)
def section(x,start,sec):
 n=int(R*sec);start=int(start*R)%len(x);ix=(np.arange(n)+start)%len(x)
 return x[ix]
def wide(x,amount=1.35):
 m=x.mean(axis=1);side=(x[:,0]-x[:,1])*.5
 return np.stack([m+side*amount,m-side*amount],axis=1)
def rms(x,target):return np.asarray(x)*target/max(.00001,np.sqrt(np.mean(x*x)))
def audience(x,target,lo=110,hi=7800,width=1.25):
 x=filt(filt(x,lo,'highpass'),hi)
 return wide(rms(x,target),width)
def stereoize(x,shift=.021):
 # A separate differently phased group fills each stand. Use the original
 # signal as center and decorrelate only secondary sections.
 x=x.mean(axis=1);n=int(R*shift);right=np.roll(x,n)
 return np.stack([.85*x+.15*right,.63*right+.37*x],axis=1)
def loopify(x,secs=.75):
 n=int(R*secs);theta=np.arange(n)/n*np.pi/2
 blend=x[-n:]*np.cos(theta)[:,None]+x[:n]*np.sin(theta)[:,None]
 return np.concatenate([x[n:-n],blend],axis=0)
def encode(p,x,channels,rate):
 f=np.asarray(np.clip(x,-.99,.99),dtype='<f4')
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','f32le','-ar',str(R),'-ac',str(channels),'-i','-','-codec:a','libmp3lame','-b:a',rate,'-map_metadata','-1',str(p)],input=f.tobytes(),check=True)
sec=14.8;t=np.arange(int(R*sec))/R
bed=crowd
base=audience(section(cheers,2.3,sec),.145,120,5700,1.48)
base+=audience(section(claps,8.0,sec),.075,200,6600,1.32)
base+=audience(section(bed,.5,sec),.075,150,3600,1.4)
base+=audience(stereoize(section(wild,7.3,sec),.032),.055,220,4200,1.0)
base*= (.92+.08*np.sin(t*2*np.pi/7.3))[:,None]
# Soft level packing gives believable persistent crowd RMS rather than a
# peak-normalized nearly-silent background or a wall of white noise.
def crowd_master(x,target=.19):
 x=rms(x,target);x=np.tanh(x*1.16)/1.16
 return norm(x,.86)
realbed=crowd_master(loopify(base),.21);encode(out/'arena-real.mp3',realbed,2,'128k')
arc=base+audience(stereoize(section(wild,1.7,sec),.027),.095,150,5800,1.0)+audience(section(yay,.4,sec),.035,250,7100,1.3)
arcbed=crowd_master(loopify(arc),.24);encode(out/'arena-arcade.mp3',arcbed,2,'128k')
# Short actual audience reactions from separate parts of the same recording:
# applause opens immediately, sections answer from opposite sides, and
# the cheering crowd naturally tails off. No duplicated TTS cheering.
def roar(sec,variation,boo=False):
 t=np.arange(int(R*sec))/R
 if boo:
  y=audience(section(oh,.1,sec),.16,120,6200,1.2)
  y+=audience(section(cheers,7.7,sec),.08,150,5800,1.4)
  env=np.minimum(1,t/.05)*np.clip((sec-t)/(.55*sec),0,1)
  return y*env[:,None]
 y=audience(section(cheers,variation*3.8+.35,sec),.22,120,7200,1.48)
 y+=audience(section(claps,variation*7.1+1.15,sec),.12,250,8500,1.4)
 y+=audience(stereoize(section(wild,variation*5.1+.4,sec),.019+variation*.008),.17,140,7000,1.15)
 y+=audience(section(yay,.35+variation,sec),.05,300,7500,1.4)
 y+=audience(section(applause,1.65+variation,sec),.035,400,9000,1.5)
 env=np.minimum(1,t/.105)*np.clip((sec-t)/(sec*.46),0,1)
 return np.tanh(y*1.17)/1.17*env[:,None]
for i,sec in enumerate([2.1,2.7,3.3]):add('cheer',roar(sec,i),.92,attack=.026,release=.22)
add('gasp',roar(1.1,0,True),.77,attack=.018,release=.24)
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
pad=np.zeros((int(.065*R),2),dtype=np.float32)
for key,variants in bank.items():
 manifest[key]=[]
 for x in variants:
  pieces.append(pad);cursor+=len(pad)
  manifest[key].append([round(cursor/R,6),round(len(x)/R,6)])
  pieces.append(np.column_stack([x,x]) if x.ndim==1 else x);cursor+=len(x)
  pieces.append(pad);cursor+=len(pad)
soundbank=np.concatenate(pieces);encode(out/'soundbank.mp3',soundbank,2,'128k')
(out/'manifest.js').write_text('// Generated by tools/build-basketball-audio.py; offsets in seconds.\nexport const EFFECTS = Object.freeze('+json.dumps(manifest,separators=(',',':'))+');\nexport const BANK_SECONDS = '+str(round(len(soundbank)/R,6))+';\n')
print('Bank',len(soundbank)/R,'seconds',sum(len(v) for v in manifest.values()),'regions')
for p in out.glob('*.mp3'):print(p.name,p.stat().st_size)
