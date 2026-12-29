/* 合议侦探 · 360° 全景层（three.js 第一人称视角，无实体渲染） */
(function (global) {
  'use strict';

  const FOV = 75;
  const SPHERE_RADIUS = 50;
  const PITCH_LIMIT = 80;
  const ROT_DEG_PER_PX = 0.16;
  const NODE_FADE_MS = 300;
  const ROLE_MARK = { inspector: '警', forensic: '医', expert: '鉴', reporter: '访' };

  let three = null;
  let threePromise = null;
  let panoDataPromise = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let geometry = null;
  let currentMesh = null;
  let fade = null;
  const textureCache = new Map();

  let root = null;
  let canvas = null;
  let layer = null;
  let loadingEl = null;
  let stageEl = null;
  let currentLocation = null;
  let currentState = null;
  let currentRoles = [];
  let onHotspotTap = null;
  let onFallback = null;

  let mountedLocationId = null;
  let activeNodeId = null;
  let pins = [];
  let yaw = 0;
  let pitch = 0;
  let velYaw = 0;
  let velPitch = 0;
  let drag = null;
  let rafId = 0;
  let dirty = false;
  let ready = false;
  let mountSeq = 0;
  let nodeSeq = 0;
  let mountPromise = null;
  let resizeObs = null;
  let listeners = [];

  const forwardVec = { x: 0, y: 0, z: -1 };
  let tmpVec = null;

  function isReducedMotion() {
    try {
      return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function wrapYaw(v) {
    let n = v % 360;
    if (n > 180) n -= 360;
    if (n < -180) n += 360;
    return n;
  }
  function clampPitch(v) { return clamp(v, -PITCH_LIMIT, PITCH_LIMIT); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const SCRIPT_SRC = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';

  function vendorUrl(rel) {
    try {
      if (SCRIPT_SRC) return new URL(rel, SCRIPT_SRC).href;
    } catch (e) {}
    try {
      return new URL(rel, global.location ? global.location.href : '').href;
    } catch (e2) { return rel; }
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () {
        if (s.parentNode) s.parentNode.removeChild(s);
        reject(new Error('script-load-failed'));
      };
      document.head.appendChild(s);
    });
  }

  // file:// 下浏览器禁止动态 import 与本地图片上传 WebGL 贴图，故经典构建 + data URL 映射
  function loadThree() {
    if (three) return Promise.resolve(three);
    if (!threePromise) {
      threePromise = loadScript(vendorUrl('vendor/three.global.js')).then(function () {
        if (global.THREE && global.THREE.WebGLRenderer) {
          three = global.THREE;
          return three;
        }
        throw new Error('three-global-missing');
      }).catch(function () {
        return import('./vendor/three.module.js').then(function (mod) {
          three = mod;
          return mod;
        });
      }).catch(function (err) {
        threePromise = null;
        throw err;
      });
    }
    return threePromise;
  }

  function loadPanoData() {
    if (global.CD_PANO_DATA) return Promise.resolve(global.CD_PANO_DATA);
    if (!(global.location && global.location.protocol === 'file:')) return Promise.resolve(null);
    if (!panoDataPromise) {
      panoDataPromise = loadScript(vendorUrl('assets/case-002/pano/pano-data.js')).then(function () {
        return global.CD_PANO_DATA || {};
      }, function () {
        panoDataPromise = null;
        return {};
      });
    }
    return panoDataPromise;
  }

  function nodesOf(loc) {
    if (!loc || !loc.panorama || !Array.isArray(loc.panorama.nodes)) return [];
    return loc.panorama.nodes;
  }
  function nodeById(loc, id) {
    return nodesOf(loc).find(function (n) { return n.id === id; }) || null;
  }
  function walksOf(loc) {
    if (!loc || !loc.panorama || !Array.isArray(loc.panorama.walks)) return [];
    return loc.panorama.walks;
  }

  function applyOptions(options) {
    currentLocation = options.location || null;
    currentState = options.state || null;
    currentRoles = Array.isArray(options.roles) ? options.roles.slice() : [];
    onHotspotTap = typeof options.onHotspotTap === 'function' ? options.onHotspotTap : null;
    onFallback = typeof options.onFallback === 'function' ? options.onFallback : null;
  }

  function track(el, type, fn, opts) {
    if (!el) return;
    el.addEventListener(type, fn, opts);
    listeners.push({ el: el, type: type, fn: fn, opts: opts });
  }

  function clearListeners() {
    for (let i = listeners.length - 1; i >= 0; i--) {
      const l = listeners[i];
      try { l.el.removeEventListener(l.type, l.fn, l.opts); } catch (e) {}
    }
    listeners = [];
  }

  function disposeInternal() {
    if (rafId) {
      try { global.cancelAnimationFrame(rafId); } catch (e) {}
      rafId = 0;
    }
    if (resizeObs) {
      try { resizeObs.disconnect(); } catch (e) {}
      resizeObs = null;
    }
    clearListeners();
    if (scene) {
      scene.children.slice().forEach(function (obj) {
        if (obj && obj.material) {
          try { obj.material.dispose(); } catch (e) {}
        }
      });
    }
    textureCache.forEach(function (tex) {
      try { tex.dispose(); } catch (e) {}
    });
    textureCache.clear();
    if (geometry) {
      try { geometry.dispose(); } catch (e) {}
      geometry = null;
    }
    if (renderer) {
      try { renderer.dispose(); } catch (e) {}
      try { if (renderer.forceContextLoss) renderer.forceContextLoss(); } catch (e) {}
      renderer = null;
    }
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
    canvas = null;
    layer = null;
    loadingEl = null;
    stageEl = null;
    scene = null;
    camera = null;
    currentMesh = null;
    fade = null;
    pins = [];
    ready = false;
    dirty = false;
    drag = null;
    velYaw = 0;
    velPitch = 0;
    activeNodeId = null;
    tmpVec = null;
    forwardVec.x = 0; forwardVec.y = 0; forwardVec.z = -1;
  }

  function unmount() {
    mountSeq++;
    nodeSeq++;
    disposeInternal();
    mountedLocationId = null;
    mountPromise = null;
    currentLocation = null;
    currentState = null;
    currentRoles = [];
    onHotspotTap = null;
    onFallback = null;
  }

  function failMount(seq, reason) {
    if (seq !== mountSeq) return false;
    const cb = onFallback;
    disposeInternal();
    mountedLocationId = null;
    mountPromise = null;
    if (typeof cb === 'function') {
      try { cb(reason || 'unavailable'); } catch (e) {}
    }
    return false;
  }

  function loadTexture(node) {
    if (!node || !node.image) return Promise.reject(new Error('missing-image'));
    const cacheKey = node.image;
    if (textureCache.has(cacheKey)) return Promise.resolve(textureCache.get(cacheKey));
    const seq = mountSeq;
    return loadPanoData().then(function (dataMap) {
      if (seq !== mountSeq) return null;
      const src = (dataMap && dataMap[cacheKey]) || cacheKey;
      return new Promise(function (resolve, reject) {
        let loader;
        try {
          loader = new three.TextureLoader();
        } catch (e) { reject(e); return; }
        loader.load(src, function (tex) {
          if (seq !== mountSeq) {
            try { tex.dispose(); } catch (e) {}
            resolve(null);
            return;
          }
          tex.colorSpace = three.SRGBColorSpace;
          tex.wrapS = three.ClampToEdgeWrapping;
          tex.wrapT = three.ClampToEdgeWrapping;
          tex.minFilter = three.LinearFilter;
          tex.magFilter = three.LinearFilter;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;
          textureCache.set(cacheKey, tex);
          resolve(tex);
        }, undefined, function (err) {
          if (seq !== mountSeq) { resolve(null); return; }
          reject(err || new Error('texture-load-failed'));
        });
      });
    });
  }

  function makeMesh(tex, opacity) {
    const mat = new three.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: opacity,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    const mesh = new three.Mesh(geometry, mat);
    mesh.rotation.y = -Math.PI / 2;
    mesh.frustumCulled = false;
    return mesh;
  }

  function finishFade() {
    if (!fade) return;
    const f = fade;
    fade = null;
    if (f.from) {
      if (scene) scene.remove(f.from);
      if (f.from.material) {
        try { f.from.material.dispose(); } catch (e) {}
      }
    }
    if (f.to && f.to.material) {
      f.to.material.opacity = 1;
      f.to.renderOrder = 0;
    }
  }

  function replaceCurrentMesh(tex) {
    if (currentMesh) {
      if (scene) scene.remove(currentMesh);
      if (currentMesh.material) {
        try { currentMesh.material.dispose(); } catch (e) {}
      }
    }
    currentMesh = makeMesh(tex, 1);
    if (scene) scene.add(currentMesh);
  }

  function startNodeFade(tex) {
    finishFade();
    const oldMesh = currentMesh;
    const nextMesh = makeMesh(tex, 0);
    nextMesh.renderOrder = 2;
    if (scene) scene.add(nextMesh);
    currentMesh = nextMesh;
    if (!oldMesh || isReducedMotion()) {
      if (oldMesh) {
        if (scene) scene.remove(oldMesh);
        if (oldMesh.material) {
          try { oldMesh.material.dispose(); } catch (e) {}
        }
      }
      nextMesh.material.opacity = 1;
      nextMesh.renderOrder = 0;
      return;
    }
    fade = { from: oldMesh, to: nextMesh, start: performance.now(), dur: NODE_FADE_MS };
  }

  function bindRootEvents() {
    track(root, 'click', function (e) {
      const spot = e.target && e.target.closest ? e.target.closest('.pano-spot') : null;
      if (!spot) return;
      if (typeof onHotspotTap === 'function') {
        e.preventDefault();
        e.stopPropagation();
        const id = spot.getAttribute('data-hotspot');
        if (id) onHotspotTap(id);
      }
    });
  }

  function onPointerDown(e) {
    if (!ready) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag) return;
    drag = {
      id: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: performance.now()
    };
    velYaw = 0;
    velPitch = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (root) root.classList.add('is-dragging');
    if (e.preventDefault) e.preventDefault();
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    if (!dx && !dy) return;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastT = performance.now();
    yaw = wrapYaw(yaw + dx * ROT_DEG_PER_PX);
    pitch = clampPitch(pitch + dy * ROT_DEG_PER_PX);
    velYaw = clamp(dx * ROT_DEG_PER_PX * 0.72, -9, 9);
    velPitch = clamp(dy * ROT_DEG_PER_PX * 0.72, -9, 9);
    requestRender();
    if (e.preventDefault) e.preventDefault();
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const idle = performance.now() - drag.lastT;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    drag = null;
    if (root) root.classList.remove('is-dragging');
    if (idle > 80 || isReducedMotion()) {
      velYaw = 0;
      velPitch = 0;
    }
    requestRender();
  }

  function onPointerCancel(e) {
    if (!drag || e.pointerId !== drag.id) return;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    drag = null;
    velYaw = 0;
    velPitch = 0;
    if (root) root.classList.remove('is-dragging');
    requestRender();
  }

  function onResize() {
    resizeNow();
    requestRender();
  }

  function onVisibilityChange() {
    if (document.hidden) {
      if (rafId) {
        try { global.cancelAnimationFrame(rafId); } catch (e) {}
        rafId = 0;
      }
      return;
    }
    requestRender();
  }

  function bindViewEvents() {
    track(canvas, 'pointerdown', onPointerDown);
    track(canvas, 'pointermove', onPointerMove);
    track(canvas, 'pointerup', onPointerUp);
    track(canvas, 'pointercancel', onPointerCancel);
    track(canvas, 'webglcontextlost', function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (typeof onFallback === 'function') onFallback('context-lost');
    });
    track(global, 'resize', onResize);
    track(document, 'visibilitychange', onVisibilityChange);
    if (typeof global.ResizeObserver !== 'undefined' && root) {
      resizeObs = new global.ResizeObserver(function () {
        resizeNow();
        requestRender();
      });
      resizeObs.observe(root);
    }
  }

  function resizeNow() {
    if (!renderer || !camera || !root) return;
    const box = (stageEl || root).getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width || root.clientWidth || 320));
    const h = Math.max(1, Math.round(box.height || root.clientHeight || 180));
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function setPinVisible(el, visible) {
    if (!el) return;
    if (visible) {
      if (!el.classList.contains('is-visible')) el.classList.add('is-visible');
      el.removeAttribute('tabindex');
      el.removeAttribute('aria-hidden');
    } else {
      if (el.classList.contains('is-visible')) el.classList.remove('is-visible');
      el.setAttribute('tabindex', '-1');
      el.setAttribute('aria-hidden', 'true');
    }
  }

  function buildSpot(h) {
    const searched = !!(currentState && currentState.searched && currentState.searched[h.id]);
    const role = h.role || null;
    const roleOk = !role || !currentRoles.length || currentRoles.indexOf(role) >= 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotspot pano-spot' + (searched ? ' is-searched' : '') + (role ? ' has-role' : '');
    btn.setAttribute('data-act', 'open-hotspot');
    btn.setAttribute('data-hotspot', h.id);
    if (role) btn.setAttribute('data-role', role);
    if (roleOk) btn.setAttribute('data-role-ok', '1');
    btn.setAttribute('aria-label', h.name + (searched ? '（已搜查）' : ''));
    btn.title = h.name;
    btn.innerHTML = '<span class="hotspot-ring"></span>'
      + '<span class="hotspot-core">' + (searched ? '✓' : (role ? (ROLE_MARK[role] || '案') : '查')) + '</span>'
      + '<span class="hotspot-label">' + esc(h.name) + '</span>';
    return btn;
  }

  function buildWalk(w) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pano-walk';
    btn.setAttribute('data-act', 'pano-walk');
    btn.setAttribute('data-node', w.to || '');
    btn.setAttribute('data-pano-walk', w.id || '');
    btn.setAttribute('aria-label', w.label || '场景内走动');
    btn.innerHTML = '<span class="pano-walk-ico" aria-hidden="true">↗</span>'
      + '<span class="pano-walk-text">' + esc(w.label || '走近') + '</span>';
    return btn;
  }

  function rebuildOverlay() {
    if (!layer || !currentLocation || !activeNodeId) return;
    layer.innerHTML = '';
    pins = [];
    const frag = document.createDocumentFragment();
    const loc = currentLocation;
    (loc.hotspots || []).forEach(function (h) {
      if (!h.pano || h.pano.node !== activeNodeId) return;
      const btn = buildSpot(h);
      setPinVisible(btn, false);
      frag.appendChild(btn);
      pins.push({ el: btn, yaw: Number(h.pano.yaw) || 0, pitch: Number(h.pano.pitch) || 0, node: activeNodeId, kind: 'hotspot' });
    });
    walksOf(loc).forEach(function (w) {
      if (!w || w.from !== activeNodeId) return;
      const btn = buildWalk(w);
      setPinVisible(btn, false);
      frag.appendChild(btn);
      pins.push({ el: btn, yaw: Number(w.yaw) || 0, pitch: Number(w.pitch) || 0, node: activeNodeId, kind: 'walk' });
    });
    layer.appendChild(frag);
  }

  function requestRender() {
    if (!renderer || !scene || !camera) return;
    dirty = true;
    if (document.hidden) return;
    if (!rafId) rafId = global.requestAnimationFrame(frame);
  }

  function updateCameraAndProjection() {
    if (!camera || !root || !three) return;
    const RAD = Math.PI / 180;
    camera.rotation.y = yaw * RAD;
    camera.rotation.x = pitch * RAD;
    camera.rotation.z = 0;
    camera.updateMatrixWorld(true);
    forwardVec.x = 0; forwardVec.y = 0; forwardVec.z = -1;
    camera.getWorldDirection(tmpVec);
    forwardVec.x = tmpVec.x; forwardVec.y = tmpVec.y; forwardVec.z = tmpVec.z;

    const w = Math.max(1, root.clientWidth || 1);
    const h = Math.max(1, root.clientHeight || 1);
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i];
      if (pin.node !== activeNodeId) { setPinVisible(pin.el, false); continue; }
      const yr = pin.yaw * RAD;
      const pr = pin.pitch * RAD;
      const cosP = Math.cos(pr);
      const dx = -Math.sin(yr) * cosP;
      const dy = Math.sin(pr);
      const dz = -Math.cos(yr) * cosP;
      const dot = dx * forwardVec.x + dy * forwardVec.y + dz * forwardVec.z;
      if (dot <= 0.06) { setPinVisible(pin.el, false); continue; }
      tmpVec.set(dx * SPHERE_RADIUS, dy * SPHERE_RADIUS, dz * SPHERE_RADIUS).project(camera);
      if (tmpVec.z < -1 || tmpVec.z > 1) { setPinVisible(pin.el, false); continue; }
      const sx = (tmpVec.x * 0.5 + 0.5) * w;
      const sy = (-tmpVec.y * 0.5 + 0.5) * h;
      const inside = sx > -28 && sx < w + 28 && sy > -28 && sy < h + 28;
      if (!inside) { setPinVisible(pin.el, false); continue; }
      pin.el.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) translate(-50%,-50%)';
      setPinVisible(pin.el, true);
    }
  }

  function frame(now) {
    rafId = 0;
    if (!renderer || !scene || !camera) return;
    if (document.hidden) { dirty = false; return; }
    dirty = false;
    let keep = false;
    if (!drag && !isReducedMotion() && (Math.abs(velYaw) > 0.03 || Math.abs(velPitch) > 0.03)) {
      yaw = wrapYaw(yaw + velYaw);
      pitch = clampPitch(pitch + velPitch);
      velYaw *= 0.92;
      velPitch *= 0.92;
      if (Math.abs(velYaw) < 0.03) velYaw = 0;
      if (Math.abs(velPitch) < 0.03) velPitch = 0;
      keep = true;
    }
    if (fade) {
      const t = isReducedMotion() ? 1 : Math.min(1, (now - fade.start) / fade.dur);
      if (!isReducedMotion()) {
        const e = t * t * (3 - 2 * t);
        if (fade.from && fade.from.material) fade.from.material.opacity = 1 - e;
        if (fade.to && fade.to.material) fade.to.material.opacity = e;
      }
      if (t >= 1) finishFade();
      else keep = true;
    }
    updateCameraAndProjection();
    renderer.render(scene, camera);
    if (keep || dirty) {
      if (dirty) dirty = false;
      if (!rafId) rafId = global.requestAnimationFrame(frame);
    }
  }

  function initThree(seq, loc) {
    return loadThree().then(function (T) {
      if (seq !== mountSeq || !root) return false;
      tmpVec = new T.Vector3();
      let gl = null;
      try {
        const attrs = { alpha: false, antialias: false, depth: true, stencil: true, powerPreference: 'default' };
        gl = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
      } catch (err) {
        gl = null;
      }
      if (!gl) return failMount(seq, 'webgl');
      try {
        renderer = new T.WebGLRenderer({ canvas: canvas, context: gl, antialias: false, alpha: false, powerPreference: 'default' });
      } catch (err) {
        return failMount(seq, 'webgl');
      }
      renderer.setClearColor(0x0d0b09, 1);
      scene = new T.Scene();
      camera = new T.PerspectiveCamera(FOV, 16 / 9, 0.1, 200);
      camera.position.set(0, 0, 0);
      camera.rotation.order = 'YXZ';
      geometry = new T.SphereGeometry(SPHERE_RADIUS, 60, 40);
      geometry.scale(-1, 1, 1);
      bindViewEvents();
      const nodes = nodesOf(loc);
      if (!nodes.length) return failMount(seq, 'no-nodes');
      const first = nodes[0];
      return loadTexture(first).then(function (tex) {
        if (seq !== mountSeq || !scene) return false;
        if (!tex) return failMount(seq, 'texture');
        activeNodeId = first.id;
        root.setAttribute('data-pano-node', activeNodeId);
        currentMesh = makeMesh(tex, 1);
        scene.add(currentMesh);
        ready = true;
        root.classList.remove('is-loading');
        root.setAttribute('data-pano-ready', '1');
        rebuildOverlay();
        resizeNow();
        requestRender();
        return true;
      }, function () {
        return failMount(seq, 'texture');
      });
    }, function () {
      return failMount(seq, 'import');
    }).catch(function () {
      return failMount(seq, 'init');
    });
  }

  function mount(container, options) {
    if (!container || !options || !options.location) return Promise.resolve(false);
    const loc = options.location;
    if (mountedLocationId === loc.id && root) {
      stageEl = container;
      applyOptions(options);
      if (root.parentNode !== container) container.appendChild(root);
      if (ready) {
        rebuildOverlay();
        resizeNow();
        requestRender();
      }
      return mountPromise || Promise.resolve(ready);
    }
    unmount();
    const seq = ++mountSeq;
    stageEl = container;
    applyOptions(options);
    mountedLocationId = loc.id;
    nodeSeq = 0;
    ready = false;
    yaw = 0;
    pitch = 0;
    velYaw = 0;
    velPitch = 0;
    activeNodeId = null;
    dirty = false;

    root = document.createElement('div');
    root.className = 'pano-root is-loading';
    root.setAttribute('data-pano-root', '');
    root.setAttribute('data-pano-location', loc.id);
    root.setAttribute('data-pano-node', '');
    root.setAttribute('role', 'application');
    root.setAttribute('aria-label', loc.name + ' 360° 全景');

    canvas = document.createElement('canvas');
    canvas.className = 'pano-canvas';
    canvas.setAttribute('aria-label', loc.name + ' 全景画面');

    layer = document.createElement('div');
    layer.className = 'pano-layer';

    loadingEl = document.createElement('div');
    loadingEl.className = 'pano-loading';
    loadingEl.innerHTML = '<span>正在加载全景…</span>';

    root.appendChild(canvas);
    root.appendChild(layer);
    root.appendChild(loadingEl);
    container.appendChild(root);

    bindRootEvents();
    mountPromise = initThree(seq, loc);
    return mountPromise;
  }

  function setNode(nodeId) {
    if (!currentLocation || !three || !ready || !scene) return Promise.resolve(false);
    const node = nodeById(currentLocation, nodeId);
    if (!node) return Promise.resolve(false);
    if (node.id === activeNodeId) return Promise.resolve(true);
    const seq = mountSeq;
    const req = ++nodeSeq;
    if (root) root.classList.add('is-loading');
    return loadTexture(node).then(function (tex) {
      if (seq !== mountSeq || req !== nodeSeq || !scene || !ready) return false;
      if (!tex) return false;
      activeNodeId = node.id;
      if (root) root.setAttribute('data-pano-node', activeNodeId);
      if (isReducedMotion()) replaceCurrentMesh(tex);
      else startNodeFade(tex);
      yaw = 0;
      pitch = 0;
      velYaw = 0;
      velPitch = 0;
      rebuildOverlay();
      resizeNow();
      if (root) root.classList.remove('is-loading');
      requestRender();
      return true;
    }, function () {
      if (seq === mountSeq && req === nodeSeq && root) root.classList.remove('is-loading');
      return false;
    });
  }

  function resetView() {
    yaw = 0;
    pitch = 0;
    velYaw = 0;
    velPitch = 0;
    requestRender();
  }

  global.CDPano = {
    mount: mount,
    unmount: unmount,
    setNode: setNode,
    resetView: resetView
  };
})(window);
