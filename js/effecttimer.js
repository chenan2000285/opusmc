'use strict';
// 药水时间（Status Effect Timer 风格）：在右上角状态效果图标上显示剩余倒计时
// 图标沿用游戏内原版效果图标（ui.img['eff_'+k]），不新增自制贴图
// 紧跟在原版 drawEffectIcons 之后绘制，这样后面的进度提示浮窗会正常盖在它上面
(function () {
  if (typeof drawEffectIcons !== 'function' || window.__effectTimerHud) return;
  const _icons = drawEffectIcons;
  function fmt(dur) {
    if (dur < 0) return '**:**';
    let sec = Math.max(0, Math.ceil(dur / 20));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
  }
  drawEffectIcons = function (ui, p) {
    const ret = _icons.apply(this, arguments);
    try {
      if (!p || p.deathTime > 0 || !p.effects || !p.effects.size || typeof EFFECTS === 'undefined' || !ui.img) return ret;
      const c = ui.ctx, W = ui.w, now = performance.now();
      let good = 0, bad = 0;
      c.save();
      for (const [k, e] of p.effects) {
        const E = EFFECTS[k], icon = ui.img['eff_' + k];
        if (!E || !icon || e.hidden) continue;
        const row = E.kind < 0 ? 1 : 0;
        const x = W - 25 * (row ? ++bad : ++good), y = 1 + row * 26;
        const txt = fmt(e.dur), tw = Font.width(txt);
        const px = x + Math.round((24 - tw) / 2), py = y + 15;
        c.fillStyle = 'rgba(0,0,0,0.78)';
        c.fillRect(px - 1, py, tw + 2, 10);
        const urgent = e.dur >= 0 && e.dur <= 200;
        const col = urgent ? (Math.floor(now / 250) % 2 ? '#FF5555' : '#FFFFAA') : (e.dur < 0 ? '#FFE066' : '#FFFFFF');
        Font.draw(c, txt, px, py + 1, col);
      }
      c.restore();
    } catch (e) { }
    return ret;
  };
  window.__effectTimerHud = true; UI.prototype.__effectTimerHud = true;
})();
