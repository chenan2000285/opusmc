'use strict';
// 旧版泰坦（The Titans 1.7.10 0.5）— OpusMC 移植
// Boss 血量、攻击公式、技能、召唤、掉落按旧版源码还原；图标/材质/声音用原版。
(function () {
  const S = self;
  if (!S.OpusMC || !S.OpusMC.code) return;
  S.OpusMC.code('titans', function (api) {
    if (typeof Mob === 'undefined' || typeof MOB_TYPES === 'undefined' || typeof M4 === 'undefined') return;

    // ================= 数据（血量 = EntityTitan.getHealthValue × 各泰坦 × 难度1） =================
    // mult = getTitanMultiplier()（EnumTitanStatus），伤害 = base × mult × 0.005（EntityTitan.getAttackValue）
    const BOSSES = {
      zombie: {
        typ: 'titans_zombie_titan', cn: '僵尸泰坦', model: 'zombie', scale: 8, w: 2.4, h: 7.8, speed: 0.17,
        hp: 900000000000, mult: 45000000000, voice: 'zombie', xp: 100, rate: 20, capMul: 2, invul: 850,
        minion: 'zombie',
      },
      creeper: {
        typ: 'titans_creeper_titan', cn: '爬行者泰坦', model: 'creeper', scale: 8, w: 2.4, h: 6.8, speed: 0.18,
        hp: 900000000000, mult: 45000000000, voice: 'creeper', xp: 100, rate: 60, capMul: 1, invul: 850,
        minion: 'creeper',
      },
      skeleton: {
        typ: 'titans_skeleton_titan', cn: '骷髅泰坦', model: 'skeleton', scale: 8, w: 2.4, h: 8.0, speed: 0.20,
        hp: 900000000000, mult: 45000000000, voice: 'skeleton', xp: 100, rate: 60, capMul: 1, invul: 850,
        minion: 'skeleton', ranged: true,
      },
      spider: {
        typ: 'titans_spider_titan', cn: '蜘蛛泰坦', model: 'spider', scale: 8, w: 5.0, h: 3.6, speed: 0.25,
        hp: 80000000, mult: 5000000, voice: 'spider', xp: 50, rate: 50, capMul: 1, invul: 850,
        minion: 'spider',
      },
      blaze: {
        typ: 'titans_blaze_titan', cn: '烈焰人泰坦', model: 'blaze', scale: 8, w: 2.0, h: 7.2, speed: 0.18,
        hp: 900000000000, mult: 45000000000, voice: 'blaze', xp: 100, rate: 40, capMul: 1, invul: 850,
        minion: 'blaze', fireproof: true, flying: true,
      },
      ghast: {
        typ: 'titans_ghast_titan', cn: '恶魂泰坦', model: 'ghast', scale: 12, w: 10.0, h: 10.0, speed: 0.08,
        hp: 50000000000000, mult: 5000000000000, voice: 'ghast', xp: 200, rate: 60, capMul: 1, invul: 1310,
        minion: 'ghast', fireproof: true, flying: true,
      },
      pigzombie: {
        typ: 'titans_pigzombie_titan', cn: '僵尸猪人泰坦', model: 'zombified_piglin', scale: 8, w: 2.4, h: 7.8, speed: 0.19,
        hp: 1125000000000, mult: 45000000000, voice: 'zombified_piglin', xp: 100, rate: 60, capMul: 3, invul: 850,
        minion: 'zombified_piglin', fireproof: true,
      },
      witherskeleton: {
        typ: 'titans_witherskeleton_titan', cn: '凋灵骷髅泰坦', model: 'skeleton', scale: 8, w: 2.4, h: 8.0, speed: 0.20,
        hp: 100000000000000, mult: 5000000000000, voice: 'wither_skeleton', xp: 200, rate: 40, capMul: 1, invul: 1310,
        minion: 'wither_skeleton', fireproof: true,
      },
      iron_golem: {
        typ: 'titans_iron_golem_titan', cn: '终极铁傀儡泰坦', model: 'iron_golem', scale: 8, w: 6.0, h: 10.0, speed: 0.20,
        hp: 15000000, mult: 150000, voice: 'iron_golem', xp: 60, rate: 100, capMul: 1, invul: 850,
        minion: 'iron_golem',
      },
      witherzilla: {
        typ: 'titans_witherzilla', cn: '凋灵斯拉', model: 'wither', scale: 10, w: 8.0, h: 14.0, speed: 0.14,
        hp: 1543500000000000000000000000, mult: 51450000000000000000000000, voice: 'wither', xp: 500, rate: 20, capMul: 1, invul: 7100,
        minion: 'wither_skeleton', fireproof: true, flying: true,
      },
    };
    const BOSS_KEYS = Object.keys(BOSSES);
    for (const id of BOSS_KEYS) {
      const B = BOSSES[id];
      if (MOB_TYPES[B.typ]) continue;
      MOB_TYPES[B.typ] = { cn: B.cn, hp: B.hp, w: B.w, h: B.h, speed: B.speed, model: B.model, hostile: true, attack: 0,
        drops: [], scale: B.scale, fireproof: !!B.fireproof, flying: !!B.flying, xp: B.xp, boss: true, persistent: true };
    }

    // ================= Java 原版专用模型（从 The Titans 1.7.10 源码转换） =================
    // assets/models/models.json 由 tools 脚本从 Java ModelRenderer 提取：部件、旋转点、盒子、贴图 UV。
    const JAVA = { data: null, loading: false, imgs: {}, done: {}, doneFor: null };
    function loadJavaModels() {
      if (JAVA.loading || JAVA.data) return;
      JAVA.loading = true;
      for (const id of BOSS_KEYS) {
        const im = new Image();
        JAVA.imgs[id] = { img: im, ok: false };
        im.onload = function () { JAVA.imgs[id].ok = true; };
        im.src = api.assetUrl('models/' + id + '.png');
      }
      fetch(api.assetUrl('models/models.json')).then(function (r) { return r.json(); }).then(function (d) {
        JAVA.data = d;
      }).catch(function () { JAVA.loading = false; });
    }
    loadJavaModels();
    function registerJavaModels(g) {
      const r = g && g.renderer;
      if (!r || !JAVA.data || !r.packParts || !r.tex2D || !r.models) return;
      if (JAVA.doneFor !== r) { JAVA.doneFor = r; JAVA.done = {}; }
      for (const id of BOSS_KEYS) {
        if (JAVA.done[id]) continue;
        const im = JAVA.imgs[id], d = JAVA.data[id];
        if (!im || !im.ok || !d) continue;
        try {
          const key = 'titans_java_' + id, tex = 'titans_java_tex_' + id;
          if (!r.models[key]) r.models[key] = { parts: r.packParts(d.parts, d.tw, d.th) };
          if (!r.entityTex[tex]) r.entityTex[tex] = r.tex2D(im.img, false);
          const T = MOB_TYPES[BOSSES[id].typ];
          if (T) { T.model = key; T.tex = tex; }
          JAVA.done[id] = 1;
        } catch (e) { JAVA.done[id] = 1; }
      }
    }
    api.on('tick', function () {
      const g = api.raw.game;
      if (g && g.state === 'play' && g.renderer && JAVA.data) registerJavaModels(g);
    });

    const atk = (B, base) => B.mult * 0.005 * base;
    const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const TITAN_DMG = (B, base) => atk(B, base);

    function dropAt(g, x, y, z, key, n) {
      if (typeof ITEM_KEY === 'undefined' || ITEM_KEY[key] === undefined) return;
      try { g.dropItem(x, y, z, makeStack(ITEM_KEY[key], n)); } catch (e) { }
    }
    function piece(g, key) { return typeof ITEM_KEY !== 'undefined' && ITEM_KEY[key] !== undefined; }

    // 原版死亡掉落物（EntityXPBomb / EntityItemBomb 会把这些散落出来）
    const BOSS_DROPS = {
      zombie: [['bone', 4, 12], ['coal', 4, 12], ['emerald', 2, 8], ['diamond', 2, 8], ['iron_ingot', 4, 12], ['titans_harcadium', 2, 6], ['bedrock', 1, 2]],
      creeper: [['gunpowder', 8, 16], ['tnt', 4, 12], ['coal', 4, 12], ['emerald', 2, 8], ['diamond', 2, 8], ['iron_ingot', 4, 12], ['titans_harcadium', 2, 6], ['bedrock', 1, 2]],
      skeleton: [['iron_ingot', 4, 12], ['titans_harcadium', 2, 6], ['bedrock', 1, 2]],
      spider: [['diamond', 2, 8], ['iron_ingot', 4, 12], ['cobweb', 4, 12], ['mossy_cobblestone', 4, 12], ['leather', 4, 12], ['spider_eye', 2, 8], ['fermented_spider_eye', 2, 8], ['titans_harcadium_nugget', 2, 8]],
      blaze: [['blaze_powder', 8, 16], ['coal', 4, 12], ['emerald', 2, 8], ['diamond', 2, 8], ['gold_ingot', 4, 12], ['titans_harcadium', 2, 6], ['bedrock', 1, 2]],
      ghast: [['iron_block', 4, 12], ['gold_block', 4, 12], ['emerald_block', 2, 8], ['diamond_block', 2, 8], ['titans_harcadium_block', 1, 4], ['titans_void', 2, 6], ['bedrock', 1, 2], ['golden_apple', 1, 2]],
      pigzombie: [['gold_ingot', 4, 12], ['iron_ingot', 4, 12], ['titans_harcadium', 2, 6], ['bedrock', 1, 2], ['gold_block', 1, 4]],
      witherskeleton: [['coal', 8, 16], ['bone', 8, 16], ['titans_harcadium', 2, 6], ['bedrock', 1, 2]],
      iron_golem: [['iron_block', 512, 1024], ['poppy', 128, 256], ['emerald', 128, 256], ['diamond', 128, 256], ['titans_harcadium', 128, 256], ['bedrock', 64, 128]],
      witherzilla: [['diamond_block', 8, 16], ['titans_harcadium_block', 4, 8], ['titans_void_block', 2, 4], ['titans_bedrock_compact', 1, 2], ['dragon_egg', 1, 1], ['nether_star', 1, 2]],
    };

    // ================= 武器攻击 =================

    // 兵种类型与原版 spawn egg 的对应
    const EGG_MAP = { zombie_titan: 'zombie', creeper_titan: 'creeper', skeleton_titan: 'skeleton', spider_titan: 'spider', blaze_titan: 'blaze', ghast_titan: 'ghast', zombie_pigman_titan: 'pigzombie', wither_skeleton_titan: 'witherskeleton', iron_golem_titan: 'iron_golem', witherzilla: 'witherzilla' };
    const EGG_NAME = { zombie: 'zombie_titan', creeper: 'creeper_titan', skeleton: 'skeleton_titan', spider: 'spider_titan', blaze: 'blaze_titan', ghast: 'ghast_titan', pigzombie: 'zombie_pigman_titan', witherskeleton: 'wither_skeleton_titan', iron_golem: 'iron_golem_titan', witherzilla: 'witherzilla' };

    // ================= 泰坦护甲（原版 ItemTitanArmor / 各套装 onArmorTick） =================
    // 每件：护甲生命上限加成、Titan Armor（对泰坦防御）、Titan Resistance（对泰坦百分比减伤）
    const ARMOR = {
      // —— 原版 ItemTitanArmor（有隐藏生命池、Titan Armor 攻防、Titan Resistance）——
      demontium: { max: [20, 20, 20, 20], ta: [0.75, 2.0, 1.5, 0.75], tr: [0.1125, 0.1, 0.10625, 0.125], chain: true, fx: { chest: { haste: 3, resistance: 3, strength: 9, fire_resistance: 0 }, boots: { jump_boost: 3, speed: 3 } }, full: { absorption: 99, saturation: 49 }, repair: true },
      harcadium: { max: [50, 80, 70, 40], ta: [2.25, 6.0, 4.5, 2.25], tr: [0.005125, 0.005, 0.0050625, 0.00525], chain: true, fx: { chest: { haste: 3, resistance: 3, strength: 9, fire_resistance: 0 }, boots: { jump_boost: 3, speed: 3 } }, full: { absorption: 99, saturation: 49 }, repair: true },
      withirenium: { max: [100, 160, 140, 80], ta: [5.25, 14.0, 10.5, 5.25], tr: [2.5125e-4, 2.5e-4, 2.50625e-4, 2.525e-4], fx: { chest: { haste: 4, resistance: 3, strength: 14, fire_resistance: 0 }, boots: { jump_boost: 4, speed: 4 } }, full: { absorption: 99, saturation: 49 } },
      void: { max: [250, 400, 350, 200], ta: [24.0, 60.0, 40.0, 18.0], tr: [1.25125e-6, 1.25e-6, 1.250625e-6, 1.2525e-6], fx: { chest: { haste: 99, resistance: 3, strength: 49, fire_resistance: 0 }, boots: { jump_boost: 5, speed: 19 } }, full: { absorption: 199, saturation: 99 }, extinguish: true },
      adminium: { max: [1250, 2000, 1750, 1000], ta: [38.4, 102.4, 76.8, 38.4], tr: [2.5125e-8, 2.5e-8, 2.50625e-8, 2.525e-8], fx: { chest: { haste: 99, resistance: 3, strength: 999, fire_resistance: 0 }, boots: { jump_boost: 19, speed: 39 } }, full: { absorption: 399, saturation: 199 } },
      // —— 原版 ItemNormalArmor（普通护甲：没有隐藏生命池/泰坦攻防，只有套装效果）——
      copper: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {} },
      tin: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {} },
      bronze: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {} },
      silver: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {} },
      steel: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {} },
      platinum: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {} },
      titanium: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {} },
      ruby: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {} },
      // 原版 ItemLeadArmor.onArmorTick：全套移除 ClientProxy.creeperTitanRadiation（爬行者泰坦的辐射）
      lead: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {}, fullClear: ['creeper_radiation'] },
      // 原版 ItemPigIronArmor.onArmorTick：每 80+rand(1000) tick 叫一声
      pig_iron: { normal: true, max: [0, 0, 0, 0], ta: [0, 0, 0, 0], tr: [0, 0, 0, 0], fx: { chest: {}, boots: {} }, full: {}, pigSound: true },
    };
    const SLOT_KEYS = ['helmet', 'chestplate', 'leggings', 'boots'];
    function getArmorPieces(p) {
      const out = [];
      if (!p || !p.inv || !p.inv.slots) return out;
      for (let i = 0; i < 4; i++) {
        const st = p.inv.slots[36 + i];
        if (!st) continue;
        const k = ITEMS[st.id] && ITEMS[st.id].key;
        if (!k) continue;
        for (const s in ARMOR) {
          if (k === 'titans_' + s + '_' + SLOT_KEYS[i]) { out.push({ set: s, slot: i, def: ARMOR[s], key: k, stack: st }); break; }
        }
      }
      return out;
    }
    // 玩家 maxHealth 基础为 20，泰坦护甲每件加 ItemTitanArmor 的 maxHealth 属性（同类多件叠加）
    function playerBaseMaxHealth() { return 20; }
    function titanArmorBonusHealth(p) {
      let sum = 0;
      for (const pc of getArmorPieces(p)) { if (!pc.def.normal) sum += pc.def.max[pc.slot]; }
      return sum;
    }
    // 原版 ItemTitanArmor.attackEntity：
    // armor = 身上 Titan Armor 之和；totalHealth = maxHealth*10 + 175000*(1.325^armor)
    // damage *= 1 - titanResistance（第一件泰坦护甲）；damage = min(1, damage/totalHealth)
    // 护甲隐藏生命（初值 20，随玩家生命同步） -= maxHealth * damage；= 该值，>0 时 player.deathTime = -1 阻止死亡
    function applyTitanArmorDamage(p, pieces, amount) {
      pieces = pieces.filter((x) => !x.def.normal);
      if (!pieces.length) return false;
      const armor = pieces.reduce((s, x) => s + x.def.ta[x.slot], 0);
      const totalHealth = p.maxHealth * 10 + 175000 * Math.pow(1.325, armor);
      let dmg = Math.min(amount, Number.MAX_VALUE);
      if (dmg > 0) dmg *= 1 - clamp(pieces[0].def.tr[pieces[0].slot], 0, 1);
      dmg = Math.min(1, dmg / totalHealth);
      const pool = Math.max(0, p.health - p.maxHealth * dmg);
      if (pool > 0) {
        p.health = pool;
        if (p.deathTime > 0) p.deathTime = 0;
        p.hurtTime = 10; p.invuln = 20;
        return true; // 挡住了
      }
      p.health = 0;
      return false;
    }
    function applyArmorEffects(p, pieces) {
      if (!pieces.length) return;
      // 原版是每 tick 的 onArmorTick：先同步隐藏生命，再回血 0.5%/5 tick，再给效果
      if (p.health > p.maxHealth) p.health = p.maxHealth;
      if (p.age % 5 === 0 && p.health > 0 && p.health < p.maxHealth) p.health = Math.min(p.maxHealth, p.health + p.maxHealth * 0.005);
      const has = (slot) => pieces.find((x) => x.slot === slot);
      const apply = (fx) => { for (const k in fx) { try { p.addEffect(k, fx[k], 40); } catch (e) { } } };
      const hasSuits = new Set(pieces.map((x) => x.set));
      // demontium / harcadium：原版是 else-if 链，只执行第一个穿着的部位
      for (const s of hasSuits) {
        const def = ARMOR[s];
        const pieceList = [has(0), has(1), has(2), has(3)];
        const fullSet = ['0', '1', '2', '3'].every((i) => pieceList[+i] && pieceList[+i].set === s);
        if (def.normal) {
          // 原版 ItemNormalArmor：没有头盔/胸甲/腿甲/靴子的主动效果
          if (def.pigSound) {
            if (p._titanPigT === undefined) p._titanPigT = 80 + rnd(0, 1000);
            if (--p._titanPigT <= 0) {
              p._titanPigT = 80 + rnd(0, 1000);
              try { if (typeof Sound !== 'undefined' && Sound.mob) Sound.mob('pig', 'idle', p.pos); } catch (e) { }
            }
          }
          if (fullSet && def.fullClear) {
            for (const ef of def.fullClear) { try { p.removeEffect(ef); } catch (e) { } }
          }
          continue;
        }
        if (def.chain) {
          for (let i = 0; i < 4; i++) {
            if (!pieceList[i]) continue;
            if (i === 0) { p.addEffect('night_vision', 0, 800); p.addEffect('water_breathing', 0, 40); }
            else if (i === 1) apply(def.fx.chest);
            else if (i === 2) { try { p.removeEffect('nausea'); p.removeEffect('hunger'); p.removeEffect('poison'); } catch (e) { } }
            else if (i === 3) { apply(def.fx.boots); try { p.removeEffect('slowness'); } catch (e) { } }
            break; // else-if：只处理第一个部件
          }
        } else {
          if (pieceList[0]) { p.addEffect('night_vision', 0, 800); p.addEffect('water_breathing', 0, 40); }
          if (pieceList[1]) apply(def.fx.chest);
          if (pieceList[2]) { try { p.removeEffect('nausea'); p.removeEffect('hunger'); p.removeEffect('poison'); } catch (e) { } }
          if (pieceList[3]) { apply(def.fx.boots); try { p.removeEffect('slowness'); } catch (e) { } }
        }
        // 全套
        if (['0', '1', '2', '3'].every((i) => has(+i) && has(+i).set === s)) {
          try { p.fire = 0; } catch (e) { }
          p.addEffect('absorption', def.full.absorption, 800);
          p.addEffect('saturation', def.full.saturation, 40);
          if (s === 'withirenium' || s === 'void' || s === 'adminium') {
            try { p.removeEffect('wither'); } catch (e) { }
            // 4 格内其他生物：着火 30 tick + 凋零
            if (p.game && p.game.entities) for (const e of p.game.entities) {
              if (!e || e === p || e.dead || !e.pos) continue;
              if (Math.hypot(e.pos[0] - p.pos[0], e.pos[2] - p.pos[2]) < 4 && Math.abs(e.pos[1] - p.pos[1]) < 4) {
                try { e.fire = Math.max(e.fire || 0, 30); if (e.addEffect && e !== p.game.player) e.addEffect('wither', 1, 500); } catch (err) { }
              }
            }
          }
        }
      }
    }
    // 护甲隐藏生命/伤害接管：替换 player.hurt
    function hookPlayer(g) {
      const p = g.player;
      if (!p || p._titanArmorHooked || typeof p.hurt !== 'function') return;
      p._titanArmorHooked = true;
      const orig = p.hurt.bind(p);
      p.hurt = function (amount, src) {
        try {
          const pieces = getArmorPieces(this);
          if (pieces.length) {
            if (!(amount > 0)) return false;
            const ok = applyTitanArmorDamage(this, pieces, amount);
            if (ok) return true;
            return orig(amount, src);
          }
        } catch (e) { }
        return orig(amount, src);
      };
    }
    // 护甲修复 + 生命上限/视觉效果（每 tick）
    function armorTick(g) {
      const p = g.player;
      if (!p || !p.inv) return;
      const pieces = getArmorPieces(p);
      // 生命上限：基础 20 + 泰坦护甲加成（原版属性修饰符）
      const want = playerBaseMaxHealth() + titanArmorBonusHealth(p);  // 只算非 normal 件（titanArmorBonusHealth 内过滤）
      if (p.maxHealth !== want) { try { p.maxHealth = want; if (p.health > want) p.health = want; } catch (e) { } }
      if (!pieces.length) return;
      // 盔甲自修复（demontium / harcadium）
      for (const pc of pieces) {
        if (pc.def.repair && pc.stack && pc.stack.dmg > 0) {
          const maxDur = ITEMS[pc.stack.id] && ITEMS[pc.stack.id].durability || 0;
          try { pc.stack.dmg = Math.max(0, pc.stack.dmg - Math.max(1, Math.floor(maxDur / 25000))); } catch (e) { }
        }
      }
      applyArmorEffects(p, pieces);
    }

    // ================= 伤害免疫（EntityTitan.attackEntityFrom） =================
    function attackerArmorPoints(a) {
      if (!a || !a.inv || !a.inv.slots) return 0;
      let n = 0;
      for (let i = 0; i < 4; i++) { const st = a.inv.slots[36 + i]; if (!st) continue; const it = ITEMS[st.id]; if (it && it.armor) n += it.armor.points || 0; }
      return n;
    }
    const IMMUNE_TYPES = ['magic', 'fire', 'explosion', 'inFire', 'onFire', 'lava', 'inWall', 'drown', 'starve', 'cactus', 'fall', 'generic', 'outOfWorld', 'wither', 'anvil', 'fallingBlock', 'indirectMagic', 'thorns', 'freeze', 'sonic_boom'];
    function titanImmune(boss, src, amount) {
      if (!(amount > 20)) return true;                       // 原版：≤20 的伤害无效
      const att = src && src.attacker;
      if (!att) return true;                                  // 原版：无来源实体（除 blindness/other）
      const st = (src.type || '');
      if (IMMUNE_TYPES.indexOf(st) >= 0) return true;         // 魔法/火/爆炸/摔落等无效
      if (att.h >= 6) return true;                            // 攻击者太高（泰坦/巨人等）
      if (att === boss.game.player) {
        const arm = attackerArmorPoints(att);
        let absorb = false;
        try { absorb = att.hasEffect && att.hasEffect('absorption'); } catch (e) { }
        if (arm > 24 && !absorb) return true;                 // 原版：护甲 >24 且没有吸收效果时打不动
        let str = 0; try { if (att.effects && att.effects.get) { const e = att.effects.get('strength'); if (e) str = e.amp || 0; } } catch (e) { }
        if (str > 255) return true;
      }
      return false;
    }

    // ================= Boss 类 =================
    class TitanBoss extends Mob {
      constructor(g, id, x, y, z) {
        const B = BOSSES[id];
        super(g, B.typ, x, y, z);
        this.bossId = id;
        this.persistent = true;
        this.phase = 6;
        this.atkCd = 0; this.skillCd = 0; this.voiceT = 0;
        this.invulT = B.invul || 0;
        this.affectT = 0;
        this.rewarded = false;
        this.maxHealth = B.hp; this.health = B.hp;
        this.chatT = 0;
        this.animT = 0; this.walkPhase = 0; this.walkSpeed = 0;
        this.waveT = 0; this.waveDur = 18;
        this.powered = id === 'creeper' && Math.random() < 0.01;
      }
      // 原版泰坦的无敌/伤害免疫
      hurt(a, src) {
        if (this.dead || this.deathTime > 0) return false;
        try {
          if (this.invulT > 0) return false;
          if (titanImmune(this, src, a)) return false;
        } catch (e) { }
        return super.hurt(a, src);
      }
      // 原版攻击：对玩家/小目标，目标高≥6 时伤害 ×20（原版泰坦对泰坦一击）
      hit(t, dmg, kb) {
        if (!t || t.dead || t.deathTime > 0) return;
        try {
          let d = dmg;
          if (t.h >= 6) d *= 20;
          t.hurt(d, { type: 'mob', attacker: this });
          if (kb && t.vel && t !== this.game.player) {
            const dx = t.pos[0] - this.pos[0], dz = t.pos[2] - this.pos[2], n = Math.hypot(dx, dz) || 1;
            t.vel[0] += dx / n * 0.4 * kb; t.vel[1] += 0.35 * kb; t.vel[2] += dz / n * 0.4 * kb;
          }
        } catch (e) { }
      }
      tick() {
        super.tick();
        // 基本动作：走路摆动、挥手计时
        try {
          const mdx = this.pos[0] - (this._px === undefined ? this.pos[0] : this._px);
          const mdz = this.pos[2] - (this._pz === undefined ? this.pos[2] : this._pz);
          const sp = Math.hypot(mdx, mdz);
          this.walkSpeed = (this.walkSpeed || 0) * 0.85 + sp * 0.15;
          this.walkPhase = (this.walkPhase || 0) + Math.min(1, sp * 8) * 0.45;
          this._px = this.pos[0]; this._pz = this.pos[2];
          this.animT = (this.animT || 0) + 1;
          if (this.waveT > 0) this.waveT--;
          // 蜘蛛网过一段时间自己消失
          if (this.webBlocks && this.webBlocks.length) {
            const keep = [];
            for (const w of this.webBlocks) {
              if (this.animT - w.t > 300) { try { if (api.world.getBlock(w.x, w.y, w.z) === 'cobweb') api.world.setBlock(w.x, w.y, w.z, 'air', 0); } catch (e) { } }
              else keep.push(w);
            }
            this.webBlocks = keep;
          }
        } catch (e) { }
        if (this.dead || this.deathTime > 0) return;
        const g = this.game, p = g && g.player;
        if (!p || p.deathTime > 0) return;
        const B = BOSSES[this.bossId];
        if (this.invulT > 0) {
          if (this.bossId === 'witherzilla') { try { this.health = Math.min(this.maxHealth, this.health + this.maxHealth / 800); } catch (e) { } }
          --this.invulT;
        }
        if (this.atkCd > 0) --this.atkCd;
        if (this.skillCd > 0) --this.skillCd;
        if (--this.voiceT <= 0) {
          this.voiceT = 120 + Math.random() * 160;
          try { if (typeof Sound !== 'undefined' && Sound.mob) Sound.mob(B.voice, 'idle', this.pos); } catch (e) { }
        }
        // 阶段（按血量比例；原版按血量阈值切换行为，这里驱动阶段提示与技能频率）
        const frac = this.maxHealth > 0 ? this.health / this.maxHealth : 0;
        const ph = Math.max(1, Math.ceil(frac * 6));
        if (ph !== this.phase) { this.phase = ph; try { api.message(B.cn + ' 进入第 ' + (7 - this.phase) + ' 阶段（血量 ' + fmt(this.health) + '）', '#FFAA00'); } catch (e) { } }
        // 随从（原版 EntityTitan.onMinionUpdate）
        this.minionTick(g, p, B);
        if (B.minion === 'zombie' || B.minion === 'creeper') { /* handled below */ }
        // 近战（原版每 30 tick 一次，除了明确禁用的）
        if (this.atkCd <= 0 && this.canMelee()) {
          const d = this.distTo(p);
          if (d < (this.meleeRange || 6)) { this.atkCd = 30; this.waveT = 12; this.waveDur = 12; this.melee(g, p, B); }
        }
        this.skills(g, p, B);
      }
      teleportNear(p) {
        try {
          const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 8;
          let x = p.pos[0] + Math.cos(a) * r, z = p.pos[2] + Math.sin(a) * r, y = p.pos[1] + 8;
          api.world.setBlock && null;
          this.pos[0] = x; this.pos[1] = y; this.pos[2] = z;
          if (this.savePrev) this.savePrev();
          try { api.world.lightning(x, y, z); } catch (e) { }
        } catch (e) { }
      }
      canMelee() { return true; }
      melee() { }
      skills() { }
      minionTick(g, p, B) {
        try {
          if (!B.minion) return;
          let cnt = 0;
          for (const e of g.entities) if (e && e.type === B.minion && !e.dead) cnt++;
          const cap = 32 * 2 * (B.capMul || 1);
          if (cnt >= cap) return;
          if (this.invulT > 1 || Math.random() < 1 / B.rate) {
            const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * (this.w + 3);
            const x = this.pos[0] + Math.cos(a) * r, z = this.pos[2] + Math.sin(a) * r;
            let y = this.pos[1];
            try { const sy = api.world.surfaceY(x, z); if (sy !== null && sy !== undefined) y = sy + 1; } catch (e) { }
            let mtype = B.minion;
            if (!MOB_TYPES[mtype]) mtype = (mtype === 'wither_skeleton') ? 'skeleton' : (mtype === 'iron_golem' ? 'iron_golem' : 'zombie');
            const e = new Mob(g, mtype, x, y, z);
            e.persistent = true;
            g.addEntity(e);
          }
        } catch (e) { }
      }
      // 原版 attackChoosenEntity：对玩家，清掉受击无敌时间
      strike(p, dmg) {
        try { const prev = p.invuln; p.invuln = 0; p.hurt(dmg, { type: 'mob', attacker: this }); p.invuln = prev; } catch (e) { }
      }
      die(src) {
        const g = this.game, id = this.bossId, B = BOSSES[id];
        this.clearWebs();
        super.die(src);
        if (this.rewarded) return;
        this.rewarded = true;
        try {
          for (const [k, a, b] of (BOSS_DROPS[id] || [])) {
            const n = rnd(a, b);
            dropAt(g, this.pos[0], this.pos[1] + 1, this.pos[2], k, n);
          }
          if (id === 'witherzilla') {
            dropAt(g, this.pos[0], this.pos[1] + 1, this.pos[2], 'titans_ultima_blade', 1);
            dropAt(g, this.pos[0], this.pos[1] + 1, this.pos[2], 'titans_optima_axe', 1);
            dropAt(g, this.pos[0], this.pos[1] + 1, this.pos[2], 'titans_adamantium_sword', 1);
            dropAt(g, this.pos[0], this.pos[1] + 1, this.pos[2], 'titans_sacred_sword', 1);
          }
          api.message(B.cn + ' 被击败了！', '#FFAA00');
        } catch (e) { }
      }
    }
    function fmt(n) {
      try { return Math.round(n).toLocaleString('en-US'); } catch (e) { return String(Math.round(n)); }
    }

    // ================= 基本动作与挥手 =================
    // 每个 Boss 模型里对应头/身体/左右手臂/左右腿的部件名（来自 Java ModelRenderer）
    const ANIM = {
      zombie: { head: 'Head', body: ['Torso', 'MiddleBody', 'TopBody'], armR: 'RightShoulder', armL: 'LeftShoulder', legR: 'RightThigh', legL: 'LeftThigh' },
      skeleton: { head: 'Head', body: 'Hips', armR: 'RightShoulder', armL: 'LeftShoulder', legR: 'RightThigh', legL: 'LeftThigh' },
      witherskeleton: { head: 'Head', body: 'Hips', armR: 'RightShoulder', armL: 'LeftShoulder', legR: 'RightThigh', legL: 'LeftThigh' },
      creeper: { head: 'Head', body: 'BottomTop', armR: 'Rightfrontupperleg', armL: 'Leftfrontupperleg', legR: 'Rightbackupperleg', legL: 'Leftbackupperleg' },
      spider: { head: 'Head', body: 'Thorax', armR: 'Frontrightupperarm', armL: 'Frontleftupperarm', legR: 'Frontrightupperleg', legL: 'Frontleftupperleg' },
      blaze: { head: 'blazeHead', armR: 'stick0', armL: 'stick1', legR: 'stick2', legL: 'stick3' },
      ghast: { head: 'body', body: 'body', armR: 'tentacle1', armL: 'tentacle5', legR: 'tentacle2', legL: 'tentacle6' },
      pigzombie: { head: 'Head', body: ['Torso', 'MiddleBody', 'TopBody'], armR: 'RightShoulder', armL: 'LeftShoulder', legR: 'RightThigh', legL: 'LeftThigh' },
      iron_golem: { head: 'Head', body: 'Torso', armR: 'RightArm1', armL: 'LeftArm1', legR: 'RightLeg1', legL: 'LeftLeg1' },
      witherzilla: { head: 'heads[0]', body: 'spine[0]', armR: 'spine[1]', armL: 'spine[2]' },
    };
    TitanBoss.prototype.cast = function (text) {
      this.waveT = 22; this.waveDur = 22;
      // 聊天提示最多每 2 秒一条，避免刷屏；挥手动作每次都做
      if (this.animT - (this._castAt || -999) < 40) return;
      this._castAt = this.animT;
      try { api.message(text, '#FFAA00'); } catch (e) { }
    };
    // 真正的投射物：火球用烈焰弹，弓用箭
    TitanBoss.prototype.shoot = function (kind, count) {
      const g = this.game, p = g && g.player; if (!p) return false;
      const C = kind === 'arrow' ? (typeof Arrow !== 'undefined' ? Arrow : null) : (typeof Fireball !== 'undefined' ? Fireball : null);
      if (!C) return false;
      const sx = this.pos[0], sy = this.pos[1] + this.h * 0.72, sz = this.pos[2];
      for (let i = 0; i < count; i++) {
        const tx = p.pos[0], ty = p.pos[1] + (p.h || 1.8) * 0.5, tz = p.pos[2];
        let dx = tx - sx, dy = ty - sy, dz = tz - sz;
        const l = Math.hypot(dx, dy, dz) || 1, sp = kind === 'arrow' ? 1.8 : 0.9;
        // 稍微散开一点
        const v = [dx / l * sp + (Math.random() - 0.5) * 0.1, dy / l * sp + (Math.random() - 0.5) * 0.1, dz / l * sp + (Math.random() - 0.5) * 0.1];
        try {
          if (kind === 'arrow') {
            const a = new C(g, sx, sy, sz, v, this);
            a.w = 0.8; a.h = 0.8; g.addEntity(a);
          } else {
            const f = new C(g, sx, sy, sz, v, this, true);
            f.w = 1.0; f.h = 1.0; g.addEntity(f);
          }
        } catch (e) { }
      }
      return true;
    };
    TitanBoss.prototype.clearWebs = function () {
      const list = this.webBlocks || []; this.webBlocks = [];
      for (const w of list) {
        try { if (api.world.getBlock(w.x, w.y, w.z) === 'cobweb') api.world.setBlock(w.x, w.y, w.z, 'air', 0); } catch (e) { }
      }
    };
    TitanBoss.prototype.placeWebs = function (p, n) {
      const g = this.game, oy = (g.world && g.world.minY) || 0;
      if (!this.webBlocks) this.webBlocks = [];
      for (let i = 0; i < n; i++) {
        const wx = Math.floor(p.pos[0]) + rnd(-1, 1), wy = Math.floor(p.pos[1]) + rnd(0, 1), wz = Math.floor(p.pos[2]) + rnd(-1, 1);
        try {
          if (api.world.getBlock(wx, wy + oy, wz) === 'air') {
            api.world.setBlock(wx, wy + oy, wz, 'cobweb', 0);
            this.webBlocks.push({ x: wx, y: wy + oy, z: wz, t: this.animT || 0 });
          }
        } catch (e) { }
      }
    };
    TitanBoss.prototype.pose = function (a) {
      const A = ANIM[this.bossId]; if (!A) return null;
      const t = this.animT || 0, walk = Math.min(1, (this.walkSpeed || 0) * 8), ph = this.walkPhase || 0;
      const sw = Math.sin(ph) * 0.55 * walk, idle = Math.sin(t * 0.06) * 0.05;
      const P = {};
      const add = (name, rx, ry, rz) => {
        if (!name) return;
        const q = P[name] || (P[name] = {});
        if (rx) q.rx = (q.rx || 0) + rx;
        if (ry) q.ry = (q.ry || 0) + ry;
        if (rz) q.rz = (q.rz || 0) + rz;
      };
      add(A.armR, sw * 0.8 + idle, 0, 0); add(A.armL, -sw * 0.8 - idle, 0, 0);
      add(A.legR, -sw, 0, 0); add(A.legL, sw, 0, 0);
      if (A.head) add(A.head, -idle * 0.5, Math.sin(t * 0.03) * 0.12, 0);
      if (A.body) for (const b of (Array.isArray(A.body) ? A.body : [A.body])) add(b, idle * 0.4, 0, 0);
      if (this.waveT > 0) {
        const dur = this.waveDur || 18, k = Math.max(0, Math.min(1, 1 - this.waveT / dur));
        const swing = Math.sin(k * Math.PI);
        // 像玩家攻击一样抬手挥一下
        add(A.armR, -1.7 * swing, Math.sin(k * Math.PI * 2) * 0.35, 0.15 * swing);
        add(A.armL, -0.35 * swing, 0, 0);
      }
      return P;
    };

    // ---- 每只 Boss 的技能 ----
    TitanBoss.prototype.melee = function (g, p, B) {
      const d = this.bossId;
      try {
        if (d === 'zombie') return; // 僵尸泰坦攻击方式为远程，禁用近战
        if (d === 'creeper') { this.hit(p, atk(B, 2), 4); return; }
        if (d === 'skeleton' || d === 'witherskeleton') {
          // 原版 anim 9/12：3 倍攻击 + 闪电 + 爆炸；近战通用值为 getAttackValue(10)
          const da = atk(B, 10);
          this.hit(p, da * 3, 6);
          try { api.world.lightning(p.pos[0], p.pos[1], p.pos[2]); } catch (e) { }
          try { if (p.motionY !== undefined) p.motionY += 2; } catch (e) { }
          if (d === 'witherskeleton') { try { if (p.addEffect) p.addEffect('wither', 1, 200); } catch (e) { } }
          return;
        }
        if (d === 'spider') { this.hit(p, atk(B, 2), 3); return; }
        if (d === 'blaze') { this.hit(p, atk(B, 4), 3); return; }
        if (d === 'ghast') { this.hit(p, atk(B, 3), 2); return; }
        if (d === 'pigzombie') { this.hit(p, atk(B, 2), 3); return; }
        if (d === 'iron_golem') {
          // 原版：4+rand(6) 次 getAttackValue(3)
          const n = 4 + rnd(0, 5), f = atk(B, 3);
          for (let i = 0; i < n; i++) this.hit(p, f, 4);
          return;
        }
        if (d === 'witherzilla') { return; } // 只对泰坦/高 6 格目标近战
      } catch (e) { }
    };

    TitanBoss.prototype.skills = function (g, p, B) {
      const d = this.bossId, dist = this.distTo(p);
      try {
        switch (d) {
          case 'zombie': {
            // attackEntityWithRangedAttack：每个目标发 1 发 + (4 + 2*难度) 发 ProtoBall；距离<20 每次直接 10 点伤害
            if (this.skillCd <= 0 && dist < 64) {
              this.skillCd = 40;
              const n = 1 + 4 + 2 * (g.difficulty || 2);
              this.cast(B.cn + ' 发动远程射击，连射 ' + n + ' 次！');
              for (let i = 0; i < n; i++) if (dist < 20) this.strike(p, 10);
              try { if (typeof Sound !== 'undefined' && Sound.mob) Sound.mob('zombie', 'attack', this.pos); } catch (e) { }
            }
            break;
          }
          case 'creeper': {
            // anim 6：2+rand(2) 颗（充能 5+rand(5)）火球/TNT 交替
            if (this.skillCd <= 0 && dist < 48) {
              this.skillCd = this.powered ? 30 : 70;
              const n = this.powered ? (5 + rnd(0, 4)) : (2 + rnd(0, 1));
              this.cast(B.cn + ' 投出 ' + n + ' 颗火球/TNT！');
              for (let i = 0; i < n; i++) {
                if (Math.random() < 0.5) { this.strike(p, atk(B, 4)); this.shoot('fireball', 1); try { p.fire = Math.max(p.fire || 0, 80); } catch (e) { } }
                else { this.strike(p, atk(B, 4)); try { api.world.explode(p.pos[0], p.pos[1], p.pos[2], 4); } catch (e) { } }
              }
            }
            // 对非泰坦目标：1/150 概率闪电（充能时 1/30）
            if (dist < 64 && ((!this.powered && Math.random() < 1 / 150) || (this.powered && Math.random() < 1 / 30))) {
              try { api.world.lightning(p.pos[0], p.pos[1], p.pos[2]); } catch (e) { }
            }
            // 跳扑：1/600 概率
            if (dist < 30 && dist > 4 && Math.random() < 1 / 600) {
              this.cast(B.cn + ' 跳扑过来！');
              try { p.vel[0] += (p.pos[0] - this.pos[0]) * 0.08; p.vel[2] += (p.pos[2] - this.pos[2]) * 0.08; p.vel[1] += 0.4; this.strike(p, atk(B, 2)); } catch (e) { }
            }
            break;
          }
          case 'skeleton':
          case 'witherskeleton': {
            // 原版远程：GiantArrow 8 连发（伤害 getAttackValue(4)）；近身有落石/砸地/火球
            if (this.skillCd <= 0 && dist < 48) {
              this.skillCd = 80;
              this.cast(B.cn + ' 连射 8 支巨箭！');
              this.shoot('arrow', 8);
              for (let i = 0; i < 8; i++) this.strike(p, atk(B, 4));
              if (d === 'witherskeleton' && p.addEffect) p.addEffect('wither', 1, 400);
              if (dist < 24) { for (let i = 0; i < 3; i++) this.strike(p, atk(B, 10)); try { if (p.addEffect) p.addEffect('slowness', 9, 400); } catch (e) { } }
            }
            break;
          }
          case 'spider': {
            // 网（原版 EntityWebShot）：减速；咬击 getAttackValue(5) + 爆炸 + 闪电 + 6 格范围
            if (this.skillCd <= 0 && dist < 40) {
              this.skillCd = 60;
              this.cast(B.cn + ' 喷出蛛网并发动撕咬！');
              this.placeWebs(p, 4);
              for (let i = 0; i < 4; i++) {
                try { p.addEffect('slowness', 2, 200); } catch (e) { }
                try { api.world.lightning(p.pos[0], p.pos[1], p.pos[2]); } catch (e) { }
              }
              this.strike(p, atk(B, 5));
              try { api.world.explode(p.pos[0], p.pos[1], p.pos[2], 2); } catch (e) { }
              for (const e of g.entities) {
                if (e && e !== p && e !== this && e.pos && Math.hypot(e.pos[0] - p.pos[0], e.pos[2] - p.pos[2]) < 6) this.hit(e, atk(B, 5), 3);
              }
            }
            break;
          }
          case 'blaze': {
            // AIFireballAttack：远距离 5 连发；近距离 30 tick 周期攻击 getAttackValue(4)；1/50 追加闪电 + 49 伤害
            if (this.skillCd <= 0 && dist > 6 && dist < 64) {
              this.skillCd = 40;
              this.cast(B.cn + ' 连发 5 颗火球！');
              this.shoot('fireball', 5);
              for (let i = 0; i < 5; i++) this.strike(p, atk(B, 4));
              if (Math.random() < 1 / 50) { try { api.world.lightning(p.pos[0], p.pos[1], p.pos[2]); } catch (e) { } this.strike(p, atk(B, 4)); }
              try { p.fire = Math.max(p.fire || 0, 100); } catch (e) { }
            }
            break;
          }
          case 'ghast': {
            // 敌对目标被点燃 50 tick；护甲/吸收条件下 12 点火焰伤害
            try { if (p.fire !== undefined) p.fire = Math.max(p.fire, 50); } catch (e) { }
            if (this.skillCd <= 0) {
              this.skillCd = (p.absorption > 0 ? 20 : 10);
              this.strike(p, 12);
              try { if (p.addEffect) { p.addEffect('slowness', 9, 400); if (p.health <= 5) p.addEffect('blindness', 1, 400); } } catch (e) { }
            }
            // 火球（原版 attackCounter 满 50）
            if (!this.fireCd || this.fireCd <= 0) {
              this.fireCd = 80;
              if (dist < 48) { this.cast(B.cn + ' 发射了一颗火球！'); this.shoot('fireball', 1); this.strike(p, atk(B, 3)); }
            } else this.fireCd--;
            // 血量 1% 时 1/200 概率直接烧死
            if (this.health <= this.maxHealth / 100 && Math.random() < 1 / 200) {
              try { p.health = 0; p.die({ type: 'fire', attacker: this }); } catch (e) { }
            }
            // 空中随机飞行（原版 waypoint，交给引擎 AI）
            break;
          }
          case 'pigzombie': {
            // 原版 anim 5 闪电三连击（每击 getAttackValue(5)）+ 范围 12 格
            if (this.skillCd <= 0 && dist < 48) {
              this.skillCd = 64;
              this.cast(B.cn + ' 发动闪电三连击！');
              try { api.world.lightning(p.pos[0], p.pos[1], p.pos[2]); } catch (e) { }
              this.strike(p, atk(B, 5)); this.strike(p, atk(B, 5)); this.strike(p, atk(B, 5));
              try { p.vel[1] += 1 + Math.random(); } catch (e) { }
              for (const e of g.entities) {
                if (e && e !== p && e !== this && e.pos && Math.hypot(e.pos[0] - p.pos[0], e.pos[2] - p.pos[2]) < 12) { this.hit(e, atk(B, 5), 3); try { api.world.lightning(e.pos[0], e.pos[1], e.pos[2]); } catch (x) { } }
              }
            }
            break;
          }
          case 'iron_golem': {
            // 远距火焰球（原版 anim 5 tick34）；近战 4+rand6 次
            if (this.skillCd <= 0 && dist < 48) {
              this.skillCd = 160;
              this.cast(B.cn + ' 发射了一颗火焰球！');
              this.shoot('fireball', 1);
              this.strike(p, atk(B, 5));
              try { p.fire = Math.max(p.fire || 0, 100); } catch (e) { }
            }
            break;
          }
          case 'witherzilla': {
            // 原版 onLivingUpdate：每 100 tick 对目标落雷；目标高度≥6 或被注视 600 tick 会被即死
            this.affectT++;
            if (this.skillCd <= 0 && dist < 128) {
              this.skillCd = 100;
              this.cast(B.cn + ' 降下雷击并施加凋零！');
              try { api.world.lightning(p.pos[0], p.pos[1], p.pos[2]); } catch (e) { }
              try { if (p.addEffect) p.addEffect('wither', 2, 300); } catch (e) { }
              if (this.affectT >= 600) { try { p.health = 0; p.die({ type: 'lightning', attacker: this }); } catch (e) { } }
              else this.strike(p, atk(B, 1));
            }
            // 玩家手中非创世之刃/完美之斧的物品会被毁掉并落雷
            if (!this.itemCd || this.itemCd <= 0) {
              this.itemCd = 40;
              try {
                const heldKey = p.inv && p.inv.held && ITEMS[p.inv.held.id] && ITEMS[p.inv.held.id].key;
                if (heldKey && heldKey !== 'titans_ultima_blade' && heldKey !== 'titans_optima_axe' && !/egg/.test(heldKey)) {
                  p.inv.held = null;
                  api.world.lightning(p.pos[0], p.pos[1], p.pos[2]);
                  api.message('凋灵斯拉摧毁了你手里的物品！', '#FF5555');
                }
              } catch (e) { }
            } else this.itemCd--;
            // 传送（原版每 400 tick 传送到玩家附近）
            if (!this.tpCd || this.tpCd <= 0) { this.tpCd = 400; if (dist > 20) { try { this.teleportNear(p); this.cast(B.cn + ' 传送到了你附近！'); } catch (e) { } } } else this.tpCd--;
            // 大量随机雷击（原版每个 tick 50% 概率 20 个位置）
            if (Math.random() < 0.5 && g.entities) { try { api.world.lightning(this.pos[0] + rnd(-32, 32), this.pos[1] + rnd(0, 16), this.pos[2] + rnd(-32, 32)); } catch (e) { } }
            break;
          }
        }
      } catch (e) { }
    };

    // ================= 刷怪蛋 / 指令 / HUD =================
    function spawnNearPlayer(id) {
      const g = api.raw.game, p = g && g.player; if (!p) return null;
      const yaw = p.yaw || 0;
      const x = p.pos[0] - Math.sin(yaw) * 12, z = p.pos[2] - Math.cos(yaw) * 12;
      let y = p.pos[1];
      try { const sy = api.world.surfaceY(x, z); if (sy !== null && sy !== undefined) y = sy + 1; } catch (e) { }
      const e = new TitanBoss(g, id, x + 0.5, y, z + 0.5);
      g.addEntity(e);
      try { api.message(BOSSES[id].cn + ' 出现了！（生成保护 ' + BOSSES[id].invul + ' tick）', '#FF5555'); } catch (er) { }
      return e;
    }
    for (const k in EGG_MAP) {
      api.onUseItem('titans_egg_' + k, function (ev) {
        try {
          const e = spawnNearPlayer(EGG_MAP[k]);
          if (e && api.player.mode !== 'creative') api.player.consumeHeld(1);
        } catch (e) { }
      });
    }
    api.command('titans', {
      usage: '/titans spawn <zombie|creeper|skeleton|spider|blaze|ghast|pigzombie|witherskeleton|iron_golem|witherzilla> | list | clear',
      description: '旧版泰坦：召唤/清除 Boss',
    }, function (args) {
      args = args || [];
      const sub = String(args[0] || 'list').toLowerCase();
      const g = api.raw.game;
      if (sub === 'spawn' || sub === 'summon') {
        const id = String(args[1] || '').toLowerCase();
        if (!BOSSES[id]) return '可用：' + Object.keys(BOSSES).join(' / ');
        return spawnNearPlayer(id) ? '已生成 ' + BOSSES[id].cn : '生成失败';
      }
      if (sub === 'clear' || sub === 'remove') {
        let n = 0;
        for (const e of g.entities) if (e.bossId && !e.dead) { e.health = 0; e.die({}); n++; }
        return '已清除 ' + n + ' 只泰坦';
      }
      const list = g.entities.filter((e) => e.bossId && !e.dead);
      if (!list.length) return '附近没有泰坦。';
      return list.map((e) => BOSSES[e.bossId].cn + ' ' + fmt(e.health) + ' / ' + fmt(e.maxHealth)).join('；');
    });
    api.on('hud', function (h) {
      const g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world) return;
      const p = g.player; if (!p) return;
      if (charge.active && charge.key) {
        const def = CHARGE_WEAPONS[charge.key];
        const max = def && def.type === 'titan' ? def.p.use : 60;
        const f = Math.max(0, Math.min(1, (globalTick - charge.start) / max));
        const bw = Math.min(180, h.width - 40), bx = (h.width - bw) / 2, by = h.height - 90;
        h.ctx.fillStyle = 'rgba(0,0,0,0.65)'; h.ctx.fillRect(bx, by, bw, 10);
        h.ctx.fillStyle = f >= 1 ? '#55FF55' : '#FFD700'; h.ctx.fillRect(bx + 1, by + 1, (bw - 2) * f, 8);
        h.text('蓄力 ' + Math.round(f * 100) + '%' + (f >= 1 ? '（已满）' : '') + ' — 松开释放', bx, by - 12, '#FFFFFF');
      }
      if (g.net) return;
      const list = [];
      for (const e of g.entities) {
        if (!e || !e.bossId || e.dead || e.deathTime > 0) continue;
        const d = Math.hypot(e.pos[0] - p.pos[0], e.pos[1] - p.pos[1], e.pos[2] - p.pos[2]);
        if (d < 80) list.push({ e, d });
      }
      list.sort((a, b) => a.d - b.d);
      const ctx = h.ctx, W = h.width;
      list.slice(0, 3).forEach((x, i) => {
        const e = x.e, B = BOSSES[e.bossId], bw = Math.min(200, W - 20), bx = (W - bw) / 2, by = 6 + i * 30;
        h.text(B.cn + (e.invulT > 0 ? ' [无敌 ' + e.invulT + ']' : ''), bx, by, '#FFAA00');
        ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx, by + 10, bw, 10);
        const f = Math.max(0, Math.min(1, e.health / e.maxHealth));
        ctx.fillStyle = '#FF3333'; ctx.fillRect(bx + 1, by + 11, (bw - 2) * f, 8);
        h.text(fmt(e.health) + ' / ' + fmt(e.maxHealth), bx, by + 21, '#FFFFFF');
      });
    });

    // ================= 护甲外观（原版 The Titans 护甲层贴图） =================
    // armor/<mat>.png（外层，头盔/胸甲/靴子）与 armor/<mat>_legs.png（内层，护腿）
    // js/game.js drawArmor 用 r.beTex('armor_' + mat)（+ '_legs'）取图：
    //   beTex 若发现 r.entityTex[k] 已存在就直接用 → 这里用 r.tex2D 预先注册到 entityTex
    const ARMOR_SETS = ['copper', 'tin', 'bronze', 'silver', 'lead', 'steel', 'platinum', 'titanium', 'pig_iron', 'ruby',
      'harcadium', 'withirenium', 'void', 'demontium', 'adminium'];
    const ARMOR_IMGS = {};
    let armorLayerFor = null;
    function makeArmorImgs() {
      if (Object.keys(ARMOR_IMGS).length) return ARMOR_IMGS;
      for (const m of ARMOR_SETS) {
        ARMOR_IMGS['armor_' + m] = { img: new Image(), ok: false };
        ARMOR_IMGS['armor_' + m + '_legs'] = { img: new Image(), ok: false };
      }
      for (const k in ARMOR_IMGS) {
        const o = ARMOR_IMGS[k];
        o.img.onload = function () { o.ok = true; };
        o.img.onerror = function () { o.ok = false; };
        o.img.src = api.assetUrl('armor/' + k + '.png');
      }
      return ARMOR_IMGS;
    }
    function ensureArmorLayers(r) {
      const g = api.raw.game;
      r = r || (g && g.renderer);
      if (!r || !r.entityTex || !r.tex2D) return;
      if (armorLayerFor !== r) { armorLayerFor = r; try { r.__titanArmorTex = {}; } catch (e) { } }
      const imgs = makeArmorImgs();
      if (!r.__titanArmorTex) r.__titanArmorTex = {};
      for (const k in imgs) {
        const o = imgs[k];
        if (!o.ok || r.__titanArmorTex[k]) continue;
        try { r.entityTex[k] = r.tex2D(o.img, false); r.__titanArmorTex[k] = 1; } catch (e) { }
      }
    }

    // ================= 每 tick：护甲/伤害接管 =================
    api.on('tick', function () {
      const g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net) return;
      try { hookPlayer(g); } catch (e) { }
      try { armorTick(g); } catch (e) { }
      try { ensureArmorLayers(g.renderer); } catch (e) { }
      // 让每个 Boss 的 tick 统计无敌时间、effect 等由类本身完成
    });

    // 攻击事件：银/猪铁/红宝石剑对亡灵额外伤害（原版 ItemNormalSword.hitEntity + ItemSilverSword）
    const UNDEAD = ['zombie', 'zombie_villager', 'husk', 'drowned', 'skeleton', 'stray', 'wither_skeleton', 'bogged', 'parched', 'wither', 'zombified_piglin', 'zoglin', 'phantom', 'skeleton_horse', 'zombie_horse'];
    const UNDEAD_BONUS = { 'titans_silver_sword': 12, 'titans_pig_iron_sword': 14, 'titans_ruby_sword': 16 };
    api.on('attack', function (ev) {
      try {
        const held = ev.held; if (!held) return;
        const bonus = UNDEAD_BONUS[held.item]; if (bonus === undefined) return;
        const e = ev.entity && ev.entity._e; if (!e) return;
        if (!e.type || UNDEAD.indexOf(e.type) < 0) return;
        // 原版额外一击 = 匕首基础伤害 × 2（银 6×2、猪铁 7×2、红宝石 8×2）
        const extra = { 'titans_silver_sword': 12, 'titans_pig_iron_sword': 14, 'titans_ruby_sword': 16 }[held.item];
        if (e.hurt) e.hurt(extra, { type: 'mob', attacker: api.raw.game.player });
      } catch (err) { }
    });

    // ================= 泰坦剑 / 精金剑 / 弓 / 创世之刃 / 完美之斧 =================
    // 泰坦剑参数（ItemTitanSword 及子类）：
    //   getDamage() = material.getDamageVsEntity()（不是 +4 的剑面板）；
    //   蓄力（右键按住，getUseTime tick）越高：对泰坦伤害 getDamage()×蓄力×0.1（仅 getDamage>500 时），并 0.5+0.5×蓄力 倍率；
    //   对普通目标 getDamage()；冲刺速度=getDashSpeed；范围=getRange；每把剑有最大使用次数 getMaxUses。
    const TITAN_SWORDS = {
      'titans_harcadium_sword': { dmg: 2499996, use: 20, range: 7, dash: 4.0, maxUses: 2, hurt: 20 },
      'titans_withirenium_sword': { dmg: 314999996, use: 20, range: 8, dash: 4.5, maxUses: 3, hurt: 15 },
      'titans_void_sword': { dmg: 44999999999999996, use: 10, range: 9, dash: 5.0, maxUses: 5, hurt: 10 },
      'titans_adminium_sword': { dmg: 799999999999999999999999999999999996, use: 5, range: 9, dash: 6.0, maxUses: 6, hurt: 5 },
    };
    const CHARGE_WEAPONS = Object.assign({ 'titans_adamantium_sword': { type: 'adamantium' } }, {});
    let charge = { active: false, start: 0, key: null, itemId: null };
    let globalTick = 0;
    for (const k in TITAN_SWORDS) CHARGE_WEAPONS[k] = { type: 'titan', p: TITAN_SWORDS[k] };

    function lookDir(p) {
      // 与引擎 camera.lookDir() 一致：yaw=0 朝 -Z，pitch>0 抬头
      const yaw = p.yaw || 0, pitch = p.pitch || 0;
      const cp = Math.cos(pitch);
      return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
    }
    function damageInFront(p, range, fn, vertical) {
      const dir = lookDir(p), v = vertical === undefined ? range * 0.5 : vertical;
      for (const e of p.game.entities) {
        if (!e || e === p || e.dead || e.deathTime > 0 || !e.pos || !e.hurt) continue;
        const dx = e.pos[0] - p.pos[0], dy = e.pos[1] - p.pos[1], dz = e.pos[2] - p.pos[2];
        const t = dx * dir[0] + dz * dir[2];
        if (t < 0.5 || t > range) continue;
        if (Math.abs(dy) > v + (e.h || 1)) continue;
        if (Math.abs(dx * dir[2] - dz * dir[0]) > range * 0.75) continue;
        fn(e);
      }
    }
    // 按住右键蓄力、松开释放（引擎会每 4 tick 再触发一次 useItem，这里忽略按住期间的重复触发）
    function chargeStart(key, label) {
      const g = api.raw.game, p = g && g.player; if (!p) return;
      const held = p.inv && p.inv.held;
      if (!held || held.id !== charge.itemId && charge.active) return;
      // 触屏按住右键会让引擎反复触发 useItem：同一把武器蓄力期间只续期，不重复开始也不刷提示
      if (charge.active && charge.key === key) {
        charge.idle = 0;
        if (p.usingItem !== held.id) { p.usingItem = held.id; p.useHand = 'main'; p.useT = 0; }
        return;
      }
      if (charge.active) return;
      if (charge.cool && globalTick - charge.cool < 4) return;
      charge.active = true; charge.key = key; charge.start = globalTick; charge.itemId = held.id; charge.idle = 0;
      // 借引擎的「正在使用」标记跟踪按住与松开
      p.usingItem = held.id; p.useHand = 'main'; p.useT = 0;
      try { api.message(label + '：按住右键蓄力，松开释放', '#55FFFF'); } catch (e) { }
    }
    function releaseCharge(p, key, held) {
      const def = CHARGE_WEAPONS[key]; if (!def) return;
      if (def.type === 'titan') {
        const S = def.p;
        const power = clamp(held / S.use, 0, 1);
        const dir = lookDir(p);
        p.vel[0] = dir[0] * S.dash; p.vel[1] = dir[1] * S.dash; p.vel[2] = dir[2] * S.dash;
        const titanDmg = S.dmg > 500 ? S.dmg * power * 0.1 : 0;
        damageInFront(p, S.range, (e) => {
          const isTitan = !!(e.bossId || e.h >= 6 || !e.onGround);
          let d = isTitan ? titanDmg * (0.5 + 0.5 * power) : S.dmg;
          try { e.hurt(d, { type: 'mob', attacker: p }); } catch (err) { }
        }, S.range * 0.5);
        try { api.message('泰坦剑冲刺！（蓄力 ' + Math.round(power * 100) + '%）', '#55FFFF'); } catch (e) { }
        return;
      }
      if (def.type === 'adamantium') {
        // 原版：蓄力满 60 tick，f=(t²+2t)/3
        let t0 = clamp(held / 60, 0, 1);
        const f = (t0 * t0 + t0 * 2) / 3;
        if (f < 0.1) { try { api.message('蓄力太短，没有释放。', '#FF5555'); } catch (e) { } return; }
        const dir = lookDir(p);
        const ox = p.pos[0] + dir[0] * 4, oy = p.pos[1] + (p.h || 1.8) * 0.5 + dir[1] * 4, oz = p.pos[2] + dir[2] * 4;
        const box = 4;
        for (const e of p.game.entities) {
          if (!e || e === p || e.dead || !e.pos || !e.hurt) continue;
          if (Math.abs(e.pos[0] - ox) <= box && Math.abs(e.pos[1] - oy) <= box + (e.h || 0) * 0.5 && Math.abs(e.pos[2] - oz) <= box) {
            try {
              e.hurt(1e10 * f, { type: 'mob', attacker: p });
              if (e.vel) e.vel[1] += 1;
              if (e.health > 0 && e.maxHealth) e.health = Math.max(1, e.health - 5000 * f);
            } catch (err) { }
          }
        }
        try { api.message('艾德曼合金剑：蓄力斩！', '#FFD700'); } catch (e) { }
        return;
      }
    }
    for (const k in CHARGE_WEAPONS) {
      api.onUseItem(k, function (ev) {
        try {
          const label = k === 'titans_adamantium_sword' ? '艾德曼合金剑' : '泰坦剑';
          chargeStart(k, label);
        } catch (e) { }
      });
    }
    // 创世之刃 / 完美之斧：同时持有另一把时右键引发大范围雷击（原版 onItemRightClick）
    function ultimateStorm(p) {
      try {
        for (const e of p.game.entities) {
          if (!e || e === p || e.dead || !e.hurt || !e.pos) continue;
          const d = Math.hypot(e.pos[0] - p.pos[0], e.pos[1] - p.pos[1], e.pos[2] - p.pos[2]);
          if (d > 200) continue;
          if (e.bossId) continue; // 原版：不攻击泰坦
          try {
            e.hurt(49, { type: 'lightning', attacker: p });
            if (e.height >= 6 || e.h >= 6) { try { e.health = 0; e.die({ type: 'lightning', attacker: p }); } catch (x) { } }
            if (e.vel) { e.vel[1] += 1; }
            api.world.lightning(e.pos[0], e.pos[1], e.pos[2]);
          } catch (err) { }
        }
      } catch (e) { }
    }
    api.onUseItem('titans_ultima_blade', function () {
      const g = api.raw.game, p = g && g.player; if (!p) return;
      try { if (api.player.count('titans_optima_axe') > 0) { ultimateStorm(p); api.message('创世之刃与完美之斧共鸣：审判雷击！', '#FFD700'); } } catch (e) { }
    });
    api.onUseItem('titans_optima_axe', function () {
      const g = api.raw.game, p = g && g.player; if (!p) return;
      try { if (api.player.count('titans_ultima_blade') > 0) { ultimateStorm(p); api.message('完美之斧与创世之刃共鸣：审判雷击！', '#FFD700'); } } catch (e) { }
    });
    // 弓：右键射箭（需对应箭矢）；实体箭伤害原版基础 50
    function shootBow(key, ammoKey, arrowDamage) {
      const g = api.raw.game, p = g && g.player; if (!p) return;
      if (api.player.mode !== 'creative') {
        if (api.player.count(ammoKey) <= 0) { api.message('没有箭了。', '#FF5555'); return; }
        api.player.take(ammoKey, 1);
      }
      const dir = lookDir(p);
      let best = null, bestT = 60;
      for (const e of g.entities) {
        if (!e || e === p || e.dead || !e.hurt || !e.pos) continue;
        const dx = e.pos[0] - p.pos[0], dy = e.pos[1] - p.pos[1], dz = e.pos[2] - p.pos[2];
        const t = dx * dir[0] + dy * dir[1] + dz * dir[2];
        if (t < 1 || t > 60) continue;
        const off = Math.hypot(dx - dir[0] * t, dy - dir[1] * t, dz - dir[2] * t);
        if (off < 2.5 && t < bestT) { best = e; bestT = t; }
      }
      try { if (best) best.hurt(arrowDamage, { type: 'arrow', attacker: p }); } catch (e) { }
      try { api.player.damageHeld(1); } catch (e) { }
    }
    api.onUseItem('titans_harcadium_bow', function () { try { shootBow('titans_harcadium_bow', 'titans_harcadium_arrow', 50); } catch (e) { } });
    api.onUseItem('titans_void_bow', function () { try { shootBow('titans_void_bow', 'titans_void_arrow', 50); } catch (e) { } });
    // 精金剑普通攻击：原版直接 setHealth(0) + 巨额伤害
    api.on('attack', function (ev) {
      try {
        if (!ev.held || ev.held.item !== 'titans_adamantium_sword') return;
        const e = ev.entity && ev.entity._e; if (!e) return;
        e.hurt(Number.MAX_VALUE, { type: 'mob', attacker: api.raw.game.player });
        if (e.health > 0) { e.health = 0; if (e.die) e.die({ type: 'mob', attacker: api.raw.game.player }); }
      } catch (err) { }
    });
    // 每 tick 计数；检测松手（引擎把 usingItem 清空）后释放蓄力
    api.on('tick', function () {
      globalTick++;
      if (!charge.active) return;
      const g = api.raw.game, p = g && g.player;
      if (!g || !p || p.deathTime > 0 || !p.inv) { charge.active = false; charge.key = null; charge.itemId = null; return; }
      const held = p.inv.held;
      const still = held && held.id === charge.itemId && p.usingItem === charge.itemId;
      if (still) { charge.idle = 0; return; }
      // 松手有宽限：触屏按住时引擎会在两次 useItem 脉冲之间清掉 usingItem，等连续 8 tick 没再按下才算真正松开
      charge.idle = (charge.idle || 0) + 1;
      if (charge.idle < 8) return;
      const heldTicks = Math.max(0, globalTick - charge.start - charge.idle), key = charge.key;
      charge.active = false; charge.key = null; charge.itemId = null; charge.cool = globalTick;
      if (heldTicks > 0) releaseCharge(p, key, heldTicks);
    });
  });
})();
