'use strict';
// 惊变100天：第一人称 3D 枪械模型 + 手持动画（TaCZ 默认枪包的 Bedrock 模型与动画）
// 依赖 js/gunview.js（three.js + @bedrock-viewer/model-viewer，均为 MIT）。
// 模型、动画和贴图在 mods/z100/gun/ 下；z100 枪械物品手持时显示，右键开火 / R 键或潜行+右键换弹时播放动画。
// 说明：枪模里的可选配件（扩展弹匣、子弹、弹壳、枪口焰、展开的两脚架等）默认不显示；原版的第一人称手和
// 手持物品（会显示成打火石）在持枪时不再绘制；枪口朝屏幕里侧，摆在屏幕右下，带开火后坐和枪口焰。
(function () {
  const lib = window.OpusGunLib;
  if (!lib || !lib.THREE || !lib.BedrockModel) return;
  const THREE = lib.THREE, BedrockModel = lib.BedrockModel;
  const BASE = 'mods/z100/gun/';
  const HIDE = 'none', SHOW = 'block';

  // 默认不显示的骨骼：扩展 / 额外弹匣、子弹、弹壳、枪口焰、展开的两脚架、手部定位块
  const HIDE_BONE = /(^|_)(bullet|shell|case|round|muzzle_flash)(\d|_|$)|(^|_)head\d*$|(extd|extended|extend|additional|expand|bipod_extended)|^(left|right)hand(_pos)?$|50bmg/i;

  let map = null;
  const models = {}, loading = {};
  let canvas = null, renderer = null, scene = null, camera = null, ready = false;
  let curKey = null, playing = null, until = 0;
  let flashTex = null;
  let recoil = 0;
  let last = performance.now();
  const FOV = 60, DIST = 1.35;
  const halfH = () => DIST * Math.tan(FOV * Math.PI / 360);

  function json(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
  }
  function aspect() { return window.innerWidth / Math.max(1, window.innerHeight); }

  // 圆形枪口焰贴图
  function makeFlash() {
    if (flashTex) return flashTex;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,235,1)');
    g.addColorStop(0.18, 'rgba(255,230,140,0.95)');
    g.addColorStop(0.45, 'rgba(255,150,40,0.55)');
    g.addColorStop(1, 'rgba(255,80,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    flashTex = new THREE.CanvasTexture(c);
    return flashTex;
  }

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
    scene.add(new THREE.AmbientLight(0xffffff, 2.0));
    const d1 = new THREE.DirectionalLight(0xffffff, 2.2); d1.position.set(0.6, 1.2, 2); scene.add(d1);
    const d2 = new THREE.DirectionalLight(0xffffff, 1.1); d2.position.set(-1, 0.4, 1); scene.add(d2);
    camera = new THREE.PerspectiveCamera(FOV, aspect(), 0.02, 50);
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    ready = true;
    resize();
    window.addEventListener('resize', resize);
    return true;
  }
  function resize() {
    if (!ready) return;
    camera.aspect = aspect(); camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  // 只看还在显示的部件，算它们的三维包围盒
  function shownBox(obj) {
    obj.updateWorldMatrix(true, true);
    const box = new THREE.Box3(), tmp = new THREE.Box3();
    obj.traverse(function (o) {
      if (!o.isMesh || !o.geometry) return;
      let p = o, ok = true;
      while (p) { if (p.visible === false) { ok = false; break; } p = p.parent; }
      if (!ok) return;
      tmp.setFromObject(o); box.union(tmp);
    });
    return box;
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
        const obj = model.object3D;
        // 关掉可选配件 / 子弹 / 手部定位块
        const extraHide = (info.hide || []).concat(map.hide || []);
        for (const name of model.bones.keys()) {
          if (HIDE_BONE.test(name) || extraHide.indexOf(name) >= 0) model.setBoneVisible(name, false);
        }
        // 把还在显示的部分居中，按高度缩放到屏幕的合适比例
        const box = shownBox(obj), size = new THREE.Vector3(), center = new THREE.Vector3();
        if (box.isEmpty()) box.setFromObject(obj);
        box.getSize(size); box.getCenter(center);
        obj.position.sub(center);
        const h = Math.max(0.01, size.y), len = Math.max(0.01, size.z), w = Math.max(0.01, size.x);
        // 高度占屏幕约一半；细长的枪稍微再放大一点，短的手枪不至于显得太小
        const targetH = halfH() * 2 * (w + len > h * 1.6 ? 0.60 : 0.52);
        const sc = targetH / h;
        const wrap = new THREE.Group();
        wrap.add(obj);
        wrap.scale.setScalar(sc);
        wrap.rotation.order = 'YXZ';
        wrap.rotation.set(0.045, Math.PI, 0.06); // 朝屏幕里侧（朝前），略微歪一点，像端在手里
        wrap.visible = false;
        scene.add(wrap);
        try { model.material.side = THREE.DoubleSide; model.material.alphaTest = 0.05; } catch (e) { }
        const rec = { model: model, wrap: wrap, info: info, size: size };
        // 枪口焰：挂在枪口定位骨上
        const mz = model.bones.get('muzzle_pos') || model.bones.get('muzzle_flash');
        if (mz) {
          const sm = new THREE.SpriteMaterial({ map: makeFlash(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
          const sp = new THREE.Sprite(sm);
          const k = Math.max(size.x, size.y, size.z) * 0.075;
          sp.scale.set(k, k, 1);
          sp.visible = false;
          mz.object3D.add(sp);
          rec.flash = sp;
        }
        rec.idle = BedrockModel.loadAnimationClip(files[1], info.idle);
        rec.shoot = info.shoot ? BedrockModel.loadAnimationClip(files[1], info.shoot) : null;
        rec.reload = info.reload ? BedrockModel.loadAnimationClip(files[1], info.reload) : null;
        try { model.playAnimation(rec.idle); } catch (e) { }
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
    if (!rec) return;
    recoil = 1;
    if (rec.flash) { rec.flash.visible = true; rec.flash.material.rotation = Math.random() * 6.28; rec.flashUntil = performance.now() + 55; }
    if (!rec.shoot) return;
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
    // 持枪时不再画原版的第一人称手和手持物品（之前会叠出一只大白手和打火石）
    const origHand = Game.prototype.drawHand;
    if (typeof origHand === 'function') {
      Game.prototype.drawHand = function (a, env) {
        try { const key = heldGun(this); if (key && models[key]) return; } catch (e) { }
        return origHand.apply(this, arguments);
      };
    }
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
          if (curKey !== key) { curKey = key; playing = null; recoil = 0; }
          for (const k in models) models[k].wrap.visible = (k === key);
          const dt = Math.min(0.05, (now - last) / 1000);
          const hh = halfH(), r = recoil;
          rec.wrap.position.set(hh * aspect() * 0.42, -hh * 0.46 - r * hh * 0.06, -DIST + r * 0.04);
          rec.wrap.rotation.set(0.045 - r * 0.035, Math.PI, 0.06);
          if (canvas.style.display !== SHOW) canvas.style.display = SHOW;
          if (playing && now >= until) { playing = null; backToIdle(rec); }
          if (rec.flash && rec.flash.visible && now > (rec.flashUntil || 0)) rec.flash.visible = false;
          rec.model.update(dt);
          renderer.render(scene, camera);
          show = true;
        } else {
          loadGun(key);
        }
      }
      if (!show) {
        if (canvas.style.display !== HIDE) canvas.style.display = HIDE;
        curKey = null; playing = null; recoil = 0;
      }
    } catch (e) { if (canvas && canvas.style.display !== HIDE) canvas.style.display = HIDE; }
    if (recoil > 0) recoil = Math.max(0, recoil - 0.10);
    last = now;
  }

  setup();
  json(BASE + 'gunmap.json').then(function (m) {
    map = m;
    hookGame();
    requestAnimationFrame(tick);
  }).catch(function (e) { console.warn('[z100 guns] 无法加载 gunmap', e); });
})();
