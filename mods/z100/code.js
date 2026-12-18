'use strict';
// 惊变100天（30% 版）：100 天倒计时、每晚尸潮、15 种丧尸（6 类行为）、5 把枪 + 4 种弹药、每日空投补给。
// 参考 Java 版《惊变100天 / 100 Days Zombie Apocalypse》的玩法结构；贴图、音效、爆炸/粒子全部用引擎自带原版资源。
// 省略（暂未做）：枪械换弹动画与瞄准、感染/体温/精神、僵尸挖方块/搭方块、城市与大型建筑生成、Boss、联机。
(function () {
  const S = self;
  if (!S.OpusMC || !S.OpusMC.code) return;
  S.OpusMC.code('z100', function (api) {
    if (typeof Mob === 'undefined' || typeof MOB_TYPES === 'undefined') return;

    // 惊变100天整合包（Minecraft Apocalypse）的 Tissou's Zombie Pack 僵尸外观：每种丧尸固定对应一张
    const Z100_ZSKIN_BY_TYPE = {
      z100_walker: 'zombie1',
      z100_roamer: 'zombie47',
      z100_horde: 'zombie92',
      z100_runner: 'zombie320',
      z100_brute: 'zombie411',
      z100_giant: 'zombie457',
      z100_corroder: 'zombie867',
      z100_screamer: 'zombie1004',
      z100_sapper: 'zombie1049',
      z100_behemoth: 'zombie639'
    };
    if (typeof window !== 'undefined' && window.ETEX) {
      for (const t in Z100_ZSKIN_BY_TYPE) window.ETEX['entity/z100/' + Z100_ZSKIN_BY_TYPE[t]] = 'mods/z100/entity/zombie/' + Z100_ZSKIN_BY_TYPE[t] + '.png';
    }

    // ================= 小工具 =================
    const fmt = (n) => String(Math.round(n));
    function liveGame() {
      const g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net || g.p2pGuest) return null;
      return g;
    }
    function sfx(name, pos, vol, pitch) {
      try { if (typeof Sound !== 'undefined' && Sound.ev) Sound.ev(name, pos, vol === undefined ? 1 : vol, pitch === undefined ? 1 : pitch); } catch (e) { }
    }
    function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    function msg(t, c) { try { api.message(t, c || '#FFFFFF'); } catch (e) { } }
    function dayInfo(g, st) {
      const elapsed = Math.max(0, (g.worldTime || 0) - (st.startAt || 0));
      return { elapsed: elapsed, day: Math.floor(elapsed / 24000), n: Math.floor(elapsed / 24000) + 1, t: elapsed % 24000 };
    }

    // ================= 丧尸定义：15 种、6 类行为 =================
    // behavior: melee 近战 • bomber 自爆 • ranged 远程 • summoner 召唤；疾跑/重装也只是数值 + 模型不同
    const Z = {
      // --- 普通（3） ---
      z100_walker: { cn: '感染者', hp: 20, w: 0.6, h: 1.95, speed: 0.23, model: 'zombie', attack: 3, armor: 2, drops: [['z100_scrap', 0, 2], ['rotten_flesh', 0, 2]] },
      z100_roamer: { cn: '游荡者', hp: 16, w: 0.6, h: 1.9, speed: 0.25, model: 'zombie', scale: 0.95, attack: 2, drops: [['z100_scrap', 0, 2], ['rotten_flesh', 0, 2]] },
      z100_horde: { cn: '尸群兵', hp: 14, w: 0.6, h: 1.9, speed: 0.27, model: 'zombie', attack: 2, drops: [['z100_scrap', 0, 1], ['rotten_flesh', 0, 2]] },
      // --- 疾跑（2） ---
      z100_runner: { cn: '疾跑者', hp: 14, w: 0.6, h: 1.9, speed: 0.34, model: 'zombie', attack: 3, drops: [['z100_scrap', 0, 1]] },
      z100_sprinter: { cn: '狂奔者', hp: 12, w: 0.6, h: 1.9, speed: 0.38, model: 'skeleton', attack: 3, drops: [['z100_scrap', 0, 1], ['bone', 0, 2]] },
      // --- 重装 / 巨型（3） ---
      z100_brute: { cn: '重装者', hp: 60, w: 0.78, h: 2.4, speed: 0.20, model: 'zombie', scale: 1.25, attack: 6, armor: 6, knock: 1, drops: [['z100_scrap', 1, 3], ['iron_ingot', 0, 1]] },
      z100_giant: { cn: '巨型者', hp: 150, w: 1.2, h: 3.9, speed: 0.17, model: 'zombie', scale: 2, attack: 10, armor: 8, knock: 1, drops: [['z100_scrap', 2, 5], ['iron_ingot', 1, 2]] },
      z100_armored: { cn: '装甲者', hp: 55, w: 0.66, h: 1.95, speed: 0.20, model: 'zombified_piglin', attack: 6, armor: 10, drops: [['z100_scrap', 1, 3], ['iron_ingot', 0, 1]] },
      // --- 自爆（2） ---
      z100_bomber: { cn: '自爆者', hp: 20, w: 0.6, h: 1.7, speed: 0.27, model: 'creeper', attack: 0, behavior: 'bomber', power: 3, drops: [['gunpowder', 1, 3], ['z100_scrap', 0, 2]] },
      z100_incendiary: { cn: '爆燃者', hp: 26, w: 0.66, h: 1.9, speed: 0.29, model: 'creeper', scale: 1.1, attack: 0, behavior: 'bomber', power: 3.5, fire: true, drops: [['gunpowder', 1, 3], ['z100_scrap', 0, 2]] },
      // --- 喷吐（3） ---
      z100_spitter: { cn: '喷吐者', hp: 18, w: 0.6, h: 1.95, speed: 0.22, model: 'skeleton', attack: 0, behavior: 'ranged', ranged: true, spitDmg: 3, drops: [['gunpowder', 0, 1], ['z100_scrap', 0, 1]] },
      z100_belcher: { cn: '喷涂者', hp: 24, w: 1.3, h: 0.95, speed: 0.30, model: 'spider', attack: 0, behavior: 'ranged', ranged: true, spitDmg: 2, shots: 3, drops: [['gunpowder', 1, 2], ['z100_scrap', 0, 1]] },
      z100_corroder: { cn: '腐蚀者', hp: 30, w: 0.62, h: 1.95, speed: 0.22, model: 'zombie', attack: 0, behavior: 'ranged', ranged: true, spitDmg: 4, poison: true, drops: [['gunpowder', 0, 2], ['z100_scrap', 0, 2]] },
      // --- 嚎叫 / 召唤（2） ---
      z100_screamer: { cn: '嚎叫者', hp: 32, w: 0.66, h: 2.05, speed: 0.22, model: 'zombie', scale: 1.1, attack: 4, behavior: 'summoner', summonType: 'z100_walker', summonCount: 2, summonEvery: 200, drops: [['z100_scrap', 1, 2], ['rotten_flesh', 0, 2]] },
      z100_summoner: { cn: '唤尸者', hp: 42, w: 0.6, h: 1.95, speed: 0.23, model: 'skeleton', attack: 5, behavior: 'summoner', summonType: 'z100_runner', summonCount: 1, summonEvery: 180, drops: [['z100_scrap', 1, 2], ['gunpowder', 0, 1]] },
      // --- 新增（6 种） ---
      z100_stalker: { cn: '潜行者', hp: 22, w: 0.6, h: 1.9, speed: 0.35, model: 'skeleton', attack: 4, drops: [['z100_scrap', 0, 2], ['bone', 0, 2]] },
      z100_climber: { cn: '攀爬者', hp: 30, w: 1.3, h: 0.95, speed: 0.30, model: 'spider', attack: 5, drops: [['z100_scrap', 0, 2], ['string', 0, 2]] },
      z100_warlock: { cn: '术士', hp: 48, w: 0.66, h: 1.95, speed: 0.23, model: 'zombified_piglin', attack: 6, behavior: 'summoner', summonType: 'z100_runner', summonCount: 2, summonEvery: 180, drops: [['z100_scrap', 1, 3], ['gunpowder', 0, 2]] },
      z100_sapper: { cn: '爆破工兵', hp: 26, w: 0.6, h: 1.9, speed: 0.31, model: 'zombie', attack: 0, behavior: 'bomber', power: 4, drops: [['gunpowder', 1, 3], ['z100_scrap', 0, 2]] },
      z100_juggernaut: { cn: '重装巨兽', hp: 360, w: 1.1, h: 3.4, speed: 0.15, model: 'zombified_piglin', scale: 2.2, attack: 14, armor: 12, knock: 1, drops: [['z100_scrap', 3, 6], ['iron_ingot', 1, 3], ['gold_ingot', 0, 1]] },
      z100_behemoth: { cn: '泰坦丧尸', hp: 720, w: 1.4, h: 5.0, speed: 0.12, model: 'zombie', scale: 3, attack: 20, armor: 14, knock: 1.5, drops: [['z100_scrap', 4, 8], ['iron_ingot', 2, 4], ['diamond', 0, 1]] }
    };
    for (const k in Z) {
      const d = Z[k];
      MOB_TYPES[k] = {
        cn: d.cn, hp: d.hp, w: d.w, h: d.h, speed: d.speed, model: d.model, scale: d.scale || 1,
        hostile: true, attack: d.attack || 0, armor: d.armor || 0, drops: d.drops || [], burns: false,
        ranged: !!d.ranged
      };
    }

    // ================= 生成位 =================
    function spotAround(g, px, pz, minR, maxR, needH) {
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2, r = minR + Math.random() * (maxR - minR);
        const x = Math.floor(px + Math.cos(a) * r), z = Math.floor(pz + Math.sin(a) * r);
        if (!g.world.isLoaded(x, z)) continue;
        const sy = g.world.surfaceY(x, z);
        if (!sy) continue;
        let ok = true;
        if (g.world.waterAt && (g.world.waterAt(x, sy + 1, z) || g.world.waterAt(x, sy, z))) continue;
        for (let k = 0; k < (needH || 3); k++) {
          const id = g.world.getBlock(x, sy + 1 + k, z);
          if (id && BLOCKS[id] && (BLOCKS[id].solid || (typeof IS_FLUID !== 'undefined' && IS_FLUID[id]))) { ok = false; break; }
        }
        if (ok) return { x: x + 0.5, y: sy + 1, z: z + 0.5 };
      }
      return null;
    }
    function countZombies(g) {
      let n = 0;
      for (const e of g.entities) if (e && !e.dead && e.type && e.type.indexOf('z100_') === 0) n++;
      return n;
    }

    // ================= 自定义丧尸类 =================
    class ZMob extends Mob {
      constructor(g, type, x, y, z) {
        super(g, type, x, y, z);
        this.boom = -1;
        this.zVer = 1;
        // 僵尸模型的丧尸穿自己对应的那张惊变100天外观
        this.zTex = Z100_ZSKIN_BY_TYPE[type] ? 'entity/z100/' + Z100_ZSKIN_BY_TYPE[type] : null;
      }
      // 给 drawMob 用的皮肤：僵尸类换成惊变100天外观，其余（骷髅/苦力怕/蜘蛛/猪人）保持原版
      skin(r) {
        if (!this.zTex) return (this.T && this.T.tex) || this.T.model;
        return r.etex(this.zTex) || 'zombie';
      }
      hurt(a, src) { return super.hurt(a, src); }
      tick() {
        super.tick();
        if (this.dead || this.deathTime > 0) return;
        const d = Z[this.type];
        if (!d) return;
        if (d.behavior === 'bomber') this.bomberTick(d);
        if (d.knock) this.knockTick(d);
        if (d.behavior === 'summoner') this.summonTick(d);
      }
      bomberTick(d) {
        const g = this.game, p = g.player;
        if (!p || p.deathTime > 0 || g.mode === 'creative') { this.boom = -1; return; }
        const dist = this.distTo(p);
        if (dist < 3.2 && this.sees(p)) {
          if (this.boom < 0) { this.boom = 0; sfx('entity.creeper.primed', this.pos, 0.9, 1.1); }
          this.boom++;
          if (this.boom >= 30) {
            this.dead = true;
            const w = this.world, fx = Math.floor(this.pos[0]), fz = Math.floor(this.pos[2]);
            const wet = !!(w.waterAt && w.waterAt(fx, Math.floor(this.pos[1]), fz));
            g.explode(this.pos[0], this.pos[1] + 0.8, this.pos[2], d.power || 3, this, wet, !!d.fire, true);
          }
        } else if (this.boom >= 0) {
          this.boom -= 2;
          if (this.boom < 0) this.boom = -1;
        }
      }
      knockTick(d) {
        if (this.attackCd !== 20) return;
        const g = this.game, p = g.player;
        if (!p || p.deathTime > 0 || !p.vel) return;
        const dist = this.distTo(p);
        if (dist < 3.6 && dist > 0.01) {
          const k = 0.55 * (d.knock || 1);
          p.vel[0] += (p.pos[0] - this.pos[0]) / dist * k;
          p.vel[1] += 0.28 * (d.knock || 1);
          p.vel[2] += (p.pos[2] - this.pos[2]) / dist * k;
        }
      }
      summonTick(d) {
        if (this.age % (d.summonEvery || 200) !== 0) return;
        const g = this.game, p = g.player;
        if (!p || p.deathTime > 0 || this.distTo(p) > 32) return;
        if (countZombies(g) > 90) return;
        for (let i = 0; i < (d.summonCount || 1); i++) {
          const s = spotAround(g, this.pos[0], this.pos[2], 2, 6, 3);
          if (!s) break;
          const e = new ZMob(g, d.summonType, s.x, s.y, s.z);
          g.addEntity(e);
        }
        sfx('entity.evoker.prepare_summon', this.pos, 0.8, 1.0);
      }
      // 远程喷吐：基类的远程走位照旧，只把“箭”换成酸液
      shoot(t) {
        const d = Z[this.type];
        if (!d) return;
        this.swingT = 6;
        const me = this, total = d.shots || 1;
        for (let i = 0; i < total; i++) {
          setTimeout(function () {
            const cur = S.game;
            if (!cur || cur !== me.game || cur.state !== 'play' || me.dead || !t) return;
            if (me.distTo(t) > 22) return;
            if (Math.random() < 0.22) return; // 偶尔喷空
            try { t.hurt(d.spitDmg || 3, { type: 'mob', attacker: me }); } catch (e) { }
            try { if (d.poison && t.addEffect) t.addEffect('poison', 0, 80); } catch (e) { }
            try {
              const g = me.game;
              for (let k = 0; k < 4; k++) g.particles.spawn('poof', t.pos[0] + (Math.random() - 0.5) * 0.6, t.pos[1] + 1.2 + (Math.random() - 0.5) * 0.6, t.pos[2] + (Math.random() - 0.5) * 0.6, 0, 0.04, 0);
            } catch (e) { }
            sfx('entity.llama.spit', me.pos, 0.8, 1.0);
          }, 80 + i * 140);
        }
      }
    }

    function spawnZombie(g, type, x, y, z, day) {
      const e = new ZMob(g, type, x, y, z);
      if (day > 0) {
        const mul = 1 + Math.min(1.5, day * 0.03);
        try { e.maxHealth *= mul; e.health = e.maxHealth; } catch (err) { }
      }
      g.addEntity(e);
      return e;
    }

    // ================= 枪械 =================
    const GUNS = {
      z100_pistol: { name: '手枪', dmg: 6, mag: 12, ammo: 'z100_ammo_9mm', ammoName: '9mm 子弹', cd: 340, pellets: 1, spread: 0.012, pitch: 1.5 },
      z100_smg: { name: '冲锋枪', dmg: 4, mag: 30, ammo: 'z100_ammo_9mm', ammoName: '9mm 子弹', cd: 110, pellets: 1, spread: 0.032, pitch: 1.2 },
      z100_shotgun: { name: '霰弹枪', dmg: 5, mag: 6, ammo: 'z100_shell', ammoName: '霰弹', cd: 800, pellets: 6, spread: 0.10, pitch: 0.8 },
      z100_rifle: { name: '步枪', dmg: 9, mag: 25, ammo: 'z100_ammo_556', ammoName: '5.56 子弹', cd: 230, pellets: 1, spread: 0.02, pitch: 1.0 },
      z100_sniper: { name: '狙击枪', dmg: 28, mag: 5, ammo: 'z100_ammo_762', ammoName: '7.62 子弹', cd: 1500, pellets: 1, spread: 0.004, pitch: 0.6 },
      // --- 新增（5 把） ---
      z100_revolver: { name: '左轮手枪', dmg: 16, mag: 6, ammo: 'z100_ammo_9mm', ammoName: '9mm 子弹', cd: 520, pellets: 1, spread: 0.008, pitch: 1.4 },
      z100_ak: { name: 'AK 步枪', dmg: 11, mag: 30, ammo: 'z100_ammo_762', ammoName: '7.62 子弹', cd: 160, pellets: 1, spread: 0.03, pitch: 0.9 },
      z100_lmg: { name: '轻机枪', dmg: 7, mag: 75, ammo: 'z100_ammo_556', ammoName: '5.56 子弹', cd: 90, pellets: 1, spread: 0.05, pitch: 0.8 },
      z100_doublebarrel: { name: '双管霰弹枪', dmg: 6, mag: 2, ammo: 'z100_shell', ammoName: '霰弹', cd: 700, pellets: 10, spread: 0.16, pitch: 0.7 },
      z100_grenade: { name: '榴弹发射器', dmg: 14, mag: 1, ammo: 'z100_ammo_40mm', ammoName: '40mm 榴弹', cd: 1300, pellets: 1, spread: 0.01, pitch: 0.5, explosive: true, splash: 3 }
    };
    const mags = {};
    const nextFire = {};
    function loadedGun(key) { return mags[key] === undefined ? GUNS[key].mag : mags[key]; }
    function blocked(g, eye, target) {
      const mx = target[0] - eye[0], my = target[1] - eye[1], mz = target[2] - eye[2];
      const dist = Math.hypot(mx, my, mz);
      if (dist < 1) return false;
      const steps = Math.ceil(dist / 0.45);
      for (let i = 1; i < steps - 1; i++) {
        const f = i / steps;
        const x = Math.floor(eye[0] + mx * f), y = Math.floor(eye[1] + my * f), z = Math.floor(eye[2] + mz * f);
        const id = g.world.getBlock(x, y, z);
        const b = id && BLOCKS[id];
        if (b && b.solid) return true;
      }
      return false;
    }
    function splashDamage(g, x, y, z, dmg, r) {
      for (const e of g.entities) {
        if (!e || e === g.player || e.dead || e.deathTime > 0 || !e.pos || !e.hurt) continue;
        if (!(e instanceof Mob)) continue;
        const d = Math.hypot(e.pos[0] - x, e.pos[1] + e.h * 0.5 - y, e.pos[2] - z);
        if (d <= r) e.hurt(dmg * (1 - d / r * 0.6), { type: 'gun', attacker: g.player });
      }
      try { if (typeof Sound !== 'undefined' && Sound.ev) Sound.ev('entity.generic.explode', [x, y, z], 1, 1); } catch (err) { }
      try { for (let k = 0; k < 12; k++) g.particles.spawn('explosion', x, y, z, 0, 0, 0); } catch (err) { }
    }
    function fireRay(g, eye, dir, gun) {
      let best = null, bestT = 64;
      for (const e of g.entities) {
        if (!e || e === g.player || e.dead || e.deathTime > 0 || !e.pos || !e.hurt) continue;
        if (!(e instanceof Mob)) continue;
        const cx = e.pos[0], cy = e.pos[1] + e.h * 0.5, cz = e.pos[2];
        const rx = cx - eye[0], ry = cy - eye[1], rz = cz - eye[2];
        const t = rx * dir[0] + ry * dir[1] + rz * dir[2];
        if (t < 0.5 || t > bestT) continue;
        const px = eye[0] + dir[0] * t, py = eye[1] + dir[1] * t, pz = eye[2] + dir[2] * t;
        const dx = px - cx, dz = pz - cz;
        const r = Math.max(0.35, e.w * 0.5 + 0.15);
        if (dx * dx + dz * dz > r * r) continue;
        if (Math.abs(py - cy) > e.h * 0.5 + 0.15) continue;
        if (blocked(g, eye, [cx, cy, cz])) continue;
        best = e; bestT = t;
      }
      if (!best) return null;
      // 连发时 Mob.hurt 的无敌帧会吃掉第二发（invuln>10 && amount<=lastDamage 直接 return false）
      { const prevInv = best.invuln; best.invuln = 0; try { best.hurt(gun.dmg, { type: 'gun', attacker: g.player }); } finally { if (best.invuln === 0) best.invuln = prevInv; } }
      if (gun.explosive) splashDamage(g, best.pos[0], best.pos[1] + best.h * 0.5, best.pos[2], gun.dmg * 0.6, gun.splash || 3);
      // 命中处：火星 + 灰烟 + 命中声，打中没有反馈的话像在对空气开枪
      const hx = best.pos[0], hy = best.pos[1] + best.h * 0.55, hz = best.pos[2];
      try {
        for (let k = 0; k < 4; k++) g.particles.spawn('crit', hx + (Math.random() - 0.5) * best.w, hy + (Math.random() - 0.5) * 0.4, hz + (Math.random() - 0.5) * best.w, 0, 0.05, 0);
        for (let k = 0; k < 2; k++) g.particles.spawn('flame', hx + (Math.random() - 0.5) * 0.3, hy + (Math.random() - 0.5) * 0.3, hz + (Math.random() - 0.5) * 0.3, 0, 0.03, 0);
        g.particles.spawn('poof', hx, hy, hz, 0, 0.04, 0);
      } catch (e) { }
      sfx('entity.arrow.hit', best.pos, 0.7, 1.15);
      return [hx, hy, hz];
    }
    // 开火后坐力（把视角往上顶一点，数值是每发的弧度）
    const KICK = {
      z100_pistol: 0.022, z100_smg: 0.007, z100_shotgun: 0.040, z100_rifle: 0.015, z100_sniper: 0.048,
      z100_revolver: 0.032, z100_ak: 0.018, z100_lmg: 0.011, z100_doublebarrel: 0.045, z100_grenade: 0.055
    };
    function fireGun(key) {
      const g = liveGame();
      if (!g) return;
      const gun = GUNS[key], p = g.player;
      if (!gun || !p) return;
      const held = api.player.held;
      if (!held || held.item !== key) return;
      const now = Date.now();
      if (now < (nextFire[key] || 0)) return;
      if (loadedGun(key) <= 0) { reloadGun(key); return; }
      mags[key] = loadedGun(key) - 1;
      nextFire[key] = now + gun.cd;
      const eye = [p.pos[0], p.pos[1] + 1.62, p.pos[2]];
      const fwd = [-Math.sin(p.yaw || 0), 0, -Math.cos(p.yaw || 0)]; // 与 game.lookDir() 一致：yaw=0 时正前方是 -Z
      const nRay = gun.pellets || 1;
      for (let i = 0; i < nRay; i++) {
        const yaw = (p.yaw || 0) + (Math.random() - 0.5) * gun.spread * 2;
        const pitch = (p.pitch || 0) + (Math.random() - 0.5) * gun.spread * 2;
        const cp = Math.cos(pitch);
        // 与 game.lookDir() / 相机方向一致（原来 yaw 和 pitch 符号都反了，子弹会飞到背后/头顶）
        const dir = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
        const hit = fireRay(g, eye, dir, gun);
        // 曳光：在弹道上点 3 个亮点（没打中就是 36 格远），看得出子弹往哪飞
        if (!gun.explosive) {
          const dist = hit ? Math.min(40, Math.hypot(hit[0] - eye[0], hit[1] - eye[1], hit[2] - eye[2])) : 36;
          try {
            for (let k = 1; k <= 3; k++) {
              const f = dist * k / 4;
              g.particles.spawn('crit', eye[0] + dir[0] * f, eye[1] + dir[1] * f, eye[2] + dir[2] * f, 0, 0, 0);
            }
          } catch (e) { }
        }
      }
      // 枪口焰 + 烟
      const mzx = eye[0] + fwd[0] * 1.05, mzy = eye[1] - 0.16, mzz = eye[2] + fwd[2] * 1.05;
      try {
        const nf = nRay >= 5 ? 8 : 4;
        for (let k = 0; k < nf; k++) g.particles.spawn('flame', mzx + (Math.random() - 0.5) * 0.25, mzy + (Math.random() - 0.5) * 0.25, mzz + (Math.random() - 0.5) * 0.25, fwd[0] * 0.05, (Math.random() - 0.5) * 0.03, fwd[2] * 0.05);
        if (nRay >= 5) g.particles.spawn('smoke', mzx, mzy, mzz, 0, 0.03, 0);
      } catch (e) { }
      // 后坐：视角上抬
      // 后坐：视角上抬（pitch 正值为抬头），并夹在 ±1.45 内
      p.pitch = Math.min(1.45, Math.max(-1.45, (p.pitch || 0) + (KICK[key] || 0.012)));
      // 音效：大枪用爆炸声，小枪用火箭发射声，再叠一点箭矢声
      if (gun.explosive || nRay >= 5 || gun.dmg >= 25) sfx('entity.generic.explode', eye, gun.explosive ? 0.9 : 0.65, gun.explosive ? 1 : (gun.dmg >= 25 ? 1.7 : 1.35));
      else sfx('entity.firework_rocket.launch', eye, 0.9, (gun.pitch || 1) * 1.15);
      sfx('entity.arrow.shoot', eye, 0.35, gun.pitch || 1);
    }
    function reloadGun(key) {
      const g = liveGame();
      if (!g) return;
      const gun = GUNS[key];
      if (!gun || api.player.mode === 'spectator') return;
      const cur = loadedGun(key);
      const need = gun.mag - cur;
      if (need <= 0) { msg(gun.name + ' 弹匣已满', '#AAAAAA'); return; }
      const have = g.mode === 'creative' ? need : api.player.count(gun.ammo);
      if (have <= 0) { msg('没有' + gun.ammoName + '了。', '#FF5555'); return; }
      const take = Math.min(need, have);
      if (g.mode !== 'creative') api.player.take(gun.ammo, take);
      mags[key] = cur + take;
      nextFire[key] = Date.now() + 450;
      msg(gun.name + ' 换弹：' + mags[key] + '/' + gun.mag, '#55FFFF');
    }
    for (const key in GUNS) api.onUseItem(key, function () { if (api.player.sneaking) reloadGun(key); else fireGun(key); });
    api.key('reload', '惊变100天：换弹', 'KeyR', function () {
      const g = liveGame();
      if (!g) return;
      const held = api.player.held;
      if (held && GUNS[held.item]) reloadGun(held.item);
    });

    // ================= 医疗物资与补给箱 =================
    function heal(amount) {
      const g = liveGame();
      if (!g) return;
      const p = api.player;
      if (p.health >= p.maxHealth) { msg('生命值已满。', '#AAAAAA'); return; }
      p.health = Math.min(p.maxHealth, p.health + amount);
      api.player.consumeHeld(1);
      msg('恢复了 ' + amount + ' 点生命值。', '#55FF55');
    }
    api.onUseItem('z100_bandage', function () { heal(6); });
    api.onUseItem('z100_medkit', function () { heal(20); });

    const UNLOCK = [
      ['z100_pistol', 'z100_shotgun', 'z100_revolver'],
      ['z100_smg', 'z100_rifle', 'z100_ak', 'z100_doublebarrel'],
      ['z100_sniper', 'z100_lmg', 'z100_grenade']
    ];
    function crateLoot() {
      const g = liveGame();
      if (!g) return;
      const st = api.store;
      const info = dayInfo(g, st);
      const got = [];
      const give = (k, n) => { api.player.give(k, n); got.push(k); };
      const add = (k, n) => { api.player.give(k, n); got.push(ITEM_NAME(k) + '×' + n); };
      if (Math.random() < 0.85) add('z100_ammo_9mm', randInt(8, 18));
      if (Math.random() < 0.55) add('z100_bandage', randInt(1, 2));
      if (Math.random() < 0.45) add('z100_can', 1);
      if (Math.random() < 0.5) add('z100_scrap', randInt(2, 6));
      if (Math.random() < 0.15) add('z100_medkit', 1);
      if (Math.random() < 0.35) {
        const ammo = pick(['z100_ammo_9mm', 'z100_shell', 'z100_ammo_556', 'z100_ammo_762']);
        add(ammo, randInt(6, 12));
      }
      if (Math.random() < 0.12) add('z100_ammo_40mm', randInt(1, 2));
      if (Math.random() < 0.18) {
        const tier = Math.min(2, Math.floor(info.day / 8));
        const guns = UNLOCK[tier] || UNLOCK[0];
        add(pick(guns), 1);
      }
      msg('补给箱：' + (got.length ? got.join('、') : '一些弹药和绷带'), '#55FF55');
    }
    function ITEM_NAME(k) {
      const defs = { z100_scrap: '废铁', z100_ammo_9mm: '9mm 子弹', z100_shell: '霰弹', z100_ammo_556: '5.56 子弹', z100_ammo_762: '7.62 子弹', z100_ammo_40mm: '40mm 榴弹', z100_bandage: '绷带', z100_medkit: '急救包', z100_can: '罐头', z100_pistol: '手枪', z100_smg: '冲锋枪', z100_shotgun: '霰弹枪', z100_rifle: '步枪', z100_sniper: '狙击枪', z100_revolver: '左轮手枪', z100_ak: 'AK 步枪', z100_lmg: '轻机枪', z100_doublebarrel: '双管霰弹枪', z100_grenade: '榴弹发射器' };
      return defs[k] || k;
    }
    api.onUseBlock('z100_crate', function (ev) {
      const g = liveGame();
      if (!g) return;
      crateLoot();
      api.world.setBlock(ev.x, ev.y, ev.z, 'air');
    });

    // ================= 波次 / 每天 =================
    function pickType(g, n) {
      // 尸潮只出模组丧尸，不混原版僵尸；模组丧尸权重整体上调，种类随夜晚解锁
      const w = [
        ['z100_walker', 26], ['z100_roamer', 22], ['z100_horde', 22],
        ['z100_runner', 20 + Math.min(16, n)], ['z100_sprinter', n >= 3 ? 16 : 0],
        ['z100_spitter', n >= 4 ? 14 : 0], ['z100_bomber', n >= 6 ? 12 : 0],
        ['z100_armored', n >= 8 ? 12 : 0], ['z100_brute', n >= 8 ? 10 : 0],
        ['z100_screamer', n >= 10 ? 8 : 0], ['z100_belcher', n >= 12 ? 9 : 0],
        ['z100_corroder', n >= 12 ? 9 : 0], ['z100_incendiary', n >= 14 ? 8 : 0],
        ['z100_summoner', n >= 16 ? 7 : 0], ['z100_giant', n >= 18 ? 5 : 0],
        ['z100_stalker', n >= 5 ? 14 : 0], ['z100_climber', n >= 9 ? 12 : 0], ['z100_sapper', n >= 11 ? 12 : 0],
        ['z100_warlock', n >= 15 ? 8 : 0], ['z100_juggernaut', n >= 20 ? 6 : 0], ['z100_behemoth', n >= 30 ? 3 : 0]
      ];
      let total = 0;
      for (const x of w) total += x[1];
      let r = Math.random() * total;
      for (const x of w) { r -= x[1]; if (r <= 0) return x[0]; }
      return 'z100_walker';
    }
    function waveCount(st, info) {
      let n = Math.min(40, 6 + Math.floor(info.day * 1.1));
      if (info.n % 7 === 0) n = Math.min(50, Math.ceil(n * 1.5));
      return n;
    }
    function startWave(g, st, info, count) {
      st.waveDay = info.day;
      st.waveLeft = count;
      st.waveShown = count;
      const blood = info.n % 7 === 0;
      msg((blood ? '血月！' : '') + '第 ' + info.n + ' 夜尸潮来袭：' + count + ' 只', blood ? '#FF5555' : '#FFAA00');
    }
    function dropside(dx, dz) {
      const v = dz < 0 ? '北' : '南', h = dx > 0 ? '东' : '西';
      if (Math.abs(dx) < Math.abs(dz) * 0.5) return v;
      if (Math.abs(dz) < Math.abs(dx) * 0.5) return h;
      return h + v;
    }
    function dropSupply(g, st, info) {
      let placed = 0;
      for (let i = 0; i < 2; i++) {
        const s = spotAround(g, g.player.pos[0], g.player.pos[2], 16, 36, 5);
        if (!s) continue;
        try {
          const oy = g.world.minY || 0;
          // 三只箱子叠成一座箱子塔，顶上再放一块萤石，白天夜里都一眼看得到
          for (let k = 0; k < 3; k++) api.world.setBlock(s.x, s.y + oy + k, s.z, 'z100_crate', 0);
          api.world.setBlock(s.x, s.y + oy + 3, s.z, 'glowstone', 0);
          st.dropPos = { x: Math.floor(s.x), y: Math.floor(s.y + oy), z: Math.floor(s.z), n: info.n };
          placed++;
        } catch (e) { }
        if (placed) break;
      }
      if (placed) {
        st.lastDropDay = info.day;
        const dx = st.dropPos.x + 0.5 - g.player.pos[0], dz = st.dropPos.z + 0.5 - g.player.pos[2];
        msg('空投补给已投放：' + dropside(dx, dz) + '方向 ' + Math.round(Math.hypot(dx, dz)) + ' 格（找发光的三层箱子塔）', '#55FF55');
      }
    }
    function kit() {
      api.player.give('z100_pistol', 1);
      api.player.give('z100_ammo_9mm', 24);
      api.player.give('z100_can', 2);
      api.player.give('z100_bandage', 2);
    }
    function startChallenge(g, st, giveKit) {
      st.phase = 1;
      st.startAt = g.worldTime;
      st.kills = 0; st.waveDay = -1; st.waveLeft = 0; st.lastDropDay = -1; st.lastDay = -1; st.dropPos = null;
      for (const k in mags) delete mags[k];
      if (giveKit) kit();
      msg('惊变100天开始：撑过 100 天。每晚尸潮来袭，白天搜刮补给。', '#FFD700');
    }

    // ================= 每 tick =================
    api.on('worldLoad', function () { for (const k in mags) delete mags[k]; });

    api.on('tick', function () {
      const g = liveGame();
      if (!g) return;
      const st = api.store;
      if (!st) return;
      if (!st.phase) startChallenge(g, st, true);
      if (st.phase !== 1) return;
      const info = dayInfo(g, st);
      if (info.elapsed >= 100 * 24000) {
        st.phase = 2; st.waveLeft = 0;
        msg('你撑过了 100 天！', '#FFD700');
        try { api.player.addXp(200); } catch (e) { }
        return;
      }
      if (st.lastDay !== info.day) {
        st.lastDay = info.day;
        msg('第 ' + info.n + ' 天 · 坚持住', '#FFFF55');
      }
      if (info.t >= 13000 && info.t < 23000 && st.waveDay !== info.day) startWave(g, st, info, waveCount(st, info));
      if (info.t >= 1000 && info.t < 16000 && st.lastDropDay !== info.day && g.tickCount % 200 === 0) dropSupply(g, st, info);
      // 空投顶部往上冒火光，远远能看到一条闪动的光柱
      if (st.dropPos && g.tickCount % 8 === 0) {
        const dp = st.dropPos;
        try {
          for (let k = 0; k < 2; k++) g.particles.spawn('flame', dp.x + 0.5 + (Math.random() - 0.5) * 0.5, dp.y + 4 + Math.random() * 1.6, dp.z + 0.5 + (Math.random() - 0.5) * 0.5, 0, 0.06, 0);
        } catch (e) { }
      }
      // 每 6 tick 出一只，直到本夜配额用完
      if (st.waveLeft > 0 && g.tickCount % 6 === 0 && countZombies(g) < 90) {
        const s = spotAround(g, g.player.pos[0], g.player.pos[2], 18, 42, 4);
        if (s) {
          const type = pickType(g, info.n);
          spawnZombie(g, type, s.x, s.y, s.z, info.day);
          st.waveLeft--;
        }
      }
    });

    // ================= 死亡 / 击杀 =================
    api.on('playerDeath', function () {
      const g = liveGame();
      if (!g) return;
      const st = api.store;
      if (!st || st.phase !== 1) return;
      st.phase = 3; st.waveLeft = 0;
      const info = dayInfo(g, st);
      st.failedDay = info.n;
      msg('第 ' + info.n + ' 天阵亡。输入 /z100 reset 重新开始。', '#FF5555');
    });
    api.on('entityDeath', function (ev) {
      if (!ev || !ev.byPlayer || !ev.entity || !ev.entity.type) return;
      if (ev.entity.type.indexOf('z100_') !== 0) return;
      const g = liveGame();
      if (!g) return;
      const st = api.store;
      if (st && st.phase === 1) st.kills = (st.kills || 0) + 1;
    });

    // ================= 禁止睡觉（床会被拆掉） =================
    api.on('use', function (ev) {
      const t = ev && ev.target;
      if (t && t.block && (/_bed$/.test(t.block) || t.block === 'bed')) {
        ev.cancelled = true;
        msg('惊变100天：不能睡觉！撑到天亮。', '#FF5555');
      }
    });

    // ================= 命令 =================
    const ALIAS = {
      walker: 'z100_walker', roamer: 'z100_roamer', horde: 'z100_horde', runner: 'z100_runner', sprinter: 'z100_sprinter',
      brute: 'z100_brute', giant: 'z100_giant', armored: 'z100_armored', bomber: 'z100_bomber', incendiary: 'z100_incendiary',
      spitter: 'z100_spitter', belcher: 'z100_belcher', corroder: 'z100_corroder', screamer: 'z100_screamer', summoner: 'z100_summoner',
      stalker: 'z100_stalker', climber: 'z100_climber', sapper: 'z100_sapper', warlock: 'z100_warlock', juggernaut: 'z100_juggernaut', behemoth: 'z100_behemoth'
    };
    api.command('z100', {
      usage: '/z100 <status|start|reset|stop|wave [数量]|spawn <类型> [数量]|day <天数>|list|kit>',
      description: '惊变100天：倒计时、尸潮与枪械'
    }, function (args) {
      args = args || [];
      const g = liveGame();
      if (!g) return '只能在单人世界里用。';
      const st = api.store;
      const sub = String(args[0] || 'status').toLowerCase();
      if (sub === 'start' || sub === 'reset') {
        startChallenge(g, st, true);
        return sub === 'start' ? '惊变100天开始。' : '惊变100天已重置。';
      }
      if (sub === 'stop') { st.phase = 4; st.waveLeft = 0; return '挑战已停止；/z100 start 重新开始。'; }
      if (sub === 'kit') { kit(); return '已发放起始物资。'; }
      if (sub === 'list') return '可用丧尸：' + Object.keys(ALIAS).join('、');
      if (sub === 'day') {
        const n = Math.max(1, parseInt(args[1], 10) || 1);
        st.startAt = g.worldTime - (n - 1) * 24000;
        st.lastDay = -1; st.waveDay = -1; st.lastDropDay = -1; st.waveLeft = 0;
        return '已跳到第 ' + n + ' 天。';
      }
      if (sub === 'wave') {
        const info = dayInfo(g, st);
        const n = Math.max(1, Math.min(80, parseInt(args[1], 10) || waveCount(st, info)));
        startWave(g, st, info, n);
        return '尸潮：' + n + ' 只。';
      }
      if (sub === 'spawn') {
        const key = String(args[1] || '').toLowerCase();
        const type = ALIAS[key] || (Z[key] ? key : null);
        if (!type) return '类型：' + Object.keys(ALIAS).join('、');
        const n = Math.max(1, Math.min(20, parseInt(args[2], 10) || 1));
        let c = 0;
        for (let i = 0; i < n; i++) {
          const s = spotAround(g, g.player.pos[0], g.player.pos[2], 8, 24, 4);
          if (!s) break;
          spawnZombie(g, type, s.x, s.y, s.z, dayInfo(g, st).day);
          c++;
        }
        return '生成 ' + Z[type].cn + ' × ' + c;
      }
      const info = dayInfo(g, st);
      const phase = { 0: '未开始', 1: '进行中', 2: '已胜利', 3: '已阵亡', 4: '已停止' }[st.phase] || '？';
      return '惊变100天 [' + phase + '] 第 ' + Math.min(100, info.n) + '/100 天 · 击杀 ' + (st.kills || 0) + ' · 待出 ' + (st.waveLeft || 0) + ' · 今晚第 ' + info.n + ' 夜';
    });

    // ================= HUD =================
    api.on('hud', function (h) {
      const g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net || g.p2pGuest) return;
      const st = api.store;
      if (!st || !st.phase) return;
      const info = dayInfo(g, st);
      let col = '#FFD24A';
      let line = '惊变100天 · 第 ' + Math.min(100, info.n) + '/100 天';
      if (st.phase === 2) { line = '惊变100天 · 已撑过 100 天！'; col = '#55FF55'; }
      else if (st.phase === 3) { line = '惊变100天 · 第 ' + (st.failedDay || info.n) + ' 天阵亡'; col = '#FF5555'; }
      else if (st.phase === 4) { line = '惊变100天 · 已停止'; col = '#AAAAAA'; }
      h.text(line, 6, 6, col);
      if (st.phase === 1) {
        h.text('击杀 ' + (st.kills || 0) + ' · 尸潮待出 ' + (st.waveLeft || 0), 6, 18, '#FFFFFF');
        const held = api.player.held;
        if (held && GUNS[held.item]) {
          const gun = GUNS[held.item];
          const reserve = g.mode === 'creative' ? '∞' : api.player.count(gun.ammo);
          h.text(gun.name + ' ' + loadedGun(held.item) + '/' + gun.mag + ' · 备弹 ' + reserve, 6, 30, '#55FFFF');
        }
        if (st.dropPos) {
          const ax = st.dropPos.x + 0.5 - g.player.pos[0], az = st.dropPos.z + 0.5 - g.player.pos[2];
          h.text('空投：' + dropside(ax, az) + '方向 ' + Math.round(Math.hypot(ax, az)) + ' 格', 6, 42, '#55FF55');
        }
      }
    });
  });
})();
