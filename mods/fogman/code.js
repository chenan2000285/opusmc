'use strict';
// 雾中人（From The Fog，LunarEclipseStudios，CC BY-NC-SA 4.0）：雾里那个白眼睛的人。
// 原版是 Java + 数据包，这里按 OpusMC 的引擎重写：随机在玩家前方远处出现一次，面向玩家站着，看一会儿就消失；
// 走近会被吓到。使用原模组的皮肤贴图和"目击"音效，不添加方块和物品，单人游戏。
(function () {
  const S = self;
  if (!S.OpusMC || !S.OpusMC.code) return;
  S.OpusMC.code('fogman', function (api) {
    if (typeof Mob === 'undefined' || typeof MOB_TYPES === 'undefined' || typeof M4 === 'undefined') return;

    // ---- 生物类型（引擎画它时由 drawSelf 自己画，不走 Mob 的类型模型） ----
    if (!MOB_TYPES.fogman) MOB_TYPES.fogman = {
      cn: '雾中人', hp: 200, w: 0.6, h: 1.95, speed: 0.1, model: 'steve', passive: true, drops: [], scale: 0.9375,
    };

    // ---- 皮肤：白色眼睛的 Steve，原模组的 classic 皮肤 ----
    let skinReady = false;
    const skin = new Image();
    skin.onload = function () { skinReady = true; };
    skin.src = api.assetUrl('skin.png');
    const skinOf = function (r) {
      if (!skinReady) return null;
      if (!r.entityTex) return null;
      if (!r.entityTex.fogman) r.entityTex.fogman = r.tex2D(skin, false);
      return 'fogman';
    };

    // ---- 画他：用引擎的 Steve 人形模型 + 模组皮肤，站着面向玩家 ----
    const drawFog = function (g, ip, a, env, l) {
      const r = g.renderer, key = skinOf(r);
      if (!key) return;
      const m = M4.create();
      M4.translate(m, ip[0], ip[1], ip[2]);
      let by = this.bodyYaw;
      if (this.prevBodyYaw !== undefined) {
        let d = this.bodyYaw - this.prevBodyYaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        by = this.prevBodyYaw + d * a;
      }
      M4.rotY(m, by);
      const sc = 0.9375;
      M4.scale(m, sc, sc, sc);
      const poses = {
        head: { rx: 0.1, ry: 0 }, body: {},
        rarm: { rx: 0.06 }, larm: { rx: 0.06 }, rleg: {}, lleg: {},
      };
      r.drawModel('steve', key, m, poses, l, env, {});
    };

    // ---- 雾中人：站着不动，面向玩家；到时间 / 玩家走近就消失 ----
    class Fogman extends Mob {
      constructor(gg, x, y, z) {
        super(gg, 'fogman', x, y, z);
        this.type = 'fogman';
        this.persistent = true;
        this.life = 160 + Math.random() * 160; // 8 - 16 秒
        this.prevBodyYaw = this.bodyYaw;
        this.prevYaw = this.yaw;
        this.gone = false;
        this.drawSelf = drawFog;
      }
      hurt() { return false; } // 打不到他
      tick() {
        this.savePrev();
        this.age++;
        const g = this.game, p = g.player;
        if (!p || p.deathTime > 0) { this.gone = true; this.dead = true; return; }
        const dx = p.pos[0] - this.pos[0], dz = p.pos[2] - this.pos[2], d = Math.hypot(dx, dz);
        // 面向玩家（引擎的朝向：atan2(-dx, -dz)）
        const want = Math.atan2(-dx, -dz);
        let diff = want - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * 0.25;
        this.bodyYaw = this.yaw;
        if (d > 80 || this.age >= this.life || d < 5) {
          const scare = d < 5;
          this.vanish(scare, d);
        }
      }
      vanish(scare, d) {
        if (this.gone) return;
        this.gone = true;
        const g = this.game;
        if (g && g.particles) {
          for (let i = 0; i < 14; i++) {
            g.particles.spawn('smoke', this.pos[0] + (Math.random() - 0.5) * 0.7, this.pos[1] + Math.random() * 1.9, this.pos[2] + (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.15, 0.02 + Math.random() * 0.05, (Math.random() - 0.5) * 0.15);
          }
        }
        if (scare) {
          api.playSound('sounds/scare.ogg', 0.9);
          api.message('……雾里有人。', '#AAAAAA');
        } else if (d < 40) {
          api.playSound('sounds/scare.ogg', 0.25, 0.7);
        }
        this.dead = true;
      }
    }

    // ---- 状态 ----
    let enabled = true, countdown = 0, active = null, loaded = false;

    const storeGet = () => { try { const s = api.store; return s || null; } catch (e) { return null; } };
    const roll = (g, first) => {
      if (first) countdown = Math.round((60 + Math.random() * 120) * 20); // 首次 1 - 3 分钟
      else if (g.isDay && g.isDay()) countdown = Math.round((5 + Math.random() * 5) * 60 * 20); // 白天 5 - 10 分钟
      else countdown = Math.round((0.5 + Math.random() * 4.5) * 60 * 20); // 夜里 0.5 - 5 分钟（原版 0 - 5）
    };

    const solidId = (w, x, y, z) => { const id = w.getBlock(x, y, z); return !!(id && BLOCKS[id] && BLOCKS[id].solid); };

    const spawn = (g) => {
      const p = g.player, w = g.world;
      if (!p || p.deathTime > 0) return false;
      const dist = 18 + Math.random() * 18; // 18 - 36 格
      for (let i = 0; i < 40; i++) {
        // 玩家正前方 ±约 26°
        const ang = p.yaw + (Math.random() * 2 - 1) * 0.45;
        const x = Math.floor(p.pos[0] - Math.sin(ang) * dist);
        const z = Math.floor(p.pos[2] - Math.cos(ang) * dist);
        if (!w.isLoaded(x, z)) continue;
        const sy = w.surfaceY(x, z);
        if (!solidId(w, x, sy, z)) continue; // 脚下要是实地
        if (solidId(w, x, sy + 1, z) || solidId(w, x, sy + 2, z)) continue; // 站的地方和头要空
        // 视线：眼睛到胸口之间没有实心方块
        const ex = p.pos[0], ey = p.pos[1] + 1.62, ez = p.pos[2];
        const tx = x + 0.5, ty = sy + 1 + 1.4, tz = z + 0.5;
        const n = Math.ceil(Math.hypot(tx - ex, ty - ey, tz - ez) / 0.8);
        let clear = true;
        for (let k = 1; k < n; k++) {
          const t = k / n;
          if (solidId(w, Math.floor(ex + (tx - ex) * t), Math.floor(ey + (ty - ey) * t), Math.floor(ez + (tz - ez) * t))) { clear = false; break; }
        }
        if (!clear) continue;

        if (active && !active.dead) { active.dead = true; }
        const m = new Fogman(g, x + 0.5, sy + 1, z + 0.5);
        g.addEntity(m);
        active = m;
        api.playSound('sounds/sight.ogg', Math.max(0.12, Math.min(0.6, 1 - dist / 55)));
        return true;
      }
      return false;
    };

    // ---- 每 1 秒：倒计时、生成 ----
    api.on('tick', function () {
      const g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net) return;
      if (enabled && g.dim === 'overworld' && loaded) {
        if (countdown > 0) countdown--;
        if (countdown <= 0) {
          if (spawn(g)) roll(g, false);
          else countdown = 10 * 20; // 找不到位置，10 秒后再试
        }
      }
    });

    api.on('worldLoad', function () {
      loaded = true; active = null;
      const s = storeGet();
      enabled = !(s && s.enabled === false);
      roll(api.raw.game, true);
    });

    // ---- 命令：/fog now | on | off | status ----
    api.command('fog', {
      usage: '/fog now | on | off | status',
      description: '雾中人：立刻来一次 / 开关 / 状态',
    }, function (args) {
      const a = (args && args[0]) || 'now';
      const g = api.raw.game;
      if (a === 'off') {
        enabled = false;
        const s = storeGet(); if (s) s.enabled = false;
        if (active && !active.dead) { active.dead = true; active = null; }
        return '雾中人：关';
      }
      if (a === 'on') {
        enabled = true;
        const s = storeGet(); if (s) s.enabled = true;
        if (!countdown) roll(g, true);
        return '雾中人：开';
      }
      if (a === 'status') return '雾中人：' + (enabled ? '开' : '关') + '，下回约 ' + Math.max(0, Math.round(countdown / 20)) + ' 秒后';
      if (a === 'now') {
        enabled = true; loaded = true;
        if (spawn(g)) { roll(g, false); return '雾中人：来了'; }
        countdown = 10 * 20;
        return '雾中人：这里没找到合适的位置（要露天的空地）';
      }
      return '用法：/fog now | on | off | status';
    });
  });
})();
