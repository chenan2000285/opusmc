'use strict';
// 幸运方块（TinyMC 原版搬运，仅把 TinyMC.code 适配成 OpusMC.code）
'use strict';
// 幸运方块 (Lucky Block) — 逻辑段
// 挖开幸运方块 -> 先抽奖池(好5% / 中70% / 坏25%) -> 再抽结果。
OpusMC.code('luckyblock', function (api) {
  var BLOCK = 'luckyblock_lucky_block';

  function say(t, c) { try { api.message(t, c || '#FFFFFF'); } catch (e) {} }

  // ---- 中间池: 全部原版物品里等概率随机一个 (id 1..1199 = 原版, 排除模组) ----
  function vanillaKeys() {
    var IK = api.raw.ITEM_KEY, out = [];
    for (var k in IK) {
      var id = IK[k];
      if (typeof id === 'number' && id > 0 && id < 1200) out.push(k);
    }
    return out;
  }
  var POOL_MID = null;
  function pickMid(x, y, z) {
    if (!POOL_MID) POOL_MID = vanillaKeys();
    if (!POOL_MID.length) { api.player.give('diamond', 1); return '钻石'; }
    var key = POOL_MID[(Math.random() * POOL_MID.length) | 0];
    try { api.world.dropItem(x, y + 1, z, key, 1); } catch (e) { api.player.give(key, 1); }
    return key;
  }

  // ---- 好池: 全硬货 (欧皇 5%) ----
  var POOL_GOOD = [
    function (x, y, z) { api.player.give('diamond_block', 2); return '钻石块 ×2'; },
    function (x, y, z) { api.player.give('enchanted_golden_apple', 2); return '附魔金苹果 ×2'; },
    function (x, y, z) { api.player.give('nether_star', 1); return '下界之星'; },
    function (x, y, z) { api.player.give('beacon', 1); return '信标'; },
    function (x, y, z) { api.player.give('enchanted_book', 1); return '附魔书'; },
    function (x, y, z) { api.player.give('diamond', 32); return '钻石 ×32'; },
    function (x, y, z) { api.player.give('elytra', 1); return '鞘翅'; },
    function (x, y, z) { api.player.give('gold_block', 8); return '金块 ×8'; },
    function (x, y, z) { api.player.give('ender_eye', 16); return '末影之眼 ×16'; },
    function (x, y, z) {
      var a = ['diamond_helmet', 'diamond_chestplate', 'diamond_leggings', 'diamond_boots'];
      var k = a[(Math.random() * a.length) | 0];
      api.player.give(k, 1); return '钻石' + ({ diamond_helmet: '头盔', diamond_chestplate: '胸甲', diamond_leggings: '护腿', diamond_boots: '靴子' })[k];
    }
  ];

  // ---- 坏池: 全是坏事情 (25%) ----
  function dropAt(x, y, z, key, n) { try { api.world.dropItem(x, y + 1, z, key, n); } catch (e) {} }
  function rnd(dx, dz) { return Math.floor(Math.random() * (2 * dx + 1)) - dx; }
  var POOL_BAD = [
    function (x, y, z) { // 脚下 TNT (4秒引信, 真炸, 破坏地形)
      try { api.run('/summon tnt ~ ~1 ~'); } catch (e) { api.world.explode(x, y, z, 3); }
      return '脚边的 TNT 滋滋作响…快跑！';
    },
    function (x, y, z) { try { api.world.lightning(api.player.x, api.player.y, api.player.z); } catch (e) {} return '一道闪电劈了下来！'; },
    function (x, y, z) { try { api.run('/time set night'); } catch (e) { api.world.time = 13000; } return '天突然黑了…'; },
    function (x, y, z) { try { api.run('/summon zombie ~2 ~ ~'); api.run('/summon zombie ~-2 ~ ~'); api.run('/summon zombie ~ ~ ~3'); } catch (e) {} return '三只僵尸围了上来！'; },
    function (x, y, z) { try { api.run('/summon creeper ~-2 ~ ~2'); } catch (e) {} return '背后有只苦力怕…'; },
    function (x, y, z) { // 蜘蛛网困住: 脚下 + 四周
      try {
        api.world.setBlock(x, y, z, 'cobweb');
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { api.world.setBlock(x + d[0], y, z + d[1], 'cobweb'); });
      } catch (e) {}
      return '被蜘蛛网困住了！';
    },
    function (x, y, z) { api.player.food = 0; return '肚子突然空了…'; },
    function (x, y, z) { try { api.player.addEffect('blindness', 30, 1); } catch (e) {} return '眼前一黑…失明了 30 秒'; },
    function (x, y, z) { // 随机传送 300 格
      try {
        var nx = api.player.x + rnd(300), nz = api.player.z + rnd(300), ny;
        try { ny = api.world.surfaceY(nx, nz) + 2; } catch (e) { ny = api.player.y + 4; }
        api.player.teleport(nx, ny, nz);
      } catch (e) {}
      return '眼前一花——被传到了 300 格外！';
    },
    function (x, y, z) { // 背包撒一地 (把背包物品丢在脚下)
      try {
        var G = api.raw.game, IK = api.raw.ITEM_KEY, id2key = {};
        for (var k in IK) id2key[IK[k]] = k;
        if (G && G.player && G.player.inv && G.player.inv.slots) {
          var sl = G.player.inv.slots;
          for (var i = 0; i < sl.length; i++) {
            var st = sl[i];
            if (st && st.id && st.count && id2key[st.id]) {
              api.world.dropItem(api.player.x, api.player.y, api.player.z, id2key[st.id], st.count);
              sl[i] = null;
            }
          }
        }
      } catch (e) {}
      return '背包里的东西全撒了一地！';
    },
    function (x, y, z) { dropAt(x, y, z, 'rotten_flesh', 8); return '一大堆腐肉…'; },
    function (x, y, z) { dropAt(x, y, z, 'spider_eye', 4); return '几只蜘蛛眼…'; },
    function (x, y, z) { dropAt(x, y, z, 'lava_bucket', 1); return '一桶岩浆…小心脚下'; }
  ];

  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  // ---- 挖开幸运方块: 抽奖池 -> 抽结果 ----
  api.on('blockBroken', function (e) {
    if (e.block !== BLOCK) return;
    var r = Math.random(), x = e.x, y = e.y, z = e.z;
    if (r < 0.05) {
      try { pick(POOL_GOOD)(x, y, z); } catch (err) { say('好池出错: ' + err.message, '#FF5555'); }
      say('✨ 幸运奖池！', '#FFFF55');
    } else if (r < 0.75) {
      try { var got = pickMid(x, y, z); say('开出了: ' + got, '#AAAAAA'); } catch (err) { say('中间池出错: ' + err.message, '#FF5555'); }
    } else {
      try { var msg = pick(POOL_BAD)(x, y, z); say('💀 ' + (msg || '厄运降临…'), '#FF5555'); } catch (err) { say('坏池出错: ' + err.message, '#FF5555'); }
    }
  });

  // ---- /lucky 命令: 方便测试与批量玩 (无需作弊) ----
  api.command('lucky', {
    description: '[幸运方块] 给自己幸运方块',
    usage: '/lucky [数量 1-64]'
  }, function (args, ctx) {
    var n = parseInt(args && args[0], 10);
    if (!(n >= 1 && n <= 64)) n = 1;
    try { api.player.give(BLOCK, n); } catch (e) { return '给予失败: ' + e.message; }
    return '已获得 ' + n + ' 个幸运方块';
  });
});
