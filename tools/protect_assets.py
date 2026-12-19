#!/usr/bin/env python3
"""为模组与材质包添加版权水印/来源标记（PNG tEXt 注入）并生成校验清单。
注意：任何前端静态资源在技术上都能被下载，此脚本用于声明归属、留痕与篡改检测，不是强加密。"""
import os, sys, json, hashlib, zlib, struct

TEXT_KEY = b'Copyright'
TEXT_VAL = 'OpusMC 烦人的村民还原项目 - 原创整理，禁止搬运/二次分发'.encode('utf-8')

def png_add_text(data):
    if data[:8] != b'\x89PNG\r\n\x1a\n': return data
    out = data[:8]; pos = 8; inserted = False
    while pos < len(data):
        ln = struct.unpack('>I', data[pos:pos+4])[0]; typ = data[pos+4:pos+8]
        chunk = data[pos:pos+8+ln+4]
        if typ == b'tEXt' and chunk[8:8+ln].split(b'\0',1)[0] == TEXT_KEY:
            pos += 8 + ln + 4  # 已存在，跳过旧块
            continue
        out += chunk
        if typ == b'IHDR' and not inserted:
            payload = TEXT_KEY + b'\0' + TEXT_VAL
            out += struct.pack('>I', len(payload)) + b'tEXt' + payload + struct.pack('>I', zlib.crc32(b'tEXt' + payload) & 0xffffffff)
            inserted = True
        pos += 8 + ln + 4
    return out

def walk_png(root):
    for r, _, fs in os.walk(root):
        for f in fs:
            if f.lower().endswith('.png'): yield os.path.join(r, f)

def main():
    roots = ['mods/annoyingvillagers', 'packs']
    manifest = {}
    n = 0
    for root in roots:
        if not os.path.isdir(root): continue
        for p in walk_png(root):
            data = open(p, 'rb').read()
            if TEXT_VAL not in data:
                open(p, 'wb').write(png_add_text(data)); n += 1
        for r, _, fs in os.walk(root):
            for f in fs:
                p = os.path.join(r, f).replace('\\', '/')
                if p.endswith(('.png', '.ogg', '.json', '.js')) and not p.endswith('manifest.json'):
                    manifest[p] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
    json.dump({'owner': 'OpusMC', 'notice': '禁止搬运/二次分发；仅用于来源校验与篡改检测', 'count': len(manifest), 'files': manifest}, open('tools/asset_manifest.json', 'w'), ensure_ascii=False, indent=0)
    # 在模组与材质包索引里写入水印与摘要
    for idxp, root in [('mods/annoyingvillagers/manifest.json', 'mods/annoyingvillagers'), ('packs/manifest.json', 'packs')]:
        try:
            m = json.load(open(idxp)) if os.path.exists(idxp) else {}
        except Exception:
            m = {}
        sub = {k: v for k, v in manifest.items() if k.startswith(root + '/')}
        m['owner'] = 'OpusMC'; m['copyright'] = '禁止搬运/二次分发'; m['digest'] = hashlib.sha256(json.dumps(sub, sort_keys=True).encode()).hexdigest(); m['files'] = sub
        json.dump(m, open(idxp, 'w'), ensure_ascii=False)
    print('watermarked png:', n, 'hashed:', len(manifest))

if __name__ == '__main__': main()
