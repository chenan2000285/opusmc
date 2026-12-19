'use strict';
// 死亡墓碑：死亡时把背包物品收进墓碑（不掉落），回到墓碑附近自动取回；HUD 显示墓碑坐标与图标（图标来自原版 Gravestone 模组 jar）
(function () {
  if (typeof Game === 'undefined' || Game.prototype.__graveMod) return;
  const KEY = 'opusmc-graves-v1';
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { return { value: [] }; } }
  function save(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) { } }
  function list() { let a = load(); if (!Array.isArray(a)) a = []; return a; }
  function worldKey(g) { try { return String((g.worldMeta && (g.worldMeta.name || g.worldMeta.seed)) || g.seed || g.dim || 'world'); } catch (e) { return 'world'; } }
  const _death = Game.prototype.onPlayerDeath;
  Game.prototype.onPlayerDeath = function (src) {
    try {
      const p = this.player, inv = p && p.inv && p.inv.slots;
      if (p && inv && !this.net && this.mode !== 'creative') {
        const slots = {}; let any = false;
        for (let i = 0; i < 41; i++) {
          const s = inv[i]; if (!s) continue;
          if (typeof enchLevel === 'function' && enchLevel(s, 'vanishing_curse')) { inv[i] = null; continue; }
          slots[i] = s; inv[i] = null; any = true;
        }
        if (any) {
          const a = list();
          a.push({ world: worldKey(this), dim: this.dim || 'overworld', pos: [Math.floor(p.pos[0]), Math.floor(p.pos[1]), Math.floor(p.pos[2])], slots, time: Date.now() });
          while (a.length > 32) a.shift();
          save(a);
        }
      }
    } catch (e) { }
    return _death.apply(this, arguments);
  };
  // 靠近墓碑自动取回
  function tryLoot(g) {
    const p = g.player; if (!p || p.deathTime > 0 || g.net) return;
    const a = list(), wk = worldKey(g), dim = g.dim || 'overworld';
    for (let n = a.length - 1; n >= 0; n--) {
      const gr = a[n]; if (gr.world !== wk || gr.dim !== dim) continue;
      if (Math.hypot(p.pos[0] - gr.pos[0] - 0.5, p.pos[2] - gr.pos[2] - 0.5) > 2.4 || Math.abs(p.pos[1] - gr.pos[1] - 1) > 3) continue;
      const inv = p.inv.slots;
      for (const i in gr.slots) {
        const s = gr.slots[i]; if (!s) continue;
        let left = s;
        for (let k = 0; k < 41 && left; k++) {
          const cur = inv[k];
          if (!cur) { inv[k] = left; left = null; break; }
          if (cur.id === left.id && cur.count < (ITEMS[cur.id] && ITEMS[cur.id].stack || 64) && !cur.dmg && !left.dmg) {
            const cap = ITEMS[cur.id] && ITEMS[cur.id].stack || 64, mv = Math.min(cap - cur.count, left.count);
            cur.count += mv; left.count -= mv; if (left.count <= 0) left = null;
          }
        }
        if (left) { try { g.dropItem(p.pos[0], p.pos[1] + 1, p.pos[2], left); } catch (e) { } }
      }
      a.splice(n, 1); save(a);
      try { g.ui.message('取回了死亡墓碑中的物品。', '#FFD46E'); } catch (e) { }
    }
  }
  const _tick = Game.prototype.tick;
  Game.prototype.tick = function () {
    const r = _tick.apply(this, arguments);
    try { if (this.state === 'play' && (this.tickCount % 5 === 0)) tryLoot(this); } catch (e) { }
    return r;
  };
  // HUD 墓碑路标
  if (typeof UI !== 'undefined' && UI.prototype.drawHUD && !UI.prototype.__graveHud) {
    const _hud = UI.prototype.drawHUD;
    UI.prototype.drawHUD = function () {
      const ret = _hud.apply(this, arguments);
      const g = this.game, p = g && g.player, c = this.ctx;
      if (!g || g.state !== 'play' || this.screen || g.hideHud || !p || g.mode === 'spectator' || g.net) return ret;
      try {
        const a = list().filter((x) => x.world === worldKey(g) && x.dim === (g.dim || 'overworld'));
        if (!a.length) return ret;
        const gr = a[a.length - 1], dx = gr.pos[0] + 0.5 - p.pos[0], dz = gr.pos[2] + 0.5 - p.pos[2];
        const dist = Math.round(Math.hypot(dx, dz));
        const label = '墓碑 ' + dist + 'm  (' + gr.pos[0] + ', ' + gr.pos[1] + ', ' + gr.pos[2] + ')';
        const w = Font.width(label) + 26, x = 8, y = 42;
        c.save(); c.fillStyle = 'rgba(16,12,24,0.72)'; c.fillRect(x, y, w, 22);
        c.strokeStyle = 'rgba(180,150,255,0.35)'; c.strokeRect(x + 0.5, y + 0.5, w - 1, 21);
        const im = (UI.__graveImg || (UI.__graveImg = new Image())); if (!im.src) im.src = 'textures/gravestone.png';
        if (im.complete && im.naturalWidth) c.drawImage(im, x + 4, y + 3, 16, 16);
        Font.draw(c, label, x + 23, y + 7, '#FFE066');
        c.restore();
      } catch (e) { }
      return ret;
    };
    UI.prototype.__graveHud = true;
  }
  Game.prototype.__graveMod = true;
})();
