'use strict';
// ---------------------------------------------------------------------------
// 账号与云存档：Supabase（用户名 + 密码，不需要邮箱）
// 直接用 fetch 连 GoTrue（登录 / 注册）和 PostgREST（mc_saves 表存存档），不引入 supabase-js。
//   /auth/v1/token?grant_type=password   用户名+密码登录（邮箱换成 用户名@opus.mc）
//   /rest/v1/rpc/mc_signup               注册（数据库里的函数：建账号、查重名）
//   /rest/v1/mc_saves                    每个账号每个世界一行：meta + 这个世界的全部区块
// 只把玩家的名字和存档发到这个项目；没有任何第三方统计。
// ---------------------------------------------------------------------------
const SUPA = {
  url: 'https://hspmhmtnhirygxnffjgq.supabase.co',
  anon: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhzcG1obXRuaGlyeWd4bmZmamdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NzcwMDQsImV4cCI6MjExMjA1MzAwNH0.WTezrwA9h6yKXH1qvMxi9gij9N55-CZFfwB96ujPoxk',

  st: { token: null, refresh: null, uid: null, name: null, at: 0 },
  lastError: '',

  get loggedIn() { return !!(this.st.token && this.st.uid); },

  init() {
    try {
      const raw = localStorage.getItem('mcjs:supa');
      if (raw) Object.assign(this.st, JSON.parse(raw));
      this.lastUser = localStorage.getItem('mcjs:lastuser') || '';
    } catch (e) { /* 忽略 */ }
    try {
      const self = this;
      setTimeout(function () { try { self.logIp('visit'); } catch (e) { } }, 2500);
      setInterval(function () { try { if (self.loggedIn) self.logIp('heartbeat'); } catch (e) { } }, 10 * 60 * 1000);
    } catch (e) { }
  },
  persist() { try { localStorage.setItem('mcjs:supa', JSON.stringify(this.st)); } catch (e) { /* 忽略 */ } },
  clear() {
    this.st = { token: null, refresh: null, uid: null, name: null, at: 0 };
    try { localStorage.removeItem('mcjs:supa'); } catch (e) { /* 忽略 */ }
  },
  touch() {
    const now = Date.now();
    if (now - (this._touched || 0) < 60000) return;
    this._touched = now; this.st.at = now; this.persist();
  },

  // 有 refresh token 就静默续期；只有真的过期才清空，网络错误不清
  // 登录/访问 IP 记录（写入 mc_ip_logs，用于封禁时追查；失败静默不影响游戏）
  _deviceId() {
    try { let d = localStorage.getItem('mcjs:devid'); if (!d) { d = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); localStorage.setItem('mcjs:devid', d); } return d; } catch (e) { return 'unknown'; }
  },
  async logIp(tag) {
    try {
      if (this._ipLogging) return; this._ipLogging = true;
      let ip = '', country = '';
      try { const r = await fetch('https://api.ipify.org?format=json'); const j = await r.json(); ip = j && j.ip || ''; } catch (e) { }
      if (!ip) { try { const r2 = await fetch('https://api64.ipify.org?format=json'); const j2 = await r2.json(); ip = j2 && j2.ip || ''; } catch (e) { } }
      if (typeof window !== 'undefined' && window.SUPA_PUBLIC_IP) ip = window.SUPA_PUBLIC_IP;
      const row = { username: this.st.name || null, user_id: this.st.uid || null, ip: ip || null, country: country || null, user_agent: (navigator && navigator.userAgent || '').slice(0, 300), device_id: this._deviceId(), page: (tag || location.href || '').slice(0, 300) };
      await fetch(this.url + '/rest/v1/mc_ip_logs', { method: 'POST', headers: { apikey: this.anon, Authorization: 'Bearer ' + (this.st.token || this.anon), 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      this._ipLogging = false;
    } catch (e) { this._ipLogging = false; }
  },
  async restore() {
    if (!this.st.refresh) return false;
    if (this.st.token && Date.now() - this.st.at < 45 * 60 * 1000) return true;
    try { await this.refreshSession(); return true; } catch (e) { return false; }
  },

  async raw(path, opts) {
    opts = opts || {};
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), opts.timeout || 40000);
    try {
      const headers = {
        'apikey': this.anon,
        'Authorization': 'Bearer ' + (opts.token || this.anon),
        'Content-Type': 'application/json',
      };
      if (opts.prefer) headers['Prefer'] = opts.prefer;
      const res = await fetch(this.url + path, {
        method: opts.method || 'GET', signal: ctl.signal, headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
      if (!res.ok) {
        const msg = (data && (data.msg || data.message || data.error_description || data.error || data.hint)) || ('HTTP ' + res.status);
        const err = new Error(msg);
        err.status = res.status; err.data = data;
        throw err;
      }
      return data;
    } finally { clearTimeout(timer); }
  },

  applySession(d) {
    this.st.token = d.access_token;
    this.st.refresh = d.refresh_token;
    this.st.uid = d.user && d.user.id;
    this.st.at = Date.now();
    const meta = (d.user && d.user.user_metadata) || {};
    this.st.meta = meta;
    this.st.name = meta.username || this.st.name || '';
    this.persist();
    if (this.st.name) { this.lastUser = this.st.name; try { localStorage.setItem('mcjs:lastuser', this.st.name); } catch (e) { } }
  },

  async refreshSession() {
    if (!this.st.refresh) throw new Error('登录已过期，请重新登录');
    let d;
    try {
      d = await this.raw('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: this.st.refresh } });
    } catch (e) {
      if (e.status === 400 || e.status === 401 || e.status === 403) { this.clear(); throw new Error('登录已过期，请重新登录'); }
      throw e;
    }
    this.applySession(d);
  },

  // 带登录态的请求：401 先续期再重试一次
  async authed(path, opts) {
    opts = Object.assign({}, opts, { token: this.st.token });
    try { const r = await this.raw(path, opts); this.touch(); return r; }
    catch (e) {
      if (e.status === 401 && this.st.refresh) {
        await this.refreshSession();
        const r = await this.raw(path, Object.assign({}, opts, { token: this.st.token }));
        this.touch();
        return r;
      }
      throw e;
    }
  },

  async signup(username, password) {
    const name = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,16}$/.test(name)) throw new Error('用户名需要 3-16 位，只能用小写字母、数字或下划线');
    if (String(password || '').length < 6) throw new Error('密码至少 6 位');
    const r = await this.raw('/rest/v1/rpc/mc_signup', { method: 'POST', body: { p_username: name, p_password: password } });
    if (!r || !r.ok) throw new Error((r && r.error) || '注册失败（可能这个用户名已经有人用了）');
    await this.login(name, password);
    return r;
  },

  async login(username, password) {
    const name = String(username || '').trim().toLowerCase();
    if (!name) throw new Error('请输入用户名');
    if (!password) throw new Error('请输入密码');
    let d;
    try {
      d = await this.raw('/auth/v1/token?grant_type=password', {
        method: 'POST', body: { email: name + '@opus.mc', password: String(password) },
      });
    } catch (e) {
      if (e.status === 400 || e.status === 401) throw new Error('用户名或密码不对（还没有账号的话先注册）');
      throw e;
    }
    if (!d || !d.access_token) throw new Error('登录失败');
    this.applySession(d);
    try { this.logIp('login'); } catch (e) { }
    return d;
  },

  logout() { this.clear(); this.lastError = ''; },

  // 我是谁：作者身份（mc_admins 白名单）由数据库判断
  async whoami() { if (!this.loggedIn) return null; try { return await this.authed('/rest/v1/rpc/mc_whoami', { method: 'POST', body: {} }); } catch (e) { return null; } },

  // 把外观（皮肤/披风的选择）写进账号的 user_metadata，换设备登录也能带回来
  async setMeta(patch) {
    if (!this.loggedIn) return false;
    const cur = Object.assign({}, this.st.meta || {}, patch || {});
    try {
      await this.authed('/auth/v1/user', { method: 'PUT', body: { data: cur } });
      this.st.meta = cur; this.persist();
      return true;
    } catch (e) { return false; }
  },

  // ---- 云存档 ------------------------------------------------------------------
  encU16(arr) {
    const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    let s = ''; const CH = 0x8000;
    for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    return btoa(s);
  },
  decU16(str) {
    const s = atob(str);
    const len = s.length + (s.length & 1);
    const u8 = new Uint8Array(len);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return new Uint16Array(u8.buffer);
  },
  decU32(str) {
    const s = atob(str);
    const u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return new Uint32Array(u8.buffer);
  },

  // 一个世界的全部区块：键是 'o:cx:cz' / 'n:cx:cz' / 'e:cx:cz'（主世界 / 下界 / 末地）
  async worldChunks(wid) {
    const out = {};
    for (const [d, suf] of [['o', ''], ['n', '~nether'], ['e', '~end']]) {
      const sid = wid + suf;
      let keys;
      try { keys = await DB.chunkKeys(sid); } catch (e) { continue; }
      for (const k of keys) {
        const cx = Math.floor(k / 65536) - 32768, cz = (k % 65536) - 32768;
        let rec; try { rec = await DB.getChunk(sid, cx, cz); } catch (e) { continue; }
        if (!rec || !rec.b || !rec.m) continue;
        const o = { b: this.encU16(rec.b), m: this.encU16(rec.m) };
        if (rec.w && rec.w.length) o.w = this.encU16(rec.w);
        out[d + ':' + cx + ':' + cz] = o;
      }
    }
    return out;
  },

  async upload(meta) {
    if (!this.loggedIn) throw new Error('请先登录');
    if (this.uploading) throw new Error('正在上传，请稍候');
    this.uploading = true;
    try {
      const chunks = await this.worldChunks(meta.id);
      const body = {
        user_id: this.st.uid,
        world_id: meta.id,
        name: meta.name,
        mode: meta.mode,
        meta: Object.assign({}, meta, { cloud: null }),
        chunks,
        version: 'opusmc-2',
        updated_at: new Date().toISOString(),
      };
      await this.authed('/rest/v1/mc_saves?on_conflict=user_id,world_id', {
        method: 'POST', body, prefer: 'resolution=merge-duplicates,return=minimal',
      });
      return { ok: true, size: JSON.stringify(chunks).length, count: Object.keys(chunks).length };
    } finally { this.uploading = false; }
  },

  async listRemote() {
    if (!this.loggedIn) throw new Error('请先登录');
    const rows = await this.authed('/rest/v1/mc_saves?select=world_id,name,mode,updated_at,meta&order=updated_at.desc', {});
    return rows || [];
  },

  async download(wid) {
    const rows = await this.authed('/rest/v1/mc_saves?select=*&world_id=eq.' + encodeURIComponent(wid), {});
    if (!rows || !rows.length) throw new Error('云端没有这个世界');
    const row = rows[0];
    const meta = Object.assign({}, row.meta || {}, { id: wid, name: row.name || (row.meta && row.meta.name) || '云端世界', mode: row.mode || (row.meta && row.meta.mode) || 'survival' });
    const byDim = { o: [], n: [], e: [] }, ch = row.chunks || {};
    for (const k of Object.keys(ch)) {
      const v = ch[k]; if (!v || !v.b || !v.m) continue;
      const p = k.split(':'), d = p[0];
      if (!byDim[d]) continue;
      const rec = { b: this.decU16(v.b), m: this.decU16(v.m) };
      if (v.w) rec.w = this.decU32(v.w);
      byDim[d].push([+p[1], +p[2], rec]);
    }
    await DB.deleteWorld(wid);
    for (const d of ['o', 'n', 'e']) {
      const sid = wid + (d === 'n' ? '~nether' : d === 'e' ? '~end' : '');
      for (let i = 0; i < byDim[d].length; i += 64) await DB.putChunks(sid, byDim[d].slice(i, i + 64));
    }
    await DB.putWorld(meta);
    return meta;
  },

  async removeRemote(wid) {
    if (!this.loggedIn) throw new Error('请先登录');
    await this.authed('/rest/v1/mc_saves?world_id=eq.' + encodeURIComponent(wid), { method: 'DELETE' });
  },
};

SUPA.init();
