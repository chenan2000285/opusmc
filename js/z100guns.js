'use strict';
// 惊变100天：第一人称 3D 枪械模型 + 手持动画（TaCZ 默认枪包的 Bedrock 模型与动画）
// 依赖 js/gunview.js（three.js + @bedrock-viewer/model-viewer，均为 MIT）。
// 模型、动画和贴图在 mods/z100/gun/ 下；z100 枪械物品手持时显示，右键开火 / R 键或潜行+右键换弹时播放动画。
(function () {
  const lib = window.OpusGunLib;
  if (!lib || !lib.THREE || !lib.BedrockModel) return;
  const THREE = lib.THREE, BedrockModel = lib.BedrockModel;
  const BASE = 'mods/z100/gun/';
  const HIDE = 'none', SHOW = 'block';

  let map = null;
  const models = {}, loading = {};
  let canvas = null, renderer = null, scene = null, camera = null, ready = false;
  let curKey = null, playing = null, until = 0;
  let last = performance.now();

  function json(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
  }
  function aspect() { return window.innerWidth / Math.max(1, window.innerHeight); }

  function setup() {
    if (ready) return false;
    const ui = document.getElementById('ui');
    if (!ui || !ui.parentNode || typeof THREE.WebGLRenderer !== 'function') return false;
    canvas = document.createElement('canvas');
    canvas.id = 'gunview';
    canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:1;display:none';
    ui.parentNode.insertBefore(canvas, ui); // 在 #gl 之上、#ui 之下：HUD 仍画在枪的上面
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    } catch (e) { canvas = null; return false; }
    renderer.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 2.2));
    const d1 = new THREE.DirectionalLight(0xffffff, 2.0); d1.position.set(0.6, 1.2, 2); scene.add(d1);
    const d2 = new THREE.DirectionalLight(0xffffff, 1.2); d2.position.set(-1, 0.4, 1); scene.add(d2);
    camera = new THREE.OrthographicCamera(-aspect(), aspect(), 1, -1, 0.01, 100);
    camera.position.set(0, 0, 5);
    ready = true;
    resize();
    window.addEventListener('resize', resize);
    return true;
  }
  function resize() {
    if (!ready) return;
    const a = aspect();
    camera.left = -a; camera.right = a; camera.top = 1; camera.bottom = -1; camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  function loadGun(key) {
    if (models[key]) return Promise.resolve(models[key]);
    if (loading[key]) return loading[key];
    const info = map && map.guns && map.guns[key];
    if (!info) return Promise.resolve(null);
    const p = Promise.all([
      json(BASE + 'gunmodels/' + info.model + '_geo.json'),
      json(BASE + 'animations/' + info.anim + '.animation.json')
    ]).then(function (files) {
      return BedrockModel.load({ geometry: files[0], geometryName: info.geoName, texture: BASE + 'textures/gun/' + info.model + '.png' }).then(function (model) {
        // 归一化：把整把枪放进一个 wrapper，中心归零、按最长边缩到屏幕上合适大小
        const obj = model.object3D;
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3(), center = new THREE.Vector3();
        box.getSize(size); box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        obj.position.sub(center);
        const wrap = new THREE.Group();
        wrap.add(obj);
        wrap.scale.setScalar(1.55 / maxDim);
        wrap.rotation.set(0.03, -0.08, 0);
        wrap.position.set(aspect() * 0.42, -0.40, 0);
        wrap.visible = false;
        scene.add(wrap);
        try { model.material.side = THREE.DoubleSide; model.material.alphaTest = 0.05; } catch (e) { }
        const rec = { model: model, wrap: wrap, info: info };
        rec.idle = BedrockModel.loadAnimationClip(files[1], info.idle);
        rec.shoot = info.shoot ? BedrockModel.loadAnimationClip(files[1], info.shoot) : null;
        rec.reload = info.reload ? BedrockModel.loadAnimationClip(files[1], info.reload) : null;
        model.playAnimation(rec.idle);
        models[key] = rec;
        delete loading[key];
        return rec;
      });
    });
    loading[key] = p;
    p.catch(function (e) { console.warn('[z100 guns] ' + key, e); delete loading[key]; });
    return p;
  }

  function heldGun(g) {
    if (!g || g.state !== 'play' || !g.player || !g.player.inv) return null;
    if (g.perspective !== 0 || g.mode === 'spectator' || g.sleeping || g.player.deathTime > 0) return null;
    if (g.ui && g.ui.screen) return null;
    const st = g.player.inv.held;
    if (!st || !map || typeof ITEMS === 'undefined') return null;
    const def = ITEMS[st.id];
    return def && def.key && map.guns[def.key] ? def.key : null;
  }

  function backToIdle(rec) {
    if (rec.shoot) try { rec.model.stopAnimation(rec.info.shoot); } catch (e) { }
    if (rec.reload) try { rec.model.stopAnimation(rec.info.reload); } catch (e) { }
    try { rec.model.playAnimation(rec.idle); } catch (e) { }
  }
  function fireAnim(rec) {
    if (!rec || !rec.shoot) return;
    const now = performance.now();
    try { rec.model.stopAnimation(rec.info.idle); } catch (e) { }
    try { rec.model.playAnimation(rec.shoot, { fadeInSeconds: 0.02 }); } catch (e) { }
    playing = 'shoot';
    until = now + Math.max(120, (rec.shoot.length || 0.5) * 1000);
  }
  function reloadAnim(rec) {
    if (!rec || !rec.reload) return;
    const now = performance.now();
    if (rec.shoot) try { rec.model.stopAnimation(rec.info.shoot); } catch (e) { }
    try { rec.model.stopAnimation(rec.info.idle); } catch (e) { }
    try { rec.model.playAnimation(rec.reload, { fadeInSeconds: 0.05 }); } catch (e) { }
    playing = 'reload';
    until = now + Math.max(200, (rec.reload.length || 1) * 1000);
  }

  // 右键使用 = 游戏调用 Game.prototype.use；潜行时是换弹
  function hookGame() {
    if (typeof Game === 'undefined' || !Game.prototype || Game.prototype.__z100guns) return;
    const orig = Game.prototype.use;
    if (typeof orig !== 'function') return;
    Game.prototype.use = function () {
      try {
        const g = this, key = heldGun(g);
        if (key) {
          const rec = models[key];
          if (rec && rec.wrap.visible) {
            if (g.player.sneaking) reloadAnim(rec); else fireAnim(rec);
          }
        }
      } catch (e) { }
      return orig.apply(this, arguments);
    };
    Game.prototype.__z100guns = true;
    window.addEventListener('keydown', function (e) {
      if (e.code !== 'KeyR' || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
      try {
        const g = window.game, key = g && heldGun(g);
        if (key && models[key] && models[key].wrap.visible) reloadAnim(models[key]);
      } catch (err) { }
    });
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (!ready || !map) return;
    let show = false;
    try {
      const g = window.game;
      const key = heldGun(g);
      if (key) {
        const rec = models[key];
        if (rec) {
          if (curKey !== key) { curKey = key; playing = null; }
          for (const k in models) models[k].wrap.visible = (k === key);
          rec.wrap.position.x = aspect() * 0.42;
          rec.wrap.position.y = -0.40;
          if (canvas.style.display !== SHOW) canvas.style.display = SHOW;
          if (playing && now >= until) { playing = null; backToIdle(rec); }
          const dt = Math.min(0.05, (now - last) / 1000);
          rec.model.update(dt);
          renderer.render(scene, camera);
          show = true;
        } else {
          loadGun(key);
        }
      }
      if (!show) {
        if (canvas.style.display !== HIDE) canvas.style.display = HIDE;
        curKey = null; playing = null;
      }
    } catch (e) { if (canvas && canvas.style.display !== HIDE) canvas.style.display = HIDE; }
    last = now;
  }

  setup();
  json(BASE + 'gunmap.json').then(function (m) {
    map = m;
    hookGame();
    requestAnimationFrame(tick);
  }).catch(function (e) { console.warn('[z100 guns] 无法加载 gunmap', e); });
})();
