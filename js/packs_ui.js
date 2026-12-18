'use strict';
// ---------------------------------------------------------------------------
// 材质包界面 (packs.js): 标题界面的「材质包」入口（在「模组」下面）、模组界面底部也有入口；
// 创建新的世界 / 编辑世界 里勾选这个世界要用的材质包；打开世界时检查并按需重新载入 / 提示先下载
// ---------------------------------------------------------------------------
const PACK_BLUE = 'rgba(120,200,255,0.55)';
const packNames = (ids) => (ids && ids.length ? ids.map((id) => Packs.nameOf(id)).join('、') : '无');

// ---- 材质包下载 / 删除界面 ----
class PacksScreen extends ModListScreen {
  constructor(game, parent) {
    super(game, '材质包'); this.parent = parent;
    this.list = null; this.note = '正在读取材质包列表…'; this.noteColor = '#A0A0A0';
    Packs.loadIndex().then((ix) => { this.list = Packs.listed(ix); this.note = ''; this.t0 = performance.now(); this.layout(); })
      .catch((e) => { this.list = []; this.note = e.message; this.noteColor = '#FF5555'; this.layout(); });
  }
  layout() {
    const u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 28, 340);
    this.area = { x: Math.floor(cx - W / 2), y: 34, w: W, h: u.h - 34 - 48 };
    this.textW = W - 45 - 72;
    const was = new Set((this.rows || []).filter((r) => r.open).map((r) => r.m.id));
    this.rows = (this.list || []).map((m) => {
      const lines = modWrap(m.brief || m.desc || '', this.textW, 2), top = 32 + lines.length * 10 + (m.usage && m.usage.length ? 10 : 0), open = was.has(m.id) && !!(m.usage && m.usage.length);
      const use = open ? m.usage.flatMap((t) => modWrap(t, W - 51, 4)) : [];
      return { m, lines, top, open, use, h: top + (open ? use.length * 10 + 16 : 0) };
    });
    this.place();
    this.widgets = [{ x: cx - 100, y: u.h - 28, w: 200, h: 20, label: '完成', onClick: () => this.back() }];
  }
  back() { this.game.ui.open(this.parent); }
  onEsc() { this.back(); }
  busy(id) { return (!!Packs.dl && Packs.dl.id === id) || (!!this.anim && this.anim.id === id); }
  anyBusy() { return !!Packs.dl || !!this.anim; }
  shown() {
    const d = Packs.dl, real = d ? (d.total ? Math.min(1, d.done / d.total) : 0) : 1;
    return this.anim ? Math.min(real, (performance.now() - this.anim.t0) / 1200) : real;
  }
  download(m) { this.anim = { id: m.id, t0: performance.now() }; Packs.download(m).catch(() => { }); this.layout(); this.follow(m); }
  async follow(m) {
    if (!m || !Packs.dl) { this.anim = null; return; }
    let ok = true;
    try { await Packs.dl.promise; } catch (e) { ok = false; this.note = '下载失败：' + e.message; this.noteColor = '#FF5555'; }
    if (ok && this.anim) { const left = 1200 - (performance.now() - this.anim.t0); if (left > 0) await new Promise((r) => setTimeout(r, left)); }
    this.anim = null;
    if (ok) { this.note = m.name + ' 下载好了：在「单人游戏」里创建或编辑世界时勾选启用'; this.noteColor = '#80FF80'; }
    if (this.game.ui.screen === this) this.layout();
  }
  remove(m) { Packs.remove(m.id); this.note = '已删除 ' + m.name + ' 的资源'; this.noteColor = '#A0A0A0'; this.layout(); }
  action(r, y) {
    const m = r.m, a = this.area;
    const got = Packs.isDownloaded(m.id), busy = this.busy(m.id);
    return { x: a.x + a.w - 66, y: y + Math.floor(((r.top || r.h) - 18) / 2), w: 60, h: 18, enabled: !this.anyBusy(), glowBlue: !got && !busy,
      label: busy ? Math.round(this.shown() * 100) + '%' : got ? '删除' : '下载', act: () => (got ? this.remove(m) : this.download(m)) };
  }
  clickRow(r, mx, ry) {
    const b = this.action(r, 0);
    if (b && b.enabled && mx >= b.x && mx < b.x + b.w && ry >= b.y - 1 && ry < b.y + b.h + 1) { Sound.init(); Sound.click(); b.act(); return; }
    if (r.m.usage && r.m.usage.length) { Sound.init(); Sound.click(); r.open = !r.open; this.layout(); }
  }
  drawRow(ui, r, y) {
    const c = ui.ctx, a = this.area, m = r.m, hov = this.hover(ui, r, y), x = a.x, W = a.w;
    const got = Packs.isDownloaded(m.id), busy = this.busy(m.id);
    c.fillStyle = hov ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.42)'; c.fillRect(x, y, W, r.h);
    c.fillStyle = hov ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.13)'; modFrame(c, x, y, W, r.h);
    if (got) { c.fillStyle = '#5FD35F'; c.fillRect(x + 1, y + 1, 2, r.h - 2); }
    drawModIcon(ui, m, x + 6, y + Math.floor((r.top - 34) / 2), 32);
    const tx = x + 45, tw = this.textW;
    drawModName(c, m, tx, y + 6, tw);
    r.lines.forEach((l, i) => Font.draw(c, l, tx, y + 17 + i * 10, '#D2D2D2'));
    const my = y + 17 + r.lines.length * 10, meta = (m.author || '') + ' · ' + (m.license || '') + ' · ' + (m.res ? m.res + ' · ' : '') + modMB(m.size || 0);
    const mt = fitText(meta, tw - 36);
    Font.draw(c, mt, tx, my, '#7F7F7F');
    if (got && !busy) Font.draw(c, '已下载', tx + Font.width(mt) + 6, my, '#7FD87F');
    const b = this.action(r, y);
    if (b) ui.button(b);
    if (m.usage && m.usage.length) {
      if (!r.open) Font.draw(c, '点开看说明 »', tx, my + 10, '#6FB8FF');
      else {
        c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x + 6, y + r.top, W - 12, 1);
        r.use.forEach((l, i) => Font.draw(c, l, x + 12, y + r.top + 6 + i * 10, '#E6E6E6'));
      }
    }
    if (busy) {
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x + 1, y + r.h - 3, W - 2, 2);
      c.fillStyle = '#4AA8FF'; c.fillRect(x + 1, y + r.h - 3, Math.round((W - 2) * this.shown()), 2);
    }
  }
  drawExtra(ui) {
    const c = ui.ctx, cx = ui.w / 2;
    Font.center(c, fitText('下载后，在「创建新的世界」或编辑世界时勾选启用', ui.w - 16), cx, 22, '#A0A0A0');
    this.drawList(ui);
    if (this.list && !this.list.length && !this.note) Font.center(c, '还没有材质包', cx, this.area.y + 20, '#A0A0A0');
    if (this.note) Font.center(c, fitText(this.note, ui.w - 16), cx, ui.h - 42, this.noteColor);
  }
}

// ---- 选世界的材质包（创建新的世界 / 编辑世界 / 材质包管理）----
class PackPickScreen extends ModListScreen {
  constructor(game, parent, chosen, onDone, opts = {}) {
    super(game, opts.title || '世界的材质包'); this.parent = parent; this.chosen = new Set(chosen || []); this.onDone = onDone; this.opts = opts;
    this.list = null;
    Packs.loadIndex().then((ix) => { this.list = Packs.listed(ix); this.t0 = performance.now(); this.layout(); })
      .catch(() => { this.list = []; this.layout(); });
  }
  layout() {
    const u = this.game.ui, cx = u.w / 2, W = Math.min(u.w - 28, 320);
    this.area = { x: Math.floor(cx - W / 2), y: 34, w: W, h: u.h - 34 - 50 };
    this.rows = (this.list || []).map((m) => ({ m, h: 32 }));
    this.place();
    const bw = Math.min(100, Math.floor((Math.min(u.w - 16, 316) - 8) / 3)), x0 = Math.floor(cx - (bw * 3 + 8) / 2);
    this.widgets = [
      { x: x0, y: u.h - 28, w: bw, h: 20, label: '完成', onClick: () => this.done() },
      { x: x0 + bw + 4, y: u.h - 28, w: bw, h: 20, label: '材质包…', onClick: () => this.toDownloads() },
      { x: x0 + 2 * bw + 8, y: u.h - 28, w: bw, h: 20, label: '取消', onClick: () => this.onEsc() },
    ];
  }
  toDownloads() { this.game.ui.open(new PacksScreen(this.game, new PackPickScreen(this.game, this.parent, [...this.chosen], this.onDone, Object.assign({}, this.opts, { was: [...(this.opts.was || this.chosen)] })))); }
  done() { this.onDone([...this.chosen]); this.game.ui.open(this.parent); }
  onEsc() { this.game.ui.open(this.parent); }
  clickRow(r) {
    const id = r.m.id;
    Sound.init(); Sound.click();
    if (!Packs.isDownloaded(id)) { this.toDownloads(); return; }
    if (this.chosen.has(id)) this.chosen.delete(id); else this.chosen.add(id);
    r.flip = performance.now();
  }
  drawRow(ui, r, y) {
    const c = ui.ctx, a = this.area, m = r.m, hov = this.hover(ui, r, y), x = a.x, W = a.w;
    const got = Packs.isDownloaded(m.id), on = got && this.chosen.has(m.id);
    if (!got) c.globalAlpha *= 0.6;
    c.fillStyle = on ? (hov ? 'rgba(70,150,255,0.34)' : 'rgba(50,130,255,0.24)') : hov ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.42)'; c.fillRect(x, y, W, r.h);
    c.fillStyle = on ? 'rgba(120,190,255,0.85)' : hov ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.13)'; modFrame(c, x, y, W, r.h);
    const bx = x + 8, by = y + 10;
    c.fillStyle = hov ? '#FFFFFF' : '#A0A0A0'; modFrame(c, bx, by, 12, 12);
    c.fillStyle = on ? '#2F7FE0' : '#101010'; c.fillRect(bx + 1, by + 1, 10, 10);
    if (on) {
      c.fillStyle = '#FFFFFF';
      for (let i = 0; i < 3; i++) c.fillRect(bx + 2 + i, by + 5 + i, 2, 2);
      for (let i = 0; i < 5; i++) c.fillRect(bx + 5 + i, by + 7 - i, 2, 2);
    }
    drawModIcon(ui, m, x + 26, y + 3, 24);
    const tx = x + 58, tw = W - 58 - (got ? 8 : 52);
    drawModName(c, m, tx, y + 5, tw);
    Font.draw(c, fitText((m.res ? m.res + ' · ' : '') + (m.brief || m.desc || ''), tw), tx, y + 18, '#A8A8A8');
    if (!got) { Font.draw(c, '未下载', x + W - 46, y + 12, '#FF9090'); c.globalAlpha /= 0.6; }
  }
  drawExtra(ui) {
    const c = ui.ctx, cx = ui.w / 2;
    Font.center(c, fitText(this.opts.world ? '世界：' + this.opts.world.name : '勾选这个世界要用的材质包（可以多选，下面的盖住上面的）', ui.w - 16), cx, 22, '#A0A0A0');
    this.drawList(ui);
    if (!this.list) Font.center(c, '正在读取材质包列表…', cx, this.area.y + 20, '#A0A0A0');
    else if (!this.list.length) Font.center(c, '还没有材质包', cx, this.area.y + 20, '#A0A0A0');
    Font.center(c, fitText('已选 ' + [...this.chosen].filter((id) => Packs.isDownloaded(id)).length + ' 个 · 进世界后生效', ui.w - 16), cx, ui.h - 43, '#A0A0A0');
  }
}
function openPacksScreen(g, parent) { g.ui.open(new PacksScreen(g, parent)); }

// ---- 标题界面：模组下面加「材质包」按钮（选项那一行再往下让 12）----
(() => {
  const lay = TitleScreen.prototype.layout;
  TitleScreen.prototype.layout = function () {
    lay.call(this);
    if (this.game.state === 'play') return;
    const u = this.game.ui, cx = u.w / 2, l = Math.floor(u.h / 4 + 48);
    for (const w of this.widgets) if (w.y === l + 96) w.y += 12;
    this.widgets.push({ x: cx - 100, y: l + 96, w: 200, h: 20, label: '材质包', glowBlue: true, tip: ['下载材质包；在「单人游戏」里创建或编辑世界时勾选启用'], onClick: () => openPacksScreen(this.game, this) });
  };
  // 模组界面底部也放一个「材质包」入口（和模组列表在一起）
  if (typeof ModsScreen !== 'undefined') {
    const ml = ModsScreen.prototype.layout;
    ModsScreen.prototype.layout = function () {
      ml.call(this);
      const u = this.game.ui, cx = u.w / 2, i = this.widgets.findIndex((w) => w.label === '完成');
      if (i >= 0) {
        this.widgets[i] = { x: cx + 2, y: u.h - 28, w: 98, h: 20, label: '完成', onClick: () => this.back() };
        this.widgets.splice(i, 0, { x: cx - 100, y: u.h - 28, w: 98, h: 20, label: '材质包…', glowBlue: true, onClick: () => this.game.ui.open(new PacksScreen(this.game, this)) });
      }
    };
  }
})();

// ---- 世界和它的材质包（创建 / 编辑 / 打开）----
(() => {
  const cl = CreateWorldScreen.prototype.layout;
  CreateWorldScreen.prototype.layout = function () {
    if (this.packs === undefined) this.packs = this.from && this.from.packs ? [...this.from.packs] : [];
    cl.call(this);
    if (this.tab !== 0) return;
    const u = this.game.ui, cx = u.w / 2;
    const modBtn = this.widgets.find((w) => w !== this.widgets.find((x) => x.label === '创建新的世界') && (typeof w.label === 'function') && /模组：/.test(String(w.label())));
    const baseY = modBtn ? modBtn.y : Math.min(u.h - 80, 180);
    const y = Math.min(baseY + 24, u.h - 54);
    this.widgets.push({ x: cx - 105, y, w: 210, h: 20, glowBlue: true, label: () => fitText('材质包：' + packNames(this.packs), 200),
      tip: ['这个世界用的材质包（可以多选）'], onClick: () => { this.game.ui.hideInput && this.game.ui.hideInput(); this.game.ui.open(new PackPickScreen(this.game, this, this.packs, (p) => { this.packs = p; }, { title: '世界的材质包' })); } });
  };
  const cc = CreateWorldScreen.prototype.create;
  CreateWorldScreen.prototype.create = function () {
    const mods = this.mods || [], packs = this.packs || [];
    if (!Mods.same(mods, Mods.active) || !Packs.same(packs, Packs.active)) {
      const hc = this.mode === 'hardcore';
      this.game.ui.hideInput && this.game.ui.hideInput();
      Mods.reloadWith(mods, { packs, create: [this.name.trim() || '新的世界', this.seed.trim(), hc ? 'survival' : this.mode, this.flat,
        { hardcore: hc, difficulty: hc ? 3 : this.difficulty, cheats: !hc && this.cheats, structures: this.structures, bonus: this.bonus }] });
      return;
    }
    return cc.call(this);
  };
  // 世界存档里没写材质包的时候（老世界 / 刚创建）：记下本页启用的
  if (typeof DB !== 'undefined' && DB.putWorld) {
    const pw = DB.putWorld.bind(DB);
    DB.putWorld = function (m, ...a) { if (m) { if (m.mods === undefined) m.mods = Mods.active.slice(); if (m.packs === undefined) m.packs = Packs.active.slice(); } return pw(m, ...a); };
  }
  const el = EditWorldScreen.prototype.layout;
  EditWorldScreen.prototype.layout = function () {
    if (this.packs === undefined) this.packs = [...(this.world.packs || [])];
    el.call(this);
    const u = this.game.ui, cx = u.w / 2;
    this.widgets.push({ x: cx - 100, y: 221, w: 200, h: 20, glowBlue: true, label: () => fitText('材质包：' + packNames(this.packs), 190),
      tip: ['这个世界用的材质包（可以多选）'], onClick: () => { this.game.ui.hideInput && this.game.ui.hideInput(); this.game.ui.open(new PackPickScreen(this.game, this, this.packs, (p) => { this.packs = p; }, { title: '世界的材质包', world: this.world, existing: true })); } });
  };
  const es = EditWorldScreen.prototype.save;
  EditWorldScreen.prototype.save = async function () { this.world.packs = [...(this.packs || [])]; return es.call(this); };
  const lw = Game.prototype.loadWorld;
  Game.prototype.loadWorld = async function (id) {
    const meta = await DB.getWorld(id), want = (meta && meta.packs) || [];
    if (want.length) try { await Promise.race([Packs.loadIndex(), new Promise((r) => setTimeout(r, 3000))]); } catch (e) { }
    const missing = want.filter((m) => !Packs.isDownloaded(m));
    if (missing.length) {
      this.ui.hideInput && this.ui.hideInput();
      this.ui.open(new ConfirmScreen(this, '这个世界用了材质包：' + packNames(missing), '先在「材质包」里下载，再打开这个世界', '去材质包',
        (yes) => (yes ? this.ui.open(new PacksScreen(this, new WorldListScreen(this))) : this.ui.open(new WorldListScreen(this)))));
      return;
    }
    if (!Packs.same(want, Packs.active)) {
      this.ui.hideInput && this.ui.hideInput();
      this.ui.open(new LoadingModsScreen(this, (meta && meta.mods) || [], want));
      Mods.reloadWith((meta && meta.mods) || [], { packs: want, open: id });
      return;
    }
    return lw.call(this, id);
  };
})();