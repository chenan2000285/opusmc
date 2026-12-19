'use strict';
// ---------------------------------------------------------------------------
// 本地网络房间（纯前端，不需要任何服务器）：
//  - 同一台设备 / 同一个浏览器里的多个页面，用 BroadcastChannel 互相发现房间；
//  - 房间里的连接仍然是 WebRTC 直连（p2p.js），这里只负责「发现房间」和「交换连接信息」。
// 限制：BroadcastChannel 只在同一个浏览器里有效，同一 Wi-Fi 的另一台手机/电脑看不到这里的房间。
// ---------------------------------------------------------------------------
const LanRooms = (() => {
  const CH = 'opusmc-lan-v1';
  const ME = Math.random().toString(36).slice(2, 10);
  const TTL = 6000;               // 房主 2 秒一次心跳，6 秒没消息就当房间关了
  const rooms = new Map();        // code -> { code, name, owner, players, max, gamemode, at }
  const socks = new Map();        // uid -> socket
  const hosts = new Map();        // code -> host socket
  const peerOf = new Map();       // host socket uid -> Map(peerId -> guest uid)
  let ch = null, hbT = null, hbOn = false, version = 0, watchers = new Set();

  function channel() {
    if (ch) return ch;
    if (typeof BroadcastChannel === 'undefined') return null;
    ch = new BroadcastChannel(CH);
    ch.onmessage = (e) => onMsg(e.data);
    return ch;
  }
  function post(m) { const c = channel(); if (c) { try { c.postMessage(Object.assign({ from: ME, at: Date.now() }, m)); } catch (e) { } } }
  function emit() { version++; for (const f of watchers) { try { f(); } catch (e) { } } }

  function onMsg(m) {
    if (!m || m.from === ME) return;
    if (m.k === 'hb') {
      const old = rooms.get(m.code);
      rooms.set(m.code, { code: m.code, name: m.name, owner: m.owner, players: m.players | 0, max: m.max | 0, gamemode: m.gamemode || 'survival', at: Date.now() });
      if (!old) emit(); else if (old.players !== m.players) emit();
      return;
    }
    if (m.k === 'bye') { if (rooms.delete(m.code)) emit(); return; }
    if (m.k === 'ask') { // 有人要加入：交给这个房间的房主处理
      const h = hosts.get(m.code);
      if (h && h.onmessage) {
        const uid = m.uid, id = ++h._nextPeer;
        const pm = peerOf.get(h._uid) || peerOf.set(h._uid, new Map()).get(h._uid);
        pm.set(id, uid);
        h._guests.set(uid, id);
        post({ k: 'peer', to: uid, id, host: h._hostName, ice: { iceServers: [] } });
        try { h.onmessage({ data: JSON.stringify({ t: 'peer', id, name: m.name || ('Player' + id) }) }); } catch (e) { }
      } else {
        post({ k: 'err', to: m.uid, reason: '房主已经关掉了这个本地房间' });
      }
      return;
    }
    if (m.k === 'sig') {
      const s = socks.get(m.to);
      if (s && s.onmessage) {
        // 房主那边要知道这条信令是谁发的（peer 编号），客人不需要
        let msg = { t: 'signal', data: m.data };
        if (s._isHost) { for (const [uid, id] of s._guests) if (uid === m.from) { msg.from = id; break; } }
        try { s.onmessage({ data: JSON.stringify(msg) }); } catch (e) { }
      }
      return;
    }
    if (m.k === 'err') {
      const s = socks.get(m.to);
      if (s && s.onmessage) { try { s.onmessage({ data: JSON.stringify({ t: 'error', reason: m.reason }) }); } catch (e) { } }
      return;
    }
    if (m.k === 'peer') { // 房主通知某个客人「你可以连了」
      const s = socks.get(m.to);
      if (s && s.onmessage) { try { s.onmessage({ data: JSON.stringify({ t: 'joined', host: m.host, ice: m.ice }) }); } catch (e) { } }
      return;
    }
    if (m.k === 'gone') {
      const s = socks.get(m.to);
      if (s && s.onmessage) { try { s.onmessage({ data: JSON.stringify({ t: 'closed' }) }); } catch (e) { } }
    }
  }

  // 房间列表（给多人游戏界面用）：只留还活着的
  function list() {
    channel();
    const now = Date.now(), out = [];
    for (const [code, r] of rooms) { if (now - r.at > TTL) rooms.delete(code); else out.push(r); }
    return out;
  }
  // 房间满 / 房主不在
  function alive(code) { channel(); const r = rooms.get(code); return !!(r && Date.now() - r.at <= TTL); }

  // 造一个「像 WebSocket 一样」的信令通道，p2p.js 的 LocalHost / LocalGuest 直接用它
  function socket(role, code, name) {
    // 房间的 host 用一个固定的地址（'host:<code>'），客人才能把信令发给它；客人用随机地址
    const uid = role === 'host' ? 'host:' + code : ME + '-' + Math.random().toString(36).slice(2, 8);
    const s = { readyState: 0, _uid: uid, _nextPeer: 0, _guests: new Map(), _hostName: name || 'Host', _isHost: role === 'host', _code: code, onopen: null, onmessage: null, onclose: null };
    s.send = (raw) => {
      let m; try { m = JSON.parse(raw); } catch (e) { return; }
      if (role === 'host') {
        if (m.t === 'host') {
          hosts.set(code, s);
          s._hostName = m.name || 'Host';
          setTimeout(() => { if (s.onmessage) s.onmessage({ data: JSON.stringify({ t: 'hosted', ice: { iceServers: [] } }) }); }, 0);
          hbT && clearInterval(hbT);
          hbOn = true;
          const hb = () => {
            const g = typeof game !== 'undefined' && game;
            const players = g && g.p2pHost ? g.p2pHost.peers.size + 1 : 1;
            post({ k: 'hb', code, name: s._name || s._hostName, owner: s._hostName, players, max: P2P_MAX, gamemode: (g && g.mode) || 'survival' });
          };
          hb();
          hbT = setInterval(hb, 2000);
        } else if (m.t === 'signal') {
          const uid = (s._guests.get(m.to));
          if (uid) post({ k: 'sig', to: uid, data: m.data });
        } else if (m.t === 'leave') {
          const uid = s._guests.get(m.id);
          if (uid) { s._guests.delete(m.id); post({ k: 'gone', to: uid }); }
        }
      } else {
        if (m.t === 'join') {
          s._guests.set('self', 1);
          post({ k: 'ask', code, uid: s._uid, name: m.name });
        } else if (m.t === 'signal') {
          post({ k: 'sig', to: 'host:' + code, data: m.data, from: s._uid });
        }
      }
    };
    s.close = () => {
      if (s.readyState === 3) return;
      s.readyState = 3;
      if (role === 'host') {
        hosts.delete(code);
        if (!hosts.size) { hbOn = false; hbT && clearInterval(hbT); hbT = null; }
        post({ k: 'bye', code });
        for (const [, uid] of s._guests) post({ k: 'gone', to: uid });
      }
      try { s.onclose && s.onclose(); } catch (e) { }
    };
    // 客人连接时：host 端的 socket 需要把 sig 发给正确的客人（上面用 uid 映射）
    socks.set(s._uid, s);
    setTimeout(() => { if (s.readyState === 0) { s.readyState = 1; try { s.onopen && s.onopen(); } catch (e) { } } }, 0);
    return s;
  }

  // host 端的 socket 收到客户端的信令：p2p.js 发 {t:'signal', to: peerId}；
  // 这里把 host→guest 的信令按 peerId 找到对应客人
  function patchHostSig(s) {
    const orig = s.send;
    s.send = (raw) => {
      let m; try { m = JSON.parse(raw); } catch (e) { return orig(raw); }
      if (m.t === 'signal') {
        const pm = peerOf.get(s._uid), uid = pm && pm.get(m.to);
        if (uid) { post({ k: 'sig', to: uid, data: m.data }); return; }
      }
      orig(raw);
    };
  }

  return {
    supported: typeof BroadcastChannel !== 'undefined',
    list, alive,
    watch(f) { watchers.add(f); return () => watchers.delete(f); },
    get version() { return version; },
    hostSocket(code, name) { const s = socket('host', code, name); patchHostSig(s); return s; },
    guestSocket(code, name) { return socket('guest', code, name); },
  };
})();
