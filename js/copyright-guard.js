// OpusMC 版权保护提示：仅在页面被搬运/镜像到非官方域名或被嵌入他人网页时显示。
// 正常在官方地址游玩时本脚本不显示任何内容。
(function () {
  var host = (location.hostname || '').toLowerCase();
  var official = /(^|\.)opusmc\.chenan\.eu\.cc$/.test(host) || host === 'localhost' || host === '127.0.0.1' || host === '' || /\.github\.io$/.test(host) || location.protocol === 'file:';
  var framed = false; try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (official && !framed) return;
  function show() {
    var d = document.createElement('div');
    d.id = 'opusmc-copyright-block';
    d.setAttribute('style', 'position:fixed;inset:0;z-index:2147483647;background:rgba(10,0,0,0.96);color:#fff;font-family:"Microsoft YaHei",sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box;');
    d.innerHTML = '<div style="font-size:clamp(22px,5vw,44px);font-weight:900;color:#ff3344;letter-spacing:2px;text-shadow:0 0 18px #ff0000;">⛔ 未经授权 禁止搬运 ⛔</div>' +
      '<div style="margin-top:22px;font-size:clamp(15px,3vw,22px);line-height:1.9;max-width:760px;">' +
      '<b>本游戏（OpusMC「烦人的村民」还原项目）的代码、模型、贴图、材质包及整理内容受著作权法保护。</b><br>' +
      '禁止搬运、镜像、转载、二次分发、拆包复用或用于商业用途。<br>' +
      '<span style="color:#ffcc33;">未经许可搬运、传播并获利的，可能构成侵犯著作权，情节严重的将被追究刑事责任，面临牢狱之灾。</span><br>' +
      '如果你是玩家：请访问官方地址游玩 → <b style="color:#66ccff;">https://opusmc.chenan.eu.cc/</b>' +
      '</div>' +
      '<div style="margin-top:26px;font-size:12px;opacity:.55;">© OpusMC 烦人的村民还原项目 · 原创整理，保留所有权利</div>';
    (document.body || document.documentElement).appendChild(d);
    try { document.documentElement.style.overflow = 'hidden'; } catch (e) { }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
