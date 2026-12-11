// 本地版专属的界面与自动登录：账号、鲸鲸密钥、局域网房间提示。
// 全部数据都由 tools/serve.mjs 写进 game/saves，不依赖浏览器存储和云端。
(() => {
  const local = () => !!(window.NET_CONFIG && NET_CONFIG.local && (typeof RoomService === 'undefined' || RoomService.base()));

  // ---- 自动登录本机账号（第一次打开就建一个，数据在 saves/account.json） ----
  (async () => {
    if (!local()) return;
    try {
      if (Account.loggedIn && Account.token) {
        await Account.refresh();
      }
      if (!Account.loggedIn) {
        const j = await Account.api('/api/account/local', {});
        Account.took(j);
        if (j.code) { try { localStorage.setItem('mcjs-local-code', j.code); } catch (e) { } }
      }
    } catch (e) {
      console.warn('[OpusMC] 本机账号登录失败：', e);
    }
  })();

  // ---- 选项 → 账号：本机账号的说明、改游戏名 ----
  const accLayout = AccountScreen.prototype.layout;
  AccountScreen.prototype.layout = function (...a) {
    const r = accLayout.apply(this, a);
    if (!local() || !Account.loggedIn) return r;
    const w = this.widgets.find((x) => x.label === '重新生成识别码');
    if (w) {
      w.label = '改游戏名…';
      w.tip = ['本机账号：名字保存在 game/saves/account.json', '联机时朋友看到的就是这个名字'];
      w.onClick = () => { this.game.ui.hideInput(); this.game.ui.open(new LocalNameScreen(this.game, this)); };
    }
    return r;
  };
  const accDraw = AccountScreen.prototype.drawExtra;
  AccountScreen.prototype.drawExtra = function (ui) {
    if (!local() || !Account.loggedIn) return accDraw.call(this, ui);
    const c = ui.ctx, cx = ui.w / 2;
    this.drawFields(ui);
    Font.draw(c, '游戏名：' + Account.name, cx - 150, 52, '#FFFFFF');
    Font.draw(c, '本机账号（离线版）', cx - 150, 64, '#808080');
    Font.draw(c, `存档与账号数据都在 game/saves　　创建于 ${new Date(Account.data.created).toLocaleDateString()}`, cx - 150, 80, '#A0A0A0');
    Font.draw(c, '✓ 三连　✓ 关注　✓ 联机　（本机版已全部开放）', cx - 150, 94, '#E0E0E0');
  };

  class LocalNameScreen extends FormScreen {
    constructor(game, parent) { super(game, '改游戏名', parent); this.name = Account.name; this.busy = false; }
    layout() {
      const u = this.game.ui, cx = u.w / 2;
      this.fields = {};
      this.addField('name', cx - 100, 80, 200, '游戏名（1-16 个字）', 16, (v) => v.slice(0, 16));
      this.widgets = [
        { x: cx - 100, y: 110, w: 98, h: 20, gold: true, label: () => (this.busy ? '正在保存…' : '保存'), enabled: !this.busy, onClick: () => this.save() },
        { x: cx + 2, y: 110, w: 98, h: 20, label: '返回', onClick: () => this.back() },
      ];
      this.focus('name');
    }
    async save() {
      if (this.busy) return;
      const n = String(this.name || '').trim();
      if (!n) { this.say('名字不能是空的', true); return; }
      this.busy = true; this.layout();
      try {
        await Account.update({ name: n });
        this.game.ui.hideInput();
        this.say('改好了：' + Account.name);
      } catch (e) { this.say(e.message, true); }
      this.busy = false; this.layout();
    }
    drawExtra(ui) { this.drawFields(ui); Font.center(ui.ctx, '只改本机账号的名字，不动存档', ui.w / 2, 140, '#808080'); }
  }

  // ---- AI 伙伴：填入自己的 DeepSeek API Key（保存在 saves/ai.json） ----
  class LocalAIKeyScreen extends FormScreen {
    constructor(game, parent) {
      super(game, '鲸鲸的 API 密钥', parent);
      this.key = ''; this.model = ''; this.base = ''; this.tail = ''; this.busy = true; this.saved = false;
      this.load();
    }
    async load() {
      try {
        const r = await fetch('/api/ai/config?_t=' + encodeURIComponent(Account.token || ''), { cache: 'no-store' });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || '读取失败');
        this.model = j.model || 'deepseek-chat';
        this.base = j.base || 'https://api.deepseek.com';
        this.tail = j.keyTail || '';
      } catch (e) { this.say(e.message, true); }
      this.busy = false;
      if (this.game.ui.screen === this) { this.layout(); this.focus('key'); }
    }
    layout() {
      const u = this.game.ui, cx = u.w / 2;
      this.fields = {};
      this.addField('key', cx - 150, 62, 300, this.tail ? `API Key（已设置：sk-…${this.tail}，粘贴新的可以替换）` : 'API Key（以 sk- 开头）', 120, (v) => v.trim());
      this.addField('model', cx - 150, 104, 148, '模型', 40, (v) => v.trim());
      this.addField('base', cx + 2, 104, 148, '接口地址', 80, (v) => v.trim());
      this.widgets = [
        { x: cx - 150, y: 132, w: 98, h: 20, gold: true, label: () => (this.busy ? '正在保存…' : '保存'), enabled: !this.busy, onClick: () => this.save() },
        { x: cx - 49, y: 132, w: 98, h: 20, label: '清掉密钥', enabled: !!this.tail && !this.busy, tip: ['删掉本机保存的密钥'], onClick: () => this.clear() },
        { x: cx + 52, y: 132, w: 98, h: 20, label: '完成', onClick: () => this.back() },
        { x: cx - 100, y: u.h - 30, w: 200, h: 20, label: '完成', onClick: () => this.back() },
      ];
      this.focus('key');
    }
    async save() {
      if (this.busy) return;
      const key = String(this.key || '').trim();
      if (key && !/^sk-\S{16,}$/.test(key)) { this.say('DeepSeek 的密钥以 sk- 开头，请完整复制', true); return; }
      this.busy = true; this.say('正在保存…'); this.layout();
      try {
        const b = { model: String(this.model || '').trim(), base: String(this.base || '').trim() };
        if (key) b.key = key;
        await Account.api('/api/ai/config', b);
        if (typeof Companion !== 'undefined') await Companion.load();
        this.key = ''; this.saved = true; this.game.ui.hideInput();
        this.say('已保存，现在可以找鲸鲸聊天了');
        await this.load();
      } catch (e) { this.say(e.message, true); this.busy = false; this.layout(); }
    }
    async clear() {
      if (this.busy) return;
      this.busy = true; this.layout();
      try {
        await Account.api('/api/ai/config', { clear: true });
        if (typeof Companion !== 'undefined') await Companion.load();
        this.say('已清掉本机的密钥');
        await this.load();
      } catch (e) { this.say(e.message, true); this.busy = false; this.layout(); }
    }
    drawExtra(ui) {
      const c = ui.ctx;
      this.drawFields(ui);
      Font.center(c, '密钥只存在 game/saves/ai.json，只用来直接连 DeepSeek', ui.w / 2, 40, '#A0A0A0');
      Font.center(c, '申请地址：platform.deepseek.com　（按用量计费，聊天记录不经过游戏作者）', ui.w / 2, 160, '#808080');
    }
  }

  const compLayout = CompanionScreen.prototype.layout;
  CompanionScreen.prototype.layout = function (...a) {
    const r = compLayout.apply(this, a);
    if (!local() || !Account.loggedIn || !Companion.status || !Companion.status.local) return r;
    const u = this.game.ui, cx = u.w / 2;
    const on = this.widgets.find((w) => typeof w.label === 'function' && String(w.label()).startsWith(Companion.name + '：'));
    if (on) { on.x = cx - 150; on.w = 98; }
    this.widgets = this.widgets.filter((w) => w.label !== '共用密钥…');
    this.widgets.push({
      x: cx - 49, y: 118, w: 98, h: 20, gold: !Companion.status.key, label: '密钥…',
      tip: ['填入你自己的 DeepSeek API Key', '申请地址：platform.deepseek.com'],
      onClick: () => { this.game.ui.hideInput(); this.game.ui.open(new LocalAIKeyScreen(this.game, this)); },
    });
    return r;
  };
  const compDraw = CompanionScreen.prototype.drawExtra;
  CompanionScreen.prototype.drawExtra = function (ui) {
    if (!local() || !Companion.status || !Companion.status.local) return compDraw.call(this, ui);
    const c = ui.ctx, cx = ui.w / 2, st = Companion.status;
    if (!Account.loggedIn) { Font.center(c, '登录后才能使用 AI 伙伴', cx, 50, '#A0A0A0'); return; }
    Font.center(c, fitText(`${Companion.name}：会聊天、懂你在游戏里做什么的 AI 小伙伴`, ui.w - 8), cx, 34, '#7FE3FF');
    if (st.key) Font.center(c, '本机模式：用你自己的 DeepSeek 密钥聊天（费用记在你的账户上）', cx, 50, '#55FF55');
    else Font.center(c, '还没有填 API Key：点下面的「密钥…」填入你自己的 DeepSeek 密钥', cx, 50, '#FF8080');
    Font.center(c, '密钥只保存在 game/saves/ai.json，不经过任何服务器', cx, 64, '#A0A0A0');
    if (st.memory) Font.center(c, fitText('记得：' + st.memory, ui.w - 16), cx, 78, '#C0C0C0');
    this.drawFields(ui);
  };

  // ---- 多人游戏：云端房间换成局域网房间 ----
  const mpLayout = MultiplayerScreen.prototype.layout;
  MultiplayerScreen.prototype.layout = function (...a) {
    const r = mpLayout.apply(this, a);
    if (!local()) return r;
    const u = this.game.ui, cx = u.w / 2;
    this.widgets = this.widgets.filter((w) => !['创建房间', '我的房间', '直接连接（局域网）'].includes(String(w.label)));
    this.widgets = this.widgets.filter((w) => !(String(w.label).startsWith('直接连接')));
    this.widgets.push({
      x: cx - 152, y: u.h - 52, w: 150, h: 20, gold: true, label: '局域网联机说明',
      tip: ['不用云端房间：同一个 Wi-Fi 下直接连'],
      onClick: () => this.say('局域网联机：进入一个单人世界，按 Esc → 开房间，把邀请码发给朋友；朋友打开你的局域网地址，在这里输入邀请码。'),
    });
    return r;
  };
  const mpDraw = MultiplayerScreen.prototype.drawExtra;
  MultiplayerScreen.prototype.drawExtra = function (ui) {
    if (!local()) return mpDraw.call(this, ui);
    const c = ui.ctx, cx = ui.w / 2, n = this.rows(), list = this.list || [];
    const nt = this.note; this.note = ''; this.drawFields(ui); this.note = nt;
    if (typeof Account !== 'undefined' && Account.loggedIn) { Font.draw(c, '你的名字', cx - 152, 31, '#A0A0A0'); Font.draw(c, fitText(Account.name, 146), cx - 150, 48, '#FFFFFF'); }
    Font.draw(c, '局域网房间' + (list.length ? `（${list.length}）` : ''), cx - 152, 69, '#FFFFFF');
    if (this.maint) Font.draw(c, this.maint, cx - 80, 69, '#FF5555');
    if (!this.list) Font.center(c, '正在读取…', cx, 100, '#A0A0A0');
    else if (!list.length) Font.center(c, '离线版没有公开房间：进世界后按 Esc → 开房间', cx, 100, '#A0A0A0');
    list.slice(this.page * n, this.page * n + n).forEach((r, i) => {
      const y = 84 + i * 24, run = r.state !== 'stopped';
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(cx - 152, y, 254, 20);
      Font.draw(c, fitText(r.name, 248), cx - 149, y + 2, '#FFFFFF');
      const st = run ? `${r.players}/${r.max} 人 · ${GM_CN[r.gamemode] || ''} · ${roomAge(r.started)}` : `休息中 · 最多 ${r.max} 人 · ${GM_CN[r.gamemode] || ''}`;
      Font.draw(c, fitText(`房主 ${r.owner} · ${st}`, 248), cx - 149, y + 11, run ? '#90C890' : '#909090');
    });
    if (this.note) Font.center(c, fitText(this.note, ui.w - 8), cx, ui.h - 62, this.noteColor);
  };
  // 邀请码只找局域网房间，不再去连云端房间
  const mpSubmit = MultiplayerScreen.prototype.submit;
  MultiplayerScreen.prototype.submit = async function (...a) {
    if (!local()) return mpSubmit.apply(this, a);
    const code = String(this.code || '').replace(/[^A-Za-z0-9]/g, '');
    if (code.length < 4) { this.say('输入朋友给你的邀请码', true); this.focus('code'); return; }
    try {
      const j = await RoomService.api('/api/p2p/has?code=' + encodeURIComponent(code));
      if (j.has) { joinLocalRoom(this.game, code, this); return; }
    } catch (e) { }
    this.say('没有找到这个局域网房间：确认房主开着房间，并且你们在同一个 Wi-Fi', true);
  };
})();
