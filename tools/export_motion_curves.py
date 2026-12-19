#!/usr/bin/env python3
"""从原版 AnnoyingLib RigAnimation java 源码抽取除 ATTACK1-5/_ULT/DASH/JUMP/EXTRA 之外的全部 AnimationDefinition 的
right_hand/left_hand/right_lower_leg/left_lower_leg/right_tool/left_tool 三轴曲线（KICK/ROLL/STEP/IDLE/RUN/WALK/HURT/DEATH/GUARD/LANDING 等）。"""
import re,glob,json,os
ROOT='/tmp/avlib/src/main/java/com/pla/annoyinglib/client/animation/rig_animation'
BONES=['right_hand','left_hand','right_lower_leg','left_lower_leg','right_tool','left_tool']; N=21
defs={}
for f in sorted(glob.glob(f'{ROOT}/*/*.java')):
    src=open(f).read()
    parts=re.split(r'public static final AnimationDefinition (\w+) = AnimationDefinition\.Builder\.withLength\(([\d.]+)F\)',src)
    for i in range(1,len(parts),3):
        name=parts[i]; dur=float(parts[i+1]); body=parts[i+2]; chans={}
        for m in re.finditer(r'addAnimation\("(\w+)", new AnimationChannel\(AnimationChannel\.Targets\.ROTATION,(.*?)\)\)\s*(?=\n\s*\.addAnimation|\n\s*\n|\Z)',body,re.S):
            bone=m.group(1)
            if bone not in BONES: continue
            kfs=[(float(t),float(x),float(y),float(z)) for t,x,y,z in re.findall(r'Keyframe\(([-\d.E]+)F, KeyframeAnimations\.degreeVec\(([-\d.E]+)F, ([-\d.E]+)F, ([-\d.E]+)F\)',m.group(2))]
            if kfs: chans[bone]=kfs
        if name not in defs: defs[name]=(dur,chans,os.path.basename(os.path.dirname(f)))
def sample(dur,chans):
    arr=[]
    for b in BONES:
        kfs=chans.get(b); ax=[[0]*N for _ in range(3)]
        if kfs:
            for j in range(N):
                t=dur*j/(N-1)
                if t<=kfs[0][0]: v=kfs[0]
                elif t>=kfs[-1][0]: v=kfs[-1]
                else:
                    v=kfs[-1]
                    for a,bb in zip(kfs,kfs[1:]):
                        if a[0]<=t<=bb[0]:
                            u=(t-a[0])/max(1e-6,bb[0]-a[0]); v=tuple(a[q]+(bb[q]-a[q])*u for q in range(4)); break
                for q in range(3): ax[q][j]=round(v[1+q],1)
        arr.extend(ax)
    return [round(dur,2)]+arr
out={}
for name,(dur,chans,folder) in sorted(defs.items()):
    out[name]=sample(dur,chans)
json.dump(out,open('tools/rig_motion_curves.json','w'),separators=(',',':'))
print('defs',len(defs),'out',len(out),'bytes',os.path.getsize('tools/rig_motion_curves.json'))
