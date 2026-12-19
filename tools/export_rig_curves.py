import re,glob,os,json
ROOT='/tmp/avlib/src/main/java/com/pla/annoyinglib/client/animation/rig_animation'
MAP={'SWORD':'sword','LONGSWORD':'longsword','DAGGER':'dagger','TACHI':'tachi','AXE':'axe','GREATAXE':'axe','GREATSWORD':'greatsword','UNARMED':'unarmed','OBSIDIAN_WEAPON':'obsidian','OBSIDIAN_SWORD':'obsidian','DUAL_OBSIDIAN_SWORD':'obsidian','NULL_HEROBRINE':'null_herobrine','SWORDSMAN_HEROBRINE':'swordsman_herobrine','GLAIVE_HEROBRINE':'glaive_herobrine','REAPER_HEROBRINE':'reaper_herobrine','SLEDGEHAMMER_HEROBRINE':'sledgehammer_herobrine','AEGIS_HEROBRINE':'aegis_herobrine','STAFF':'spear','SICKLE':'spear','HOOKED_SWORD':'sword','DIAMOND_ATTRACTOR':'sword','DIAMOND_BLASTER':'sword','DUAL_SWORD':'sword','DUAL_HOOKED_SWORD':'sword'}
BONES=['right_hand','left_hand','right_lower_leg','left_lower_leg','right_tool','left_tool']
out={}
for style,folder in MAP.items():
    defs={}
    for f in sorted(glob.glob(f'{ROOT}/{folder}/*.java')):
        src=open(f).read()
        parts=re.split(r'public static final AnimationDefinition (\w+) = AnimationDefinition\.Builder\.withLength\(([\d.]+)F\)',src)
        for i in range(1,len(parts),3):
            name=parts[i]; dur=float(parts[i+1]); body=parts[i+2]
            chans={}
            for m in re.finditer(r'addAnimation\("(\w+)", new AnimationChannel\(AnimationChannel\.Targets\.ROTATION,(.*?)\)\)\s*(?=\n\s*\.addAnimation|\n\s*\n|\Z)',body,re.S):
                bone=m.group(1)
                if bone not in BONES: continue
                kfs=[(float(t),float(x),float(y),float(z)) for t,x,y,z in re.findall(r'Keyframe\(([-\d.E]+)F, KeyframeAnimations\.degreeVec\(([-\d.E]+)F, ([-\d.E]+)F, ([-\d.E]+)F\)',m.group(2))]
                if kfs: chans[bone]=kfs
            defs[name]=(dur,chans)
    pref='DUAL_SWORD_ATTACK' if style in ('DUAL_SWORD','DUAL_HOOKED_SWORD') else None
    atk=sorted([k for k in defs if (k.startswith(pref) if pref else re.search(r'ATTACK_?[1-5]$',k)) and re.search(r'[1-5]$',k)],key=lambda k:int(re.search(r'([1-5])$',k).group(1)))[:5]
    if not atk: continue
    rows=[]
    for k in atk:
        dur,chans=defs[k]; N=21; arr=[]
        for bi,b in enumerate(BONES):
            kfs=chans.get(b)
            ax=[[0]*N for _ in range(3)]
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
        rows.append([round(dur,2)]+arr)
    out[style]=rows
json.dump(out,open('tools/rig_curves.json','w'),separators=(',',':'))
print(len(out),sum(len(v) for v in out.values()),os.path.getsize('tools/rig_curves.json'))

# 终极技能（_ULT）的肘膝与工具曲线
defs_all={}
for style,folder in MAP.items():
    defs={}
    for f in sorted(glob.glob(f'{ROOT}/{folder}/*.java')):
        src=open(f).read(); parts=re.split(r'public static final AnimationDefinition (\w+) = AnimationDefinition\.Builder\.withLength\(([\d.]+)F\)',src)
        for i in range(1,len(parts),3):
            name=parts[i]; dur=float(parts[i+1]); body=parts[i+2]
            chans={}
            for m in re.finditer(r'addAnimation\("(\w+)", new AnimationChannel\(AnimationChannel\.Targets\.ROTATION,(.*?)\)\)\s*(?=\n\s*\.addAnimation|\n\s*\n|\Z)',body,re.S):
                bone=m.group(1)
                if bone not in BONES: continue
                kfs=[(float(t),float(x),float(y),float(z)) for t,x,y,z in re.findall(r'Keyframe\(([-\d.E]+)F, KeyframeAnimations\.degreeVec\(([-\d.E]+)F, ([-\d.E]+)F, ([-\d.E]+)F\)',m.group(2))]
                if kfs: chans[bone]=kfs
            defs[name]=(dur,chans)
    atk=sorted([k for k in defs if k.endswith('_ULT')])
    if not atk: continue
    k=atk[0]; dur,chans=defs[k]; N=21; arr=[]
    for b in BONES:
        kfs=chans.get(b); ax=[[0]*N for _ in range(3)]
        if kfs:
            for j in range(N):
                t=dur*j/(N-1); v=kfs[0] if t<=kfs[0][0] else kfs[-1] if t>=kfs[-1][0] else next((tuple(a[q]+(bb[q]-a[q])*(t-a[0])/max(1e-6,bb[0]-a[0]) for q in range(4)) for a,bb in zip(kfs,kfs[1:]) if a[0]<=t<=bb[0]),kfs[-1])
                for q in range(3): ax[q][j]=round(v[1+q],1)
        arr.extend(ax)
    defs_all[style]=[[round(dur,2)]+arr]
json.dump(defs_all,open('tools/rig_ult_curves.json','w'),separators=(',',':'))
print('ult',len(defs_all),os.path.getsize('tools/rig_ult_curves.json'))
