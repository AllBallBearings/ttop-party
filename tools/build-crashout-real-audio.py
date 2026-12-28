#!/usr/bin/env python3
"""Edit verified CC0 field recordings into small Crashout-only assets."""
import sys, subprocess
from pathlib import Path
import numpy as np
from scipy.signal import butter,sosfilt
R=32000; src=Path(sys.argv[1]); out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
rng=np.random.default_rng(143)
def decode(k):
 return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(src/(k+'.mp3')),'-ar',str(R),'-ac','2','-f','f32le','-']),'<f4').reshape(-1,2).copy()
def band(a,lo,hi):
 return sosfilt(butter(2,[lo,hi],fs=R,btype='bandpass',output='sos'),a,axis=0)
def norm(a,p=.8):
 return a*p/max(.0001,np.max(np.abs(a)))
def cut(k,seconds,start=0):
 a=decode(k);n=int(seconds*R);return a[(np.arange(n)+int(start*R))%len(a)]
def loop(a,sec=.15):
 n=min(int(R*sec),len(a)//4); t=np.linspace(0,1,n)[:,None]
 return np.concatenate([a[n:-n],a[-n:]*(1-t)+a[:n]*t])
def one(a):
 n=min(int(.12*R),len(a)//3);a=a.copy();a[-n:]*=np.linspace(1,0,n)[:,None];a[:100]*=np.linspace(0,1,100)[:,None];return a
def save(k,a,looped=False):
 a=norm(a)
 if not looped:a=one(a)
 subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(R),'-ac','2','-i','-','-c:a','libmp3lame','-b:a','112k',str(out/(k+'.mp3'))],input=a.astype('<f4').tobytes(),check=True)
for k,seconds,start in [('motor0',3.8,.3),('motor1',4,8),('motor2',3.5,18),('motor3',2.8,.2)]:
 a=band(cut(k,seconds,start),35,8000)
 save(k,loop(a),True)
traffic='traffic' if (src/'traffic.mp3').exists() else 'road'
save('city',loop(band(cut(traffic,19,5),70,6000),.65),True)
save('road',loop(band(cut('road',5,18),110,3900),.4),True)
skid=band(cut('skid',.9,.1),230,8500)
save('skid',loop(skid,.09),True)
for k,source,dur,at in [('metal','metal',2.4,0),('metal2','metal2',2.3,1),('metal3','metal3',1.4,0),('stone','stone',2.3,0),('stone2','stone',2.4,4),('glass','glass',2.7,0),('scrape','scrape',2.6,0),('rush','rev',1.8,2),('shift','metal3',.27,0)]:
 a=band(cut(source,dur,at),42,13000)
 save(k,a)
a=np.zeros((R*3,2));m=norm(cut('metal',2.6),.58);a[:len(m)]+=m
st=norm(cut('stone',2.2),.26);a[1800:1800+len(st)]+=st
t=np.arange(len(a))/R;noise=band(rng.normal(0,1,a.shape),32,125)
a+=norm(noise*np.exp(-t[:,None]*3.7),.85)
save('blast',a)
fire='fire' if (src/'fire.mp3').exists() else 'scrape'
if fire=='fire':a=band(cut('fire',8,2),50,10000)
else:a=band(rng.normal(0,1,(8*R,2)),50,7000)
save('fire',loop(a,.4),True)
