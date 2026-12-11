'use strict';
// ---------------------------------------------------------------------------
// 维度：主世界 / 下界 / 末地
// 每个维度有独立的 World、实体、方块实体与存档命名空间（<worldId>~nether）。
// 切换时把当前维度整个 stash 起来（区块转存、GPU mesh 释放），再应用目标维度。
// ---------------------------------------------------------------------------
const DIM_CN = { overworld: '主世界', nether: '下界', end: '末地' };
const DIM_ID = { overworld: 0, nether: 1, end: 2 };

Object.assign(Game.prototype, {
  dimStoreId(name) {
    if (!this.worldMeta) return 'net';
    return name === 'overworld' ? this.worldMeta.id : this.worldMeta.id + '~' + name;
  },

  dimMeta(name) {
    return (this.worldMeta && this.worldMeta.dims && this.worldMeta.dims[name]) || {};
  },

  // 初始化多维度状态（由 setupWorld 调用）
  initDims() {
    this.dim = 'overworld';
    this.dimStates = {
      overworld: {
        world: this.world,
        entities: this.entities,
        blockEntities: this.blockEntities,
        pendingMobs: this.pendingMobs,
        dirtySaved: this.dirtySaved || new Set(),
        animalChunks: this.animalChunks || new Set(),
      },
    };
    this.dimSwitchT = 0;
    this.portalCd = 0;
  },

  async loadDimension(name) {
    if (!this.dimStates) this.initDims();
    const st0 = this.dimStates[name];
    if (st0 && st0.world) return st0;
    const w = new World(this.worldMeta ? this.worldMeta.seed : 0, name);
    w.flat = name === 'overworld' && !!(this.worldMeta && this.worldMeta.flat);
    w.grassMap = this.renderer.grassMap; w.foliageMap = this.renderer.foliageMap;
    w.listener = this;
    const md = this.dimMeta(name);
    w.savedChunks = await DB.loadChunks(this.dimStoreId(name));
    const st = {
      world: w,
      entities: [],
      blockEntities: new Map(Object.entries(md.blockEntities || {})),
      pendingMobs: (md.mobs || []).slice(),
      dirtySaved: new Set(),
      animalChunks: new Set(),
    };
    this.dimStates[name] = st;
    return st;
  },

  // 把当前维度的改动落盘到内存记录并释放渲染资源
  stashDim() {
    const st = this.dimStates && this.dimStates[this.dim];
    if (!st) return;
    st.world = this.world;
    st.entities = this.entities;
    st.blockEntities = this.blockEntities;
    st.pendingMobs = this.pendingMobs;
    st.dirtySaved = this.dirtySaved;
    st.animalChunks = this.animalChunks;
    const w = this.world;
    for (const ch of w.chunks.values()) {
      if (ch.modified) {
        const k = ckey(ch.cx, ch.cz);
        w.savedChunks.set(k, encodeChunk(ch));
        st.dirtySaved.add(k);
        ch.modified = false;
      }
      this.renderer.dropChunk(ch.cx, ch.cz);
    }
    w.chunks.clear();
    this.renderer.sections.clear();
  },

  applyDim(st) {
    this.dim = st.world.dim;
    this.world = st.world;
    this.entities = st.entities;
    this.blockEntities = st.blockEntities;
    this.pendingMobs = st.pendingMobs;
    this.dirtySaved = st.dirtySaved;
    this.animalChunks = st.animalChunks;
    this.genQueue = []; this.meshQueue = [];
    this.particles.list = [];
    for (const e of this.entities) e.world = this.world;
    if (this.player) this.player.world = this.world;
    if (this.net) this.net.world = this.world;
  },

  async changeDimension(name, pos) {
    if (!DIM_CN[name] || this.state !== 'play') return;
    if (this.dim === name) return;
    const was = this.state;
    this.state = 'loading';
    const label = name === 'nether' ? '正在进入下界…' : name === 'end' ? '正在进入末地…' : '正在返回主世界…';
    this.ui.open(new LoadingScreen(this, label));
    this.stashDim();
    const st = await this.loadDimension(name);
    this.applyDim(st);
    const p = this.player;
    p.pos = [pos[0], pos[1], pos[2]];
    p.prev = [...p.pos];
    p.vel = [0, 0, 0];
    p.fallDist = 0;
    p.fire = 0;
    p.needsGround = false;
    this.pendingPlace = [pos[0], pos[1], pos[2]];
    this.sleeping = null;
    this.breaking = null;
    this.attackCd = 0;
    this.portalCd = 80;      // 传送后有 4 秒冷却，避免立刻又进传送门
    this.state = 'loading';
    this.loadStart = performance.now();
    this.postDim = name;
    return was;
  },

  // 在目标维度里找一个能站的位置（脚下是固体、头顶两格空气）
  findSafeSpot(x, z, preferY) {
    const w = this.world;
    const bx = Math.floor(x), bz = Math.floor(z);
    const free = (y) => {
      const a = w.getBlock(bx, y, bz), b = w.getBlock(bx, y + 1, bz);
      const below = w.getBlock(bx, y - 1, bz);
      return a === AIR && b === AIR && BLOCKS[below] && BLOCKS[below].solid;
    };
    for (let y = preferY; y > 2; y--) if (free(y)) return y;
    for (let y = preferY; y < 125; y++) if (free(y)) return y;
    // 全部占满：把脚下两格挖开，别让玩家闷在方块里
    for (let y = preferY; y > 4; y--) {
      if (w.getBlock(bx, y, bz) !== AIR) {
        w.setBlock(bx, y, bz, AIR, 0);
        w.setBlock(bx, y + 1, bz, AIR, 0);
        return y;
      }
    }
    return 64;
  },

  // 维度加载完成后把玩家放到安全位置
  settleAfterDim() {
    if (!this.pendingPlace) return;
    const [x, py, z] = this.pendingPlace;
    this.pendingPlace = null;
    const p = this.player;
    const y = this.findSafeSpot(x, z, Math.max(4, Math.min(124, py)));
    p.pos = [x, y, z];
    p.prev = [x, y, z];
    p.vel = [0, 0, 0];
    p.fallDist = 0;
  },

  // ---- 下界传送门 ----------------------------------------------------------
  // 以 (x,y,z) 为门框内侧左下角，检测并点燃一个 2x3 的门
  tryLightPortal(x, y, z) {
    const w = this.world;
    const isFrame = (bx, by, bz) => w.getBlock(bx, by, bz) === BID.obsidian;
    // 两种朝向：门平面在 xz 上沿 x 展开或沿 z 展开
    for (const axis of [0, 1]) {
      const dx = axis === 0 ? 1 : 0, dz = axis === 0 ? 0 : 1;
      // 找内侧左下角：从点击位置向下/向左找空气区
      let ox = x, oy = y, oz = z;
      for (let k = 0; k < 4; k++) {
        if (isFrame(ox - dx, oy, oz - dz) && w.getBlock(ox, oy, oz) === AIR) break;
        if (w.getBlock(ox, oy, oz) !== AIR) { ox += dx; oz += dz; } else { ox -= dx; oz -= dz; break; }
      }
      for (let k = 0; k < 4; k++) {
        if (isFrame(ox - dx, oy, oz - dz)) break;
        if (w.getBlock(ox - dx, oy, oz - dz) === AIR) { ox -= dx; oz -= dz; } else break;
      }
      // 向上找到门底
      while (oy > 1 && w.getBlock(ox, oy - 1, oz) === AIR) oy--;
      // 门必须 2 宽 3 高，四边黑曜石
      let ok = true;
      for (let a = 0; a < 2 && ok; a++) for (let b = 0; b < 3 && ok; b++) {
        if (w.getBlock(ox + dx * a, oy + b, oz + dz * a) !== AIR) ok = false;
      }
      if (!ok) continue;
      // 边框
      for (let b = -1; b <= 3 && ok; b++) if (!isFrame(ox - dx, oy + b, oz - dz)) ok = false;
      for (let b = -1; b <= 3 && ok; b++) if (!isFrame(ox + dx * 2, oy + b, oz + dz * 2)) ok = false;
      for (let a = 0; a < 2 && ok; a++) {
        if (!isFrame(ox + dx * a, oy - 1, oz + dz * a)) ok = false;
        if (!isFrame(ox + dx * a, oy + 3, oz + dz * a)) ok = false;
      }
      if (!ok) continue;
      // 点燃
      for (let a = 0; a < 2; a++) for (let b = 0; b < 3; b++) {
        w.setBlock(ox + dx * a, oy + b, oz + dz * a, BID.nether_portal, 0);
      }
      for (let i = 0; i < 26; i++) {
        this.particles.spawn('block', ox + dx + (Math.random() - 0.5) * 1.6, oy + Math.random() * 3, oz + dz + (Math.random() - 0.5) * 1.6,
          0, 0.02, 0, { id: BID.nether_portal, meta: 0 });
      }
      if (!Sound.sample('block.portal.trigger', [ox + 1, oy + 1.5, oz + 1])) Sound.fizz([ox + 1, oy + 1.5, oz + 1]);
      return true;
    }
    return false;
  },

  // 玩家站在传送门方块里时触发
  checkPortal() {
    if (this.portalCd > 0) { this.portalCd--; return; }
    if (!this.player) return;
    const p = this.player;
    const bx = Math.floor(p.pos[0]), by = Math.floor(p.pos[1] + 0.1), bz = Math.floor(p.pos[2]);
    const head = Math.floor(p.pos[1] + 1.6);
    const w = this.world;
    const inPortal = w.getBlock(bx, by, bz) === BID.nether_portal || w.getBlock(bx, head, bz) === BID.nether_portal;
    if (!inPortal) { this.portalT = 0; return; }
    this.portalT = (this.portalT || 0) + 1;
    if (this.portalT < 40) return;     // 站满 2 秒
    this.portalT = 0;
    if (this.dim === 'overworld') this.enterNether();
    else if (this.dim === 'nether') this.enterOverworld();
  },

  netherCoords(x, z) { return [Math.floor(x / 8), Math.floor(z / 8)]; },
  overCoords(x, z) { return [Math.floor(x * 8), Math.floor(z * 8)]; },

  // 在主世界找/建一个传送门目的地
  async enterNether() {
    const p = this.player;
    const [nx, nz] = this.netherCoords(p.pos[0], p.pos[2]);
    await this.changeDimension('nether', [nx + 0.5, 40, nz + 0.5]);
  },
  async enterOverworld() {
    const p = this.player;
    const [ox, oz] = this.overCoords(p.pos[0], p.pos[2]);
    await this.changeDimension('overworld', [ox + 0.5, 80, oz + 0.5]);
  },
});
