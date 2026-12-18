'use strict';
// ---------------------------------------------------------------------------
// 材质包 (resource packs): Java 版材质包的贴图，按 tile 名重新打包成图集（packs/<id>/atlas.png + pack.json）。
//   - packs/index.json: 可用的材质包 (name, en, author, license, source, version, res, count, files, size, icon...)
//   - 和模组一样是下到浏览器里：模组界面的「材质包」入口下载 / 删除；下载后在「创建新的世界」/「编辑世界」里勾选，
//     每个世界记下自己用的材质包 (world.packs)；打开世界时本页加载的材质包不同就带着它们重新载入一次
//   - Renderer.init() 建纹理时，只要启用里有原生 32× 材质包，就用 Packs.buildHiRes() 构建 32px 一格的 GPU 图集
//     （原版 16px 与模组贴图最近邻放大 2× 作底，材质包用原生 32× 贴图覆盖；后选的包盖住先选的；动画贴图保持原样）
//     只有 16× 包或没开包时 GPU 图集还是原来的 16px；Packs.apply() 另外叠一份 16px 图集给 UI 图标 / 手持物品用
//   - 找不到对应 tile 的贴图（新版新加的物品等）直接跳过，不影响加载
// ---------------------------------------------------------------------------
const Packs = {
  KEY: 'mcjs-packs',
  active: [],          // 这一页载入时启用的材质包（这个世界用的）
  always: [],
  boot: null,
  index: null,
  defs: {},
  state() { try { return JSON.parse(localStorage.getItem(this.KEY) || '{}') || {}; } catch (e) { return {}; } },
  save(s) { try { localStorage.setItem(this.KEY, JSON.stringify(s)); } catch (e) { } },
  init() {
    const s = this.state(), ok = (id) => /^[a-z0-9_]{1,32}$/.test(id);
    const off = typeof location !== 'undefined' && /[?&]nomods\b/.test(location.search);
    this.always = ((typeof self !== 'undefined' && self.PACKS_ALWAYS) || []).filter(ok);
    this.testing = (typeof Mods !== 'undefined' && Mods.testing) || [];
    const b = (typeof Mods !== 'undefined' && Mods.boot) || null;
    this.boot = b;
    if (off || !b || !Array.isArray(b.packs)) { this.active = []; return; }
    this.active = [...new Set(b.packs.filter((id) => ok(id) && (this.always.includes(id) || this.testing.includes(id) || (s.downloaded && s.downloaded[id]))))];
  },
  same(a, b) { return [...new Set(a || [])].sort().join(',') === [...new Set(b || [])].sort().join(','); },
  dir(id) { return 'packs/' + id + '/'; },
  async loadIndex() {
    if (this.index) return this.index;
    const r = await fetch('packs/index.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('读取材质包列表失败（' + r.status + '）');
    return (this.index = await r.json());
  },
  isDownloaded(id) { const s = this.state(); return this.always.includes(id) || (this.testing || []).includes(id) || !!(s.downloaded && s.downloaded[id]); },
  listed(ix) { return ((ix || this.index || {}).packs || []); },
  nameOf(id) { const p = ((this.index && this.index.packs) || []).find((x) => x.id === id); return (p && p.name) || id; },
  // 下载（一次一个）：进度按字节；成功记进 state.downloaded
  dl: null,
  download(pack, onProgress, background = false) {
    const cur = this.dl;
    if (cur && cur.id === pack.id) {
      if (onProgress) cur.listeners.push(onProgress);
      return cur.promise;
    }
    if (cur) {
      if (!background && cur.background) { cur.cancelled = true; if (this.dl === cur) this.dl = null; cur.promise.catch(() => { }); }
      else return Promise.reject(new Error('正在下载另一个材质包'));
    }
    const files = pack.files && pack.files.length ? pack.files : ['pack.json', 'atlas.png'];
    const total = pack.size || 0;
    const dl = this.dl = { id: pack.id, total, done: 0, background, listeners: onProgress ? [onProgress] : [], cancelled: false };
    const tell = () => { for (const f of dl.listeners) { try { f(dl.done, dl.total); } catch (e) { } } };
    const one = async (f) => {
      let lastErr = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (dl.cancelled) throw new Error('已取消');
        const ac = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = ac ? setTimeout(() => { try { ac.abort(); } catch (e) { } }, 120000) : 0;
        let got = 0;
        try {
          const r = await fetch(this.dir(pack.id) + f, ac ? { cache: 'no-cache', signal: ac.signal } : { cache: 'no-cache' });
          if (!r.ok) throw new Error(f + '：' + r.status);
          const rd = r.body && r.body.getReader ? r.body.getReader() : null;
          if (rd) { for (;;) { const { done: end, value } = await rd.read(); if (end) break; got += value.length; dl.done += value.length; tell(); } }
          else { got = (await r.arrayBuffer()).byteLength; dl.done += got; tell(); }
          clearTimeout(timer);
          return;
        } catch (e) {
          clearTimeout(timer); dl.done -= got; lastErr = e;
          if (dl.cancelled) throw new Error('已取消');
          if (attempt < 2) await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        }
      }
      throw lastErr || new Error(f + '：下载失败');
    };
    dl.promise = (async () => {
      try {
        for (const f of files) {
          if (dl.total && dl.done >= dl.total) break;
          await one(f);
        }
        const s = this.state();
        (s.downloaded || (s.downloaded = {}))[pack.id] = pack.version || '1';
        delete (s.partial || {})[pack.id];
        this.save(s);
        if (total && dl.done < total) dl.done = total;
        tell();
      } finally { if (this.dl === dl) this.dl = null; }
    })();
    return dl.promise;
  },
  remove(id) {
    const s = this.state();
    if (s.downloaded) delete s.downloaded[id];
    if (s.partial) delete s.partial[id];
    this.save(s);
  },
  // ---- 把启用的材质包叠到图集 canvas 上（xy 是 tile 在 stripCanvas 里的格子，sc = stripCols）----
  _sample(d, W, sx0, sy0, ts, out) {
    // 把 ts×ts 的源贴图缩成 16×16，面积平均（alpha 加权）
    const k = ts / 16;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let r = 0, g = 0, b = 0, a = 0, w = 0;
      const y0 = Math.floor(y * k), y1 = Math.max(y0 + 1, Math.floor((y + 1) * k));
      const x0 = Math.floor(x * k), x1 = Math.max(x0 + 1, Math.floor((x + 1) * k));
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const i = ((sy0 + yy) * W + sx0 + xx) * 4, al = d[i + 3];
        a += al; const ww = al + 1; r += d[i] * ww; g += d[i + 1] * ww; b += d[i + 2] * ww; w += ww;
      }
      const o = (y * 16 + x) * 4;
      out[o] = r / w; out[o + 1] = g / w; out[o + 2] = b / w; out[o + 3] = a / ((y1 - y0) * (x1 - x0));
    }
  },
  // 每个包只读一次 pack.json + atlas.png，16px 图集（UI 图标）和 32px 高清图集共用
  _loaded: {},
  async loadPack(id) {
    if (this._loaded[id]) return this._loaded[id];
    const r = await fetch(this.dir(id) + 'pack.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('pack.json ' + r.status);
    const meta = await r.json();
    const img = await loadImage(this.dir(id) + (meta.atlas || 'atlas.png'));
    return (this._loaded[id] = { meta, img });
  },
  // 启用中的材质包里有原生 32× 的话，建一份 32px 一格的图集数据（原版 16px 用最近邻放大 2× 作底，模组贴图同样放大，
  // 材质包按启用顺序用原生 32× 贴图覆盖；只有 16× 包时返回 null，沿用原来的 16px 图集）
  async buildHiRes(sc, n) {
    if (!this.active.length || typeof ASSETS === 'undefined' || typeof loadImage !== 'function') return null;
    const packs = [];
    for (const id of this.active) { try { packs.push(Object.assign({ id }, await this.loadPack(id))); } catch (e) { console.warn('材质包读取失败：' + id, e); } }
    if (!packs.some((p) => (p.meta.tile || 16) >= 32)) return null;
    const TS = 32, base = await loadImage(ASSETS.strip);
    const rows = Math.max(Math.ceil(n / sc), Math.ceil(base.height / 16));
    const cv = document.createElement('canvas'); cv.width = sc * TS; cv.height = rows * TS;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingEnabled = false;
    // 原版底图（含所有动画帧）：最近邻放大 2×
    cx.drawImage(base, 0, 0, base.width * 2, base.height * 2);
    // 模组贴图（16×16 的 PNG）：也放大到 32px 一格，最近邻保持原样
    for (const e of (ASSETS.extra || [])) {
      if (e.src) {
        const im = await loadImage(e.src).catch(() => null);
        if (im) cx.drawImage(im, 0, Math.floor(e.at / sc) * TS, im.width * 2, im.height * 2);
        continue;
      }
      const ims = await Promise.all(e.files.map((f) => loadImage(f).catch(() => null)));
      ims.forEach((im, i) => { if (!im) return; const k = e.at + i; cx.drawImage(im, 0, 0, Math.min(16, im.width), Math.min(16, im.width), (k % sc) * TS, Math.floor(k / sc) * TS, TS, TS); });
    }
    // 材质包按启用顺序覆盖（后面的盖住前面的；16× 的包在 32px 图集里放大 2×）
    for (const p of packs) {
      try {
        const { meta, img } = p, ts = meta.tile || 32, cols = meta.cols || Math.floor(img.width / ts);
        for (let i = 0; i < (meta.names || []).length; i++) {
          const name = meta.names[i], k = ASSETS.tiles[name];
          if (k === undefined || k >= n || (ASSETS.anims && name in ASSETS.anims)) continue;
          const sx0 = (i % cols) * ts, sy0 = Math.floor(i / cols) * ts;
          if (sx0 + ts > img.width || sy0 + ts > img.height) continue;
          const dx = (k % sc) * TS, dy = Math.floor(k / sc) * TS;
          cx.clearRect(dx, dy, TS, TS);
          cx.drawImage(img, sx0, sy0, ts, ts, dx, dy, TS, TS);
        }
      } catch (e) { console.warn('材质包覆盖失败：' + p.id, e); }
    }
    const grid = cx.getImageData(0, 0, cv.width, cv.height).data;
    const out = new Uint8ClampedArray(n * TS * TS * 4);
    for (let k = 0; k < n; k++) {
      const x0 = (k % sc) * TS, y0 = Math.floor(k / sc) * TS;
      for (let y = 0; y < TS; y++) { const src = ((y0 + y) * cv.width + x0) * 4; out.set(grid.subarray(src, src + TS * 4), (k * TS + y) * TS * 4); }
    }
    return { size: TS, data: out, packs: packs.filter((p) => (p.meta.tile || 16) >= 32).map((p) => p.id) };
  },
  async apply(cx, sc) {
    if (!this.active.length || typeof ASSETS === 'undefined' || typeof loadImage !== 'function') return 0;
    const tileC = document.createElement('canvas'); tileC.width = 16; tileC.height = 16;
    const tcx = tileC.getContext('2d'); const out = tcx.createImageData(16, 16);
    let total = 0;
    for (const id of this.active) {
      try {
        const { meta, img } = await this.loadPack(id);
        const ts = meta.tile || 32, cols = meta.cols || Math.floor(img.width / ts);
        let data;
        if (ts === 16) {
          // 16×16 的包直接画
          for (let i = 0; i < (meta.names || []).length; i++) {
            const name = meta.names[i], k = ASSETS.tiles[name];
            if (k === undefined || (ASSETS.anims && name in ASSETS.anims)) continue;
            cx.clearRect((k % sc) * 16, Math.floor(k / sc) * 16, 16, 16);
            cx.drawImage(img, (i % cols) * 16, Math.floor(i / cols) * 16, 16, 16, (k % sc) * 16, Math.floor(k / sc) * 16, 16, 16);
            total++;
          }
          continue;
        }
        const srcC = document.createElement('canvas'); srcC.width = img.width; srcC.height = img.height;
        const sx = srcC.getContext('2d', { willReadFrequently: true }); sx.drawImage(img, 0, 0);
        data = sx.getImageData(0, 0, img.width, img.height).data;
        for (let i = 0; i < (meta.names || []).length; i++) {
          const name = meta.names[i], k = ASSETS.tiles[name];
          if (k === undefined || (ASSETS.anims && name in ASSETS.anims)) continue;
          const sx0 = (i % cols) * ts, sy0 = Math.floor(i / cols) * ts;
          if (sx0 + ts > img.width || sy0 + ts > img.height) continue;
          this._sample(data, img.width, sx0, sy0, ts, out.data);
          tcx.putImageData(out, 0, 0);
          const dx = (k % sc) * 16, dy = Math.floor(k / sc) * 16;
          cx.clearRect(dx, dy, 16, 16); cx.drawImage(tileC, dx, dy);
          total++;
        }
      } catch (e) { console.warn('材质包加载失败：' + id, e); }
    }
    return total;
  },
};
Packs.init();