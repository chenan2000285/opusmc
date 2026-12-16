'use strict';
// From The Fog 1.11.4 — OpusMC 重写版
// 逐项对照原版 data/lunareclipse.watching/function：生成位置、目击消失、惊吓、方块事件等都按原版 mcfunction 的参数来。
// 做不到的（结构 NBT、原版模型/动画、箱子写入、隐形村民等）在代码里明确标了“简化”或“未实现”，没有编造数值或音效路径。
(function () {
  var S = self;
  if (!S.OpusMC || !S.OpusMC.code) return;
  S.OpusMC.code('fogman', function (api) {
    if (typeof Mob === 'undefined' || typeof MOB_TYPES === 'undefined' || typeof M4 === 'undefined') return;

    // ============================================================
    // 1. 生物类型（原版是 armor_stand + item_display，这里用 Mob 自己画）
    // ============================================================
    if (!MOB_TYPES.fogman) MOB_TYPES.fogman = {
      cn: '雾中人', hp: 200, w: 0.6, h: 1.95, speed: 0, model: 'steve', passive: true, drops: [], scale: 0.9375,
    };

    // ============================================================
    // 2. 皮肤（94 套名单来自 fog_assets_manifest.json）
    //    缺 PNG 的 13 个是原版的特殊实体模型（牛/青蛙/飞蛾人/模板），
    //    OpusMC 只有人形模型，这里回退 classic。
    // ============================================================
    var SKINS = [
      'alex', 'alex_classic', 'apparition', 'athlete_herobrine', 'birthday', 'black_eyed',
      'black_eyed_classic', 'boxer_herobrine', 'classic', 'classic_shaved', 'cold_cow',
      'cold_frog', 'cold_pig', 'comicalbonzo', 'crimson_infested', 'cursed_oak', 'cyclist_herobrine',
      'default', 'default_shaved', 'derpblock', 'developer_herobrine', 'distorted',
      'distorted_classic', 'entity_303', 'entity_303_classic', 'entity_63', 'faceless',
      'fallen_kingdom', 'farlander', 'freddy_fazbear', 'frozen_wanderer', 'ghost_costume', 'glitch',
      'grimreaper', 'hat_man', 'him', 'hoebrine', 'invisible_man', 'jack_black', 'lick', 'lick_classic',
      'lonely', 'lumbering_jack', 'lunar_eclipse', 'lunar_eclipse_version', 'mackheaththeknife',
      'millerbrine', 'millerbrine_classic', 'mothman_sitting', 'mothman_standing', 'mr_boots', 'notch',
      'notch_classic', 'notch_v2', 'notch_v2_classic', 'notvixios', 'nowhere', 'null', 'nullified',
      'pixelnaut', 'prisoner_herobrine', 'roseate', 'scarecrow', 'scottish_herobrine', 'sculk_infested',
      'shattered', 'slenderman', 'smile', 'sqannky_duck', 'swayle', 'temperate_cow', 'temperate_frog',
      'temperate_pig', 'template', 'template_frog', 'tennis_herobrine', 'the_headless', 'the_librarian',
      'the_man_from_the_fog', 'tokimi', 'trench_diver', 'tuxedo_herobrine', 'vivilly', 'warm_cow',
      'warm_frog', 'warm_pig', 'werewolf_brown', 'werewolf_brown_clothed', 'werewolf_gray',
      'werewolf_gray_clothed', 'white_eyes', 'white_eyes_classic', 'white_pumpkin', 'zombie',
    ];
    var SKIN_MISSING = {
      cold_cow: 1, cold_frog: 1, cold_pig: 1, mothman_sitting: 1, mothman_standing: 1,
      temperate_cow: 1, temperate_frog: 1, temperate_pig: 1, template: 1, template_frog: 1,
      warm_cow: 1, warm_frog: 1, warm_pig: 1,
      glitch: 1, hoebrine: 1, werewolf_brown_clothed: 1, werewolf_gray_clothed: 1,
    };

    var skinCache = {};
    function normSkin(name) {
      if (!name || SKIN_MISSING[name] || SKINS.indexOf(name) < 0) return 'classic';
      return name;
    }
    function loadSkin(name) {
      name = normSkin(name);
      if (skinCache[name]) return;
      var rec = skinCache[name] = { img: new Image(), key: 'fogman_' + name, ready: false };
      rec.img.onload = function () { rec.ready = true; };
      rec.img.onerror = function () { if (name !== 'classic') loadSkin('classic'); };
      rec.img.src = api.assetUrl('skins/' + name + '.png');
    }
    // 引擎的 drawModel 第二个参数是 entityTex 里的名字（不是 tex2D 返回的纹理对象）
    function skinKeyFor(r, name) {
      name = normSkin(name);
      var rec = skinCache[name];
      if (!rec) { loadSkin(name); return null; }
      if (!rec.ready) return null;
      if (!r.entityTex) return null;
      if (!r.entityTex[rec.key]) r.entityTex[rec.key] = r.tex2D(rec.img, false);
      return rec.key;
    }

    // ============================================================
    // 3. 配置（默认值全部来自 config/defaults.mcfunction）
    // ============================================================
    var CFG = {}, POS = null, ADV = {};

    function setDefault(k, v) { if (CFG[k] === undefined) CFG[k] = v; }

    function initConfig() {
      setDefault('creeping_vanishing_delay', 0.1);
      setDefault('dwelling_vanishing_delay', 0.5);
      setDefault('stalking_vanishing_delay', 0.5);
      setDefault('nightmare_vanishing_delay', 0.1);
      setDefault('lurking_vanishing_delay', 1.0);
      setDefault('ghost_miner_vanishing_delay', 0.5);

      setDefault('creeping_sighting', false);
      setDefault('dwelling_sighting', true);
      setDefault('stalking_sighting', true);
      setDefault('lurking_sighting', true);
      setDefault('nightmare_sighting', true);

      setDefault('sighting_frequency', 'default');
      setDefault('sighting_window', 'always');
      setDefault('activity_multiplier', 1);
      setDefault('herobrine_skin_list', ['default']);

      setDefault('burning_base', false);
      setDefault('burning_base_chance', 'default');
      setDefault('disappearing_torches', true);
      setDefault('disappearing_torches_chance', 'default');
      setDefault('ghost_doors', true);
      setDefault('ghost_doors_chance', 'default');
      setDefault('leafless_grove', true);
      setDefault('leafless_grove_chance', 'default');
      setDefault('chilled_candles', true);
      setDefault('chilled_candles_chance', 'default');
      setDefault('crimson_curse', true);
      setDefault('crimson_curse_chance', 'default');
      setDefault('soul_shift', false);
      setDefault('dreadful_donation', true);
      setDefault('dreadful_donation_chance', 'default');
      setDefault('haunted_heirlooms', false);
      setDefault('lurking_language', 'local');

      setDefault('sudden_scare', true);
      setDefault('malicious_malfunction', false);
      setDefault('rekindling_shrine', true);
      setDefault('shrine_strike', false);
      setDefault('shrine_surprise', false);
      setDefault('haunting_delay', 3);
      setDefault('emissive_layers', true);
      setDefault('suspenseful_sighting', 'off');
      setDefault('shrouded_specter', 'off');
      setDefault('nametag', 'off');
      setDefault('no_sleep', true);
      setDefault('mossy_pyramid', 'default');
      setDefault('sand_pyramid', 'default');
      setDefault('letter', 'off');
      setDefault('wooden_cross', 'off');
      setDefault('window_watcher', true);
      setDefault('dwelling_shadow', true);
      setDefault('sneaky_strike', true);
      setDefault('sneaky_strike_chance', 'default');
      setDefault('sinister_signs', true);
      setDefault('sinister_signs_chance', 'default');
      setDefault('biome_boards', true);
      setDefault('sighting_sense', true);
      setDefault('sighting_sense_chance', 'default');
      setDefault('ghost_miner', true);
      setDefault('ghost_miner_chance', 'default');
      setDefault('advancements', false);
      setDefault('eerie_entrance', false);
      setDefault('fearful_footsteps', true);
      setDefault('fearful_footsteps_chance', 'default');
      setDefault('haunted_herd', true);
      setDefault('haunted_herd_chance', 'default');
      setDefault('caution_caption', true);
      setDefault('give_him_control', false);
      setDefault('twisted_tapestries', false);
      setDefault('twisted_tapestries_chance', 'default');
      setDefault('vanilla_sightings', false);
      setDefault('flickering_flashlight', false);
      setDefault('hoebrine_returns', false);
      setDefault('from_the_pants', false);
      setDefault('sighting_noise', 'cave');

      var s = api.store;
      if (s.fogman_cfg) for (var k in s.fogman_cfg) if (s.fogman_cfg.hasOwnProperty(k)) CFG[k] = s.fogman_cfg[k];
      POS = s.fogman_pos || (s.fogman_pos = { torches: [], candles: [], doors: [], beds: [], lanterns: [], chests: [], forest: [] });
      ADV = s.fogman_adv || (s.fogman_adv = {});
    }
    function saveConfig() { api.store.fogman_cfg = CFG; }

    // ============================================================
    // 4. 概率（utils/determine_chance/*）
    // ============================================================
    var CHANCE_COMMON = { insane: 3, common: 6, default: 25, rare: 50, scarce: 125 };
    var CHANCE_DEFAULT = { insane: 5, common: 25, default: 100, rare: 200, scarce: 500 };

    function chanceWith(tbl, mech) {
      var tier = CFG[mech + '_chance'] || 'default';
      var max = Math.max(1, Math.floor((tbl[tier] || tbl.default) / (CFG.activity_multiplier || 1)));
      return Math.floor(Math.random() * max) + 1 === 1;
    }
    function chanceCommon(m) { return chanceWith(CHANCE_COMMON, m); }
    function chanceDefault(m) { return chanceWith(CHANCE_DEFAULT, m); }

    function boostActivity(value, delaySec) {
      CFG.activity_multiplier = value;
      try { saveConfig(); } catch (e) { }
      setTimeout(function () { CFG.activity_multiplier = 1; try { saveConfig(); } catch (e) { } }, delaySec * 1000);
    }

    // ============================================================
    // 5. 目击预设（sightings/presets/*.mcfunction）
    // ============================================================
    var PRESETS = {
      creeping: { type: 'creeping', position: 'creeping', max_distance: 16, spot_fov: 85, jumpscare: true, light_reactant: false, despawn_timer: 30, sneaky_strike: true, custom: false },
      dwelling: { type: 'dwelling', position: 'dwelling', max_distance: 64, spot_fov: 75, jumpscare: true, light_reactant: false, despawn_timer: 30, sneaky_strike: true, custom: false },
      stalking: { type: 'stalking', position: 'stalking', max_distance: 50, spot_fov: 77, jumpscare: true, light_reactant: false, despawn_timer: 30, sneaky_strike: false, custom: false },
      lurking: { type: 'lurking', position: 'lurking', max_distance: 128, spot_fov: 66, jumpscare: true, light_reactant: false, despawn_timer: 30, sneaky_strike: false, custom: false },
      nightmare: { type: 'nightmare', position: 'nightmare', max_distance: 16, spot_fov: 60, jumpscare: false, light_reactant: false, despawn_timer: 60, sneaky_strike: false, custom: false },
      ghost_miner: { type: 'ghost_miner', position: 'still', max_distance: 16, spot_fov: 60, jumpscare: false, light_reactant: false, despawn_timer: 60, sneaky_strike: false, custom: false },
      haunted_herd: { type: 'haunted_herd', position: 'stalking', max_distance: 50, spot_fov: 77, jumpscare: false, light_reactant: false, despawn_timer: 30, sneaky_strike: false, custom: false },
      shrine_surprise: { type: 'shrine_surprise', position: 'still', max_distance: 16, spot_fov: 0, jumpscare: false, light_reactant: false, despawn_timer: 2, sneaky_strike: false, custom: false },
    };

    // ============================================================
    // 6. 世界坐标工具（raw = 引擎内部坐标；真实 y = 内部 y + minY）
    // ============================================================
    var oy = function (w) { return (w && w.minY) || 0; };
    function rawSolid(w, x, y, z) { var id = w.getBlock(x, y, z); return !!(id && BLOCKS[id] && BLOCKS[id].solid); }
    function rawKey(w, x, y, z) { var id = w.getBlock(x, y, z); var b = id && BLOCKS[id]; return b ? (b.key || 'unknown') : 'air'; }
    function rawLiquid(w, x, y, z) { var k = rawKey(w, x, y, z); return k === 'water' || k === 'lava' || k === 'flowing_water' || k === 'flowing_lava'; }
    function rawLeaves(w, x, y, z) { return /leaves/.test(rawKey(w, x, y, z)); }

    // 从 fromY 向下找第一个“脚下实、脚和头空”的站立点（原版 ground_correction）
    function groundBelow(w, x, z, fromY, toY) {
      for (var y = fromY; y >= toY; y--) {
        if (rawLiquid(w, x, y, z)) return null;
        if (!rawSolid(w, x, y, z) && !rawSolid(w, x, y + 1, z) && rawSolid(w, x, y - 1, z)) return y;
      }
      return null;
    }

    function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

    // 原版 spread_position/random_spread 的参数（distance 前后、spacing 左右）
    var SPREAD = {
      creeping: { dmin: 3, dmax: 5, smin: 2, smax: 3, front: 0, mode: 'ground7' },
      stalking: { dmin: 25, dmax: 46, smin: 0, smax: 35, front: 1, mode: 'surface' },
      lurking: { dmin: 50, dmax: 100, smin: 0, smax: 50, front: 1, mode: 'surface' },
      dwelling: { dmin: 6, dmax: 12, smin: 0, smax: 18, front: 1, mode: 'ground7' },
    };

    function spreadPosition(g, preset, ctx) {
      var p = g.player, w = g.world;
      if (!p || p.deathTime > 0) return null;
      var yaw = p.yaw;
      var fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      var sx = fz, sz = -fx;

      if (preset.position === 'nightmare') {
        if (!ctx || !ctx.bed) return null;
        var bed = ctx.bed, rot = ctx.bedRot | 0, dx = 0, dz = 0;
        if (rot === 0) dz = -2; else if (rot === 1) dx = 2; else if (rot === 2) dz = 2; else dx = -2;
        return { x: bed[0] + dx, y: bed[1], z: bed[2] + dz };
      }
      if (preset.position === 'still') {
        if (ctx && ctx.exact) return { x: ctx.exact.x, y: ctx.exact.y, z: ctx.exact.z };
        return { x: p.pos[0], y: p.pos[1], z: p.pos[2] };
      }
      var cfg = SPREAD[preset.position];
      if (!cfg) return null;
      for (var tries = 0; tries < 40; tries++) {
        var dist = (cfg.front ? (Math.random() < 0.5 ? -1 : 1) : -1) * randInt(cfg.dmin, cfg.dmax);
        var sp = randInt(cfg.smin, cfg.smax) * (Math.random() < 0.5 ? -1 : 1);
        var x = Math.floor(p.pos[0] + fx * dist + sx * sp);
        var z = Math.floor(p.pos[2] + fz * dist + sz * sp);
        if (!w.isLoaded(x, z)) continue;
        var fy;
        if (cfg.mode === 'surface') {
          var sy = w.surfaceY(x, z);
          if (sy === undefined || sy === null) continue;
          fy = sy + 1;
        } else {
          fy = groundBelow(w, x, z, Math.floor(p.pos[1]) + 7, Math.floor(p.pos[1]) - 60);
          if (fy === null) continue;
        }
        if (rawLiquid(w, x, fy, z) || rawLiquid(w, x, fy + 1, z)) continue;
        if (rawSolid(w, x, fy, z) || rawSolid(w, x, fy + 1, z)) continue;
        if (rawLeaves(w, x, fy + 1, z)) continue;
        var dxp = x + 0.5 - p.pos[0], dyp = fy - p.pos[1], dzp = z + 0.5 - p.pos[2];
        if (Math.sqrt(dxp * dxp + dyp * dyp + dzp * dzp) > preset.max_distance) continue;
        return { x: x + 0.5, y: fy, z: z + 0.5 };
      }
      return null;
    }

    // 原版 checks/is_underground：y -64..55 且看不到天空
    function isUnderground(g) {
      var p = g.player, w = g.world;
      var realY = p.pos[1] + oy(w);
      if (realY < -64 || realY > 55) return false;
      for (var y = Math.floor(p.pos[1]) + 2; y < Math.floor(p.pos[1]) + 160; y++) {
        if (rawSolid(w, Math.floor(p.pos[0]), y, Math.floor(p.pos[2]))) return true;
      }
      return false;
    }
    function isNight(g) { return (((g.worldTime || 0) % 24000) + 24000) % 24000 >= 13000; }

    // ============================================================
    // 7. 受伤/发现/视线
    // ============================================================
    function playerSees(g, e, fov) {
      var p = g.player, w = g.world;
      var ex = p.pos[0], ey = p.pos[1] + 1.62, ez = p.pos[2];
      var tx = e.pos[0], ty = e.pos[1] + 1.4, tz = e.pos[2];
      var dx = tx - ex, dy = ty - ey, dz = tz - ez;
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > 80 || dist < 0.01) return false;
      // 原版 spot_fov 是 100 单位的“视线偏差”：两点距离 = 2*sin(半角) <= spot_fov/100
      var ld;
      if (typeof g.lookDir === 'function') ld = g.lookDir();
      else {
        var cp = Math.cos(p.pitch || 0);
        ld = [-Math.sin(p.yaw) * cp, Math.sin(p.pitch || 0), -Math.cos(p.yaw) * cp];
      }
      var dot = (ld[0] * dx + ld[1] * dy + ld[2] * dz) / dist;
      var limit = fov / 100;
      if (dot < 1 - (limit * limit) / 2) return false;
      // 视线（原版逐 0.5 格射线，到目标 2.2 格内为止）
      var ux = dx / dist, uy = dy / dist, uz = dz / dist;
      var stop = Math.max(0, dist - 2.2);
      for (var s = 0.5; s < stop; s += 0.5) {
        if (rawSolid(w, Math.floor(ex + ux * s), Math.floor(ey + uy * s), Math.floor(ez + uz * s))) return false;
      }
      return true;
    }

    function lookAtPlayer(p, tx, ty, tz) {
      var dx = tx - p.pos[0], dy = ty - (p.pos[1] + 1.62), dz = tz - p.pos[2];
      p.yaw = Math.atan2(-dx, -dz);
      var hd = Math.sqrt(dx * dx + dz * dz);
      p.pitch = Math.atan2(dy, Math.max(0.001, hd));
    }

    // ============================================================
    // 8. 进度（原版 advancements 用 toast 近似）
    // ============================================================
    function advance(id) {
      if (!CFG.advancements || ADV[id]) return;
      ADV[id] = 1;
      api.toast('进度达成', 'from_the_fog: ' + id, null);
    }

    // ============================================================
    // 9. 雾中人实体
    // ============================================================
    var active = null;
    var queuedType = null;
    var spawnTimer = null;
    var started = false;
    var tickCount = 0;
    var fiveMin = 300;
    var wasSleeping = false;
    var doorGhostUntil = 0;

    class Herobrine extends Mob {
      constructor(gg, x, y, z, st) {
        super(gg, 'fogman', x, y, z);
        this.type = 'fogman';
        this.persistent = true;
        this.state = st;
        this.prevBodyYaw = this.bodyYaw;
        this.prevYaw = this.yaw;
        this.gone = false;
        this.ticksAlive = 0;
        this.punchAnim = 0;
        this.drawSelf = drawHerobrine;
      }
      hurt() { return false; } // 原版 interaction/armor_stand 打不到，箭除外（未实现）

      tick() {
        this.savePrev();
        this.age++;
        this.ticksAlive++;
        if (this.punchAnim > 0) this.punchAnim--;
        var gg = this.game, p = gg.player, st = this.state;
        if (!p || p.deathTime > 0) { this.remove(false); return; }
        var dx = p.pos[0] - this.pos[0], dy = p.pos[1] - this.pos[1], dz = p.pos[2] - this.pos[2];
        var d3 = Math.sqrt(dx * dx + dy * dy + dz * dz);

        // 惊吓后镜头锁 10 tick（原版 tp @s ... facing entity）
        if (st.lockUntil && tickCount < st.lockUntil) {
          lookAtPlayer(p, this.pos[0], this.pos[1] + 1.4, this.pos[2]);
        }

        // 距离移除（sightings/distance_check）
        if (d3 > st.max_distance) { this.remove(false); return; }
        // 定时消失（sightings/models/despawn）
        if (this.ticksAlive >= st.despawn_timer * 20) { this.remove(true); return; }

        // 面向玩家（main/entity_ticks/herobrine: rotate @s facing entity @p）
        if (st.face_player !== false) {
          var want = Math.atan2(-dx, -dz);
          var diff = want - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * 0.25;
          this.bodyYaw = this.yaw;
        }

        // 玩家看见他（sightings/player_spotted/init）
        if (!st.spotted && st.spot_fov > 0 && playerSees(gg, this, st.spot_fov)) {
          this.onSpotted(gg, p);
        }

        // 撞到玩家 → sudden_scare（只有没被看见时才触发）
        if (st.jumpscare && !st.spotted && !st.scared && d3 <= 2.0) {
          st.scared = true;
          this.jumpscare(gg, p);
        }

        // 背对偷袭（sightings/sneaky_strike，despawn_timer-3 秒时）
        if (st.sneaky_strike && CFG.sneaky_strike && !st.struck && !st.spotted) {
          if (this.ticksAlive >= (st.despawn_timer - 3) * 20) {
            st.struck = true;
            if (chanceDefault('sneaky_strike') && d3 <= 6) this.punch(gg, p);
          }
        }

        // slip_behind：侧向移动 14 tick（0.1 格/刻）
        if (st.slipDir) {
          this.pos[0] += -Math.cos(this.yaw) * 0.1 * st.slipDir;
          this.pos[2] += Math.sin(this.yaw) * 0.1 * st.slipDir;
        }

        // dwelling shadow 光敏：太亮就失去光敏；光敏且玩家 3 格内 → 消失（原版是近似）
        if (st.light_reactant && d3 <= 3) { this.remove(false); return; }

        // nightmare：玩家不在床上就消失（sightings/end_nightmare）
        if (st.type === 'nightmare' && !gg.sleeping) { this.remove(false); return; }

        // 看了一会儿后消失
        if (st.removeAt !== undefined && this.ticksAlive >= st.removeAt) { this.remove(false); return; }
      }

      onSpotted(gg, p) {
        var st = this.state;
        st.spotted = true;
        advance('first_encounter');
        // 声音：sighting_noise + 50% 概率（sightings/player_spotted/spotted/vanish.mcfunction + sounds/disappear.mcfunction）
        if (CFG.sighting_noise !== 'off' && Math.random() < 0.5) {
          if (CFG.sighting_noise === 'ghast') api.world.sound('entity.ghast.hurt', this.pos[0], this.pos[1], this.pos[2], 0.7, 1);
          else api.world.sound('ambient.cave', this.pos[0], this.pos[1] - 0.1, this.pos[2], 0.7, 0.1);
        }
        // slip_behind 检查（原版看左右有没有空间）
        var side = this.slipSide(gg);
        if (side) {
          st.face_player = false;
          st.slipDir = side;
          st.removeAt = this.ticksAlive + 14;
          return;
        }
        var d = CFG[st.type + '_vanishing_delay'];
        if (d === undefined) d = 0.5;
        st.removeAt = this.ticksAlive + Math.max(1, Math.round(d * 20));
        st.face_player = false;
      }

      slipSide(gg) {
        var w = gg.world;
        var cx = -Math.cos(this.yaw), cz = Math.sin(this.yaw);
        var y = Math.floor(this.pos[1]);
        var bx = Math.floor(this.pos[0] + cx), bz = Math.floor(this.pos[2] + cz);
        if (w.isLoaded(bx, bz) && !rawSolid(w, bx, y, bz) && !rawSolid(w, bx, y + 1, bz)) return 1;
        bx = Math.floor(this.pos[0] - cx); bz = Math.floor(this.pos[2] - cz);
        if (w.isLoaded(bx, bz) && !rawSolid(w, bx, y, bz) && !rawSolid(w, bx, y + 1, bz)) return -1;
        return 0;
      }

      jumpscare(gg, p) {
        var st = this.state;
        lookAtPlayer(p, this.pos[0], this.pos[1] + 1.4, this.pos[2]);
        st.lockUntil = tickCount + 10;
        st.face_player = false;
        advance('get_jumpscared');
        if (CFG.malicious_malfunction) api.playSound('sounds/events/sudden_scare/crash.ogg', 1);
        if (CFG.sudden_scare) {
          api.playSound('sounds/events/sudden_scare/jumpscare' + randInt(1, 5) + '.ogg', 1);
          if (CFG.give_him_control) { var self = this; setTimeout(function () { if (!self.gone) self.punch(gg, p); }, 100); }
          st.removeAt = this.ticksAlive + 10;
          boostActivity(2, 360);
        } else {
          this.remove(false);
        }
      }

      punch(gg, p) {
        this.punchAnim = 8;
        try { p.hurt(1, { type: 'player_attack', attacker: this }); } catch (e) { }
      }

      remove(byTimer) {
        if (this.gone) return;
        this.gone = true;
        this.dead = true;
        if (byTimer) advance('missed_herobrine');
        // 烟雾：原版 shrouded_specter 默认 off，所以默认不冒烟
        if (CFG.shrouded_specter && CFG.shrouded_specter !== 'off' && this.game && this.game.particles) {
          for (var i = 0; i < 15; i++) {
            this.game.particles.spawn('smoke',
              this.pos[0] + (Math.random() - 0.5) * 0.6, this.pos[1] + Math.random() * 1.8, this.pos[2] + (Math.random() - 0.5) * 0.6,
              (Math.random() - 0.5) * 0.1, 0.03 + Math.random() * 0.05, (Math.random() - 0.5) * 0.1);
          }
        }
        if (active === this) { active = null; spawnTimer = null; queuedType = null; }
      }
    }

    // 画人形（原版有多套骨骼动画，这里只保留呼吸、挖矿、挥手几种）
    function drawHerobrine(g, ip, a, env, l) {
      var r = g.renderer;
      if (!r) return;
      var st = this.state || {};
      var skinName = st.skin || (CFG.herobrine_skin_list && CFG.herobrine_skin_list[0]) || 'default';
      var key = skinKeyFor(r, skinName);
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
      var sc = 0.9375;
      M4.scale(m, sc, sc, sc);
      var t = this.age * 0.05;
      var poses = {
        head: { rx: (st.type === 'nightmare' ? 0.26 : 0.08), ry: 0 }, body: {},
        rarm: { rx: 0.02 + Math.sin(t) * 0.02 }, larm: { rx: 0.02 - Math.sin(t) * 0.02 }, rleg: {}, lleg: {},
      };
      if (st.slipDir) {
        var sw = Math.sin(this.ticksAlive * 0.7) * 0.9;
        poses.rleg.rx = sw; poses.lleg.rx = -sw;
        poses.rarm.rx = -sw * 0.6; poses.larm.rx = sw * 0.6;
      }
      if (st.type === 'ghost_miner') {
        poses.rarm.rx = Math.sin(this.ticksAlive * 0.4) * 1.3 - 0.6;
      }
      if (this.punchAnim > 0) {
        poses.rarm.rx = -1.6 + (8 - this.punchAnim) * 0.15;
      }
      r.drawModel('steve', key, m, poses, l, env, {});
    }

    // ============================================================
    // 10. 生成
    // ============================================================
    function spawnSighting(preset, ctx) {
      var g = api.raw.game;
      if (!g || !g.player) return false;
      // 原版先移除已有 Herobrine（models/remove）
      if (active && !active.dead) { active.gone = true; active.dead = true; active = null; }

      var pos = null;
      for (var i = 0; i < 5 && !pos; i++) pos = spreadPosition(g, preset, ctx);
      if (!pos) return false;

      var st = {};
      for (var k in preset) if (preset.hasOwnProperty(k)) st[k] = preset[k];
      st.face_player = true;
      st.spotted = false;
      st.scared = false;
      st.struck = false;
      st.slipDir = 0;
      st.removeAt = undefined;

      var list = (CFG.herobrine_skin_list && CFG.herobrine_skin_list.length) ? CFG.herobrine_skin_list : ['default'];
      st.skin = list[Math.floor(Math.random() * list.length)];
      if (CFG.hoebrine_returns) st.skin = 'hoebrine';

      // sighting_sense 概率（sightings/sighting.mcfunction）
      st.dogSense = CFG.sighting_sense ? chanceCommon('sighting_sense') : false;

      // dwelling shadow：不在下界、亮度<8 → 光敏（predicate checks/is_too_bright light>=8）
      if (st.type === 'dwelling' && CFG.dwelling_shadow && String(g.dim || '').indexOf('nether') < 0) {
        var w = g.world;
        var lv = 0;
        try { lv = w.blockLightAt ? w.blockLightAt(Math.floor(pos.x), Math.floor(pos.y + oy(w)), Math.floor(pos.z)) : 0; } catch (e) { }
        if (lv < 8) st.light_reactant = true;
      }

      var ent = new Herobrine(g, pos.x, pos.y, pos.z, st);
      g.addEntity(ent);
      active = ent;
      loadSkin(st.skin);
      return true;
    }

    function resolveType(g, type) {
      var dim = String(g.dim || '');
      var end = dim.indexOf('end') >= 0, nether = dim.indexOf('nether') >= 0;
      var under = isUnderground(g);
      if (type === 'dwelling') { if (end) return 'stalking'; if (nether) return 'dwelling'; return under ? 'dwelling' : 'stalking'; }
      if (type === 'stalking') { if (end) return 'stalking'; if (nether) return 'dwelling'; return under ? 'dwelling' : 'stalking'; }
      if (type === 'lurking') { if (end) return 'lurking'; if (nether) return 'dwelling'; return under ? 'dwelling' : 'lurking'; }
      if (type === 'haunted_herd') { if (end) return 'stalking'; if (nether) return 'dwelling'; return under ? 'dwelling' : 'haunted_herd'; }
      return type;
    }

    function rollSighting(g) {
      var opts = [];
      if (CFG.creeping_sighting) opts.push('creeping');
      if (CFG.stalking_sighting) { opts.push('stalking'); opts.push('stalking'); }
      if (CFG.lurking_sighting) { opts.push('lurking'); opts.push('lurking'); }
      if (CFG.dwelling_sighting) { opts.push('dwelling'); opts.push('dwelling'); }
      if (!opts.length) { spawnTimer = null; return; }
      queuedType = opts[Math.floor(Math.random() * opts.length)];
      var ranges = {
        insane: { day: [15, 30], night: [8, 15] },
        common: { day: [30, 60], night: [15, 30] },
        default: { day: [60, 120], night: [30, 60] },
        rare: { day: [120, 240], night: [60, 120] },
        scarce: { day: [240, 360], night: [120, 180] },
      };
      var r = ranges[CFG.sighting_frequency] || ranges.default;
      var rr = isNight(g) ? r.night : r.day;
      var base = randInt(rr[0], rr[1]);
      spawnTimer = Math.max(1, Math.floor(base / (CFG.activity_multiplier || 1)));
    }

    function summonQueued(g) {
      if (CFG.sighting_window === 'day' && isNight(g)) { spawnTimer = null; return; }
      if (CFG.sighting_window === 'night' && !isNight(g)) { spawnTimer = null; return; }
      // 原版还有 rain 窗口；OpusMC 拿不到天气，按 always 处理
      if (!started) { spawnTimer = null; return; }
      // 原版：有 door ghost 时不生成
      if (tickCount < doorGhostUntil) { spawnTimer = null; return; }
      var type = queuedType || 'stalking';
      type = resolveType(g, type);
      var preset = PRESETS[type];
      if (!preset) { spawnTimer = null; return; }
      spawnSighting(preset, null);
      spawnTimer = null;
    }

    // ============================================================
    // 11. 方块事件（原版是放置方块时记录位置 → 5 分钟后随机抽一个位置触发）
    // ============================================================
    function tagOfBlock(key) {
      if (!key) return null;
      if (key.indexOf('torch') >= 0 || key === 'redstone_torch') return 'torches';
      if (key.indexOf('candle') >= 0) return 'candles';
      if (/_door$/.test(key) || /trapdoor$/.test(key)) return 'doors';
      if (/_bed$/.test(key)) return 'beds';
      if (key === 'lantern' || key === 'soul_lantern') return 'lanterns';
      if (key === 'chest' || key === 'trapped_chest' || key === 'ender_chest') return 'chests';
      if (/_leaves$/.test(key) || /_sapling$/.test(key) || /_log$/.test(key) || /_wood$/.test(key)) return 'forest';
      return null;
    }

    api.on('blockPlace', function (ev) {
      if (!POS || !ev) return;
      var tag = tagOfBlock(ev.block);
      if (!tag) return;
      var arr = POS[tag] || (POS[tag] = []);
      arr.push({ x: ev.x, y: ev.y, z: ev.z });
      while (arr.length > 80) arr.shift();
    });

    function anyPlayerWithin(g, x, y, z, r) {
      var p = g.player, w = g.world;
      var py = p.pos[1] + oy(w);
      var dx = p.pos[0] - x, dy = py - y, dz = p.pos[2] - z;
      return dx * dx + dy * dy + dz * dz <= r * r;
    }

    function pickPos(tag, valid) {
      if (!POS) return null;
      var arr = POS[tag] || [];
      // 先清掉已经不在的位置（原版 detection/remove/start）
      var keep = [];
      for (var i = 0; i < arr.length; i++) { if (valid(arr[i])) keep.push(arr[i]); }
      POS[tag] = keep;
      if (!keep.length) return null;
      return keep[Math.floor(Math.random() * keep.length)];
    }

    function setBlockReal(g, x, y, z, key, meta) {
      var w = g.world;
      try {
        var id = (key === 'air') ? 0 : (api.raw.BID && api.raw.BID[key]);
        if (id === undefined) id = 0;
        w.setBlock(Math.floor(x), Math.floor(y) - oy(w), Math.floor(z), id, meta | 0);
      } catch (e) { }
    }
    function keyReal(g, x, y, z) {
      var w = g.world, id = w.getBlock(Math.floor(x), Math.floor(y) - oy(w), Math.floor(z));
      return id && BLOCKS[id] ? (BLOCKS[id].key || 'unknown') : 'air';
    }
    function metaReal(g, x, y, z) {
      var w = g.world;
      return w.getMeta ? (w.getMeta(Math.floor(x), Math.floor(y) - oy(w), Math.floor(z)) || 0) : 0;
    }
    function flush(g) { try { if (g.flushMesh) g.flushMesh(); } catch (e) { } }

    // 以某点为中心、半径 r 的立方体里把满足 match 的方块收集起来（用边界实时变化）
    function fillBox(g, cx, cy, cz, rx, ry, rz, match, action) {
      var w = g.world, o = oy(w);
      var x0 = Math.floor(cx) - rx, x1 = Math.floor(cx) + rx;
      var z0 = Math.floor(cz) - rz, z1 = Math.floor(cz) + rz;
      var y0 = Math.floor(cy - o) - ry + o, y1 = Math.floor(cy - o) + ry + o;
      var changes = 0;
      for (var x = x0; x <= x1; x++) {
        for (var z = z0; z <= z1; z++) {
          if (!w.isLoaded(x, z)) continue;
          for (var y = y0; y <= y1; y++) {
            var id = w.getBlock(x, y - o, z);
            if (!id) continue;
            var b = BLOCKS[id];
            if (!b) continue;
            var nk = action(b.key || 'unknown', id, w.getMeta ? (w.getMeta(x, y - o, z) || 0) : 0);
            if (nk !== undefined) {
              if (nk === null) { w.setBlock(x, y - o, z, 0, 0); changes++; }
              else { w.setBlock(x, y - o, z, api.raw.BID[nk.key], nk.meta | 0); changes++; }
            }
          }
        }
      }
      if (changes) flush(g);
      return changes;
    }

    function isMineable(k) {
      if (!k) return false;
      return /stone|deepslate|dirt|gravel|tuff|andesite|diorite|granite|ore|copper|clay|netherrack/.test(k);
    }

    function blockEvents(g) {
      var p = g.player, w = g.world;
      if (!p) return;

      // ---- 5_minutes.mcfunction 前半段：不受 started_events 限制 ----
      // dreadful_donation：原版是往记录的箱子里塞战利品；OpusMC 没有箱子物品 API，
      // 这里改为在箱子旁掉落近似战利品（红石火把 / 唱片 11 / 随机物），并明确标注为近似。
      if (CFG.dreadful_donation) {
        var cp = pickPos('chests', function (o) { return /chest/.test(keyReal(g, o.x, o.y, o.z)); });
        if (cp && !anyPlayerWithin(g, cp.x, cp.y, cp.z, 25) && chanceDefault('dreadful_donation')) {
          var roll = Math.random();
          var itemKey = roll < 0.35 ? 'redstone_torch' : (roll < 0.55 ? 'music_disc_11' : 'mossy_cobblestone');
          try {
            var bID = api.raw.BID[itemKey] !== undefined;
            if (bID && api.world.dropItem) api.world.dropItem(cp.x + 0.5, cp.y + 0.5, cp.z + 0.5, itemKey, 1);
            else api.world.dropItem(cp.x + 0.5, cp.y + 0.5, cp.z + 0.5, 'mossy_cobblestone', 1);
          } catch (e) { }
          if (CFG.advancements) advance('get_donation');
        }
      }

      // fearful_footsteps
      if (CFG.fearful_footsteps && chanceCommon('fearful_footsteps')) {
        var foot = randInt(1, 5);
        var yaw = p.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), sx = fz, sz = -fx;
        var ox = 0, oz = 0;
        if (foot === 1) { ox = sx * 4; oz = sz * 4; }
        else if (foot === 2) { ox = -sx * 4; oz = -sz * 4; }
        else if (foot === 3) { ox = sx * 6; oz = sz * 6; }
        else if (foot === 4) { ox = -sx * 6; oz = -sz * 6; }
        else { ox = -fx * 4; oz = -fz * 4; }
        var fxw = p.pos[0] + ox, fzw = p.pos[2] + oz;
        var groundId = w.getBlock(Math.floor(fxw), Math.floor(p.pos[1]) - 1, Math.floor(fzw));
        var groundKey = groundId && BLOCKS[groundId] ? (BLOCKS[groundId].key || 'stone') : 'stone';
        var mat = (BLOCKS[groundId] && BLOCKS[groundId].sound) || 'stone';
        for (var i = 0; i < 4; i++) {
          (function (idx) {
            setTimeout(function () {
              api.world.sound('block.' + mat + '.step', fxw, p.pos[1] + oy(w), fzw, 0.2, 0.9 + Math.random() * 0.2);
            }, idx * 300);
          })(i);
        }
      }

      // ghost_doors
      if (CFG.ghost_doors) {
        var dp = pickPos('doors', function (o) { return /_door$/.test(keyReal(g, o.x, o.y, o.z)); });
        if (dp && chanceDefault('ghost_doors')) {
          if (active && !active.dead) active.remove(false);
          doorGhostUntil = tickCount + 600; // 30s 内不生成新目击（原版 door_ghost 存在时）
          // 原版是召唤一个隐形村民走过去开门；这里用开门声近似
          api.world.sound('block.wooden_door.open', dp.x + 0.5, dp.y + 0.5, dp.z + 0.5, 1, 1);
          (function (x, y, z) {
            setTimeout(function () {
              api.world.sound('block.wooden_door.close', x + 0.5, y + 0.5, z + 0.5, 1, 1);
            }, 30000);
          })(dp.x, dp.y, dp.z);
        }
      }

      // ---- 以下都在 started_events=1 之后才执行 ----
      if (!started) return;

      // ghost_miner
      if (CFG.ghost_miner && isUnderground(g)) {
        ghostMiner(g);
      }

      // haunted_herd
      if (CFG.haunted_herd && chanceDefault('haunted_herd')) {
        var herdType = resolveType(g, 'haunted_herd');
        spawnSighting(PRESETS[herdType] || PRESETS.haunted_herd, null);
      }

      // burning_base
      if (CFG.burning_base) {
        var bp = pickPos('beds', function (o) { return /_bed$/.test(keyReal(g, o.x, o.y, o.z)); });
        if (bp && !anyPlayerWithin(g, bp.x, bp.y, bp.z, 50)) {
          var below = keyReal(g, bp.x, bp.y - 1, bp.z);
          if (/planks|log|wood|leaves|wool|carpet|hay|book|bamboo/.test(below) && chanceDefault('burning_base')) {
            for (var bx = bp.x - 1; bx <= bp.x + 1; bx++) {
              for (var bz = bp.z - 1; bz <= bp.z + 1; bz++) {
                for (var by = bp.y; by <= bp.y + 1; by++) {
                  if (keyReal(g, bx, by, bz) === 'air') setBlockReal(g, bx, by, bz, 'fire', 0);
                }
              }
            }
            flush(g);
          }
        }
      }

      // disappearing_torches
      if (CFG.disappearing_torches) {
        var tp = pickPos('torches', function (o) { return /torch/.test(keyReal(g, o.x, o.y, o.z)); });
        if (tp && !anyPlayerWithin(g, tp.x, tp.y, tp.z, 50) && chanceDefault('disappearing_torches')) {
          fillBox(g, tp.x, tp.y, tp.z, 25, 25, 25, function (k) { return /torch/.test(k); }, function (k) { return /torch/.test(k) ? null : undefined; });
        }
      }

      // leafless_grove
      if (CFG.leafless_grove) {
        var fp = pickPos('forest', function (o) {
          var k = keyReal(g, o.x, o.y, o.z);
          return /_leaves$|_log$|_wood$|_sapling$/.test(k);
        });
        if (fp && !anyPlayerWithin(g, fp.x, fp.y, fp.z, 78) && chanceDefault('leafless_grove')) {
          fillBox(g, fp.x, fp.y, fp.z, 25, 50, 25, function (k) { return /leaves/.test(k); }, function (k, id, meta) {
            if (!/leaves/.test(k)) return undefined;
            return /persistent/.test(k) ? undefined : null;
          });
        }
      }

      // chilled_candles
      if (CFG.chilled_candles) {
        var cp2 = pickPos('candles', function (o) { return /candle/.test(keyReal(g, o.x, o.y, o.z)); });
        if (cp2 && !anyPlayerWithin(g, cp2.x, cp2.y, cp2.z, 50) && chanceDefault('chilled_candles')) {
          fillBox(g, cp2.x, cp2.y, cp2.z, 25, 25, 25, function (k) { return /candle/.test(k); }, function (k, id, meta) {
            if (!/candle/.test(k)) return undefined;
            if (k.indexOf('candle_cake') >= 0) return undefined; // 蛋糕蜡烛状态不同，跳过
            // 状态顺序 candles(4) * lit(2) * waterlogged(2)：lit 是 4 这一位
            if (meta & 4) return { key: k.replace(/^minecraft:/, ''), meta: meta & ~4 };
            return undefined;
          });
        }
      }

      // crimson_curse
      if (CFG.crimson_curse) {
        var useLantern = Math.random() < 0.5;
        if (useLantern) {
          var lp = pickPos('lanterns', function (o) { return keyReal(g, o.x, o.y, o.z) === 'lantern' || keyReal(g, o.x, o.y, o.z) === 'soul_lantern'; });
          if (lp && !anyPlayerWithin(g, lp.x, lp.y, lp.z, 50) && chanceDefault('crimson_curse')) {
            if (CFG.soul_shift) fillBox(g, lp.x, lp.y, lp.z, 25, 25, 25, function (k) { return k === 'lantern'; }, function (k, id, meta) { return k === 'lantern' ? { key: 'soul_lantern', meta: meta } : undefined; });
          }
        } else {
          var ctp = pickPos('torches', function (o) { return /torch/.test(keyReal(g, o.x, o.y, o.z)); });
          if (ctp && !anyPlayerWithin(g, ctp.x, ctp.y, ctp.z, 50) && chanceDefault('crimson_curse')) {
            fillBox(g, ctp.x, ctp.y, ctp.z, 25, 25, 25, function (k) { return /torch/.test(k); }, function (k, id, meta) {
              if (k === 'torch') return { key: 'redstone_torch', meta: 0 };
              if (k === 'wall_torch') return { key: 'redstone_wall_torch', meta: meta };
              return undefined;
            });
          }
        }
      }

      // twisted_tapestries（画实体变体没有 API）→ 未实现
      // rekindling_shrine（需要结构标记）→ 未实现
    }

    // 幽灵矿工（ghost_miner/start + dig_tunnel/*）
    function ghostMiner(g) {
      var p = g.player, w = g.world;
      var yaw = p.yaw;
      var fx = -Math.sin(yaw), fz = -Math.cos(yaw), sx = fz, sz = -fx;
      var side = Math.random() < 0.5 ? -1 : 1;
      var wx = p.pos[0] + sx * 5 * side, wz = p.pos[2] + sz * 5 * side;
      var wy = Math.floor(p.pos[1]);
      // check_strip_mine：玩家眼睛高度左右各一格都是实心
      var eyeY = Math.floor(p.pos[1] + 1.62);
      if (!rawSolid(w, Math.floor(p.pos[0] + sx), eyeY, Math.floor(p.pos[2] + sz)) ||
        !rawSolid(w, Math.floor(p.pos[0] - sx), eyeY, Math.floor(p.pos[2] - sz)) ||
        !rawSolid(w, Math.floor(p.pos[0] + sx), eyeY - 1, Math.floor(p.pos[2] + sz)) ||
        !rawSolid(w, Math.floor(p.pos[0] - sx), eyeY - 1, Math.floor(p.pos[2] - sz))) return;
      if (!chanceDefault('ghost_miner')) return;

      // 隧道起点 = 玩家左右 5 格；方向 = 背离玩家
      var dirx = sx * side, dirz = sz * side;
      var startX = Math.floor(wx), startZ = Math.floor(wz), startY = wy;
      // 挖 20 段 × 5 格，2 格高，只挖可挖方块
      for (var inc = 0; inc < 20; inc++) {
        for (var d = 0; d < 5; d++) {
          var bx = Math.floor(wx + dirx * (inc * 5 + d));
          var bz = Math.floor(wz + dirz * (inc * 5 + d));
          for (var h = 0; h <= 1; h++) {
            if (!w.isLoaded(bx, bz)) continue;
            var by = startY + h;
            var id = w.getBlock(bx, by, bz);
            if (id && BLOCKS[id] && isMineable(BLOCKS[id].key)) w.setBlock(bx, by, bz, 0, 0);
            else if (id && BLOCKS[id] && (BLOCKS[id].key === 'water' || BLOCKS[id].key === 'lava')) {
              // 原版遇到水会用圆石封住
              w.setBlock(bx, by, bz, api.raw.BID['cobblestone'], 0);
            }
          }
        }
      }
      flush(g);

      // 矿工本体：站在隧道起点后 1 格、面朝隧道方向
      var hbX = wx - dirx, hbZ = wz - dirz, hbY = startY;
      if (!rawSolid(w, Math.floor(hbX), hbY - 1, Math.floor(hbZ))) return;
      var st = {};
      for (var k in PRESETS.ghost_miner) if (PRESETS.ghost_miner.hasOwnProperty(k)) st[k] = PRESETS.ghost_miner[k];
      st.face_player = true; st.spotted = false; st.scared = false; st.struck = false; st.slipDir = 0;
      var list = (CFG.herobrine_skin_list && CFG.herobrine_skin_list.length) ? CFG.herobrine_skin_list : ['default'];
      st.skin = list[Math.floor(Math.random() * list.length)];
      st.dogSense = false;
      if (active && !active.dead) { active.gone = true; active.dead = true; active = null; }
      var ent = new Herobrine(g, hbX, hbY, hbZ, st);
      g.addEntity(ent);
      active = ent;
      loadSkin(st.skin);
      advance('encounter_ghost_miner');

      // 原版矿工音效排程（tick）
      var ticks = [12, 16, 20, 24, 34, 38, 42, 46];
      var breaks = [28, 50];
      var self = ent;
      ticks.forEach(function (t) {
        setTimeout(function () { if (!self.gone) api.world.sound('block.stone.hit', self.pos[0], self.pos[1], self.pos[2], 0.1, 0.5); }, t * 50);
      });
      breaks.forEach(function (t) {
        setTimeout(function () { if (!self.gone) api.world.sound('block.stone.break', self.pos[0], self.pos[1], self.pos[2], 0.1, 1); }, t * 50);
      });
    }

    // ============================================================
    // 12. 狗叫 / 夜晚梦
    // ============================================================
    function checkDogs(g) {
      if (!CFG.sighting_sense || !active || active.dead || !active.state.dogSense) return;
      var e = active;
      var list = api.world.entities(e.pos[0], e.pos[1] + oy(g.world), e.pos[2], 80);
      if (!list) return;
      for (var i = 0; i < list.length; i++) {
        if (list[i].type === 'wolf') {
          api.world.sound('entity.wolf.growl', list[i].x, list[i].y, list[i].z, 0.5, 1);
          advance('encounter_dog_sense');
          active.state.dogSense = false;
          break;
        }
      }
    }

    function checkSleep(g) {
      var sleeping = !!g.sleeping;
      if (sleeping && !wasSleeping) {
        wasSleeping = true;
        if (!started) return;
        var maxRoll = { common: 25, default: 100, rare: 200, scarce: 500 }[CFG.sighting_frequency];
        if (!maxRoll) return; // insane 没有 nightmare 掷骰（原版 player_sleep.mcfunction）
        if (Math.floor(Math.random() * maxRoll) + 1 !== 1) return;
        var bed = g.sleeping.bed, rot = g.sleeping.rot;
        if (!bed) return;
        if (spawnSighting(PRESETS.nightmare, { bed: bed, bedRot: rot })) advance('experience_nightmare');
      } else if (!sleeping && wasSleeping) {
        wasSleeping = false;
      }
    }

    // ============================================================
    // 13. 主循环
    // ============================================================
    function startEvents(g) {
      started = true;
      if (CFG.eerie_entrance) api.message('Herobrine is watching.', '#FFFF55');
    }

    api.on('tick', function () {
      var g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net) return;
      if (!POS) return;
      tickCount++;

      // 噩梦/起床
      checkSleep(g);

      // 每秒
      if (tickCount % 20 === 0) {
        // haunting_delay（shrine/haunting_delay/check_day）
        if (!started) {
          var day = Math.floor((g.worldTime || 0) / 24000);
          if (day >= CFG.haunting_delay) startEvents(g);
        }
        // 每分钟给 root 进度
        if (CFG.advancements) advance('root');

        if (started) {
          if (!active) {
            if (spawnTimer === null) rollSighting(g);
            if (spawnTimer !== null) {
              spawnTimer--;
              if (spawnTimer <= 0) summonQueued(g);
            }
          }
        }

        // 5 分钟周期
        fiveMin--;
        if (fiveMin <= 0) {
          fiveMin = 300;
          try { if (started || true) blockEvents(g); } catch (e) { }
        }
      }

      // 每 tick 狗
      checkDogs(g);
    });

    // ============================================================
    // 14. 启动
    // ============================================================
    api.on('worldLoad', function () {
      initConfig();
      started = false; wasSleeping = false; active = null; queuedType = null; spawnTimer = null;
      tickCount = 0; fiveMin = 300; doorGhostUntil = 0;
      loadSkin('classic');
      if (CFG.herobrine_skin_list && CFG.herobrine_skin_list.length) loadSkin(CFG.herobrine_skin_list[0]);
      var g = api.raw.game;
      if (g && CFG.eerie_entrance) api.message('Herobrine is watching.', '#FFFF55');
    });

    // ============================================================
    // 15. 命令（原版是聊天里的点击菜单，这里是等价适配）
    // ============================================================
    api.command('fogman', {
      usage: '/fogman [status|config|freq|skin|toggle|force|reset|nightmare]',
      description: 'From The Fog 配置（原版点击菜单的适配版）',
    }, function (args) {
      args = args || [];
      var sub = String(args[0] || 'status').toLowerCase();
      if (sub === 'status') {
        return 'From The Fog 1.11.4 | 事件' + (started ? '已开始' : '未开始') +
          ' | 频率 ' + CFG.sighting_frequency + ' | 窗口 ' + CFG.sighting_window +
          ' | 倍率 ' + CFG.activity_multiplier + ' | 皮肤 ' + (CFG.herobrine_skin_list || []).join(',') +
          ' | 当前 ' + (active ? active.state.type : '无') + ' | 倒计时 ' + (spawnTimer === null ? '未掷' : spawnTimer + 's');
      }
      if (sub === 'freq') {
        var v = String(args[1] || '').toLowerCase();
        if (['insane', 'common', 'default', 'rare', 'scarce'].indexOf(v) >= 0) { CFG.sighting_frequency = v; saveConfig(); return '频率：' + v; }
        return '用法：/fogman freq <insane|common|default|rare|scarce>';
      }
      if (sub === 'toggle') {
        var opt = args[1];
        if (opt && CFG.hasOwnProperty(opt)) { CFG[opt] = !CFG[opt]; saveConfig(); return opt + ' = ' + CFG[opt]; }
        return '用法：/fogman toggle <选项>';
      }
      if (sub === 'skin') {
        var n = args[1];
        if (n === 'list') return '皮肤：' + (CFG.herobrine_skin_list || []).join(', ');
        if (n === 'add' && args[2]) {
          if (SKINS.indexOf(args[2]) < 0) return '没有这套皮肤：' + args[2];
          if ((CFG.herobrine_skin_list || []).indexOf(args[2]) < 0) { CFG.herobrine_skin_list.push(args[2]); loadSkin(args[2]); saveConfig(); }
          return '已加入皮肤：' + args[2];
        }
        if (n === 'remove' && args[2]) {
          var i = (CFG.herobrine_skin_list || []).indexOf(args[2]);
          if (i >= 0) { CFG.herobrine_skin_list.splice(i, 1); saveConfig(); }
          return '已移除皮肤：' + args[2];
        }
        if (n && SKINS.indexOf(n) >= 0) { CFG.herobrine_skin_list = [n]; loadSkin(n); saveConfig(); return '主皮肤：' + n; }
        return '用法：/fogman skin <名字|list|add <名字>|remove <名字>>';
      }
      if (sub === 'force') {
        var t = String(args[1] || 'creeping').toLowerCase();
        if (!PRESETS[t]) return '可选：' + Object.keys(PRESETS).join(', ');
        started = true;
        spawnSighting(PRESETS[t], null);
        return '强制生成：' + t;
      }
      if (sub === 'nightmare') {
        var g = api.raw.game;
        if (!g || !g.sleeping || !g.sleeping.bed) return '需要先躺在床上';
        spawnSighting(PRESETS.nightmare, { bed: g.sleeping.bed, bedRot: g.sleeping.rot });
        return '噩梦：已尝试';
      }
      if (sub === 'reset') {
        var keep = CFG.herobrine_skin_list;
        CFG = {}; initConfig(); saveConfig();
        return '配置已恢复默认';
      }
      if (sub === 'config' || sub === 'menu') {
        var keys = ['disappearing_torches', 'ghost_doors', 'leafless_grove', 'chilled_candles', 'burning_base', 'crimson_curse',
          'dreadful_donation', 'fearful_footsteps', 'haunted_herd', 'ghost_miner', 'sudden_scare', 'sneaky_strike',
          'sighting_sense', 'give_him_control', 'twisted_tapestries', 'advancements', 'no_sleep', 'dwelling_shadow', 'window_watcher'];
        var btns = keys.map(function (k) {
          return { label: k + ': ' + (CFG[k] ? 'ON' : 'OFF'), onClick: function () { CFG[k] = !CFG[k]; saveConfig(); api.closeMenu(); } };
        });
        btns.push({ label: '频率: ' + CFG.sighting_frequency, onClick: function () {
          var tiers = ['insane', 'common', 'default', 'rare', 'scarce'];
          CFG.sighting_frequency = tiers[(tiers.indexOf(CFG.sighting_frequency) + 1) % tiers.length]; saveConfig(); api.closeMenu();
        } });
        api.menu({ title: 'From The Fog 配置', lines: ['点选项切换'], buttons: btns });
        return null;
      }
      return '用法：/fogman [status|config|freq|skin|toggle|force|reset|nightmare]';
    });
  });
})();
