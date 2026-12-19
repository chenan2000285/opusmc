// OpusMC 永久封禁拦截：访问时上报 IP/设备，并调用 mc_is_blocked 判断；命中则全屏封禁、内容不再显示
(function () {
  var SUPA_URL = 'https://hspmhmtnhirygxnffjgq.supabase.co';
  var ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhzcG1obXRuaGlyeWd4bmZmamdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NzcwMDQsImV4cCI6MjExMjA1MzAwNH0.WTezrwA9h6yKXH1qvMxi9gij9N55-CZFfwB96ujPoxk';
  function devId() {
    try { var d = localStorage.getItem('mcjs:devid'); if (!d) { d = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); localStorage.setItem('mcjs:devid', d); } return d; } catch (e) { return ''; }
  }
  function block() {
    try { document.documentElement.innerHTML = '<head><title>已被封禁</title></head><body style="margin:0;background:#0a0000;color:#fff;font-family:Microsoft YaHei,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;text-align:center;padding:20px;box-sizing:border-box"><div style="font-size:clamp(26px,6vw,54px);font-weight:900;color:#ff3344;text-shadow:0 0 18px #f00">⛔ 你已被永久封禁 ⛔</div><div style="margin-top:20px;font-size:clamp(14px,3vw,20px);line-height:1.8">该账号及关联设备/IP 已被永久禁止访问 OpusMC<br>封禁不可解除，请勿尝试绕过</div></body>'; } catch (e) { }
    try { window.stop && window.stop(); } catch (e) { }
  }
  var ip = '';
  function check() {
    try {
      var x = new XMLHttpRequest();
      x.open('POST', SUPA_URL + '/rest/v1/rpc/mc_is_blocked', true);
      x.setRequestHeader('apikey', ANON); x.setRequestHeader('Authorization', 'Bearer ' + ANON); x.setRequestHeader('Content-Type', 'application/json');
      x.timeout = 6000;
      x.onload = function () { try { if (x.status >= 200 && x.status < 300 && JSON.parse(x.responseText) === true) block(); } catch (e) { } };
      x.send(JSON.stringify({ p_ip: ip || null, p_device: devId(), p_username: null }));
    } catch (e) { }
  }
  function report() {
    try {
      var x = new XMLHttpRequest();
      x.open('POST', SUPA_URL + '/rest/v1/mc_ip_logs', true);
      x.setRequestHeader('apikey', ANON); x.setRequestHeader('Authorization', 'Bearer ' + ANON); x.setRequestHeader('Content-Type', 'application/json'); x.setRequestHeader('Prefer', 'return=minimal');
      x.timeout = 6000;
      x.onload = function () { check(); };
      var last = '';
      try { last = localStorage.getItem('mcjs:lastuser') || ''; } catch (e) { }
      x.send(JSON.stringify({ username: last || null, ip: ip || null, device_id: devId(), user_agent: (navigator && navigator.userAgent || '').slice(0, 300), page: location.href.slice(0, 300) }));
      setTimeout(check, 1500);
    } catch (e) { }
  }
  try {
    var f = new XMLHttpRequest();
    f.open('GET', 'https://api.ipify.org?format=json', true); f.timeout = 4000;
    f.onload = function () { try { ip = JSON.parse(f.responseText).ip || ''; } catch (e) { } report(); };
    f.onerror = function () { report(); };
    f.send();
    setTimeout(function () { if (!ip) report(); }, 4500);
    setInterval(function () { if (ip) report(); }, 60000);
  } catch (e) { }
})();
