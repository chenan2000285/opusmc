'use strict';
// The Man From The Fog 1.4（原版 Forge，MaDo15 / Kiran / BluSpring / MCreator）— OpusMC 移植（核心玩法版）
// 原版资源：assets/man/sounds/*.ogg（19 个）、assets/man/textures/entities/stalker.png、screens/man_jumpscare_*.png
// 已还原（数值来自 MC百科 The Man From The Fog 条目）：
//   夜间生成（normal 每 1-2 夜）、远处注视、靠近/被对准→闪电并追杀、min 400 / max 1000 tick 的追击、
//   超过 vanish_distance 30 格消失、破玻璃/门、攻击 15 点、攻击时闪电、击杀玩家跳脸、生成后不能睡觉（床被毁）
// 未实现（原版有、本引擎做不到，未伪造）：
//   长臂/GeckoLib 模型与骨骼动画、倒挂/攀爬/爬行、生成起雾、黑暗效果、仪式/磁带/眼球等物品、结构、自定义进度
(function () {
  var S = self;
  if (!S.OpusMC || !S.OpusMC.code) return;
  S.OpusMC.code('fogman', function (api) {
    if (typeof Mob === 'undefined' || typeof MOB_TYPES === 'undefined' || typeof M4 === 'undefined') return;

    // 原版：生命 300、攻击 15、可攀爬、免疫火/雷/摔落（这里打不到）
    if (!MOB_TYPES.fogman) MOB_TYPES.fogman = {
      cn: '雾中人', hp: 300, w: 0.7, h: 2.5, speed: 0.19, model: 'steve', passive: true, drops: [],
    };

    // ================= 音效（原版 jar 文件名，不改不编） =================
    function snd(name, vol, pitch) {
      try { api.playSound('sounds/' + name + '.ogg', vol === undefined ? 1 : vol, pitch === undefined ? 1 : pitch); } catch (e) { }
    }
    var SPAWN_SFX = ['spawn-version-1', 'spawn-version-2', 'spawn-version-3', 'spawn1'];
    var WHISPERS = ['long_whisper', 'short_whisper_1', 'short_whisper_2', 'loud-silence-75803'];

    // ================= 皮肤（原版实体贴图 stalker.png，缩成 64x64 人形贴图） =================
    var skin = { img: new Image(), key: 'fogman_tmf', ready: false };
    skin.img.onload = function () { skin.ready = true; };
    skin.img.src = api.assetUrl('stalker.png');
    function skinKey(r) {
      if (!skin.ready || !r || !r.entityTex) return null;
      if (!r.entityTex[skin.key]) r.entityTex[skin.key] = r.tex2D(skin.img, false);
      return skin.key;
    }
    // 跳脸图（原版 screens/man_jumpscare_1.png / manjumpscare_2.png，缩到 960 宽）
    var jumpImgs = [new Image(), new Image()];
    jumpImgs[0].src = api.assetUrl('jumpscare_1.jpg');
    jumpImgs[1].src = api.assetUrl('jumpscare_2.jpg');

    // ================= 配置 =================
    var CFG = { spawn_rate: 'normal', jumpscare: true, break_blocks: true, spawn_at_day: false };
    function initConfig() {
      try {
        var s = api.store.fogman_cfg;
        if (s) for (var k in CFG) if (s[k] !== undefined) CFG[k] = s[k];
      } catch (e) { }
    }
    function saveConfig() { try { api.store.fogman_cfg = CFG; } catch (e) { } }

    // ================= 方块/坐标工具 =================
    function oy(g) { return (g.world && g.world.minY) || 0; }
    function idAt(g, x, y, z) { return g.world.getBlock(Math.floor(x), Math.floor(y) - oy(g), Math.floor(z)); }
    function solidAt(g, x, y, z) { var id = idAt(g, x, y, z); return !!(id && BLOCKS[id] && BLOCKS[id].solid); }
    function keyAt(g, x, y, z) { var id = idAt(g, x, y, z); var b = id && BLOCKS[id]; return b ? (b.key || 'air') : 'air'; }
    function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
    function isNight(g) { var t = (((g.worldTime || 0) % 24000) + 24000) % 24000; return t >= 13000; }
    // 原版可破坏玻璃、门；1.3+ 还会破坏沿途硬度较低的方块（这里只列出下列几类，属简化）
    function breakable(k) {
      return k.indexOf('glass') >= 0 || /_door$/.test(k) || /trapdoor/.test(k) || k === 'torch' || /leaves/.test(k);
    }
    function breakSound(k) {
      if (k.indexOf('glass') >= 0) return 'block.glass.break';
      if (/_door$/.test(k) || /trapdoor/.test(k)) return 'block.wood.break';
      return 'block.grass.break';
    }

    // ================= 世界状态 =================
    var active = null;
    var tickCount = 0;
    var started = false;
    var nightDay = -1, nightWill = false, spawnAt = 0;
    var jumpT = 0, jumpImg = 0;

    // ================= 玩家是否正看着它（原版：准星对准即激活） =================
    function playerSees(g, e) {
      var p = g.player;
      var ex = p.pos[0], ey = p.pos[1] + 1.62, ez = p.pos[2];
      var tx = e.pos[0], ty = e.pos[1] + 1.4, tz = e.pos[2];
      var dx = tx - ex, dy = ty - ey, dz = tz - ez;
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > 64 || d < 0.01) return false;
      var ld;
      if (typeof g.lookDir === 'function') ld = g.lookDir();
      else {
        var cp = Math.cos(p.pitch || 0);
        ld = [-Math.sin(p.yaw) * cp, Math.sin(p.pitch || 0), -Math.cos(p.yaw) * cp];
      }
      var dot = (ld[0] * dx + ld[1] * dy + ld[2] * dz) / d;
      if (dot < 0.866) return false; // 视野中心约 30°
      // 视线遮挡（每格一次）
      var ux = dx / d, uy = dy / d, uz = dz / d;
      for (var s = 1; s < d - 1.5; s++) {
        if (solidAt(g, ex + ux * s, ey + uy * s, ez + uz * s)) return false;
      }
      return true;
    }

    // ================= 实体 =================
    class Man extends Mob {
      constructor(gg, x, y, z) {
        super(gg, 'fogman', x, y, z);
        this.type = 'fogman';
        this.persistent = true;
        this.gone = false;
        this.phase = 'watching';
        this.lifeTicks = 0;
        this.chaseLeft = 0;
        this.attackCd = 0;
        this.attackAnim = 0;
        this.seeTicks = 0;
        this.sideT = 0;
        this.sideDir = 1;
        this.chaseSfxT = 0;
        this.whisperT = randInt(80, 200);
        this.prevBodyYaw = this.bodyYaw;
        this.drawSelf = drawMan;
      }
      hurt() { return false; } // 原版免疫多数伤害，这里打不到

      tick() {
        this.savePrev();
        this.age++;
        if (this.attackAnim > 0) this.attackAnim--;
        if (this.attackCd > 0) this.attackCd--;
        var g = this.game, p = g.player;
        if (!p) { this.kill(); return; }
        var dx = p.pos[0] - this.pos[0], dz = p.pos[2] - this.pos[2];
        var dh = Math.sqrt(dx * dx + dz * dz);
        this.yaw = Math.atan2(-dx, -dz);
        this.bodyYaw = this.yaw;

        if (this.phase === 'watching') {
          this.lifeTicks++;
          if (playerSees(g, this)) this.seeTicks++;
          // 被对准约 0.3 秒或走近到 9 格 → 激活（原版：靠近或准星对准）
          if (this.seeTicks >= 6 || dh < 9) { this.activate(g, p); return; }
          // 原版：无视它就会开始追杀（这里给 30 秒）
          if (this.lifeTicks > 20 * 30) { this.activate(g, p); return; }
          if (dh > 30) { this.vanish(false); return; }
          if (--this.whisperT <= 0) {
            this.whisperT = randInt(100, 220);
            if (Math.random() < 0.5) snd('look-version-1', 0.7);
            else snd(WHISPERS[randInt(0, WHISPERS.length - 1)], 0.6);
          }
        } else if (this.phase === 'chasing') {
          this.chaseLeft--;
          if (this.chaseLeft <= 0) { this.vanish(true); return; }
          if (dh > 30) { this.vanish(false); return; }
          if (this.attackCd <= 0 && dh < 2.4 && Math.abs(p.pos[1] - this.pos[1]) < 3) this.attack(g, p);
          this.moveTo(g, p, dh, dx, dz);
          if (--this.chaseSfxT <= 0) { this.chaseSfxT = 100; snd('chasedv2', 0.55); }
        }
        // 玩家死了：由 playerDeath 事件放跳脸
        if (p.deathTime > 0 && this.phase === 'chasing') this.chaseLeft = Math.max(1, this.chaseLeft);
      }

      activate(g, p) {
        if (this.phase === 'chasing') return;
        this.phase = 'chasing';
        this.chaseLeft = randInt(400, 1000); // 原版 min_chase_duration 400 / max_chase_duration 1000 tick
        this.chaseSfxT = 1;
        snd('spotted', 1);
        try { api.world.lightning(this.pos[0], this.pos[1] + 1, this.pos[2]); } catch (e) { }
        try {
          if (!api.store.fogman_seen) {
            api.store.fogman_seen = 1;
            api.toast('进度达成', '感觉被盯着（Feeling watched）', null);
          }
        } catch (e) { }
      }

      attack(g, p) {
        this.attackCd = 40;
        this.attackAnim = 10;
        snd('screams-version-2', 1);
        try { api.world.lightning(this.pos[0], this.pos[1] + 1, this.pos[2]); } catch (e) { } // 原版：攻击时出现闪电
        try { p.hurt(15, { type: 'mob', attacker: this }); } catch (e) { } // 原版 15 点
      }

      moveTo(g, p, dh, dx, dz) {
        if (dh < 0.5) return;
        var ux = dx / dh, uz = dz / dh, speed = 0.19;
        if (this.sideT > 0) {
          this.sideT--;
          var sx = ux * 0.45 - uz * this.sideDir, sz = uz * 0.45 + ux * this.sideDir;
          var n = Math.sqrt(sx * sx + sz * sz);
          if (n > 0.001) { ux = sx / n; uz = sz / n; }
        }
        var nx = this.pos[0] + ux * speed, nz = this.pos[2] + uz * speed;
        if (!api.world.isLoaded(nx, nz)) { this.sideT = 30; return; }
        var y = Math.floor(this.pos[1] + 0.001);
        var bx = Math.floor(nx), bz = Math.floor(nz);
        var fs = solidAt(g, bx, y, bz), hs = solidAt(g, bx, y + 1, bz);
        if (fs && !hs) {
          this.pos[1] = y + 1; // 上一格台阶
        } else if (fs && hs) {
          var k1 = keyAt(g, bx, y, bz), k2 = keyAt(g, bx, y + 1, bz);
          if (CFG.break_blocks && (breakable(k1) || breakable(k2))) {
            if (breakable(k1)) {
              try { api.world.setBlock(bx, y, bz, 'air', 0); } catch (e) { }
              try { api.world.sound(breakSound(k1), bx + 0.5, y + 0.5, bz + 0.5, 0.7, 1); } catch (e) { }
            }
            if (breakable(k2)) {
              try { api.world.setBlock(bx, y + 1, bz, 'air', 0); } catch (e) { }
              try { api.world.sound(breakSound(k2), bx + 0.5, y + 1.5, bz + 0.5, 0.7, 1); } catch (e) { }
            }
          } else {
            this.sideT = randInt(25, 45);
            this.sideDir = Math.random() < 0.5 ? 1 : -1;
            return; // 下一 tick 绕一下
          }
        }
        this.pos[0] = nx;
        this.pos[2] = nz;
        // 脚下空了就落下
        if (!solidAt(g, this.pos[0], Math.floor(this.pos[1]) - 1, this.pos[2])) this.pos[1] -= 0.12;
      }

      vanish(withSfx) {
        if (this.gone) return;
        if (withSfx) snd('reversed-version-2', 0.9); // 原版 vanish 音效
        try {
          if (this.game && this.game.particles) {
            for (var i = 0; i < 12; i++) {
              this.game.particles.spawn('smoke', this.pos[0] + (Math.random() - 0.5), this.pos[1] + Math.random() * 2, this.pos[2] + (Math.random() - 0.5), 0, 0.04, 0);
            }
          }
        } catch (e) { }
        this.kill();
      }
      kill() {
        if (this.gone) return;
        this.gone = true; this.dead = true;
        if (active === this) active = null;
      }
      remove() { this.kill(); }
    }

    // ================= 画（没有长臂模型，只能放大的人形 + 伸手姿势） =================
    function drawMan(g, ip, a, env, l) {
      var r = g.renderer;
      if (!r) return;
      var key = skinKey(r);
      if (!key) return;
      var m = M4.create();
      M4.translate(m, ip[0], ip[1], ip[2]);
      var by = this.bodyYaw;
      if (this.prevBodyYaw !== undefined) {
        var d = this.bodyYaw - this.prevBodyYaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        by = this.prevBodyYaw + d * a;
      }
      M4.rotY(m, by);
      var sc = 1.4;
      M4.scale(m, sc, sc, sc);
      var sw = Math.sin(this.age * 0.45);
      var chase = this.phase === 'chasing';
      var poses = {
        head: { rx: chase ? 0.15 : 0.05, ry: 0 }, body: {},
        rarm: { rx: chase ? -1.25 + sw * 0.45 : 0.02 },
        larm: { rx: chase ? -1.25 - sw * 0.45 : 0.02 },
        rleg: { rx: chase ? sw * 0.6 : 0 },
        lleg: { rx: chase ? -sw * 0.6 : 0 },
      };
      if (this.attackAnim > 0) {
        poses.rarm.rx = -1.8 + (10 - this.attackAnim) * 0.12;
        poses.larm.rx = poses.rarm.rx;
      }
      r.drawModel('steve', key, m, poses, l, env, {});
    }

    // ================= 生成 =================
    function spawnMan(g) {
      var p = g.player;
      if (!p || p.deathTime > 0) return false;
      for (var i = 0; i < 14; i++) {
        var ang = Math.random() * Math.PI * 2;
        var rr = 16 + Math.random() * 11; // 16–27 格（原版生成距离未查到数值，取 vanish_distance 30 以内，属近似）
        var x = p.pos[0] + Math.cos(ang) * rr, z = p.pos[2] + Math.sin(ang) * rr;
        if (!api.world.isLoaded(x, z)) continue;
        var sy = api.world.surfaceY(Math.floor(x), Math.floor(z));
        if (sy === null || sy === undefined) continue;
        var y = sy + 1;
        if (solidAt(g, x, y, z) || solidAt(g, x, y + 1, z)) continue;
        var e = new Man(g, Math.floor(x) + 0.5, y, Math.floor(z) + 0.5);
        g.addEntity(e);
        active = e;
        snd(SPAWN_SFX[randInt(0, SPAWN_SFX.length - 1)], 1);
        setTimeout(function () { if (active === e && !e.gone) snd('look-version-1', 0.8); }, 1500);
        return true;
      }
      return false;
    }

    // 每夜掷一次：normal 每 1-2 夜（取 65%），often 每晚，rare 约 3 夜
    function tickSpawn(g) {
      if (g.sleeping) return;
      if (!CFG.spawn_at_day && !isNight(g)) return;
      var d = Math.floor((g.worldTime || 0) / 24000);
      if (nightDay !== d) {
        nightDay = d;
        var chance = CFG.spawn_rate === 'often' ? 1 : CFG.spawn_rate === 'rare' ? 0.3 : 0.65;
        nightWill = Math.random() < chance;
        spawnAt = tickCount + randInt(40, 400);
      }
      if (!nightWill || tickCount < spawnAt) return;
      if (spawnMan(g)) nightWill = false; else spawnAt = tickCount + 100;
    }

    // 生成后不能睡觉：床被直接毁掉（原版行为）
    function blockBed(g) {
      var s = g.sleeping;
      if (!s || !s.bed) return;
      var bx = s.bed[0], by = s.bed[1], bz = s.bed[2];
      var k = keyAt(g, bx, by, bz);
      try { api.world.setBlock(bx, by, bz, 'air', 0); } catch (e) { }
      if (/_bed$/.test(k)) { try { api.world.dropItem(bx + 0.5, by + 0.5, bz + 0.5, k, 1); } catch (e) { } }
      g.sleeping = null;
      try { if (g.standUp) g.standUp(s); } catch (e) { }
      api.message('雾中人就在这里，床被毁掉了，你睡不着。', '#FF5555');
      snd('short_whisper_1', 0.7);
    }

    // ================= 主循环 =================
    api.on('tick', function () {
      var g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net) return;
      tickCount++;
      if (!started) return;
      if (jumpT > 0) jumpT--;
      if (!active) tickSpawn(g);
      else if (g.sleeping) blockBed(g);
    });

    api.on('playerDeath', function () {
      if (!active || active.gone) return;
      if (CFG.jumpscare) {
        jumpT = 50;
        jumpImg = Math.random() < 0.5 ? 0 : 1;
        snd('jumpscare', 1);
      }
      var e = active;
      setTimeout(function () { if (e && !e.gone) e.vanish(false); }, 2300);
    });

    // 跳脸全屏图（原版两张 jumpscare 图）
    api.on('hud', function (h) {
      if (jumpT <= 0) return;
      var img = jumpImgs[jumpImg];
      if (img && img.complete && img.naturalWidth) {
        var c = h.ctx;
        c.save();
        c.globalAlpha = Math.min(1, 0.4 + jumpT / 30);
        c.drawImage(img, 0, 0, h.width, h.height);
        c.restore();
      }
    });

    api.on('worldLoad', function () {
      initConfig();
      started = true;
      tickCount = 0;
      active = null;
      jumpT = 0;
      nightDay = -1; nightWill = false; spawnAt = 0;
    });

    // ================= 命令 =================
    api.command('fogman', {
      usage: '/fogman [spawn|status|remove|rate <often|normal|rare>|break]',
      description: 'The Man From The Fog（雾中人）控制',
    }, function (args) {
      args = args || [];
      var sub = String(args[0] || 'status').toLowerCase();
      var g = api.raw.game;
      if (sub === 'spawn' || sub === 'now') {
        if (!g || !g.player) return '没有世界';
        if (active && !active.gone) { active.vanish(false); active = null; }
        return spawnMan(g) ? '雾中人出现了。' : '附近找不到合适的位置。';
      }
      if (sub === 'remove' || sub === 'clear') {
        if (active && !active.gone) active.vanish(false);
        return '已移除当前雾中人。';
      }
      if (sub === 'rate') {
        var v = String(args[1] || '').toLowerCase();
        if (['often', 'normal', 'rare'].indexOf(v) < 0) return '用法：/fogman rate <often|normal|rare>';
        CFG.spawn_rate = v; saveConfig();
        return '生成频率：' + v;
      }
      if (sub === 'break') {
        CFG.break_blocks = !CFG.break_blocks; saveConfig();
        return '破坏方块：' + (CFG.break_blocks ? '开' : '关');
      }
      if (sub === 'status') {
        return 'The Man From The Fog 1.4（核心移植）| ' +
          (active && !active.gone ? (active.phase === 'chasing' ? '追杀中' : '注视中') : '未出现') +
          ' | 频率 ' + CFG.spawn_rate + ' | 破坏方块 ' + (CFG.break_blocks ? '开' : '关') + ' | 跳脸 ' + (CFG.jumpscare ? '开' : '关');
      }
      return '用法：/fogman [spawn|status|remove|rate <often|normal|rare>|break]';
    });
  });
})();
