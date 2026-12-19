'use strict';
// 新的「关于」页：完全替换旧的书本/永开工作室介绍，只保留本项目信息
(function () {
  const T = typeof TitleScreen !== 'undefined' ? TitleScreen : self.TitleScreen;
  const U = typeof UI !== 'undefined' ? UI : self.UI;
  if (!T || !U || typeof MenuScreen === 'undefined') return;

  class ChenanAboutScreen extends MenuScreen {
    constructor(game, parent) { super(game, '关于', parent); this.pauses = true; this.parent = parent; }
    layout() {
      const u = this.game.ui, cx = u.w / 2;
      this.widgets = [{ x: cx - 62, y: u.h - 24, w: 124, h: 20, gold: true, label: '返回',
        onClick: () => { if (this.parent) this.game.ui.open(this.parent); else this.game.ui.close(); } }];
    }
    drawExtra(ui) {
      const c = ui.ctx, cx = ui.w / 2, w = Math.min(310, ui.w - 16), x = Math.floor(cx - w / 2);
      const top = 24, bot = ui.h - 28;
      c.save();
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x, top, w, bot - top);
      c.strokeStyle = 'rgba(255,255,255,0.24)'; c.lineWidth = 1; c.strokeRect(x + 0.5, top + 0.5, w - 1, bot - top - 1);
      c.restore();
      try {
        const lg = ui.img && ui.img.logo, ed = ui.img && ui.img.edition;
        if (lg && lg.width) { c.imageSmoothingEnabled = true; const lw = Math.min(w - 24, 200), lh = Math.round(lw * 44 / 256); c.drawImage(lg, 0, 0, lg.width, lg.height * 44 / 64, Math.floor(cx - lw / 2), top + 8, lw, lh); if (ed && ed.width) c.drawImage(ed, 0, 0, ed.width, ed.height * 14 / 16, Math.floor(cx - lw / 4), top + 8 + lh - 2, Math.round(lw / 2), Math.round(lw / 2 * 14 / 128)); c.imageSmoothingEnabled = false; }
      } catch (e) { }
      let y = top + 52;
      const line = (t, col) => { Font.center(c, fitText(t, w - 16), cx, y, col || '#E6E6E6'); y += 12; };
      line('OpusMC · CHENAN', '#FFD24A'); y += 2;
      line('网页版 Minecraft · 构建 1218-8', '#FFFFFF'); y += 6;
      line('非官方粉丝作品', '#FFFFFF'); y += 2;
      line('与 Mojang / Microsoft 无关', '#A0A0A0'); y += 6;
      line('模组内容来自各自原作者与开源社区', '#FFFFFF'); y += 6;
      line('请支持《我的世界》正版', '#7FD87F'); y += 6;
      line('底部「返回」可回到主界面', '#808080');
    }
    onEsc() { if (this.parent) this.game.ui.open(this.parent); else this.game.ui.close(); return true; }
  }
  self.ChenanAboutScreen = ChenanAboutScreen;

  function openAbout(s) { s.game.ui.open(new ChenanAboutScreen(s.game, s)); }
  // 把标题页上旧的「关于」按钮改成打开新页面，并保证只有玩家按钮下面这一个
  const _lay = T.prototype.layout;
  T.prototype.layout = function () {
    const r = _lay.apply(this, arguments);
    try {
      const u = this.game.ui;
      this.widgets = (this.widgets || []).filter((q) => q && q.gmcR53About !== 2);
      let ab = this.widgets.find((q) => q && q.gmcR53About === 1);
      if (!ab) { ab = { gmcR53About: 1 }; this.widgets.push(ab); }
      ab.label = '关于'; ab.tip = ['关于 · CHENAN']; ab.gold = false;
      ab.onClick = () => openAbout(this);
      const pb = this.widgets.find((q) => q && q.x === 4 && q.y === 4);
      ab.x = 4; ab.w = 64; ab.h = 18;
      ab.y = Math.max(4, Math.min(u.h - 22, pb ? pb.y + (pb.h || 18) + 2 : 24));
    } catch (e) {}
    return r;
  };
  // 永开包的 UI.draw 兜底会重新塞回旧按钮：在它画完后统一改掉点击事件
  if (U && U.prototype.draw) {
    const _draw = U.prototype.draw;
    const fix = (s) => {
      if (!s || !(s instanceof T) || !s.widgets) return;
      for (const q of s.widgets) if (q && q.gmcR53About === 1) { q.label = '关于'; q.tip = ['关于 · CHENAN']; q.onClick = () => openAbout(s); }
    };
    U.prototype.draw = function () {
      fix(this.screen); const r = _draw.apply(this, arguments); fix(this.screen); return r;
    };
  }
})();
