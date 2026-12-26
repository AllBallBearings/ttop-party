"""Offline CMU BVH -> MPFB athlete retarget. See motion README for exact sources.
Only selected in-game clips (sampled 30Hz target-local joint quaternions) are shipped.
"""
from pathlib import Path
import argparse,json,re,struct,hashlib
import numpy as np
from scipy.spatial.transform import Rotation as R
from scipy.signal import find_peaks

def bvh(path):
    text=Path(path).read_text();h,m=text.split('MOTION',1)
    tokens=re.findall(r'[^\s{}]+|[{}]',h);pos=0;names=[];parents=[];offs=[];channels=[]
    def parse(parent):
        nonlocal pos
        kind=tokens[pos];pos+=1
        if kind=='End':
            pos+=1;name='END_'+names[parent]
        else:name=tokens[pos];pos+=1
        assert tokens[pos]=='{';pos+=1
        i=len(names);names.append(name);parents.append(parent);offs.append([0.,0.,0.]);channels.append([])
        while tokens[pos]!='}':
            flag=tokens[pos]
            if flag=='OFFSET':
                offs[i]=[float(x) for x in tokens[pos+1:pos+4]];pos+=4
            elif flag=='CHANNELS':
                n=int(tokens[pos+1]);channels[i]=tokens[pos+2:pos+n+2];pos+=n+2
            else:parse(i)
        pos+=1
    pos=1;parse(-1)
    lines=m.strip().splitlines();n=int(lines[0].split(':')[1]);dt=float(lines[1].split(':')[1]);frames=np.loadtxt(lines[2:]);assert len(frames)==n
    positions=np.zeros((n,len(names),3));rots=np.zeros((n,len(names),4));offset=np.array(offs);rot=[];c=0
    for i,(par,chan) in enumerate(zip(parents,channels)):
        t=np.broadcast_to(offset[i],(n,3)).copy();angles=[];axes=''
        for ch in chan:
            axis='XYZ'.index(ch[0]);v=frames[:,c];c+=1
            if 'position'in ch:t[:,axis]+=v
            else:angles.append(v);axes+=ch[0]
        local=R.from_euler(axes,np.stack(angles,axis=1),degrees=True) if axes else R.identity(n)
        if par<0:positions[:,i]=t;world=local
        else:positions[:,i]=positions[:,par]+rot[par].apply(t);world=rot[par]*local
        rot.append(world);rots[:,i]=world.as_quat()
    return dict(names=names,parents=parents,offset=offset,positions=positions,rot=rot,dt=dt,n=n)

def analyse(d):
    ix={n:i for i,n in enumerate(d['names'])};p=d['positions'];fps=1/d['dt'];h=p[:,ix['Hips']];feet=p[:,[ix['LeftFoot'],ix['RightFoot']],1];w=p[:,[ix['LeftHand'],ix['RightHand']],1]
    # normalized relative y and range of wrist/foot/head markers per quarter-second
    base=np.percentile(feet,5);u=np.median(h[:,1]-base)
    for i in range(0,d['n'],int(.25*fps)):
        end=min(d['n'],i+int(.25*fps));print(f'{i/fps:5.2f} root {np.mean((h[i:end,1]-base)/u):.2f} hand L/R {np.mean(w[i:end,0]-h[i:end,1])/u:+.2f}/{np.mean(w[i:end,1]-h[i:end,1])/u:+.2f} foot L/R {np.mean(feet[i:end,0]-base)/u:.2f}/{np.mean(feet[i:end,1]-base)/u:.2f}')

# Rotations are reconstructed in absolute source bone frames (including measured
# axial rotation), aligned to target bind directions, then converted to the actual
# MPFB parent-local frame. This is not a procedural pose or copied Euler channel.
MAP={
 'pelvis':('Hips',None),
 'spine_01':('LowerBack','Spine'),'spine_02':('Spine','Spine1'),
 'spine_03':('Spine1','Neck'),'neck_01':('Neck1','Head'),'head':('Head','END_Head')
}
for side,source in [('l','Left'),('r','Right')]:
    for target,src,child in [
      ('clavicle','Shoulder','Arm'),('upperarm','Arm','ForeArm'),('lowerarm','ForeArm','Hand'),
      ('hand','Hand','FingerBase'),('thigh','UpLeg','Leg'),('calf','Leg','Foot'),
      ('foot','Foot','ToeBase'),('ball','ToeBase',None)]:
        MAP[target+'_'+side]=(source+src,source+child if child else 'END_'+source+src)
BONES=list(MAP)
# Seconds in original 120Hz captures, chosen by examining source kinematics.
# loop windows use endpoint matching (source foot position, rotations and height).
CLIPS={
 'idle':('140_06',1.,3.,True,None),
 'run':('102_10',0.,.80,True,None),
 'drive':('102_05',0.,.80,True,None),
 'dribbleRun':('06_02',1.85,4.8,True,None),
 'dribbleIdle':('06_13',4.15,5.55,True,None),
 'defense':('102_27',0.,2.,True,None),
 'guard':('102_24',1.49,2.12,True,None),
 'pivot':('102_29',2.05,3.18,False,None),
 'juke':('102_20',.4,1.60,False,None),
 'shoot':('124_05',2.40,4.07,False,3.24),
 'layup':('124_06',2.26,4.10,False,3.28),
 'pass':('15_12',18.58,19.66,False,19.02),
 'blockBase':('06_15',2.05,3.43,False,2.74)
}
def target_rig(path):
    raw=Path(path).read_bytes();doc=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])
    nodes=doc['nodes'];par={i:-1 for i in range(len(nodes))}
    for i,n in enumerate(nodes):
        for child in n.get('children',[]):par[child]=i
    local=[R.from_quat(n.get('rotation',[0,0,0,1])) for n in nodes];off=np.array([n.get('translation',[0,0,0]) for n in nodes]);world={};pos={}
    def rec(i):
        if i not in world:
            pa=par[i]
            if pa<0:world[i]=local[i];pos[i]=off[i]
            else:rec(pa);world[i]=world[pa]*local[i];pos[i]=pos[pa]+world[pa].apply(off[i])
    for i in par:rec(i)
    return dict(nodes=nodes,parents=par,local=local,offset=off,world=world,pos=pos,idx={n['name']:i for i,n in enumerate(nodes)})
def unit(v):return v/np.linalg.norm(v)
def clip_window(d,start,stop,name):
    lo=max(0,round(start/d['dt']));hi=min(d['n']-1,round(stop/d['dt']))
    if name not in ['run','drive','dribbleRun','dribbleIdle','defense']:return lo,hi
    ix={n:i for i,n in enumerate(d['names'])};p=d['positions'];hips=p[:,ix['Hips']]
    x=d['rot'][ix['Hips']].apply([1,0,0]);yaw=np.arctan2(-x[:,2],x[:,0]);head=R.from_rotvec(np.column_stack([yaw*0,-yaw,yaw*0]))
    stride=np.linalg.norm(d['offset'][ix['LeftLeg']])+np.linalg.norm(d['offset'][ix['LeftFoot']])
    features=np.concatenate([head.apply(p[:,ix[k]]-hips)/stride for k in ['LeftFoot','RightFoot','LeftHand','RightHand','LeftLeg','RightLeg']],axis=1)
    minimum=.45 if name=='dribbleIdle' else .64
    maximum=1.25 if name!='defense' else 1.7
    candidates=[]
    for a in range(lo,hi,4):
        for b in range(a+round(minimum/d['dt']),min(hi+1,a+round(maximum/d['dt'])),4):
            # Prefer a full actual repeating stride, not a stationary pair.
            error=np.linalg.norm(features[a]-features[b])
            dis=np.linalg.norm(hips[b,[0,2]]-hips[a,[0,2]])/stride
            rate=dis/((b-a)*d['dt'])
            if name in ['run','drive','dribbleRun'] and rate<.60:continue
            if name=='defense' and rate<.32:continue
            candidates.append((error+.025*abs((b-a)*d['dt']-.9),a,b))
    return min(candidates)[1:] if candidates else (lo,hi)
def retarget(d,rig,frames):
    ix={n:i for i,n in enumerate(d['names'])};p=d['positions'];ids=rig['idx'];n=len(frames)
    root=d['rot'][ix['Hips']][frames];right=root.apply([1,0,0]);yaw=np.arctan2(-right[:,2],right[:,0])
    heading=R.from_rotvec(np.column_stack([yaw*0,-yaw,yaw*0]))
    desired={}
    for bone,(src,child) in MAP.items():
        idx=ids[bone];source=ix[src];restQ=rig['world'][idx];align=R.identity()
        if child and child in ix:
            srcvec=d['offset'][ix[child]]
            if np.linalg.norm(srcvec)<1e-6 and ('hand' in bone):
                alt=('Left' if bone.endswith('_l') else 'Right')+'HandIndex1';srcvec=d['offset'][ix[alt]]
            if np.linalg.norm(srcvec)>1e-6:
                srcdir=unit(srcvec);targetdir=restQ.apply([0,1,0])
                align=R.align_vectors(srcdir[None,:],targetdir[None,:])[0]
        desired[idx]=heading*d['rot'][source][frames]*align*restQ
    # Calculate actual target local quaternions and FK locations, including
    # unmapped rig nodes between the motion axes and the armature root.
    world={};positions={};locals={}
    def rec(i):
        if i in world:return
        pa=rig['parents'][i];off=rig['offset'][i];local=rig['local'][i]
        if pa<0:
            world[i]=desired.get(i,R.concatenate([local]*n));positions[i]=np.tile(off,(n,1));locals[i]=world[i]
        else:
            rec(pa);world[i]=desired.get(i,world[pa]*local);positions[i]=positions[pa]+world[pa].apply(off);locals[i]=world[pa].inv()*world[i]
    for b in BONES:rec(ids[b])
    quats=np.stack([locals[ids[b]].as_quat() for b in BONES],axis=1)
    # Enforce continuous quaternion hemisphere to avoid interpolation flips.
    for f in range(1,n):
        neg=(quats[f]*quats[f-1]).sum(axis=1)<0;quats[f,neg]*=-1
    srcfeet=np.array([p[:,ix[k],1] for k in ['LeftToeBase','RightToeBase']]).T
    ground=np.percentile(srcfeet,3);srcstride=np.linalg.norm(d['offset'][ix['LeftLeg']])+np.linalg.norm(d['offset'][ix['LeftFoot']])
    targetstride=np.linalg.norm(rig['offset'][ids['calf_l']])+np.linalg.norm(rig['offset'][ids['foot_l']])
    scale=targetstride/srcstride
    # Approximate planted outsole from actual target foot/forefoot bind points
    # and the captured source floor clearance. Never turn the jump into a
    # sine-wave; both-feet airborne height comes from measured toe markers.
    low=[]
    for side in ['l','r']:
        i=ids['foot_'+side];j=ids['ball_'+side]
        for k in (i,j):
            v=rig['world'][k].inv().apply([0,-rig['pos'][k][1]+.004,0])
            low.append(positions[k][:,1]+world[k].apply(v)[:,1])
    clearance=np.maximum(0,(np.min(srcfeet[frames],axis=1)-ground)*scale)
    lift=np.clip(clearance-np.min(low,axis=0),-.38,.75)
    # Source contacts require both low clearance and a low foot velocity.
    step=1/d['dt']
    contacts=[]
    for side in ['Left','Right']:
        v=np.linalg.norm(np.gradient(p[:,ix[side+'ToeBase']],axis=0)*step*scale,axis=1)
        y=(p[:,ix[side+'ToeBase'],1]-ground)*scale
        contact=np.clip((.075-y)/.055,0,1)*np.clip((.75-v)/.63,0,1)
        contacts.append(contact[frames])
    return quats,lift,np.stack(contacts,axis=1),scale
def build(src,asset,out):
    import base64
    rig=target_rig(asset);clips={};fps=30;stride=len(BONES)*4+3
    for name,(trial,start,stop,loop,release) in CLIPS.items():
        path=Path(src)/(trial+'.bvh');d=bvh(path);a,b=clip_window(d,start,stop,name)
        frames=np.arange(a,b+1,4);q,lift,contacts,scale=retarget(d,rig,frames);duration=(len(frames)-1)/fps
        # Crossfade first/last four measured samples for loop closure. Blend
        # normalized quaternions, and preserve measured contacts where possible.
        if loop:
            for off in range(min(4,len(frames)//4)):
                blend=(4-off)/8.;i=off;j=len(frames)-1-off
                qa,qb=q[i].copy(),q[j].copy();qb[(qa*qb).sum(axis=1)<0]*=-1
                q[i]=qa*(1-blend)+qb*blend;q[j]=qb*(1-blend)+qa*blend
                q[i]/=np.linalg.norm(q[i],axis=1,keepdims=True);q[j]/=np.linalg.norm(q[j],axis=1,keepdims=True)
                mid=(lift[i]+lift[j])/2;lift[i]=lift[i]*(1-2*blend)+mid*2*blend;lift[j]=lift[j]*(1-2*blend)+mid*2*blend
        data=np.empty((len(frames),stride),dtype='<i2');data[:,:len(BONES)*4]=np.round(q.reshape(len(frames),-1)*32767).astype('<i2')
        data[:,-3]=np.round(lift*10000).astype('<i2');data[:,-2:]=np.round(contacts*32767).astype('<i2')
        root=d['positions'][:,d['names'].index('Hips')];speed=np.linalg.norm(root[b,[0,2]]-root[a,[0,2]])*scale/max(.1,(b-a)*d['dt'])
        info={'source':trial,'sourceStart':round(a*d['dt'],4),'sourceEnd':round(b*d['dt'],4),'sourceSha256':hashlib.sha256(path.read_bytes()).hexdigest(),'frames':len(frames),'seconds':round(duration,4),'loop':loop,'speed':round(float(speed),3),'release':None if release is None else round(float(np.clip((release-a*d['dt'])/max(.01,duration),0,1)),4),'data':base64.b64encode(data.tobytes()).decode()}
        clips[name]=info;print(name,trial,info['sourceStart'],info['sourceEnd'],'frames',len(frames),'speed',info['speed'],'lift',round(float(lift.min()),3),round(float(lift.max()),3),'release',info['release'])
    out=Path(out);out.write_text(json.dumps({'version':1,'fps':fps,'bones':BONES,'stride':stride,'clips':clips},separators=(',',':'))+'\n')
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--inspect');ap.add_argument('--source',default='/tmp/cmu-selected');ap.add_argument('--asset',default='public/assets/tabletop-basketball/athlete.glb');ap.add_argument('--out',default='public/assets/tabletop-basketball/motions.json');args=ap.parse_args()
    if args.inspect:analyse(bvh(args.inspect))
    else:build(args.source,args.asset,args.out)
