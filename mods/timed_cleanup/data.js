'use strict';
// 定时清理 — 永开内置模组（实际逻辑由 js/yongkai_pack.js 装载，本文件只登记名称）
(function () {
  const S = self;
  if (S.Mods) S.Mods.register('timed_cleanup', { name: "定时清理", blocks: 0, items: 0, tiles: 0 });
})();
