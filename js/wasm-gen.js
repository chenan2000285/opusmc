'use strict';
// ---------------------------------------------------------------------------
// 区块生成加速：Rust/WASM（opusmc_gen.wasm）。
// 与 js/world.js 的 World.generate 输出逐字节一致（Rust 侧是同算法移植），
// 单区块生成从 ~110ms 降到 ~3ms，切换区块不再卡帧。
// 加载失败时自动回退纯 JS 生成，游戏照常能玩。
// 三个维度各用一个实例（各自的种子状态与世界缓冲），切换维度不用重新初始化。
// 依赖全局：Chunk、ckey、world.tintFor（world.js）
// ---------------------------------------------------------------------------
window.GenWasm = (function () {
  const URL = 'js/opusmc_gen.wasm';
  const CBYTES = 65536;
  let bytes = null, bytesPromise = null;
  let mod = null;
  let disabled = false;
  let err = '';
  // dim code -> { ex, seed, flat }
  const insts = new Map();

  function dimCode(world) { return world && world.dim === 'nether' ? 1 : world && world.dim === 'end' ? 2 : 0; }

  function preload() {
    if (bytesPromise) return bytesPromise;
    bytesPromise = (async () => {
      try {
        const r = await fetch(URL, { cache: 'force-cache' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        bytes = new Uint8Array(await r.arrayBuffer());
        return bytes;
      } catch (e) {
        disabled = true;
        err = String(e && e.message || e);
        return null;
      }
    })();
    return bytesPromise;
  }

  function instantiate() {
    if (mod || !bytes || disabled) return !!mod;
    try {
      mod = new WebAssembly.Module(bytes);
      return true;
    } catch (e) {
      disabled = true;
      err = String(e && e.message || e);
      mod = null;
      return false;
    }
  }

  function state(dim) {
    let st = insts.get(dim);
    if (!st) {
      st = { ex: new WebAssembly.Instance(mod, {}).exports, seed: null, flat: null };
      insts.set(dim, st);
    }
    return st;
  }

  async function ensure(world) {
    if (disabled) return false;
    if (!bytes) await preload();
    if (!instantiate()) return false;
    syncSeed(world);
    return true;
  }

  function syncSeed(world) {
    const d = dimCode(world), s = world.seed | 0, f = world.flat ? 1 : 0;
    const st = state(d);
    if (st.seed !== s || st.flat !== f) {
      if (st.ex.gen_init_dim) st.ex.gen_init_dim(s, f, d);
      else st.ex.gen_init(s, f);
      st.seed = s; st.flat = f;
    }
  }

  // 同步生成一个区块；未就绪/出错时返回 null，由调用方回退 JS。
  function gen(world, cx, cz) {
    // 下界/末地由 js/gen-dim.js 的 vanilla 生成器负责（Rust 侧只有简化版）
    if (world.dim !== 'overworld') return null;
    if (!mod) {
      if (!disabled) { preload().then(() => ensure(world)); }
      return null;
    }
    let st;
    try {
      st = state(dimCode(world));
      syncSeed(world);
      const ex = st.ex;
      const rc = ex.gen_chunk(cx, cz);
      if (rc !== 0) return null;
      const buf = ex.memory.buffer;
      const ch = new Chunk(cx, cz);
      ch.blocks.set(new Uint8Array(buf, ex.out_blocks(), CBYTES));
      ch.meta.set(new Uint8Array(buf, ex.out_meta(), CBYTES));
      ch.biome.set(new Uint8Array(buf, ex.out_biome(), 256));
      const temp = new Float64Array(buf, ex.out_temp(), 256);
      const humid = new Float64Array(buf, ex.out_humid(), 256);
      if (world.dim === 'overworld') {
        const gm = world.grassMap, fm = world.foliageMap;
        for (let i = 0; i < 256; i++) {
          const t = temp[i], hu = humid[i];
          if (gm) world.tintFor(gm, t, hu, ch.grass, i * 3);
          if (fm) world.tintFor(fm, t, hu, ch.foliage, i * 3);
        }
      }
      ch.sectionCount.set(new Uint16Array(buf, ex.out_sections(), 16));
      const dun = new Float64Array(buf, ex.out_dungeon(), 4);
      if (dun[0]) ch.dungeon = [dun[1], dun[2], dun[3]];
      return ch;
    } catch (e) {
      disabled = true;
      err = String(e && e.message || e);
      mod = null;
      return null;
    }
  }

  return {
    preload, ensure, gen,
    get ready() { return !!mod; },
    get error() { return err; },
  };
})();
