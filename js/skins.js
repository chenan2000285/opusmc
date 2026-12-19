'use strict';
// ---------------------------------------------------------------------------
// Skins (game/ACCOUNT_PLAN.md「皮肤系统」): preset skins (skins_data.js, loaded when needed) and a premium player's
// skin looked up by name (the room service asks Mojang: skin and arm model, never their cape). Classic (4 px) or slim
// (3 px) arms, the second layer, old 64 x 32 skins turned into 64 x 64 like vanilla; the first-person arm uses the
// skin too. In a room the web players tell each other what they wear (a 'look' message the room service passes on).
// Presets are free; a premium player's skin needs 三连 (Account.has('skin')); keeping a choice needs an account.
// ---------------------------------------------------------------------------
const Skins = (() => {
  const canv = new Map();   // id -> 64 x 64 canvas
  const loading = new Map();
  let presetsP = null;
  // ---- 皮肤下载包：默认只有史蒂夫；用户在皮肤界面点「下载皮肤包」后一次性解锁全部 ----
  const PACK_KEY = 'mcjs-skin-pack-v1';
  let pack = null;
  function packInstalled() {
    if (pack) return true;
    try { const raw = localStorage.getItem(PACK_KEY); if (raw) { const a = JSON.parse(raw); if (Array.isArray(a) && a.length) { pack = a; return true; } } } catch (e) { }
    return false;
  }
  function packList() { return packInstalled() ? pack : null; }
  function downloadPack() {
    if (packInstalled()) return Promise.resolve(pack);
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'js/skins_pack.js?v=1';
      s.onload = () => {
        const all = self.SKIN_PACK;
        if (!Array.isArray(all) || !all.length) { rej(new Error('皮肤包是空的')); return; }
        pack = all;
        try { localStorage.setItem(PACK_KEY, JSON.stringify(all)); } catch (e) { /* 空间不够就只在这次打开期间可用 */ }
        presetsP = null;
        res(all);
      };
      s.onerror = () => rej(new Error('皮肤包下载失败，请检查网络后重试'));
      document.head.appendChild(s);
    });
  }
  function presets() {
    if (packInstalled()) return Promise.resolve(pack);
    if (self.SKIN_PRESETS) return Promise.resolve(self.SKIN_PRESETS);
    if (!presetsP) presetsP = new Promise((res) => { const s = document.createElement('script'); s.src = 'js/skins_data.js?v=2'; s.onload = () => res(self.SKIN_PRESETS || []); s.onerror = () => res([]); document.head.appendChild(s); });
    return presetsP;
  }
  // an image -> a 64 x 64 skin canvas (vanilla SkinTextureDownloader.processLegacySkin for 64 x 32 ones)
  function normalize(img, fit) {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
    if (fit) x.drawImage(img, 0, 0, 64, 64);
    else x.drawImage(img, 0, 0);
    if (!fit && img.height === 32) {
      const copy = (sx, sy, dx, dy, w, h) => { const d = x.getImageData(sx, sy, w, h), o = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let k = 0; k < 4; k++) o.data[(j * w + i) * 4 + k] = d.data[(j * w + (w - 1 - i)) * 4 + k]; x.putImageData(o, sx + dx, sy + dy); };
      copy(4, 16, 16, 32, 4, 4); copy(8, 16, 16, 32, 4, 4); copy(0, 20, 24, 32, 4, 12); copy(4, 20, 16, 32, 4, 12); copy(8, 20, 8, 32, 4, 12); copy(12, 20, 16, 32, 4, 12);
      copy(44, 16, -8, 32, 4, 4); copy(48, 16, -8, 32, 4, 4); copy(40, 20, 0, 32, 4, 12); copy(44, 20, -8, 32, 4, 12); copy(48, 20, -16, 32, 4, 12); copy(52, 20, -8, 32, 4, 12);
    }
    // the base layer has no see-through pixels; a hat drawn fully opaque (old skins) is no hat at all
    const d = x.getImageData(0, 0, 64, 64), p = d.data, A = (i, j) => p[(j * 64 + i) * 4 + 3];
    const opaque = (x0, y0, x1, y1) => { for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) p[(j * 64 + i) * 4 + 3] = 255; };
    opaque(0, 0, 32, 16); opaque(0, 16, 64, 32); opaque(16, 48, 48, 64);
    let full = true; for (let j = 0; j < 16 && full; j++) for (let i = 32; i < 64; i++) if (A(i, j) < 128) { full = false; break; }
    if (full) for (let j = 0; j < 16; j++) for (let i = 32; i < 64; i++) p[(j * 64 + i) * 4 + 3] = 0;
    x.putImageData(d, 0, 0);
    return cv;
  }
  const loadImg = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('皮肤图片读不出来')); im.src = src; });
  // a skin's canvas: 'p:<preset id>' or 'm:<premium name>' (loaded once, then from memory)
  function load(id) {
    if (canv.has(id)) return Promise.resolve(canv.get(id));
    if (loading.has(id)) return loading.get(id);
    const p = (async () => {
      let src, slim = false;
      if (id.startsWith('p:')) { const s = (await presets()).find((q) => q.id === id.slice(2)); if (!s) throw new Error('没有这个皮肤'); src = s.png; slim = s.slim; }
      else if (id.startsWith('m:')) {
        let v = null; try { v = JSON.parse(localStorage.getItem('mcjs-skin-' + id.slice(2).toLowerCase()) || 'null'); } catch (e) { }
        if (!v || Date.now() - v.at > 86400e3) { v = await RoomService.api('/api/skin?name=' + encodeURIComponent(id.slice(2))); v.at = Date.now(); try { localStorage.setItem('mcjs-skin-' + id.slice(2).toLowerCase(), JSON.stringify(v)); } catch (e) { } }
        src = 'data:image/png;base64,' + v.png; slim = v.slim;
      } else if (id.startsWith('c:')) {
        try { src = localStorage.getItem('mcjs-custom-skin-' + id.slice(2)); } catch (e) { src = null; }
        if (!src) throw new Error('还没有上传自定义皮肤');
      } else throw new Error('皮肤编号不对');
      const im = await loadImg(src);
      const cv = normalize(im, id.startsWith('c:') && !(im.width === 64 && (im.height === 64 || im.height === 32))); cv.slim = slim;
      canv.set(id, cv);
      return cv;
    })();
    loading.set(id, p);
    p.catch(() => loading.delete(id));
    return p;
  }
  // a look ({skin: id, slim, cape}) -> what to draw; skins still loading show Steve meanwhile
  const keyOf = (id) => 'skin_' + id.replace(/[^A-Za-z0-9_:]/g, '_');
  function tex(r, id) {
    if (!id) return 'steve';
    const k = keyOf(id);
    if (r.entityTex[k]) return k;
    const cv = canv.get(id);
    if (cv) { r.entityTex[k] = r.tex2D(cv, false); return k; }
    load(id).catch(() => { });
    return 'steve';
  }
  // this player's look: the preview being chosen, else the account's (a premium skin only once 三连 is done)
  let preview = null;
  function lookOf(g, e) {
    if (e === g.player) {
      if (preview) return preview;
      const s = Account.data && Account.data.skin;
      if (!s) return null;
      if (s.skin && s.skin.startsWith('m:') && !Account.has('skin')) return { skin: null, slim: false, cape: s.cape };
      return s;
    }
    return e.look || null;
  }
  function initModels(r) {
    if (r.models.steve_slim) return;
    const P = (parts) => { for (const p of parts) p.mesh = r.makeModelPart(p.boxes, 64, 64); return { parts }; };
    // slim arms (vanilla PlayerModel slim: 3 px wide, the pivot in the same place)
    r.models.steve_slim = P(r.models.steve.parts.map((p) => {
      if (p.name === 'rarm') return { name: 'rarm', pivot: [5.5, 22, 0], boxes: [[40, 16, -1.5, -10, -2, 3, 12, 4], [40, 32, -1.5, -10, -2, 3, 12, 4, 0.25]] };
      if (p.name === 'larm') return { name: 'larm', pivot: [-5.5, 22, 0], boxes: [[32, 48, -1.5, -10, -2, 3, 12, 4], [48, 48, -1.5, -10, -2, 3, 12, 4, 0.25]] };
      return { name: p.name, pivot: p.pivot, boxes: p.boxes, rotX: p.rotX, rotY: p.rotY, parent: p.parent };
    }));
    r.models.arm_slim = P([{ name: 'arm', pivot: [0, 0, 0], boxes: [[40, 16, -1.5, -10, -2, 3, 12, 4], [40, 32, -1.5, -10, -2, 3, 12, 4, 0.25]] }]);
    r.models.arm_left_slim = P([{ name: 'arm', pivot: [0, 0, 0], boxes: [[32, 48, -1.5, -10, -2, 3, 12, 4], [48, 48, -1.5, -10, -2, 3, 12, 4, 0.25]] }]);
  }
  async function setCustom(dataUrl, key) {
    key = key || 'mine';
    if (!/^data:image\//.test(String(dataUrl || ''))) throw new Error('请选择一张图片');
    try { localStorage.setItem('mcjs-custom-skin-' + key, dataUrl); } catch (e) { throw new Error('图片太大，浏览器存不下'); }
    const id = 'c:' + key; canv.delete(id); loading.delete(id);
    return load(id);
  }
  const api = {
    presets, load, normalize, packInstalled, downloadPack, packList, setCustom,
    modelOf(g, e) { const l = lookOf(g, e); if (l && l.slim) { initModels(g.renderer); return 'steve_slim'; } return 'steve'; },
    texOf(g, e) { const l = lookOf(g, e); return tex(g.renderer, l && l.skin); },
    armOf(g, left) { const l = lookOf(g, g.player); if (l && l.slim) { initModels(g.renderer); return left ? 'arm_left_slim' : 'arm_slim'; } return left ? 'arm_left' : 'arm'; },
    setPreview(l) { preview = l; },
    preview() { return preview; },
    // what this player wears, for the others in a room (and the decorations it owns: cosmetics.js)
    mine(g) { const l = lookOf(g, g.player) || {}; return { skin: l.skin || null, slim: !!l.slim, cape: Capes.of(g, g.player), ...(typeof Cosmetics !== 'undefined' ? Cosmetics.mine(g) : {}) }; },
  };
  return api;
})();

// ---- in a room: tell the others what this player wears, and take theirs ----
(() => {
  // (hat, pet, pre: the decorations' names, cosmetics.js - the room service checked they are owned)
  const word = (v) => !v || /^[a-z]{3,16}$/.test(String(v));
  const ok = (l) => l && typeof l === 'object' && (l.skin === null || /^(p:[a-z_]{3,20}|m:[A-Za-z0-9_]{3,16}|c:[a-zA-Z0-9_]{1,16})$/.test(l.skin || '')) && (!l.cape || Capes.info(l.cape)) && word(l.hat) && word(l.pet) && word(l.pre);
  const om = NetClient.prototype.onMessage;
  NetClient.prototype.onMessage = function (m) {
    if (m && m.t === 'look') {
      if (!ok(m.look)) return;
      (this.looks || (this.looks = new Map())).set(String(m.name), { skin: m.look.skin || null, slim: !!m.look.slim, cape: m.look.cape || null, hat: m.look.hat || null, pet: m.look.pet || null, pre: m.look.pre || null });
      for (const e of this.g.entities) if (e.type === 'player' && e.name === m.name) e.look = this.looks.get(m.name);
      return;
    }
    const r = om.call(this, m);
    if (m && m.t === 'room') this.sendLook();
    return r;
  };
  NetClient.prototype.sendLook = function () { try { this.send({ t: 'look', look: Skins.mine(this.g) }); } catch (e) { } };
  // a player who appears gets the look already known for its name
  const dm = Game.prototype.drawMob;
  Game.prototype.drawMob = function (e, ip, a, env, l) {
    if (e.type === 'player' && e !== this.player && !e.look && this.net && this.net.looks) e.look = this.net.looks.get(e.name) || null;
    return dm.call(this, e, ip, a, env, l);
  };
})();

// ---- 皮肤和装饰: a turning 3D preview, the skins, the capes, the hats, pets and name prefixes (cosmetics.js);
// locked ones say how to get them ----
class WardrobeScreen extends FormScreen {
  constructor(game, parent) {
    super(game, '皮肤和装饰', parent); this.titleY = 8;
    const s = (Account.data && Account.data.skin) || {};
    this.look = { skin: s.skin || null, slim: !!s.slim, cape: s.cape || null, hat: s.hat || null, pet: s.pet || null, pre: s.pre || null };
    this.tab = 'skin'; this.page = 0; this.mojang = s.skin && s.skin.startsWith('m:') ? s.skin.slice(2) : ''; this.list = [];
    this.yaw = 0.5; this.drag = null; this.busy = false;
    Skins.presets().then((l) => { this.list = l; for (const p of l) Skins.load('p:' + p.id).catch(() => { }); if (this.game.ui.screen === this) this.layout(); });
    Account.loadGate();
  }
  get dirty() {
    const s = (Account.data && Account.data.skin) || {};
    return (s.skin || null) !== this.look.skin || !!s.slim !== this.look.slim || ['cape', 'hat', 'pet', 'pre'].some((k) => (s[k] || null) !== (this.look[k] || null));
  }
  // a sign-in reward not owned yet: to the sign-in card (checkin.js), else a line saying how
  toCheckin(id) {
    if (this.giftOf(id) && typeof NewsBoard !== 'undefined') { NewsBoard.open(this.game, this, false); return; }
    const inf = typeof Cosmetics !== 'undefined' && Cosmetics.info(id);
    if (inf && inf.go === 'mods' && typeof openModsScreen === 'function') { openModsScreen(this.game, this); return; }
    if (inf && inf.how) { this.say(inf.how[0]); return; }
    if (typeof CheckinScreen !== 'undefined' && typeof Checkin !== 'undefined' && Checkin.shown()) this.game.ui.open(new CheckinScreen(this.game, this));
    else this.say('签到活动奖励：活动期间每天登录签到，累计签到就能领');
  }
  // how a locked sign-in reward is got: its day in the event's rewards as last read (checkin.js keeps it, also
  // across reloads; the server may change the order, so never hardcoded), else just that it's a reward
  // an announcement's gift (news.js): the published announcement that gives it
  giftOf(id) { return !!id && typeof NewsBoard !== 'undefined' && (NewsBoard.list || []).some((x) => x.gift === id && !x.draft); }
  evHow(id) {
    if (this.giftOf(id)) return ['公告里的礼物', '点一下去领取'];
    // (one given some other way - cosmetics.js LIST: how)
    const inf = typeof Cosmetics !== 'undefined' && Cosmetics.info(id);
    if (inf && inf.how) return inf.how;
    const st = typeof Checkin !== 'undefined' && Checkin.st, R = st && st.event && Array.isArray(st.event.rewards) ? st.event.rewards : [];
    const i = R.indexOf(id);
    return [i >= 0 ? '签到第 ' + (i + 1) + ' 天' : '签到活动奖励', ...(typeof Checkin !== 'undefined' && Checkin.shown() ? ['点一下去签到'] : [])];
  }
  pv() { const u = this.game.ui; return { x: Math.max(8, Math.floor(u.w / 2 - 190)), y: 26, w: 110, h: 170 }; }
  layout() {
    const u = this.game.ui, g = this.game, P = this.pv(), x0 = P.x + P.w + 10, W = Math.min(270, u.w - x0 - 8);
    this.fields = {}; this.widgets = [];
    const TABS = [['skin', '皮肤'], ['cape', '披风'], ['hat', '帽子'], ['pet', '宠物'], ['pre', '前缀']], tw = W / TABS.length;
    TABS.forEach(([k, cn], i) => this.widgets.push({ x: Math.round(x0 + i * tw), y: 24, w: Math.round(x0 + (i + 1) * tw) - Math.round(x0 + i * tw) - 2, h: 18, label: cn,
      color: this.tab === k ? '#FFFF55' : undefined, onClick: () => { this.tab = k; this.page = 0; this.layout(); } }));
    const cell = 30, cols = Math.max(3, Math.floor(W / cell)), y0 = 48;
    if (this.tab === 'skin') {
      const all = [{ id: null, name: '默认（史蒂夫）' }, ...this.list.filter((p) => p.id !== 'steve_wide')];   // 默认只有史蒂夫；下载皮肤包后全部免费可用
      // 68 款皮肤一屏放不下：按能放下的行数分页
      const rowsFit = Math.max(2, Math.floor((u.h - y0 - 92) / (cell + 2)));
      const per = cols * rowsFit, pages = Math.max(1, Math.ceil(all.length / per));
      this.page = Math.min(this.page || 0, pages - 1);
      const items = all.slice(this.page * per, this.page * per + per);
      items.forEach((p, i) => {
        const cx = x0 + (i % cols) * cell, cy = y0 + Math.floor(i / cols) * (cell + 2);
        this.widgets.push({ x: cx, y: cy, w: cell - 2, h: cell - 2, label: '', skinIcon: p.id, sel: (p.id ? 'p:' + p.id : null) === this.look.skin, tip: [p.name + (p.id ? (p.slim ? '（纤细）' : '（经典）') : '')],
          onClick: () => { this.look.skin = p.id ? 'p:' + p.id : null; this.look.slim = !!p.slim; this.layout(); } });
      });
      let yy = y0 + Math.ceil(items.length / cols) * (cell + 2) + 2;
      if (!Skins.packInstalled()) {
        this.widgets.push({ x: x0, y: yy, w: W, h: 20, gold: true, label: () => (this.packBusy ? '正在下载皮肤包…' : '下载皮肤包（173 款）'), enabled: !this.packBusy,
          tip: ['下载后一次性解锁全部 173 款皮肤（原有皮肤 + 100 款热门玩家皮肤）'], onClick: () => this.downloadPack() });
        yy += 23;
      }
      if (pages > 1) {
        this.widgets.push({ x: x0, y: yy, w: 26, h: 16, label: '\u25c0', enabled: this.page > 0, onClick: () => { this.page--; this.layout(); } });
        this.widgets.push({ x: x0 + W - 26, y: yy, w: 26, h: 16, label: '\u25b6', enabled: this.page < pages - 1, onClick: () => { this.page++; this.layout(); } });
        this.widgets.push({ x: x0 + 28, y: yy, w: W - 56, h: 16, label: () => '\u7b2c ' + (this.page + 1) + ' / ' + pages + ' \u9875' });
        yy += 18;
      }
      this.widgets.push({ x: x0, y: yy, w: W, h: 16, label: () => '\u624b\u81c2\uff1a' + (this.look.slim ? '\u7ea4\u7ec6\uff083 \u50cf\u7d20\uff0cAlex\uff09' : '\u7ecf\u5178\uff084 \u50cf\u7d20\uff0cSteve\uff09'), onClick: () => { this.look.slim = !this.look.slim; this.layout(); } });
      // \u6b63\u7248\u73a9\u5bb6\u7684\u76ae\u80a4\uff1a\u653e\u5728\u5de6\u4fa7\u9884\u89c8\u4e0b\u65b9\uff08\u53f3\u4fa7\u7f51\u683c\u8981\u591a\u653e\u76ae\u80a4\uff09
      const fy = P.y + P.h + 16;
      this.hintLines = ['自定义皮肤：请上传 MC 标准皮肤展开图（64×64 图片）', '乱传其他图片也会直接裁切硬套，会很丑'];
    } else if (this.tab === 'cape') {
      const items = [{ id: null, name: '不穿披风' }, ...Capes.list.filter((c) => !c.admin || Capes.unlocked(c.id))];
      items.forEach((c, i) => {
        const cx = x0 + (i % cols) * cell, cy = y0 + Math.floor(i / cols) * (cell + 12);
        const locked = c.id && !Capes.unlocked(c.id);
        // (the sign-in event's capes: owned once signed for, not unlocked by 三连 / following)
        const how = c.ev ? this.evHow('cape:' + c.id) : [c.anim ? '关注 UP 主解锁' : '给视频三连解锁', '点一下去解锁'];
        this.widgets.push({ x: cx, y: cy, w: cell - 2, h: cell + 8, label: '', capeIcon: c.id, locked, sel: c.id === this.look.cape,
          tip: [c.name + (c.anim ? '（动态）' : ''), ...(locked ? how : [])],
          onClick: () => { if (locked && c.ev) this.toCheckin('cape:' + c.id); else if (locked) g.ui.open(new UnlockScreen(g, this, c.anim ? '关注 UP 主就能穿上动态披风' : '给视频三连就能穿上静态披风')); else { this.look.cape = c.id; this.layout(); } } });
      });
    } else {
      // hats, pets, name prefixes (cosmetics.js): 'none' first, then each with its icon; all sign-in rewards for now
      const k = this.tab, C = typeof Cosmetics !== 'undefined' ? Cosmetics : null;
      const items = [{ id: null, name: { hat: '不戴帽子', pet: '不带宠物', pre: '不用前缀' }[k] }, ...(C ? C.LIST.filter((d) => d.kind === k) : [])];
      items.forEach((d, i) => {
        const cx = x0 + (i % cols) * cell, cy = y0 + Math.floor(i / cols) * (cell + 2);
        const v = d.id ? d.id.split(':')[1] : null, locked = !!d.id && !C.has(d.id);
        this.widgets.push({ x: cx, y: cy, w: cell - 2, h: cell - 2, label: '', cosIcon: d.id, locked, sel: v === (this.look[k] || null),
          tip: [d.name, ...(locked ? this.evHow(d.id) : [])],
          onClick: () => { if (locked) this.toCheckin(d.id); else { this.look[k] = v; this.layout(); } } });
      });
    }
    this.widgets.push(
      { x: P.x, y: u.h - 52, w: 110, h: 20, label: () => (this.busy ? '正在保存…' : this.dirty ? '保存' : '已保存'), gold: this.dirty, enabled: !this.busy && this.dirty, onClick: () => this.saveLook() },
      { x: P.x + 116, y: u.h - 52, w: 110, h: 20, label: '返回', onClick: () => this.back() },
    );
    if (this.tab === 'skin') this.widgets.push({ x: P.x, y: u.h - 28, w: 110, h: 20, gold: true, label: '自定义皮肤（上传图片）',
      tip: ['上传 Minecraft 标准皮肤展开图（64×64 PNG）', '必须放皮肤展开图；随便放别的图片会直接裁切硬套，生成很丑的皮肤'], onClick: () => this.pickCustom() });
  }
  async downloadPack() {
    if (this.packBusy) return;
    this.packBusy = true; this.say('正在下载皮肤包…'); this.layout();
    try {
      const l = await Skins.downloadPack();
      this.list = l;
      this.say('皮肤包下载完成，已解锁全部 ' + l.length + ' 款皮肤');
      for (const p of l) Skins.load('p:' + p.id).catch(() => { });
    } catch (e) { this.say(e.message || '皮肤包下载失败', true); }
    this.packBusy = false;
    if (this.game.ui.screen === this) this.layout();
  }
  pickCustom() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp'; inp.removeAttribute('capture'); inp.style.position = 'fixed'; inp.style.left = '-9999px'; inp.style.opacity = '0';
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; try { inp.remove(); } catch (e) { }
      if (!f) return;
      const fr = new FileReader();
      fr.onload = async () => {
        try {
          await Skins.setCustom(String(fr.result || ''), 'mine');
          const g = this.game; if (g.renderer && g.renderer.entityTex) delete g.renderer.entityTex['skin_c_mine'];
          this.look.skin = 'c:mine'; this.look.slim = false;
          this.say('已生成自定义皮肤，点「保存」生效'); this.layout();
        } catch (e) { this.say(e.message || '图片读不出来', true); }
      };
      fr.onerror = () => this.say('图片读不出来', true);
      fr.readAsDataURL(f);
    };
    document.body.appendChild(inp); inp.click();
  }
  async saveLook() {
    if (!Account.loggedIn) { this.game.ui.open(new LoginScreen(this.game, () => this.game.ui.open(this))); return; }
    this.busy = true; this.layout();
    try { await Account.update({ skin: { ...this.look } }); this.say('已保存'); if (this.game.net) this.game.net.sendLook(); }
    catch (e) { this.say(e.message, true); }
    this.busy = false; this.layout();
  }
  back() { Skins.setPreview(null); super.back(); }
  mouseDown(ui, mx, my, b) { const P = this.pv(); if (mx >= P.x && mx < P.x + P.w && my >= P.y && my < P.y + P.h) { this.drag = { x: mx, yaw: this.yaw }; return; } super.mouseDown(ui, mx, my, b); }
  mouseMove(ui, mx, my) { if (this.drag && ui.mouse.down) this.yaw = this.drag.yaw + (mx - this.drag.x) * 0.03; else super.mouseMove(ui, mx, my); }
  mouseUp(ui) { this.drag = null; super.mouseUp(ui); }
  draw(ui) {
    // the widgets with pictures (skins' faces, capes) are drawn here; the rest as usual
    // (the tooltips last, over the pictures: FormScreen.draw puts them right after the buttons)
    const pics = this.widgets.filter((w) => w.skinIcon !== undefined || w.capeIcon !== undefined || w.cosIcon !== undefined);
    const tips = this.widgets.filter((w) => w.tip);
    for (const w of tips) { w.tip0 = w.tip; w.tip = null; }
    try { super.draw(ui); } finally { for (const w of tips) { w.tip = w.tip0; delete w.tip0; } }
    const c = ui.ctx;
    if (this.tab === 'skin' && this.hintLines) { try { const P = this.pv(), c = ui.ctx; let hy = P.y + P.h + 6; for (const ln of this.hintLines) { Font.center(c, fitText(ln, P.w), P.x + P.w / 2, hy, '#A0A0A0'); hy += 9; } } catch (e) { } }
    for (const w of pics) {
      c.strokeStyle = w.sel ? '#FFFFFF' : '#555555'; c.lineWidth = 1; c.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
      if (w.skinIcon !== undefined) {
        const img = w.skinIcon ? this.faceOf('p:' + w.skinIcon) : this.game.renderer.images.steve;
        if (img) { c.drawImage(img, 8, 8, 8, 8, w.x + 4, w.y + 4, w.w - 8, w.h - 8); c.drawImage(img, 40, 8, 8, 8, w.x + 3, w.y + 3, w.w - 6, w.h - 6); }
      } else if (w.capeIcon) { Capes.drawFlat(c, w.capeIcon, w.x + 4, w.y + 3, 2, w.locked); if (w.locked) drawIcon(c, 'lock', w.x + w.w - 11, w.y + w.h - 11, 1, '#FFD24A'); }
      else if (w.cosIcon) { Cosmetics.drawIcon(c, w.cosIcon, w.x + 2, w.y + 2, w.w - 4, w.locked); if (w.locked) drawIcon(c, 'lock', w.x + w.w - 11, w.y + w.h - 11, 1, '#FFD24A'); }
      else Font.center(c, '无', w.x + w.w / 2, w.y + w.h / 2 - 4, '#A0A0A0');
    }
    for (const w of tips) if (ui.hit(w)) ui.tooltip(w.tip.map((t) => ({ text: t })), ui.mouse.x, ui.mouse.y);
  }
  faceOf(id) { const s = this.faceCache || (this.faceCache = new Map()); if (s.has(id)) return s.get(id); Skins.load(id).then((cv) => s.set(id, cv)).catch(() => { }); return null; }
  drawExtra(ui) {
    const c = ui.ctx, P = this.pv(), g = this.game;
    drawCard(c, P.x - 2, P.y - 2, P.w + 4, P.h + 4, false);
    // the turning preview (it turns by itself unless dragged)
    if (!this.drag) this.yaw += 0.01;
    Skins.setPreview(this.look);
    const cv = g.renderer.playerPreview(g, ui, P.x, P.y, P.w, P.h, { yaw: this.yaw });
    Skins.setPreview(null);
    if (cv) { c.imageSmoothingEnabled = false; c.drawImage(cv, P.x, P.y, P.w, P.h); }
    // (on the prefix page: the name as others will see it)
    if (this.tab === 'pre' && typeof Cosmetics !== 'undefined') Font.center(c, fitText(Cosmetics.preChar(this.look.pre) + ((Account.loggedIn && Account.name) || '玩家'), P.w - 4), P.x + P.w / 2, P.y + 4, '#FFFFFF');
    Font.center(c, '拖动可以转动', P.x + P.w / 2, P.y + P.h + 4, '#808080');
    this.drawFields(ui);
    if (!Account.loggedIn) Font.center(c, fitText('登录后才能保存（换设备、联机时别人也能看到）', ui.w - 8), ui.w / 2, ui.h - 42, '#FFD24A');
  }
}
