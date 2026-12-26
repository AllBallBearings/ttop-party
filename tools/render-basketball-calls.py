#!/usr/bin/env python3
"""Offline original basketball commentary; use the pinned CC0 voice in audio README."""
from piper_tts.voice import PiperVoice
from piper_tts.config import SynthesisConfig
import pathlib,wave,json,argparse
p=argparse.ArgumentParser();p.add_argument('--model',required=True);p.add_argument('--out',required=True,type=pathlib.Path);args=p.parse_args()
voice=PiperVoice.load(args.model)
lines={
'arc_start':'The court is yours!',
'arc_two1':'Count it!',
'arc_two2':'Cash in the paint!',
'arc_three1':'Deep range!',
'arc_three2':'Three, from way out!',
'arc_dunk1':'Tear the roof off!',
'arc_dunk2':'High voltage!',
'arc_dunk3':'Above the rim!',
'arc_hot':'That court is heating up!',
'arc_block':'Get that out!',
'arc_steal':'Picked clean!',
'arc_oop':'Upstairs delivery!',
'arc_shatter':'The glass is gone!',
'arc_final':'That is the ball game!',
'arc_clock':'Shot clock!',
'real_two':'Two points.',
'real_three':'Three pointer.',
'real_dunk':'A strong finish at the rim.',
'real_final':'Final score.',
'real_clock':'Shot clock violation.',
'crowd_1':'Yeah!',
'crowd_2':'Whoo!',
'crowd_3':'Ohhh!',
'crowd_4':'Let’s go!',
'crowd_5':'Wow!',
'crowd_6':'Oh!',
}
d=args.out;d.mkdir(parents=True,exist_ok=True)
for key,t in lines.items():
 c=SynthesisConfig(length_scale=.79 if key.startswith('arc') else 1.02 if key.startswith('real') else .85,noise_scale=.65,noise_w_scale=.5,sentence_silence=0)
 with wave.open(str(d/(key+'.wav')),'wb') as out: voice.synthesize_wav(t,out,c)
 print(key,flush=True)
(d/'lines.json').write_text(json.dumps(lines,indent=2))
