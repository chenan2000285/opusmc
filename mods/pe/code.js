'use strict';
// 等价交换 ProjectE（精简移植）：转化桌 + EMC 商店 + 暗/红物质工具防具 + 能量收集器/凝聚器。
// 贴图、转化桌界面、petransmute 音效来自 ProjectE 1.12.2 PE1.4.1；EMC 基础价来自 ProjectE，其余按配方自动折算。
// 精简：无饰品、无宝石套装（配方要饰品）、无内部物品；方块只留转化桌、收集器 MK1-3、凝聚器、暗/红物质方块、三种燃料块。
(function () {
  const S = self;
  if (!S.OpusMC || !S.OpusMC.code) return;
  S.OpusMC.code('pe', function (api) {
    const EMC = {"cobblestone": 1, "stone": 1, "dirt": 1, "sand": 1, "red_sand": 1, "snow": 1, "ice": 1, "end_stone": 1, "netherrack": 1, "dead_bush": 1, "seagrass": 1, "kelp": 1, "fern": 1, "oak_leaves": 1, "gravel": 4, "stick": 4, "flint": 4, "oak_planks": 8, "cactus": 8, "vine": 8, "string": 12, "granite": 16, "diorite": 16, "andesite": 16, "clay_ball": 16, "ink_sac": 16, "wheat_seeds": 16, "beetroot_seeds": 16, "wheat": 24, "nether_wart": 24, "red_mushroom": 32, "brown_mushroom": 32, "sugar_cane": 32, "bamboo": 32, "rotten_flesh": 32, "slime_ball": 32, "egg": 32, "oak_log": 32, "spruce_log": 32, "birch_log": 32, "jungle_log": 32, "acacia_log": 32, "dark_oak_log": 32, "oak_sapling": 32, "feather": 48, "white_wool": 48, "obsidian": 64, "porkchop": 64, "raw_porkchop": 64, "beef": 64, "raw_beef": 64, "chicken": 64, "raw_chicken": 64, "mutton": 64, "raw_mutton": 64, "rabbit": 64, "raw_rabbit": 64, "cod": 64, "salmon": 64, "tropical_fish": 64, "pufferfish": 64, "poisonous_potato": 64, "cocoa_beans": 64, "carrot": 64, "beetroot": 64, "potato": 64, "redstone": 64, "leather": 64, "apple": 128, "sponge": 128, "magma_block": 128, "rabbit_foot": 128, "spider_eye": 128, "coal": 128, "bone": 144, "pumpkin": 144, "chorus_fruit": 192, "gunpowder": 192, "saddle": 192, "name_tag": 192, "quartz": 256, "iron_ingot": 256, "glowstone_dust": 384, "prismarine_shard": 512, "prismarine_crystals": 512, "lapis_lazuli": 864, "ender_pearl": 1024, "blaze_rod": 1536, "gold_ingot": 2048, "ghast_tear": 4096, "diamond": 8192, "emerald": 16384, "nether_star": 139264, "dragon_egg": 262144, "glowstone": 1536, "redstone_block": 576, "coal_block": 1152, "iron_block": 2304, "gold_block": 18432, "diamond_block": 73728, "emerald_block": 147456, "lapis_block": 7776, "furnace": 8, "chest": 64, "glass": 1, "pe_philosophers_stone": 9984, "pe_dark_matter": 139264, "pe_red_matter": 466944, "pe_fuel_coal": 512, "pe_fuel_mobius": 2048, "pe_fuel_aeternalis": 8192, "pe_klein_ein": 24576, "pe_klein_zwei": 98304, "pe_klein_drei": 393216, "pe_klein_vier": 1572864, "pe_klein_sphere": 6291456, "pe_klein_omega": 25165824, "pe_transmutation_table": 260, "pe_condenser_mk1": 42011, "pe_matter_block_dark": 1253376, "pe_matter_block_red": 4202496, "pe_fuel_block_coal": 4608, "pe_fuel_block_mobius": 18432, "pe_fuel_block_aeternalis": 73728, "pe_dm_sword": 286720, "pe_dm_axe": 434176, "pe_dm_pickaxe": 434176, "pe_dm_shovel": 155648, "pe_dm_hoe": 294912, "pe_dm_shears": 147456, "pe_dm_hammer": 303104, "pe_rm_sword": 1220608, "pe_rm_axe": 1974272, "pe_rm_pickaxe": 1974272, "pe_rm_shovel": 761856, "pe_rm_hoe": 1368064, "pe_rm_shears": 614400, "pe_rm_hammer": 1515520, "pe_rm_katar": 7512064, "pe_rm_morning_star": 7053312, "pe_dm_boots": 557056, "pe_dm_leggings": 974848, "pe_dm_chestplate": 1114112, "pe_dm_helmet": 696320, "pe_rm_boots": 2424832, "pe_rm_leggings": 4243456, "pe_rm_chestplate": 4849664, "pe_rm_helmet": 3031040};

    // ---- 基础价：没有合成配方可推的工具/植物/矿石等，按 ProjectE 的基础值给价 ----
    const EMC_BASE = {"deepslate":1,"cobbled_deepslate":1,"tuff":1,"calcite":1,"dripstone_block":4,"pointed_dripstone":1,"mud":1,"grass_block":1,"mycelium":1,"podzol":2,"coarse_dirt":10,"rooted_dirt":1,"farmland":1,"dirt_path":1,"soul_sand":49,"soul_soil":49,"basalt":1,"smooth_basalt":1,"crying_obsidian":4160,"blackstone":1,"gilded_blackstone":1,"shulker_shell":2048,"totem_of_undying":2048,"amethyst_shard":32,"amethyst_block":128,"copper_ingot":128,"raw_copper":128,"raw_copper_block":1152,"copper_block":1152,"exposed_copper":1152,"weathered_copper":1152,"oxidized_copper":1152,"raw_iron":256,"raw_iron_block":2304,"raw_gold":2048,"raw_gold_block":18432,"netherite_scrap":4096,"ancient_debris":4096,"coal_ore":128,"deepslate_coal_ore":128,"iron_ore":256,"deepslate_iron_ore":256,"copper_ore":128,"deepslate_copper_ore":128,"gold_ore":2048,"deepslate_gold_ore":2048,"redstone_ore":64,"deepslate_redstone_ore":64,"emerald_ore":16384,"deepslate_emerald_ore":16384,"lapis_ore":864,"deepslate_lapis_ore":864,"diamond_ore":8192,"deepslate_diamond_ore":8192,"nether_gold_ore":2048,"nether_quartz_ore":256,"pumpkin_seeds":16,"melon_seeds":16,"glow_berries":16,"sweet_berries":16,"glow_lichen":16,"moss_block":16,"moss_carpet":4,"hanging_roots":1,"weeping_vines":1,"twisting_vines":1,"nether_sprouts":1,"crimson_roots":1,"warped_roots":1,"crimson_fungus":32,"warped_fungus":32,"bamboo_block":72,"stripped_bamboo_block":72,"open_eyeblossom":16,"closed_eyeblossom":16,"pink_petals":16,"wildflowers":16,"lily_pad":16,"leaf_litter":1,"bush":1,"firefly_bush":1,"short_dry_grass":1,"tall_dry_grass":1,"white_wool":48,"orange_wool":48,"magenta_wool":48,"light_blue_wool":48,"yellow_wool":48,"lime_wool":48,"pink_wool":48,"gray_wool":48,"light_gray_wool":48,"cyan_wool":48,"purple_wool":48,"blue_wool":48,"brown_wool":48,"green_wool":48,"red_wool":48,"black_wool":48,"dandelion":16,"poppy":16,"blue_orchid":16,"allium":16,"azure_bluet":16,"red_tulip":16,"orange_tulip":16,"white_tulip":16,"pink_tulip":16,"oxeye_daisy":16,"cornflower":16,"lily_of_the_valley":16,"wither_rose":16,"torchflower":16,"pitcher_plant":32,"torchflower_seeds":16,"pitcher_pod":16,"sunflower":32,"lilac":32,"rose_bush":32,"peony":32,"tall_grass":1,"large_fern":1,"oak_sapling":32,"spruce_sapling":32,"birch_sapling":32,"jungle_sapling":32,"acacia_sapling":32,"dark_oak_sapling":32,"cherry_sapling":32,"mangrove_propagule":32,"pale_oak_sapling":32,"mangrove_roots":32,"chorus_plant":64,"chorus_flower":96,"melon":16,"pumpkin":144,"sea_pickle":16,"spore_blossom":16,"big_dripleaf":16,"small_dripleaf":16,"azalea":16,"flowering_azalea":16,"nether_brick":1,"prismarine":2048,"prismarine_bricks":2304,"dark_prismarine":2304,"sea_lantern":1536,"quartz_block":1024,"smooth_quartz":1024,"quartz_pillar":1024,"chiseled_quartz_block":1024,"honey_bottle":16,"honeycomb":16,"iron_horse_armor":2048,"golden_horse_armor":16384,"diamond_horse_armor":65536,"snowball":1,"turtle_scute":16,"armadillo_scute":16,"nether_wart_block":32,"warped_wart_block":32,"shroomlight":384,"oak_leaves":1,"spruce_leaves":1,"birch_leaves":1,"jungle_leaves":1,"acacia_leaves":1,"dark_oak_leaves":1,"cherry_leaves":1,"pale_oak_leaves":1,"mangrove_leaves":1,"azalea_leaves":1,"flowering_azalea_leaves":1};
    for (const k in EMC_BASE) if (ITEM_KEY[k] !== undefined) EMC[k] = EMC_BASE[k];

    // ---- 自动定价：给基础价比完，再按游戏里的配方（合成/熔炼/切石/锻造）自动折算 ----
    // 规则同 ProjectE：配方成本相加，取最便宜的配方；花材料换物品不会亏。
    const PRICE = (function () {
      const V = Object.assign({}, EMC);
      const SKIP = /^(?:[a-z0-9_]+_spawn_egg|[a-z0-9_]+_pottery_sherd|[a-z0-9_]+_smithing_template|[a-z0-9_]+_banner_pattern|music_disc_[a-z0-9_]+|disc_fragment_5|potion|splash_potion|lingering_potion|tipped_arrow|enchanted_book|enchanted_golden_apple|suspicious_stew|suspicious_sand|suspicious_gravel|(?:chain_|repeating_)?command_block|structure_block|jigsaw|barrier|light|debug_stick|knowledge_book|structure_void|test_block|test_instance_block|bedrock|end_portal_frame|spawner|trial_spawner|vault|ominous_bottle|trial_key|ominous_trial_key|beacon|[a-z0-9_]+_shulker_box|goat_horn|filled_map|firework_rocket|firework_star|written_book|writable_book|map|recovery_compass|[a-z0-9_]+_head|[a-z0-9_]+_skull|dragon_breath|elytra|heart_of_the_sea|nautilus_shell|phantom_membrane|turtle_scute|armadillo_scute|wolf_armor|turtle_helmet|experience_bottle|trident|resin_clump|resin_block|resin_brick|sulfur|cinnabar|heavy_core|creaking_heart)$/;
      const keyOfId = (id) => { const it = ITEMS[id]; return it && it.key; };
      const val = (id) => { const k = keyOfId(id); return k === undefined ? undefined : V[k]; };
      const minOf = (ids) => { let m; if (!ids) return undefined; for (const id of ids) { const v = val(id); if (v !== undefined && (m === undefined || v < m)) m = v; } return m; };
      for (let round = 0; round < 40; round++) {
        let changed = false;
        const put = (id, cost) => {
          const k = keyOfId(id);
          if (!k || SKIP.test(k) || !(cost > 0)) return;
          const v = Math.ceil(cost - 1e-9);
          if (V[k] === undefined || v < V[k]) { V[k] = v; changed = true; }
        };
        // 合成
        for (const r of (typeof RECIPES !== 'undefined' ? RECIPES : [])) {
          if (!r || r.result === undefined || !r.count) continue;
          let cost = 0, ok = true;
          if (r.type === 'shaped') {
            for (const row of r.pattern) { if (!ok) break; for (const ch of row) {
              if (ch === ' ') continue;
              const m = minOf(r.keys[ch]);
              if (m === undefined) { ok = false; break; }
              cost += m;
            } }
          } else {
            for (const ing of r.ing) { const m = minOf(ing); if (m === undefined) { ok = false; break; } cost += m; }
          }
          if (ok) put(r.result, cost / r.count);
        }
        // 熔炼 / 高炉 / 烟熏 / 营火
        if (typeof COOKING !== 'undefined') for (const kind in COOKING) for (const id in COOKING[kind]) {
          const c = val(+id); if (c === undefined) continue;
          const rr = COOKING[kind][id]; if (rr && rr.result !== undefined) put(rr.result, c);
        }
        // 切石
        if (typeof STONECUTTING !== 'undefined') for (const id in STONECUTTING) {
          const c = val(+id); if (c === undefined) continue;
          for (const rr of STONECUTTING[id]) if (rr && rr.count > 0) put(rr.result, c / rr.count);
        }
        // 锻造台（下界合金升级；纹饰不算价）
        if (typeof SMITHING !== 'undefined') for (const s of SMITHING) {
          if (!s || s.trim || s.result === undefined) continue;
          const a = minOf(s.base), b = minOf(s.addition);
          if (a === undefined || b === undefined) continue;
          put(s.result, a + b);
        }
        if (!changed) break;
      }
      // 铜的氧化/打蜡只是状态变化，价格跟着基础块走
      for (let round = 0; round < 3; round++) {
        const cur = Object.assign({}, V);
        for (const k in cur) {
          let b = k.replace(/^waxed_/, '');
          b = b.replace(/^(?:exposed|weathered|oxidized)_/, '');
          if (b !== k && cur[b] !== undefined && (V[k] === undefined || cur[b] < V[k])) V[k] = cur[b];
        }
      }
      return V;
    })();
    // 只保留这个版本里实际存在的原版物品（不同版本键名有差异）
    try { S.__pePrice = PRICE; } catch (e) { }
    function priceOf(key) { return PRICE[key]; }
    function liveGame() {
      const g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net || g.p2pGuest) return null;
      return g;
    }
    function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
    function getEmc() { try { return +(api.store.emc || 0); } catch (e) { return 0; } }
    function addEmc(v) {
      const s = api.store;
      s.emc = Math.max(0, Math.floor((s.emc || 0) + v));
    }
    function takeEmc(v) { const s = api.store; if ((s.emc || 0) < v) return false; s.emc = Math.floor(s.emc - v); return true; }
    function snd() { try { api.playSound('petransmute.ogg', 0.6); } catch (e) { } }

    // ================= 转化桌界面 =================
    const IMG = new Image(); IMG.src = api.assetUrl('transmute.png');
    const ready = (im) => im && im.complete && im.naturalWidth;
    // 每页 48 个可兑换物品（12 列 × 4 行），价格从低到高
    const SHOP = Object.keys(PRICE)
      .filter((k) => ITEM_KEY[k] !== undefined && PRICE[k] > 0)
      .map((k) => ({ key: k, emc: PRICE[k], id: ITEM_KEY[k], name: (ITEMS[ITEM_KEY[k]] && ITEMS[ITEM_KEY[k]].cn) || k }))
      .sort((a, b) => a.emc - b.emc || a.key.localeCompare(b.key));
    const PER_PAGE = 48;

    class TableScreen extends ContainerScreen {
      constructor(game) {
        super(game, null, 256, 220, '');
        this.page = 0;
        this.grid = [null]; // 火焰格里没 EMC 的物品：存档时也算进背包，不会丢
        const inv = game.player.inv;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) {
          const i = 9 + r * 9 + c;
          this.slots.push({ x: 32 + c * 18, y: 112 + r * 18, group: 'main', idx: i, get: () => inv.slots[i], set: (s) => { inv.slots[i] = s; } });
        }
        for (let c = 0; c < 9; c++) this.slots.push({ x: 32 + c * 18, y: 170, group: 'hotbar', idx: c, get: () => inv.slots[c], set: (s) => { inv.slots[c] = s; } });
        this.slots.push({ x: 106, y: 96, group: 'burn', get: () => this.grid[0], set: (s) => { this.grid[0] = s; } });
        this.pages = Math.max(1, Math.ceil(SHOP.length / PER_PAGE));
      }
      shopAt(lx, ly) {
        if (lx < 20 || ly < 4) return null;
        const c = Math.floor((lx - 20) / 18), r = Math.floor((ly - 4) / 18);
        if (c < 0 || c >= 12 || r < 0 || r >= 4) return null;
        return SHOP[this.page * PER_PAGE + r * 12 + c] || null;
      }
      drawBase(ui) {
        ui.dim(0.55);
        const c = ui.ctx, x0 = this.x, y0 = this.y;
        if (ready(IMG)) c.drawImage(IMG, 0, 0, 256, 220, x0, y0, 256, 220);
        else { c.fillStyle = '#C6C6C6'; c.fillRect(x0, y0, 256, 220); }
        // EMC 余额与翻页
        Font.draw(c, 'EMC: ' + fmt(getEmc()), x0 + 14, y0 + 99, '#3F3F3F', false);
        Font.center(c, (this.page + 1) + ' / ' + this.pages, x0 + 128, y0 + 79, '#3F3F3F', false);
        Font.draw(c, '上页', x0 + 4, y0 + 79, '#3F3F3F', false);
        Font.draw(c, '下页', x0 + 227, y0 + 79, '#3F3F3F', false);
        // 商店物品
        for (let i = 0; i < PER_PAGE; i++) {
          const it = SHOP[this.page * PER_PAGE + i];
          if (!it) break;
          ui.drawItem({ id: it.id, count: 1, dmg: 0 }, x0 + 20 + (i % 12) * 18, y0 + 4 + Math.floor(i / 12) * 18);
        }
      }
      draw(ui) {
        this.drawBase(ui);
        this.drawSlots(ui);
        // 悬停提示
        const mx = ui.mouse.x, my = ui.mouse.y, lx = mx - this.x, ly = my - this.y;
        const it = this.shopAt(lx, ly);
        if (it && !ui.cursor) ui.tooltip([{ text: it.name, color: '#FFFFFF' }, { text: 'EMC: ' + fmt(it.emc), color: '#FFFF55' }, { text: '左键买 1 个 / 右键买 8 个', color: '#AAAAAA' }], mx, my);
        else {
          if (!this.grid[0] && lx >= 106 && lx < 124 && ly >= 96 && ly < 112) ui.tooltip([{ text: '火焰格', color: '#FFFFFF' }, { text: '把有 EMC 的物品放进来，按数量换成 EMC', color: '#AAAAAA' }], mx, my);
        }
      }
      changed() {
        const st = this.grid[0];
        if (!st) return;
        const it = ITEMS[st.id], v = it && priceOf(it.key);
        if (v) {
          addEmc(v * st.count);
          this.grid[0] = null;
          snd();
        }
      }
      buy(it, n) {
        const can = Math.min(n, Math.floor(getEmc() / it.emc));
        if (can <= 0) { api.message('EMC 不足，需要 ' + fmt(it.emc) + ' EMC。', '#FF5555'); return; }
        if (!takeEmc(it.emc * can)) return;
        api.player.give(it.key, can);
        snd();
      }
      mouseDown(ui, mx, my, button, shift) {
        const lx = mx - this.x, ly = my - this.y;
        if (ly >= 76 && ly <= 94) {
          if (lx >= 0 && lx <= 26) { this.page = (this.page - 1 + this.pages) % this.pages; return; }
          if (lx >= 226 && lx <= 256) { this.page = (this.page + 1) % this.pages; return; }
        }
        const it = this.shopAt(lx, ly);
        if (it) { if (button === 0) this.buy(it, 1); else if (button === 2) this.buy(it, 8); return; }
        return super.mouseDown(ui, mx, my, button, shift);
      }
      wheel(ui, dy) { this.page = (this.page + (dy > 0 ? 1 : -1) + this.pages) % this.pages; }
      close() {
        const st = this.grid[0];
        if (st) { this.grid[0] = null; const left = this.game.player.inv.add(st); if (left) this.game.dropFromPlayer({ ...st, count: left }); }
      }
    }

    // ================= 方块交互 =================
    api.onUseBlock('pe_transmutation_table', function () {
      const g = liveGame(); if (!g) return;
      g.ui.open(new TableScreen(g));
    });

    // 能量收集器：离线/在线累计 EMC，右键领取；速率 4 / 12 / 40 EMC 秒（ProjectE 收集器 MK1-3）
    const COLLECT = { pe_collector_mk1: 4, pe_collector_mk2: 12, pe_collector_mk3: 40 };
    for (const key in COLLECT) api.onUseBlock(key, function (ev) {
      const g = liveGame(); if (!g) return;
      const s = api.store, k = 'col:' + ev.x + ',' + ev.y + ',' + ev.z, now = Date.now(), last = s[k];
      if (last === undefined) { s[k] = now; api.message('能量收集器开始工作，过一会儿再来领取 EMC。', '#55FFFF'); return; }
      const sec = Math.min(600, Math.max(0, (now - last) / 1000));
      const add = Math.floor(sec * COLLECT[key]);
      s[k] = now;
      if (add > 0) { addEmc(add); api.message('收集了 ' + fmt(add) + ' EMC（' + COLLECT[key] + ' EMC/秒）', '#55FFFF'); snd(); }
      else api.message('还没攒够 1 EMC，再等等。', '#AAAAAA');
    });

    // 能量凝聚器：ProjectE 的凝聚器负责把 EMC 变成物品；这里简化为“批量分解”，
    // 右键把手上的整组可定价物品换成 EMC（100%，不折损）。
    for (const key of ['pe_condenser_mk1', 'pe_condenser_mk2']) api.onUseBlock(key, function () {
      const g = liveGame(); if (!g) return;
      const held = api.player.held;
      if (!held) { api.message('手持要分解的物品右键使用凝聚器。', '#FFFF55'); return; }
      const v = priceOf(held.item), st = api.raw.game.player.inv.held;
      if (!v || !st) { api.message('这个物品没有 EMC。', '#FF5555'); return; }
      const n = st.count;
      if (!api.player.take(held.item, n)) return;
      addEmc(v * n);
      api.message('分解了 ' + n + ' 个' + ((ITEMS[st.id] && ITEMS[st.id].cn) || '物品') + '，获得 ' + fmt(v * n) + ' EMC。', '#55FFFF');
      snd();
    });

    // 克莱因之星：这里当作 EMC 电池，右键把储存的 EMC 充入转化桌账户。
    const STARS = ['pe_klein_ein', 'pe_klein_zwei', 'pe_klein_drei', 'pe_klein_vier', 'pe_klein_sphere', 'pe_klein_omega'];
    for (const key of STARS) api.onUseItem(key, function () {
      const g = liveGame(); if (!g) return;
      addEmc(EMC[key]);
      api.player.consumeHeld(1);
      api.message('能量之星已充入 ' + fmt(EMC[key]) + ' EMC。', '#55FFFF');
      snd();
    });

    // ================= 命令 =================
    api.command('pe', {
      usage: '/pe emc [set <数量> | add <数量>]',
      description: '等价交换：查看/设置 EMC'
    }, function (args) {
      args = args || [];
      const g = liveGame(); if (!g) return '只能在单人世界里使用。';
      const sub = String(args[0] || 'emc').toLowerCase();
      if (sub !== 'emc') return '用法：/pe emc [set <数量> | add <数量>]';
      const act = String(args[1] || '').toLowerCase();
      if (act === 'set') { const n = Math.floor(+args[2]); if (!isFinite(n) || n < 0) return '请输入不小于 0 的数字。'; api.store.emc = n; return 'EMC 已设为 ' + fmt(n) + '。'; }
      if (act === 'add') { const n = Math.floor(+args[2]); if (!isFinite(n)) return '请输入数字。'; api.store.emc = Math.max(0, (api.store.emc || 0) + n); return 'EMC 现在是 ' + fmt(api.store.emc) + '。'; }
      return '当前 EMC：' + fmt(getEmc());
    });
  });
})();
