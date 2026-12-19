#!/usr/bin/env python3
"""资源闭环校验：检查关键原版模型/粒子/shader/语音/贴图是否齐全并输出清单。"""
import os,json,glob,sys
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
mod=os.path.join(root,'mods','annoyingvillagers')
def cnt(pat): return len(glob.glob(os.path.join(mod,pat),recursive=True))
checks={
 '物品/方块模型(183)': (cnt('models183.js'),1),
 '粒子贴图': (cnt('assets/textures/particle/*.png'),100),
 '粒子定义JSON': (cnt('assets/particles/*.json'),10),
 'shader源文件': (cnt('assets/shaders/**/*.*'),30),
 '语音OGG': (cnt('assets/sounds/**/*.ogg'),100),
 '刀光JSON': (cnt('assets/sword_trails/*.json'),44),
 'speech JSON': (cnt('assets/speech/**/*.json'),30),
 '实体皮肤': (cnt('assets/skins/*.png'),20),
 '物品贴图': (cnt('textures/*.png'),60),
}
ok=True
for k,(v,need) in checks.items():
    good=v>=need; ok=ok and good
    print(('OK ' if good else 'MISS ')+f'{k}: {v} (需要>={need})')
# 关键文件存在
for f in ['js/modext.js','tools/rig_raw_curves.json','tools/parity_checklist.md','mods/index.json','index.html']:
    p=os.path.join(root,f)
    print(('OK ' if os.path.exists(p) else 'MISS ')+f)
    ok=ok and os.path.exists(p)
# mods/index.json 文件数与磁盘一致
ix=json.load(open(os.path.join(root,'mods','index.json')))
entry=[m for m in ix['mods'] if m['id']=='annoyingvillagers'][0]
disk=[]
for r,_,fs in os.walk(mod):
    for fn in fs:
        rel=os.path.relpath(os.path.join(r,fn),mod).replace('\\','/')
        if rel.startswith('covers/') or rel=='manifest.json': continue
        disk.append(rel)
disk.sort(); good=sorted(entry.get('files',[]))==disk
print(('OK ' if good else 'MISS ')+f'mods/index.json 文件清单同步: {len(disk)} vs {len(entry.get("files",[]))}')
ok=ok and good
sys.exit(0 if ok else 1)
