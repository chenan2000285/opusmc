'use strict';
// 幸运方块 — data.js（TinyMC 数据搬迁到 OpusMC 接口）
(function () {
  const S = self;
  if (!S.OpusMC || !S.OpusMC._prelude || !S.OpusMC.data) return;
  S.OpusMC._prelude('luckyblock', {
    name: '幸运方块', version: '1.0.0',
    textures: ['lucky_block'],
    ids: { blocks: { luckyblock_lucky_block: 7000 }, items: {} }
  });
  S.OpusMC.data('luckyblock', {
    tab: { name: '幸运方块', icon: 'luckyblock_lucky_block' },
    blocks: {
      luckyblock_lucky_block: {
        name: '幸运方块', texture: 'lucky_block', hardness: 0.5, sound: 'stone', drops: 'none'
      }
    },
    recipes: [{
      type: 'shaped', pattern: ['GGG', 'GDG', 'GGG'],
      key: { G: 'gold_ingot', D: 'diamond' },
      result: 'luckyblock_lucky_block', count: 1
    }]
  });
})();
