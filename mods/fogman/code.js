'use strict';
// 雾中人：以基岩版《雾中人 V3 by PnTMC 1.21.50》（机制超还原、有突脸）和《理智插件 2.1.6》（Alecs）为参考的 OpusMC 移植。
// 长臂骨骼模型、骨骼动画、实体贴图、跳脸图直接使用 V3 附加包的原文件（assets/v3/，源文件未改）。
// 理智值数值与效果按理智插件脚本逐项移植（400 上限分四档、光照/怪物/食物/受伤/击杀/回血/切换维度等）。
// 已还原：夜间生成、注视→靠近/对准激活→追逐、攻击 15 点、破玻璃/门、跳脸、V3 长臂模型与 stare/crawl_2/hang 动画、理智值 HUD 与低理智效果。
// 另含 V3 的录音机方块、磁带、雾中人之泪物品、房子结构（house.json）与邪教徒村民交易、皮肤（均为 V3 附加包原文件）。
(function () {
  var S = self;
  if (!S.OpusMC || !S.OpusMC.code) return;
  S.OpusMC.code('fogman', function (api) {
    if (typeof Mob === 'undefined' || typeof MOB_TYPES === 'undefined' || typeof M4 === 'undefined') return;

    // 原版：生命 300、攻击 15、可攀爬、免疫火/雷/摔落（这里打不到）
    if (!MOB_TYPES.fogman) MOB_TYPES.fogman = {
      cn: '雾中人', hp: 1000, w: 0.7, h: 3.0, speed: 0.19, model: 'steve', passive: true, drops: [['fogman_tear_of_the_man', 1, 1]],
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
    jumpImgs[0].src = api.assetUrl('v3/jumpscare_1.png');
    jumpImgs[1].src = api.assetUrl('v3/jumpscare_2.png');

    // ================= 配置 =================
    var CFG = { spawn_rate: 'normal', jumpscare: true, break_blocks: true, spawn_at_day: false };
    function initConfig() {
      try {
        var s = api.store.fogman_cfg;
        if (s) for (var k in CFG) if (s[k] !== undefined) CFG[k] = s[k];
      } catch (e) { }
    }
    function saveConfig() { try { api.store.fogman_cfg = CFG; } catch (e) { } }

    // =====================================================================================
    // 长臂骨骼模型：直接使用基岩版《雾中人 V3 by PnTMC 1.21.50》的模型、动画和贴图。
    // 床岩版模型用逐面 UV，引擎用 vanilla 展开 UV，这里按原模型的数据逐面转顶点。
    // =====================================================================================
    var LONG = { geo: null, anim: null, parts: null, img: new Image(), imgReady: false, key: 'fogman_v3', loading: false };
    LONG.img.onload = function () { LONG.imgReady = true; };
    LONG.img.src = api.assetUrl('v3/man.png');
    function loadLongAssets() {
      if (typeof fetch !== 'function' || LONG.loading || LONG.geo) return;
      LONG.loading = true;
      Promise.all([
        fetch(api.assetUrl('v3/model.geo.json')).then(function (r) { return r.json(); }),
        fetch(api.assetUrl('v3/man.animation.json')).then(function (r) { return r.json(); })
      ]).then(function (a) { LONG.geo = a[0]; LONG.anim = a[1]; LONG.loading = false; })
        .catch(function () { LONG.loading = false; });
    }
    loadLongAssets();
    // 床岩版面名 → 引擎 boxGeom 的四角顺序（左下、右下、右上、左上），法线与面一致
    var GEO_FACE = [
      ['north', function (x0, x1, y0, y1, z0, z1) { return [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]]; }, [0,0,-1]],
      ['south', function (x0, x1, y0, y1, z0, z1) { return [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]]; }, [0,0,1]],
      ['east',  function (x0, x1, y0, y1, z0, z1) { return [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]]; }, [1,0,0]],
      ['west',  function (x0, x1, y0, y1, z0, z1) { return [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]]; }, [-1,0,0]],
      ['up',    function (x0, x1, y0, y1, z0, z1) { return [[x1,y1,z0],[x0,y1,z0],[x0,y1,z1],[x1,y1,z1]]; }, [0,1,0]],
      ['down',  function (x0, x1, y0, y1, z0, z1) { return [[x1,y0,z1],[x0,y0,z1],[x0,y0,z0],[x1,y0,z0]]; }, [0,-1,0]],
    ];
    function uvPoint(uv, size, k) {
      var u = uv[0], v = uv[1], w = size[0], h = size[1];
      if (k === 0) return [u, v + h];
      if (k === 1) return [u + w, v + h];
      if (k === 2) return [u + w, v];
      return [u, v];
    }
    function buildLong(r) {
      if (LONG.parts || !LONG.geo || !r || !r.modelVao) return;
      var geo = LONG.geo['minecraft:geometry'] && LONG.geo['minecraft:geometry'][0];
      if (!geo) return;
      var tw = (geo.description && geo.description.texture_width) || 64;
      var th = (geo.description && geo.description.texture_height) || 64;
      var bones = geo.bones || [], by = {};
      bones.forEach(function (b) { by[b.name] = b; });
      var data = [], starts = [], parts = [];
      bones.forEach(function (b) {
        var piv = b.pivot || [0, 0, 0], par = b.parent && by[b.parent];
        var pp = par ? (par.pivot || [0, 0, 0]) : [0, 0, 0];
        var lp = par ? [piv[0] - pp[0], piv[1] - pp[1], piv[2] - pp[2]] : piv.slice();
        starts.push(data.length / 8);
        (b.cubes || []).forEach(function (c) {
          var o = c.origin || [0, 0, 0], s = c.size || [0, 0, 0];
          var x0 = o[0], y0 = o[1], z0 = o[2], x1 = o[0] + s[0], y1 = o[1] + s[1], z1 = o[2] + s[2];
          var fuv = c.uv || {};
          GEO_FACE.forEach(function (fd) {
            var f = fuv[fd[0]];
            if (!f || !f.uv || !f.uv_size) return;
            var cs = fd[1](x0, x1, y0, y1, z0, z1);
            for (var k = 0; k < 4; k++) {
              var cc = cs[k], tx = uvPoint(f.uv, f.uv_size, k);
              data.push(
                (cc[0] - piv[0]) / 16, (cc[1] - piv[1]) / 16, (cc[2] - piv[2]) / 16,
                tx[0] / tw, tx[1] / th, fd[2][0], fd[2][1], fd[2][2]
              );
            }
          });
        });
        parts.push({
          name: b.name, parent: b.parent || undefined,
          pivot: [lp[0] / 16, lp[1] / 16, lp[2] / 16], mesh: null
        });
      });
      var vao = r.modelVao(data), total = data.length / 8;
      for (var i = 0; i < parts.length; i++) {
        var v0 = starts[i], v1 = i + 1 < starts.length ? starts[i + 1] : total;
        parts[i].mesh = { vao: vao, n: v1 - v0, off: (v0 / 4) * 24 };
      }
      r.models[LONG.key] = { parts: parts };
      LONG.parts = parts;
    }
    function chanVec(v) {
      if (!v) return null;
      if (Array.isArray(v)) return (typeof v[0] === 'number') ? v : null;
      if (typeof v === 'object') {
        if (Array.isArray(v.post)) return v.post;
        if (Array.isArray(v.pre)) return v.pre;
        if (Array.isArray(v.vector)) return v.vector;
      }
      return null;
    }
    function sampleChan(ch, t) {
      if (!ch) return null;
      var direct = chanVec(ch);
      if (direct) return direct;
      if (typeof ch !== 'object') return null;
      var keys = [];
      for (var k in ch) if (!isNaN(+k)) keys.push(k);
      if (!keys.length) return null;
      keys.sort(function (a, b) { return +a - +b; });
      var prev = null, next = null;
      for (var i = 0; i < keys.length; i++) {
        var kt = +keys[i];
        if (kt <= t) prev = keys[i];
        if (kt >= t) { next = keys[i]; break; }
      }
      if (!prev) return chanVec(ch[next]);
      if (!next) return chanVec(ch[prev]);
      var a = chanVec(ch[prev]), b = chanVec(ch[next]);
      if (!a || !b) return a || b;
      var f = (next === prev) ? 0 : (t - (+prev)) / ((+next) - (+prev));
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    }
    // animName: stare / crawl_2 / hang / climb / swim / crawl
    function drawLong(g, ip, env, l, by, animName, tSec) {
      var r = g.renderer;
      if (!r || !r.drawModel || !r.entityTex) return false;
      if (!LONG.geo || !LONG.imgReady) return false;
      if (!LONG.parts) { try { buildLong(r); } catch (e) { return false; } }
      if (!LONG.parts) return false;
      if (!r.entityTex[LONG.key]) r.entityTex[LONG.key] = r.tex2D(LONG.img, false);
      var m = M4.create();
      M4.translate(m, ip[0], ip[1], ip[2]);
      M4.rotY(m, by);
      var poses = {};
      var all = LONG.anim && LONG.anim.animations;
      var an = all && all['animation.themanfromthefogpntmc.' + animName];
      if (an && an.bones) {
        var len = +an.animation_length || 0, tt = len > 0 ? tSec % len : 0;
        for (var bn in an.bones) {
          var bd = an.bones[bn], p = poses[bn] || (poses[bn] = {});
          var rv = sampleChan(bd.rotation, tt);
          if (rv) { p.rx = rv[0] * Math.PI / 180; p.ry = rv[1] * Math.PI / 180; p.rz = rv[2] * Math.PI / 180; }
          var pv = sampleChan(bd.position, tt);
          if (pv) p.t = [pv[0] / 16, pv[1] / 16, pv[2] / 16];
        }
      }
      r.drawModel(LONG.key, LONG.key, m, poses, l, env, {});
      return true;
    }

    // =====================================================================================
    // 理智值（精神值）：按基岩版《理智插件 2.1.6》的脚本逐项移植。
    // 默认上限 100，铁/金/钻石升级每级 +100（最高 400）。数值来源见各处注释。
    // =====================================================================================
    var SAN = { v: 100, tier: 0, prevHealth: 0, prevDim: null, heartT: 0, murmurT: 0 };
    var SAN_MAX_TIERS = [100, 200, 300, 400];
    function sanMax() { return SAN_MAX_TIERS[Math.max(0, Math.min(3, SAN.tier))] || 100; }
    function saveSan() { try { api.store.fogman_sanity = SAN.v; api.store.fogman_sanTier = SAN.tier; } catch (e) { } }
    function setSan(v) {
      var m = sanMax();
      SAN.v = Math.max(0, Math.min(m, Math.round(+v || 0)));
      saveSan();
      return SAN.v;
    }
    function addSan(d) { return setSan(SAN.v + d); }
    function initSanity() {
      try { var v = +api.store.fogman_sanity; SAN.v = isFinite(v) ? v : 100; } catch (e) { SAN.v = 100; }
      try { SAN.tier = Math.max(0, Math.min(3, +api.store.fogman_sanTier || 0)); } catch (e) { SAN.tier = 0; }
      SAN.v = Math.max(0, Math.min(sanMax(), SAN.v));
      var g = api.raw.game;
      SAN.prevHealth = g && g.player ? g.player.health : 0;
      SAN.prevDim = g ? g.dim : null;
      SAN.heartT = 0; SAN.murmurT = 0;
    }
    // 食物对理智的影响（原脚本 lib/data.js，每类数值照抄）
    var SAN_FOOD = {
      golden_apple: 10, enchanted_golden_apple: 10, rabbit_stew: 10, beetroot_soup: 10,
      cooked_beef: 10, cooked_porkchop: 10, cooked_chicken: 10, cooked_rabbit: 10,
      bread: 10, cake: 10, cooked_salmon: 10, cooked_cod: 10, pumpkin_pie: 10,
      baked_potato: 10, golden_carrot: 10, mushroom_stew: 10,
      potato: 5, beetroot: 5, carrot: 5, apple: 5, melon_slice: 5, sweet_berries: 5, honey_bottle: 5,
      beef: -5, porkchop: -5, chicken: -5, rabbit: -5, salmon: -5, cod: -5,
      rotten_flesh: -10, spider_eye: -10, pufferfish: -10, poisonous_potato: -10, suspicious_stew: -10
    };
    // 花草（原脚本 lib/data.js 的 Flower 表；yellow_flower 在 Java 键名里是 dandelion）
    var SAN_FLOWERS = {};
    ['dandelion', 'yellow_flower', 'poppy', 'blue_orchid', 'allium', 'azure_bluet', 'red_tulip', 'orange_tulip',
      'white_tulip', 'pink_tulip', 'oxeye_daisy', 'cornflower', 'lily_of_the_valley', 'wither_rose',
      'sunflower', 'lilac', 'rose_bush', 'peony'].forEach(function (k) { SAN_FLOWERS[k] = 1; });
    // 原脚本 lib/data.js 的 Effects 表；fatal_poison 不是 Java 效果，改用 poison
    var SAN_EFFECTS = ['slowness', 'mining_fatigue', 'nausea', 'hunger', 'weakness', 'poison', 'wither', 'poison'];
    function sanLightDelta(ll) { // 原脚本 lib/data.js 的 Light()
      if (ll >= 13) return 3;
      if (ll >= 10) return 2;
      if (ll >= 8) return 1;
      if (ll === 7) return -1;
      if (ll === 6) return -2;
      if (ll === 5) return -3;
      return -4;
    }
    function sanTick(g) {
      var p = g.player;
      if (!p) return;
      // 原脚本 features/lifeIncrease.js：回血时 +2
      if (SAN.prevHealth > 0 && p.health > SAN.prevHealth + 0.01) addSan(2);
      SAN.prevHealth = p.health;
      // 原脚本 features/changeDimension.js：换维度 -20
      if (SAN.prevDim !== null && g.dim !== SAN.prevDim) addSan(-20);
      SAN.prevDim = g.dim;

      // 原脚本 events.js：每 20 tick（1 秒）
      if (tickCount % 20 === 0) {
        // 原脚本 events/alucinations.js：<=40 失明 5 秒
        if (SAN.v <= 40) { try { api.player.addEffect('blindness', 5, 1); } catch (e) { } }
        // 原脚本 events/effects.js：<=20 时 20% 概率随机负面效果 1~10 秒
        if (SAN.v <= 20 && Math.random() >= 0.8) {
          var fx = SAN_EFFECTS[Math.floor(Math.random() * SAN_EFFECTS.length)];
          var t = Math.floor(Math.random() * 10);
          var sec = t === 0 ? 1 : t;
          try { api.player.addEffect(fx, sec, 1); } catch (e) { }
        }
        // 原脚本 events/sounds.js：每 11 次（约 11 秒）心跳，每 8 次（约 8 秒）50% 低语，只在 <=40 时
        SAN.heartT++;
        if (SAN.heartT > 10) { if (SAN.v <= 40) { try { api.playSound('sanity/heart.ogg', 0.8); } catch (e) { } } SAN.heartT = 0; }
        SAN.murmurT++;
        if (SAN.murmurT > 7) {
          if (SAN.v <= 40 && Math.random() > 0.5) { try { api.playSound('sanity/murmurs.ogg', 0.7); } catch (e) { } }
          SAN.murmurT = 0;
        }
      }

      // 原脚本 features/lightLevels.js：每 400 tick（20 秒）按光照改理智
      if (tickCount % 400 === 0) {
        var bx = Math.floor(p.pos[0]), by = Math.floor(p.pos[1]), bz = Math.floor(p.pos[2]);
        var ll = 0;
        try {
          if (g.world.getLight) { var lv = g.world.getLight(bx, by, bz); ll = Math.max(lv >> 4, lv & 15); }
        } catch (e) { }
        addSan(sanLightDelta(ll));
        // 原脚本 features/nearbyMobs.js：10 格内 monster 家族 >=10 只时，每 20 秒扣 数量（最多 20）
        var cnt = 0;
        try {
          var list = g.entities || [];
          for (var i = 0; i < list.length; i++) {
            var e = list[i];
            if (!e || e.dead || e === p || e === g.player) continue;
            var dx = e.pos[0] - p.pos[0], dy = e.pos[1] - p.pos[1], dz = e.pos[2] - p.pos[2];
            if (dx * dx + dy * dy + dz * dz > 100) continue;
            var mt = MOB_TYPES[e.type];
            if (mt && (mt.hostile || mt.passive === false)) cnt++;
          }
        } catch (e) { }
        if (cnt >= 10) addSan(-Math.min(cnt, 20));
      }

      // 原脚本 features/wearGarland.js：戴在头上的花环每 800 tick（40 秒）+10（理智 <=100 时）
      // 这里用任意花代替原版的 sanity:garland（本引擎没有注册新物品）。
      if (tickCount % 800 === 0) {
        try {
          var head = p.inv && p.inv.slots ? p.inv.slots[36] : null;
          var hi = head && ITEMS[head.id], hk = hi && hi.key;
          if (hk && SAN_FLOWERS[hk] && SAN.v <= 100) addSan(10);
        } catch (e) { }
      }

      // 原脚本 features/flowerInventory.js：每 240 tick（12 秒）背包有花时 40% 概率 +2
      if (tickCount % 240 === 0) {
        var has = false;
        try {
          var slots = p.inv && p.inv.slots || [];
          for (var j = 0; j < slots.length; j++) {
            var s = slots[j];
            if (!s) continue;
            var it = ITEMS[s.id];
            if (it && SAN_FLOWERS[it.key]) { has = true; break; }
          }
        } catch (e) { }
        if (has && Math.random() >= 0.6) addSan(2);
      }
    }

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

    // ================= 模组说明（分页；最后一页才能点「完成」） =================
    // 内容按本模组移植后的实际机制编写，方便玩家进世界就知道怎么玩。
    var INTRO_PAGES = [
      {
        title: '雾中人 · 说明',
        lines: [
          '欢迎游玩「雾中人」。',
          '他会在夜里出现在你周围 16～27 格，',
          '有时站在林间，有时倒挂在树上。',
          '默认每个夜晚约 65% 概率出现一次，',
          '出现时会伴有低语、脚步和尖啸声。',
          '本说明共 9 页，请翻到最后一页再点完成。'
        ]
      },
      {
        title: '雾中人 · 激活与追击',
        lines: [
          '准星对准他约 0.3 秒、走进 9 格内，',
          '或者放着他不管 30 秒，他就会激活。',
          '激活时会出现闪电、尖啸，然后开始追你。',
          '追杀持续 20～50 秒；你离他超过 30 格，',
          '他也会直接消失。',
          '所以发现他时：别盯、别靠近、快跑远。'
        ]
      },
      {
        title: '雾中人 · 他的能力',
        lines: [
          '每次攻击 15 点伤害，并立刻触发跳脸。',
          '攻击跳脸有 5 秒冷却；你死亡时还会再跳一次。',
          '他会拆玻璃、门、活板门、火把和树叶，',
          '遇到硬方块会绕路，石墙能拖住他一会儿。',
          '激活与攻击时都会劈下闪电。',
          '血量 1000，击杀后掉落「雾中人之泪」。',
          '他就在附近时你无法睡觉，床会被毁掉。'
        ]
      },
      {
        title: '雾中人 · 理智值（下降）',
        lines: [
          '左上角大脑图标是理智值，默认上限 100。',
          '光照越暗掉得越快；13 级以上才会回升。',
          '10 格内怪物超过 10 只会持续掉理智。',
          '受伤每点掉 2，击杀生物掉 2，死亡后变 75。',
          '切换维度掉 20。',
          '吃生肉掉 5；腐肉、蜘蛛眼、河豚等掉 10。'
        ]
      },
      {
        title: '雾中人 · 理智值（回复）',
        lines: [
          '吃熟食、面包、金苹果等回复 10。',
          '吃苹果、胡萝卜、马铃薯等回复 5。',
          '自然回血时也会 +2。',
          '背包里有花：每 12 秒 40% 概率 +2。',
          '头上戴花：每 40 秒 +10（理智不超过 100 时）。',
          '/fogman sanity max 可把上限升到最高 400。',
          '理智 40 以下会失明、心跳、低语；20 以下更糟。'
        ]
      },
      {
        title: '雾中人 · 录音机与磁带',
        lines: [
          '开局会获得一盘「磁带：安全须知」。',
          '录音机配方：上排 铁-红石-铁，',
          '中排 铁-唱片机-铁，下排 铁-红石-铁。',
          '手拿磁带点录音机，会播放磁带并放进机器。',
          '再点一次录音机可把磁带取回。',
          '退出世界时，留在机器里的磁带会自动还你。',
          '磁带内容就是躲开雾中人的方法。'
        ]
      },
      {
        title: '雾中人 · 泪滴与雕像',
        lines: [
          '击杀雾中人会掉落「雾中人之泪」。',
          '手拿泪滴点地面或方块，即可摆放雕像。',
          '雕像使用雾中人的长臂模型，摆好后不会动。',
          '雕像不会受伤、不会攻击，也不会消失。',
          '房子里的箱子里也可能开出泪滴。'
        ]
      },
      {
        title: '雾中人 · 房子与邪教徒',
        lines: [
          '探索时附近会自然生成邪教徒的房子，',
          '每个 64×64 格区域约 20% 概率有一座。',
          '屋里有床、书架、附魔台、箱子、刷怪笼和邪教徒。',
          '箱子里有泪滴、药水、书、幻翼膜、蛛网等。',
          '刷怪笼会补充邪教徒，附近最多 6 只。',
          '邪教徒可交易：8 绿宝石换录音机，',
          '高等级还能换金苹果、头颅、龙息、磁石、鞘翅。',
          '邪教徒会被怪物攻击，死了就等刷怪笼补。'
        ]
      },
      {
        title: '雾中人 · 指令',
        lines: [
          '命令都在聊天框输入，以 / 开头：',
          '/fogman spawn 立刻出现，remove 移除当前实体。',
          'rate often|normal|rare 调出现频率，break 开关拆方块。',
          'sanity 查看/设置理智，sanity max 提升上限。',
          'statue 摆雕像，tape 播放磁带，',
          'house 在附近生成房子，cultist 召唤邪教徒。',
          'guide 重新打开这份说明。'
        ]
      }
    ];
    function showIntro(page) {
      var n = INTRO_PAGES.length;
      page = Math.max(0, Math.min(n - 1, page | 0));
      var pg = INTRO_PAGES[page], last = page === n - 1;
      var buttons = last
        ? [{ label: '完成', onClick: function () {
            try { api.store.fogman_intro_done = 1; } catch (e) { }
            api.closeMenu();
          } }]
        : [{ label: '下一页', onClick: function () { showIntro(page + 1); } }];
      api.menu({
        title: pg.title + '（' + (page + 1) + '/' + n + '）',
        lines: pg.lines,
        buttons: buttons
      });
    }

    // ================= 世界状态 =================
    var active = null;
    var tickCount = 0;
    var introPending = false;
    var started = false;
    var nightDay = -1, nightWill = false, spawnAt = 0;
    var jumpT = 0, jumpImg = 0, jumpCool = 0;
    // 跳脸：攻击命中和死亡都会触发；攻击有冷却，避免连续刷屏
    function triggerJump(big) {
      if (!CFG.jumpscare) return false;
      if (jumpT > 0) return false;
      if (!big && jumpCool > 0) return false;
      jumpT = big ? 70 : 42;
      jumpImg = Math.random() < 0.5 ? 0 : 1;
      jumpCool = big ? 0 : 100;
      snd('jumpscare', 1);
      return true;
    }

    // ================= 玩家是否正看着它（原版：准星对准即激活） =================
    function playerSees(g, e) {
      var p = g.player;
      var ex = p.pos[0], ey = p.pos[1] + 1.62, ez = p.pos[2];
      var tx = e.pos[0], ty = e.pos[1] + 2.4, tz = e.pos[2];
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
      tick() {
        this.savePrev();
        if (this.deathTime > 0) { this.deathTick(); return; }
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
      }

      activate(g, p) {
        if (this.phase === 'chasing') return;
        this.phase = 'chasing';
        this.hang = false; // 倒挂的被发现后落下追击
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
        triggerJump(false);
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

    // ================= 雾中人雕像：静止、免伤，用同一套原版长臂模型（击杀雾中人掉落的恶魂之泪可以摆放） =================
    class Statue extends Mob {
      constructor(gg, x, y, z, yaw) {
        super(gg, 'fogman', x, y, z);
        this.type = 'fogman';
        this.persistent = true;
        this.statue = true;
        this.hang = false;
        this.phase = 'statue';
        this.gone = false;
        this.age = 0;
        this.attackCd = 0; this.attackAnim = 0;
        this.bodyYaw = yaw || 0;
        this.prevBodyYaw = this.bodyYaw;
        this.yaw = this.bodyYaw;
        this.drawSelf = drawMan;
      }
      hurt() { return false; }
      tick() { this.savePrev(); this.age++; }
      kill() { this.gone = true; this.dead = true; }
      remove() { this.kill(); }
    }
    function spawnStatue(g, x, y, z, yaw) {
      var e = new Statue(g, x, y, z, yaw);
      g.addEntity(e);
      return e;
    }
    function placeStatue(g) {
      var p = g && g.player;
      if (!p) return false;
      var tx = null, ty = 0, tz = 0;
      try { var t = api.player.target; if (t) { tx = t.x + 0.5; ty = t.y + 1 - oy(g); tz = t.z + 0.5; } } catch (e) { }
      if (tx === null) {
        tx = p.pos[0] - Math.sin(p.yaw || 0) * 2.5;
        tz = p.pos[2] - Math.cos(p.yaw || 0) * 2.5;
        ty = p.pos[1];
      }
      var yaw = Math.atan2(-(p.pos[0] - tx), -(p.pos[2] - tz));
      spawnStatue(g, tx, ty, tz, yaw);
      return true;
    }

    // ================= 画：用 V3 原版长臂模型与动画；没加载好时回退到原版人形 =================
    function drawMan(g, ip, a, env, l) {
      var r = g.renderer;
      if (!r) return;
      var by = this.bodyYaw;
      if (this.prevBodyYaw !== undefined) {
        var d = this.bodyYaw - this.prevBodyYaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        by = this.prevBodyYaw + d * a;
      }
      // 原版 V3 动画：站立注视 stare，追击 crawl_2，倒挂 hang；雕像固定 stare
      var animName = this.statue ? 'stare' : (this.phase === 'chasing' ? 'crawl_2' : (this.hang ? 'hang' : 'stare'));
      if (drawLong(g, ip, env, l, by, animName, this.statue ? 1.6 : this.age / 20)) return;

      // 回退：原版人形 + 原版贴图（原版模型还没加载好时）
      var key = skinKey(r);
      if (!key) return;
      var m = M4.create();
      M4.translate(m, ip[0], ip[1], ip[2]);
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


    // ================= V3 录音机、磁带（照基岩版：拿磁带点录音机放进去播放，再点取回） =================
    var TAPE_KEY = 'fogman_cassette_1_safety_instructions';
    var TEAR_KEY = 'fogman_tear_of_the_man';
    var REC_KEY = 'fogman_cassette_recorder';
    var recAudio = null, recPos = null;
    function startTape(x, y, z) {
      stopTape(true);
      try {
        var a = new Audio(api.assetUrl('sounds/safety_instructions_1.ogg'));
        a.volume = Math.max(0, Math.min(1, (typeof Sound !== 'undefined' && Sound.volume != null) ? Sound.volume : 1));
        a.play().catch(function () { });
        recAudio = a;
      } catch (e) { }
      recPos = x + ',' + y + ',' + z;
      try { api.store.fogman_tape_out = 1; } catch (e) { } // 退出世界时据此归还磁带，避免丢失
    }
    function stopTape(giveBack) {
      if (recAudio) { try { recAudio.pause(); } catch (e) { } recAudio = null; }
      if (recPos) {
        var ps = recPos.split(','), px = +ps[0], py = +ps[1], pz = +ps[2];
        recPos = null;
        if (giveBack) {
          try { api.store.fogman_tape_out = 0; } catch (e) { }
          try {
            var G = api.raw.game;
            if (G && G.player) api.player.give(TAPE_KEY, 1);
            else if (api.world.isLoaded(px, pz)) api.world.dropItem(px + 0.5, py + 1, pz + 0.5, TAPE_KEY, 1);
          } catch (e) { }
        }
      }
    }
    api.onUseBlock(REC_KEY, function (ev) {
      var g = api.raw.game;
      if (!g || !g.player) return;
      var held = g.player.inv.held, hk = held && ITEMS[held.id] ? ITEMS[held.id].key : null;
      var pos = Math.floor(ev.x) + ',' + Math.floor(ev.y) + ',' + Math.floor(ev.z);
      if (hk === TAPE_KEY) {
        if (recPos === pos) { stopTape(true); api.message('磁带已取出。', '#FFFFFF'); return; }
        startTape(Math.floor(ev.x), Math.floor(ev.y), Math.floor(ev.z));
        try { if (g.mode !== 'creative') api.player.consumeHeld(1); } catch (e) { }
        api.message('录音机正在播放安全须知。再点一次取回磁带。', '#FFAA00');
        return;
      }
      if (recPos === pos) { stopTape(true); api.message('磁带已取出。', '#FFFFFF'); return; }
      api.message('把磁带拿在手里，点击录音机播放。', '#FFAA00');
    });
    api.on('blockBroken', function (ev) {
      if (ev && ev.block === REC_KEY && recPos === Math.floor(ev.x) + ',' + Math.floor(ev.y) + ',' + Math.floor(ev.z)) stopTape(true);
    });

    // ================= V3 房子与邪教徒（房子方块来自 pntmc_house_tmftfv3.mcstructure，皮肤是 cultist_villager.png 原文件） =================
    var HOUSE = null, houseLoading = false, houseScanT = 0, cultistT = 0;
    var housesDone = {}, spawnerPos = [];
    function loadHouseAssets() {
      if (HOUSE || houseLoading) return;
      houseLoading = true;
      fetch(api.assetUrl('house.json')).then(function (r) { return r.json(); })
        .then(function (d) { HOUSE = d; houseLoading = false; })
        .catch(function () { houseLoading = false; });
    }
    function houseHash(seed, a, b) {
      var h = (seed | 0) ^ Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    function worldSeed(g) {
      try {
        if (g.worldMeta && g.worldMeta.seed !== undefined) return +g.worldMeta.seed | 0;
        if (g.seed !== undefined) return +g.seed | 0;
      } catch (e) { }
      return 20251217;
    }
    function cultistSkin(r) {
      var key = 'fogman_cultist';
      if (!r.entityTex[key]) {
        var img = api.image('cultist_villager.png');
        if (img) { try { r.entityTex[key] = r.tex2D(img, false); } catch (e) { } }
      }
      return r.entityTex[key] ? key : 'villager';
    }
    function makeCultist(g, x, yWorld, z) {
      if (typeof Villager === 'undefined') return null;
      try {
        var iy = yWorld - oy(g);
        var e = new Villager(g, x, iy, z);
        e.profession = 'cultist';
        e.trades = null; e.vlevel = 1; e.vxp = 0;
        e.persistent = true;
        e.home = [x, iy, z];
        e.skin = cultistSkin;
        e.drawSelf = drawCultist;
        g.addEntity(e);
        return e;
      } catch (er) { return null; }
    }

    // ================= 邪教徒模型：直接使用 V3 原版的 cultist_villager.geo.json / 动画 / 贴图 =================
    var CULT = { geo: null, anim: null, parts: null, img: new Image(), imgReady: false, key: 'fogman_cultist_model', loading: false };
    CULT.img.onload = function () { CULT.imgReady = true; };
    CULT.img.src = api.assetUrl('cultist_villager.png');
    function loadCultistAssets() {
      if (typeof fetch !== 'function' || CULT.loading || CULT.geo) return;
      CULT.loading = true;
      Promise.all([
        fetch(api.assetUrl('cultist_villager.geo.json')).then(function (r) { return r.json(); }),
        fetch(api.assetUrl('cultist_villager.animation.json')).then(function (r) { return r.json(); })
      ]).then(function (a) { CULT.geo = a[0]; CULT.anim = a[1]; CULT.loading = false; })
        .catch(function () { CULT.loading = false; });
    }
    // V3 邪教徒用盒式 UV（uv 是 [u,v]，不是逐面），按 64x64 图取六个面
    function cultBoxUV(u, v, w, h, d, face) {
      if (face === 'up') return [u + d, v, u + d + w, v + d];
      if (face === 'down') return [u + d + w, v, u + d + 2 * w, v + d];
      if (face === 'east') return [u, v + d, u + d, v + d + h];
      if (face === 'north') return [u + d, v + d, u + d + w, v + d + h];
      if (face === 'west') return [u + d + w, v + d, u + 2 * d + w, v + d + h];
      return [u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h];
    }
    function buildCultist(r) {
      if (CULT.parts || !CULT.geo || !r || !r.modelVao) return;
      var geo = CULT.geo['minecraft:geometry'] && CULT.geo['minecraft:geometry'][0];
      if (!geo) return;
      var tw = (geo.description && geo.description.texture_width) || 64;
      var th = (geo.description && geo.description.texture_height) || 64;
      var bones = geo.bones || [], by = {};
      bones.forEach(function (b) { by[b.name] = b; });
      var data = [], starts = [], parts = [];
      bones.forEach(function (b) {
        var piv = b.pivot || [0, 0, 0], par = b.parent && by[b.parent];
        var pp = par ? (par.pivot || [0, 0, 0]) : [0, 0, 0];
        var lp = par ? [piv[0] - pp[0], piv[1] - pp[1], piv[2] - pp[2]] : piv.slice();
        starts.push(data.length / 8);
        (b.cubes || []).forEach(function (c) {
          var o = c.origin || [0, 0, 0], sz = c.size || [0, 0, 0], f = c.inflate || 0;
          var x0 = o[0] - f, y0 = o[1] - f, z0 = o[2] - f;
          var x1 = o[0] + sz[0] + f, y1 = o[1] + sz[1] + f, z1 = o[2] + sz[2] + f;
          var faceUV = (c.uv && typeof c.uv === 'object' && !Array.isArray(c.uv)) ? c.uv : null;
          GEO_FACE.forEach(function (fd) {
            var fn = fd[0], cs = fd[1](x0, x1, y0, y1, z0, z1), k;
            if (faceUV) {
              var fv = faceUV[fn];
              if (!fv || !fv.uv || !fv.uv_size) return;
              for (k = 0; k < 4; k++) {
                var cc = cs[k], tx = uvPoint(fv.uv, fv.uv_size, k);
                data.push((cc[0] - piv[0]) / 16, (cc[1] - piv[1]) / 16, (cc[2] - piv[2]) / 16, tx[0] / tw, tx[1] / th, fd[2][0], fd[2][1], fd[2][2]);
              }
              return;
            }
            var u = c.uv ? c.uv[0] : 0, v = c.uv ? c.uv[1] : 0;
            var bv = cultBoxUV(u, v, sz[0], sz[1], sz[2], fn);
            var uv4 = [[bv[0], bv[3]], [bv[2], bv[3]], [bv[2], bv[1]], [bv[0], bv[1]]];
            for (k = 0; k < 4; k++) {
              var cc2 = cs[k], t2 = uv4[k];
              var uu = c.mirror ? (bv[0] + bv[2] - t2[0]) : t2[0];
              data.push((cc2[0] - piv[0]) / 16, (cc2[1] - piv[1]) / 16, (cc2[2] - piv[2]) / 16, uu / tw, t2[1] / th, fd[2][0], fd[2][1], fd[2][2]);
            }
          });
        });
        parts.push({ name: b.name, parent: b.parent || undefined, pivot: [lp[0] / 16, lp[1] / 16, lp[2] / 16], mesh: null });
      });
      var vao = r.modelVao(data), total = data.length / 8;
      for (var i = 0; i < parts.length; i++) {
        var v0 = starts[i], v1 = i + 1 < parts.length ? starts[i + 1] : total;
        parts[i].mesh = { vao: vao, n: v1 - v0, off: (v0 / 4) * 24 };
      }
      r.models[CULT.key] = { parts: parts };
      CULT.parts = parts;
    }
    function drawCultist(g, ip, a, env, l) {
      var r = g.renderer;
      if (!r || !r.drawModel || !CULT.imgReady) return;
      if (!CULT.parts) { try { buildCultist(r); } catch (e) { return; } }
      if (!CULT.parts) return;
      if (!r.entityTex[CULT.key]) r.entityTex[CULT.key] = r.tex2D(CULT.img, false);
      var by = this.bodyYaw || 0;
      if (this.prevBodyYaw !== undefined) {
        var d = (this.bodyYaw || 0) - this.prevBodyYaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        by = this.prevBodyYaw + d * a;
      }
      var m = M4.create();
      M4.translate(m, ip[0], ip[1], ip[2]);
      M4.rotY(m, by);
      M4.scale(m, 0.9375, 0.9375, 0.9375);
      var moving = this.vel && (Math.abs(this.vel[0]) + Math.abs(this.vel[2]) > 0.02);
      // 姿势数值直接从 V3 原动画文件读取：general 的手臂角度/位移、move 的摆腿频率与幅度（query.anim_time 按秒）
      var anims = CULT.anim && CULT.anim.animations;
      var gen = anims && anims['animation.cultist_villager.general'];
      var arms = gen && gen.bones && gen.bones.arms;
      var arot = -42.97, apos = [0, -1 / 16, -1 / 16];
      if (arms) {
        var ars = Array.isArray(arms.rotation) ? arms.rotation[0] : arms.rotation;
        var anm = String(ars).match(/-?\d+(?:\.\d+)?/);
        if (anm) arot = +anm[0];
        if (Array.isArray(arms.position)) apos = [arms.position[0] / 16, arms.position[1] / 16, arms.position[2] / 16];
      }
      var swing = 0;
      if (moving) {
        var mvA = anims && anims['animation.cultist_villager.move'];
        var le = mvA && mvA.bones && mvA.bones.leg0 && mvA.bones.leg0.rotation;
        var ls = Array.isArray(le) ? le[0] : le;
        var mm = String(ls).match(/cos\([^)]*\*\s*([\d.]+)\)\s*\*\s*([\d.]+)/);
        var freq = mm ? +mm[1] : 38.17, amp = mm ? +mm[2] : 40;
        swing = Math.cos(((this.age || 0) / 20) * freq) * amp * Math.PI / 180;
      }
      r.drawModel(CULT.key, CULT.key, m, {
        arms: { rx: arot * Math.PI / 180, t: apos },
        leg0: { rx: swing }, leg1: { rx: -swing }
      }, l, env, {});
    }
    loadCultistAssets();

    // 原版交易表 trading/cultist_pntmc.json（引擎的 TRADES 级别经验 0/10/70/150/250 与原版一致）
    function registerCultistTrades() {
      if (typeof TRADES === 'undefined') return;
      var T = function (a, an, r, rn, uses, xp, b, bn) { return { a: a, an: an, b: b || null, bn: bn || 0, r: r, rn: rn, uses: uses || 12, xp: xp || 1 }; };
      TRADES.cultist = [
        [T('emerald', 2, 'chiseled_polished_blackstone', 1, 16, 2), T('emerald', 8, REC_KEY, 1, 1, 4)],
        [T('emerald', 5, 'golden_apple', 1, 16, 10, 'apple', 1)],
        [T('emerald', 24, 'skeleton_skull', 1, 16, 20), T('emerald', 24, 'player_head', 1, 16, 20)],
        [T('emerald', 40, 'dragon_breath', 1, 12, 30, 'glass_bottle', 1), T('emerald', 30, 'wither_rose', 1, 12, 20)],
        [T('emerald', 64, 'lodestone', 1, 12, 30), T('emerald', 64, 'elytra', 1, 12, 35, 'phantom_membrane', 10)]
      ];
      try { if (typeof PROFESSION_CN !== 'undefined') PROFESSION_CN.cultist = '邪教徒'; } catch (e) { }
    }
    function addLootStack(be, key, n) {
      if (!be || !be.slots || typeof ITEM_KEY === 'undefined' || ITEM_KEY[key] === undefined) return;
      if (typeof makeStack !== 'function') return;
      var id = ITEM_KEY[key], st = makeStack(id, n), i;
      for (i = 0; i < be.slots.length; i++) if (!be.slots[i]) { be.slots[i] = st; return; }
    }
    // V3 loot_tables/chests/loot.json：每个池各掷一次
    function fillLootChest(g, x, yWorld, z) {
      try {
        var be = g.getBlockEntity(x, yWorld - oy(g), z, 'chest');
        if (!be || !be.slots) return;
        addLootStack(be, TEAR_KEY, randInt(0, 1));
        addLootStack(be, 'glass_bottle', randInt(0, 1));
        addLootStack(be, 'phantom_membrane', randInt(0, 2));
        addLootStack(be, 'brown_mushroom', randInt(0, 2));
        addLootStack(be, 'book', randInt(0, 4));
        var pots = randInt(1, 2), k, s, placed;
        for (k = 0; k < pots; k++) {
          placed = false;
          for (s = 0; s < be.slots.length; s++) if (!be.slots[s]) { be.slots[s] = { id: ITEM_KEY.potion, count: 1, dmg: 0, pot: 'strong_healing' }; placed = true; break; }
          if (!placed) break;
        }
        addLootStack(be, 'cobweb', randInt(3, 10));
      } catch (e) { }
    }
    function placeHouseAt(g, bx, byWorld, bz) {
      if (!HOUSE || !g.world) return false;
      var W = g.world, o = oy(g), spawner = null, stand = null, chests = [];
      for (var i = 0; i < HOUSE.b.length; i++) {
        var e = HOUSE.b[i], key = HOUSE.names[e[3]];
        if (key === 'spawner') spawner = [bx + e[0], byWorld + e[1], bz + e[2]];
        else if (key === 'red_bed' && !stand) stand = [bx + e[0], byWorld + e[1] + 1, bz + e[2]];
        else if (key === 'chest') chests.push([bx + e[0], byWorld + e[1], bz + e[2]]);
        var id = BID[key];
        if (id === undefined) continue;
        try { W.setBlock(bx + e[0], byWorld + e[1] - o, bz + e[2], id, e[4] | 0); } catch (er) { }
      }
      try { g.flushMesh && g.flushMesh(); } catch (e2) { }
      spawnerPos.push({ sp: spawner, bx: bx, by: byWorld, bz: bz });
      for (var ci = 0; ci < chests.length; ci++) fillLootChest(g, chests[ci][0], chests[ci][1], chests[ci][2]);
      if (stand) makeCultist(g, stand[0] + 0.5, stand[1], stand[2] + 0.5);
      return true;
    }
    function tickCultistSpawner(g) {
      if (!spawnerPos.length) return;
      cultistT++;
      if (cultistT % 20 !== 0) return;
      var p = g.player; if (!p) return;
      for (var s = 0; s < spawnerPos.length; s++) {
        var h = spawnerPos[s];
        if (!h.sp) continue;
        var dx = h.sp[0] - p.pos[0], dz = h.sp[2] - p.pos[2], dy = h.sp[1] - (p.pos[1] + oy(g));
        if (dx * dx + dy * dy + dz * dz > 256) continue;
        if (Math.random() > 0.04) continue; // 原版 200-800 tick 延迟
        var n = 0;
        for (var i = 0; i < g.entities.length; i++) { var ent = g.entities[i]; if (ent && !ent.dead && ent.profession === 'cultist') n++; }
        var want = Math.min(4, 6 - n);
        for (var k = 0; k < want; k++) {
          var ax = Math.floor(h.bx + 4 + Math.random() * 10), az = Math.floor(h.bz + 4 + Math.random() * 14);
          var sy = h.by + 9;
          if (api.world.getBlock(ax, sy, az) !== 'air') continue;
          makeCultist(g, ax + 0.5, sy, az + 0.5);
        }
      }
    }
    function tickHouseScan(g) {
      if (!HOUSE || !g.player) return;
      if (++houseScanT % 40 !== 0) return;
      var p = g.player, seed = worldSeed(g);
      var pgx = Math.floor(p.pos[0] / 64), pgz = Math.floor(p.pos[2] / 64);
      for (var ix = -2; ix <= 2; ix++) for (var iz = -2; iz <= 2; iz++) {
        var gx = pgx + ix, gz = pgz + iz, k = gx + ',' + gz;
        if (housesDone[k]) continue;
        if (houseHash(seed, gx, gz) > 0.8) { housesDone[k] = 1; continue; } // 每 64 格区域约 20% 一座（原版每区块 10%）
        var ox = Math.floor((gx + 0.5 + (houseHash(seed + 11, gx, gz) - 0.5) * 0.7) * 64);
        var oz = Math.floor((gz + 0.5 + (houseHash(seed + 29, gx, gz) - 0.5) * 0.7) * 64);
        var dd = Math.sqrt(Math.pow(ox - p.pos[0], 2) + Math.pow(oz - p.pos[2], 2));
        if (dd < 36 || dd > 128) continue;
        var x0 = ox - 9, z0 = oz - 11, ok = true;
        for (var cx = 0; cx < 18 && ok; cx += 8) for (var cz = 0; cz < 22 && ok; cz += 10) if (!api.world.isLoaded(x0 + cx, z0 + cz)) ok = false;
        if (!ok) return;
        var sy = api.world.surfaceY(ox, oz);
        if (sy === null || sy === undefined) return;
        var tk = api.world.getBlock(ox, sy - 1, oz);
        if (!/^(grass_block|dirt|podzol|coarse_dirt|mycelium|moss_block|snow_block|sand|stone|gravel)$/.test(tk)) continue;
        var lo = sy, hi = sy;
        for (var qx = -9; qx <= 9; qx += 9) for (var qz = -11; qz <= 11; qz += 11) {
          var qy = api.world.surfaceY(ox + qx, oz + qz);
          if (qy !== null && qy !== undefined) { if (qy < lo) lo = qy; if (qy > hi) hi = qy; }
        }
        if (hi - lo > 5) { housesDone[k] = 1; continue; }
        housesDone[k] = 1;
        try { api.store.fogman_houses = housesDone; } catch (e) { }
        placeHouseAt(g, x0, sy - 8, z0);
        api.message('附近生成了一座房子。', '#AAAAAA');
        return;
      }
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
        var y = sy + 1 - oy(g);
        if (solidAt(g, x, y, z) || solidAt(g, x, y + 1, z)) continue;
        let e = new Man(g, Math.floor(x) + 0.5, y, Math.floor(z) + 0.5); // 每次生成各是各的（var 会让延时的音效拿到最后一次的 e）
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
      var ok = false;
      if (Math.random() < 0.35) ok = spawnHang(g);
      if (!ok) ok = spawnMan(g);
      if (ok) nightWill = false; else spawnAt = tickCount + 100;
    }

    // V3 的倒挂形态：夜里在树上倒挂，玩家靠近/看它才会激活（激活后落下追击）
    function spawnHang(g) {
      var p = g.player;
      if (!p || p.deathTime > 0) return false;
      for (var i = 0; i < 24; i++) {
        var ang = Math.random() * Math.PI * 2;
        var rr = 12 + Math.random() * 12;
        var fx = Math.floor(p.pos[0] + Math.cos(ang) * rr);
        var fz = Math.floor(p.pos[2] + Math.sin(ang) * rr);
        if (!api.world.isLoaded(fx, fz)) continue;
        var sy = api.world.surfaceY(fx, fz);
        if (sy === null || sy === undefined) continue;
        for (var yy = sy + 2; yy <= sy + 8; yy++) {
          var k = keyAt(g, fx + 0.5, yy, fz + 0.5);
          if (/leaves/.test(k)) {
            var e = new Man(g, fx + 0.5, yy - 2.1 - oy(g), fz + 0.5);
            e.hang = true;
            g.addEntity(e);
            active = e;
            snd(SPAWN_SFX[randInt(0, SPAWN_SFX.length - 1)], 0.8);
            return true;
          }
        }
      }
      return false;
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
      if (introPending && tickCount > 40 && !g.ui.screen) { introPending = false; showIntro(0); }
      if (active && (active.gone || active.dead)) active = null; // 实体被引擎移除时兜底
      sanTick(g);
      if (jumpT > 0) jumpT--;
      if (jumpCool > 0) jumpCool--;
      if (!active) tickSpawn(g);
      else if (g.sleeping) blockBed(g);
      tickHouseScan(g);
      tickCultistSpawner(g);
    });

    api.on('playerDeath', function () {
      if (!active || active.gone) return;
      if (CFG.jumpscare && jumpT <= 0) {
        jumpT = 70;
        jumpImg = Math.random() < 0.5 ? 0 : 1;
        snd('jumpscare', 1);
      }
      var e = active;
      setTimeout(function () { if (e && !e.gone) e.vanish(false); }, 2300);
    });

    // 跳脸全屏图 + 理智条（理智条用原版大脑图标切片，不占用标题文字，所以不会和跳脸冲突）
    api.on('hud', function (h) {
      var g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || !g.player) return;
      if (jumpT > 0) {
        // 跳脸：抖动、推近、红色闪光与黑边，死亡界面打开时也照常盖住画面
        var img = jumpImgs[jumpImg];
        var k = Math.max(0, Math.min(1, jumpT / 70));
        if (img && img.complete && img.naturalWidth) {
          var c0 = h.ctx, w = h.width, hh = h.height;
          c0.save();
          var sh = 8 + k * 10;
          var ox = (Math.random() - 0.5) * sh, oyy = (Math.random() - 0.5) * sh;
          var z = 1.08 + k * 0.20;
          c0.translate(w / 2 + ox, hh / 2 + oyy);
          c0.scale(z, z);
          c0.globalAlpha = Math.min(1, 0.45 + k * 0.75);
          c0.drawImage(img, -w / 2, -hh / 2, w, hh);
          c0.restore();
          c0.save();
          c0.fillStyle = 'rgba(120,0,0,' + (0.08 + Math.random() * 0.22) + ')';
          c0.fillRect(0, 0, w, hh);
          c0.strokeStyle = 'rgba(0,0,0,0.85)';
          c0.lineWidth = Math.max(6, w * 0.045);
          c0.strokeRect(0, 0, w, hh);
          c0.restore();
        }
        return;
      }
      if (g.ui && g.ui.screen) return;
      if (!started) return;
      var brain = api.image('sanity/brain.png');
      if (!brain) return;
      var v = SAN.v, mx = sanMax();
      var tier = v <= 0 ? 0 : Math.min(3, Math.floor((v - 1) / 100));
      var fill = v <= 0 ? 0 : (((v - 1) % 100) + 1) / 100;
      var c = h.ctx, ix = 8, iy = 8, iw = 50, ih = 36;
      c.save();
      c.globalAlpha = 0.25;
      c.drawImage(brain, tier * 33, 24, 33, 24, ix, iy, iw, ih);
      c.globalAlpha = 1;
      if (fill > 0) {
        var shH = Math.max(1, Math.round(24 * fill));
        c.drawImage(brain, tier * 33, 48 - shH, 33, shH, ix, iy + ih * (1 - fill), iw, ih * fill);
      }
      var col = v <= 20 ? '#FF5555' : v <= 40 ? '#FFCC44' : '#FFFFFF';
      h.text('精神 ' + v + ' / ' + mx, ix + iw + 6, iy + 2, col);
      c.fillStyle = 'rgba(0,0,0,0.5)';
      c.fillRect(ix + iw + 6, iy + 18, 86, 6);
      c.fillStyle = col;
      c.fillRect(ix + iw + 6, iy + 18, 86 * (v / mx), 6);
      c.restore();
    });

    // 理智值事件（对应原脚本的 playerHurt / 玩家死亡 / 击杀 / 进食）
    api.on('playerDeath', function () { setSan(75); });
    api.on('playerDamage', function (ev) { addSan(-Math.round((+ev.amount || 0) * 2)); });
    api.on('entityDeath', function (ev) {
      if (ev && ev.byPlayer) addSan(-2);
      if (ev && ev.byPlayer && ev.entity && ev.entity.type === 'fogman') {
        api.toast('雾中人被击杀', '掉落雾中人之泪', null);
      }
    });
    api.on('use', function (ev) {
      var hd = ev && ev.held;
      if (!hd || !hd.item) return;
      var d = SAN_FOOD[hd.item];
      if (d !== undefined) addSan(d);
      // 原版磁带/跳脸音效：用原版唱片代替磁带（本引擎不注册新物品）
      if (hd.item === 'music_disc_11') {
        try { api.playSound('sounds/safety_instructions_1.ogg', 1); api.toast('磁带', '安全须知', null); } catch (e) { }
        return;
      }
      // 雾中人之泪（原版战利品）→ 摆放雾中人雕像
      if (hd.item === TEAR_KEY) {
        if (placeStatue(api.raw.game)) {
          try { api.player.consumeHeld(1); } catch (e) { }
          api.toast('雾中人雕像', '已摆放', null);
        }
        return;
      }
    });

    api.on('worldLoad', function () {
      initConfig();
      initSanity();
      loadLongAssets();
      registerCultistTrades();
      loadHouseAssets();
      loadCultistAssets();
      try { api.image('cultist_villager.png'); } catch (e) { }
      try { housesDone = api.store.fogman_houses || {}; } catch (e) { housesDone = {}; }
      spawnerPos = []; cultistT = 0; houseScanT = 0;
      try { if (api.store.fogman_tape_out) { api.store.fogman_tape_out = 0; api.player.give(TAPE_KEY, 1); } } catch (e) { }
      // 原版开局会送一盘安全须知磁带（functions/getting_started_tmftf_pntmc.mcfunction）
      try {
        if (!api.store.fogman_tape_given) { api.store.fogman_tape_given = 1; api.player.give(TAPE_KEY, 1); }
      } catch (e) { }
      // 第一次进入世界时弹出分页说明（最后一页才能点完成）
      try { introPending = !api.store.fogman_intro_done; } catch (e) { introPending = true; }
      stopTape(false);
      started = true;
      tickCount = 0;
      active = null;
      jumpT = 0;
      nightDay = -1; nightWill = false; spawnAt = 0;
    });

    // ================= 命令 =================
    api.command('fogman', {
      usage: '/fogman [spawn|status|remove|rate <often|normal|rare>|break|sanity [数值|max]|statue|tape|house|cultist|guide]',
      description: 'The Man From The Fog（雾中人）控制',
    }, function (args) {
      args = args || [];
      var sub = String(args[0] || 'status').toLowerCase();
      var g = api.raw.game;
      if (sub === 'guide' || sub === 'intro') { showIntro(0); return ''; }
      if (sub === 'house') {
        if (!g || !g.player) return '没有世界';
        if (!HOUSE) return '建筑数据还在加载，稍后再试。';
        var hp = g.player, hx0 = Math.floor(hp.pos[0]) - 9, hz0 = Math.floor(hp.pos[2]) - 22;
        var hsy = api.world.surfaceY(Math.floor(hp.pos[0]), Math.floor(hp.pos[2]));
        if (hsy === null || hsy === undefined) return '找不到地面。';
        placeHouseAt(g, hx0, hsy - 8, hz0);
        return '房子已生成。';
      }
      if (sub === 'cultist') {
        if (!g || !g.player) return '没有世界';
        var cp = g.player, cx2 = cp.pos[0] - Math.sin(cp.yaw) * 2, cz2 = cp.pos[2] - Math.cos(cp.yaw) * 2;
        var csy = api.world.surfaceY(Math.floor(cx2), Math.floor(cz2));
        var ce = (csy === null || csy === undefined) ? null : makeCultist(g, cx2, csy, cz2);
        return ce ? '邪教徒已出现（右键交易）。' : '召唤失败。';
      }
      if (sub === 'statue') {
        if (!g || !g.player) return '没有世界';
        return placeStatue(g) ? '雾中人雕像已摆放。' : '摆放失败。';
      }
      if (sub === 'tape') {
        try { api.playSound('sounds/safety_instructions_1.ogg', 1); } catch (e) { }
        return '播放磁带：安全须知。';
      }
      if (sub === 'sanity') {
        var sv = args[1];
        if (sv === 'max' || sv === 'up') {
          SAN.tier = Math.min(3, SAN.tier + 1);
          SAN.v = sanMax();
          saveSan();
          return '理智上限提升到 ' + sanMax() + '。';
        }
        if (sv !== undefined) {
          var n = +sv;
          if (!isFinite(n)) return '用法：/fogman sanity [数值|max]';
          setSan(n);
          return '理智：' + SAN.v + ' / ' + sanMax();
        }
        return '理智：' + SAN.v + ' / ' + sanMax() + '（等级 ' + (SAN.tier + 1) + '）';
      }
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
        return '雾中人（V3 长臂模型 + 理智值）| ' +
          (active && !active.gone ? (active.phase === 'chasing' ? '追杀中' : '注视中') : '未出现') +
          ' | 理智 ' + SAN.v + '/' + sanMax() +
          ' | 频率 ' + CFG.spawn_rate + ' | 破坏方块 ' + (CFG.break_blocks ? '开' : '关') + ' | 跳脸 ' + (CFG.jumpscare ? '开' : '关');
      }
      return '用法：/fogman [spawn|status|remove|rate <often|normal|rare>|break|sanity [数值|max]|statue|tape|house|cultist|guide]';
    });
  });
})();
