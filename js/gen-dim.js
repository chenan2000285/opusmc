'use strict';
// ---------------------------------------------------------------------------
// 维度地形：下界 / 末地
//
// 代码搬运自 OpusMC-OpenSource（OpusMCLLL 版游戏本体）：
//  - 下界：js/worldgen.js —— 原版 vanilla 第 1 阶段地形（生物群系/洞穴/含水层/
//    地表规则/洞穴雕刻）的完整移植。这里只做 palette 注入和 Chunk 格式转换，
//    生成算法本身一行没改，所以地形和原版一致（绯红森林、诡异森林、灵魂沙
//    峡谷、玄武岩三角洲、岩浆海、下界要塞的位置由 worldgen 决定）。
//  - 末地：同一份 world.js 里的 initEnd / generateEnd（主岛、10 根黑曜石柱、
//    出口传送门）。
// ---------------------------------------------------------------------------

window.GenDim = (function () {
  // ---- 方块调色板 ---------------------------------------------------------
  // worldgen.js 用「方块名 -> id」的 palette，缺的名字它会退回石头。
  // 这里用本项目的 BID 填满，并给本项目没有的方块挂一个近似方块。
  const ALIAS = {
    // 彩色陶瓦：本项目只有普通陶瓦
    brown_terracotta: 'terracotta', light_gray_terracotta: 'terracotta', orange_terracotta: 'terracotta',
    red_terracotta: 'terracotta', white_terracotta: 'terracotta', yellow_terracotta: 'terracotta',
    // 菌丝（下界洞穴雕刻把它当地表）
    mycelium: 'dirt',
    // 绯红/诡异森林的树干、菌索、方块
    crimson_stem: 'oak_log', warped_stem: 'oak_log',
    crimson_hyphae: 'oak_log', warped_hyphae: 'oak_log',
    crimson_roots: 'dead_bush', warped_roots: 'dead_bush', nether_sprouts: 'dead_bush',
    crimson_fungus: 'red_mushroom', warped_fungus: 'brown_mushroom',
    crimson_planks: 'oak_planks', warped_planks: 'oak_planks',
  };
  let pal = null;
  function palette() {
    if (pal) return pal;
    pal = { air: 0 };
    for (const k in BID) pal[k] = BID[k];
    for (const k in ALIAS) if (pal[k] === undefined && BID[ALIAS[k]] !== undefined) pal[k] = BID[ALIAS[k]];
    return pal;
  }

  // worldgen.js 的洞穴雕刻要用方块标签判断哪些方块能被挖掉（原版 minecraft:nether_carver_replaceables）
  if (typeof self !== 'undefined' && !self.BLOCK_TAGS) {
    self.BLOCK_TAGS = {
      nether_carver_replaceables: ['andesite', 'basalt', 'blackstone', 'coarse_dirt', 'crimson_nylium', 'deepslate', 'diorite', 'dirt',
        'granite', 'grass_block', 'moss_block', 'mud', 'muddy_mangrove_roots', 'mycelium', 'nether_wart_block', 'netherrack',
        'pale_moss_block', 'podzol', 'rooted_dirt', 'soul_sand', 'soul_soil', 'stone', 'tuff', 'warped_nylium', 'warped_wart_block'],
    };
  }

  // ---- 下界 ---------------------------------------------------------------
  const netherGens = new Map();
  function netherGen(seed) {
    const key = seed | 0;
    let g = netherGens.get(key);
    if (!g) {
      if (!window.WG_DATA) throw new Error('worldgen_data.js 未加载');
      g = new WG.Generator(BigInt(key), window.WG_DATA, palette(), 'nether');
      netherGens.set(key, g);
      if (netherGens.size > 4) netherGens.delete(netherGens.keys().next().value);
    }
    return g;
  }

  // 生成一个下界区块，转成本项目的 Chunk（blocks 是 Uint8，高度 0..127）
  function nether(world, cx, cz) {
    const g = netherGen(world.seed);
    const c = g.generate(cx, cz);      // { blocks: Uint16Array(16*16*128), meta, quartBiomes, heightmap }
    const ch = new Chunk(cx, cz);
    const src = c.blocks, dm = ch.meta, dst = ch.blocks, sm = c.meta;
    const n = 16 * 16 * 128;           // 布局一致：(y<<8)|(z<<4)|x，y 从 0（下界 minY）开始
    for (let i = 0; i < n; i++) {
      const v = src[i];
      dst[i] = v > 255 ? 0 : v;
      dm[i] = sm[i];
    }
    ch.biome.fill(12);                 // 12 = 下界（渲染与刷怪只看维度）
    ch.recount();
    return ch;
  }

  // ---- 末地 ---------------------------------------------------------------
  const endGens = new Map();
  class EndGen {
    constructor(seed) {
      this.seed = seed;
      this.nEnd = new Noise(seed + 201);
      // 10 根黑曜石柱：高度 76..103 打乱
      const r = RNG(hashStr('pillars' + seed));
      const heights = [];
      for (let i = 0; i < 10; i++) heights.push(76 + 3 * i);
      for (let i = 9; i > 0; i--) { const j = r.int(i + 1); const t = heights[i]; heights[i] = heights[j]; heights[j] = t; }
      this.endPillars = [];
      for (let i = 0; i < 10; i++) {
        const a = 2 * Math.PI * i / 10;
        this.endPillars.push({ x: Math.round(Math.cos(a) * 42), z: Math.round(Math.sin(a) * 42), r: (2 + (heights[i] - 76) / 9) | 0, h: heights[i] });
      }
      this.endTop0 = this.endTop(0, 0);
    }
    // 主岛表面高度
    endTop(x, z) {
      const d = Math.hypot(x, z), R = 88 + this.nEnd.fbm2(x / 40, z / 40, 3) * 12;
      return Math.round(60 + this.nEnd.n2(x / 60 + 50, z / 60) * 3 - Math.pow(Math.min(1, d / R), 4) * 6);
    }
    generate(cx, cz) {
      const ch = new Chunk(cx, cz), B = ch.blocks;
      const AIR = 0, END_STONE = BID.end_stone, OBSIDIAN = BID.obsidian, BEDROCK = BID.bedrock;
      const FRAME = BID.end_portal_frame;
      const x0 = cx * 16, z0 = cz * 16;
      // 主岛：半径 88 的浮岛，越靠中心越厚
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const wx = x0 + x, wz = z0 + z, d = Math.hypot(wx, wz);
        ch.biome[z * 16 + x] = 13;
        const R = 88 + this.nEnd.fbm2(wx / 40, wz / 40, 3) * 12;
        if (d >= R) continue;
        const top = this.endTop(wx, wz), thick = Math.sqrt(R * R - d * d) * 0.45 + 3;
        for (let y = Math.max(1, Math.round(top - thick)); y <= top; y++) B[(y << 8) | (z << 4) | x] = END_STONE;
      }
      // 黑曜石柱（柱顶基岩）
      for (const p of this.endPillars) {
        if (p.x + p.r < x0 || p.x - p.r > x0 + 15 || p.z + p.r < z0 || p.z - p.r > z0 + 15) continue;
        for (let x = p.x - p.r; x <= p.x + p.r; x++) for (let z = p.z - p.r; z <= p.z + p.r; z++) {
          if ((x - p.x) ** 2 + (z - p.z) ** 2 > p.r * p.r + 1 || x < x0 || x > x0 + 15 || z < z0 || z > z0 + 15) continue;
          for (let y = 40; y <= p.h; y++) B[(y << 8) | ((z - z0) << 4) | (x - x0)] = OBSIDIAN;
        }
        if (p.x >= x0 && p.x <= x0 + 15 && p.z >= z0 && p.z <= z0 + 15) B[((p.h + 1) << 8) | ((p.z - z0) << 4) | (p.x - x0)] = BEDROCK;
      }
      // 出口传送门（未激活）：基岩平台 + 四块末地传送门框架
      const yb = this.endTop0 + 1;
      for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
        if (x < x0 || x > x0 + 15 || z < z0 || z > z0 + 15) continue;
        const d = Math.hypot(x, z), lx = x - x0, lz = z - z0;
        if (d <= 3.5) B[(yb << 8) | (lz << 4) | lx] = BEDROCK;
        if (d > 2.5 && d <= 3.5) B[((yb + 1) << 8) | (lz << 4) | lx] = BEDROCK;
        else if (d <= 2.5) B[((yb + 1) << 8) | (lz << 4) | lx] = AIR;
        for (let y = yb + 2; y <= yb + 6; y++) if (d <= 3.5) B[(y << 8) | (lz << 4) | lx] = AIR;
        if (x === 0 && z === 0) for (let y = yb + 1; y <= yb + 4; y++) B[(y << 8) | (lz << 4) | lx] = BEDROCK;
      }
      // 四块框架，meta 是朝向（0/1/4/5，与原版一致）
      for (const [dx, dz, m] of [[1, 0, 0], [-1, 0, 1], [0, 1, 4], [0, -1, 5]]) {
        if (dx >= x0 && dx <= x0 + 15 && dz >= z0 && dz <= z0 + 15) {
          const i = ((yb + 3) << 8) | ((dz - z0) << 4) | (dx - x0);
          B[i] = FRAME; ch.meta[i] = m;
        }
      }
      ch.recount();
      return ch;
    }
  }
  function endGen(seed) {
    const key = seed | 0;
    let g = endGens.get(key);
    if (!g) { g = new EndGen(key); endGens.set(key, g); if (endGens.size > 4) endGens.delete(endGens.keys().next().value); }
    return g;
  }
  function end(world, cx, cz) { return endGen(world.seed).generate(cx, cz); }

  return {
    nether, end, palette,
    get ready() { return typeof WG !== 'undefined' && !!window.WG_DATA; },
  };
})();
