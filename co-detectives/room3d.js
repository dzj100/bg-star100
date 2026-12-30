/* 合议侦探 · 第一人称 3D 房间层（原型） */
(function (global) {
  'use strict';

  const FOV = 70;
  const PITCH_LIMIT = 72;
  const EYE_DEFAULT = 1.6;
  const PLAYER_RADIUS = 0.3;
  const MOVE_SPEED = 2.35;
  const HOTSPOT_REVEAL_DIST = 2.0;
  const ROT_DEG_PER_PX = 0.16;
  const RAD = Math.PI / 180;
  const ROLE_MARK = { inspector: '警', forensic: '医', expert: '鉴', reporter: '访' };
  const MOVE_KEYS = {
    KeyW: 'f', ArrowUp: 'f',
    KeyS: 'b', ArrowDown: 'b',
    KeyA: 'l', ArrowLeft: 'l',
    KeyD: 'r', ArrowRight: 'r'
  };
  const FS_ICON_ENTER = '<svg class="room3d-fs-ico" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const FS_ICON_EXIT = '<svg class="room3d-fs-ico" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const SCRIPT_SRC = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';

  let three = null;
  let threePromise = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let world = null;
  let roomDef = null;
  let bounds = null;
  let colliders = [];
  let eyeHeight = EYE_DEFAULT;

  let root = null;
  let canvas = null;
  let layer = null;
  let loadingEl = null;
  let stickEl = null;
  let stickKnob = null;
  let fullscreenBtn = null;
  let stageEl = null;

  let currentLocation = null;
  let currentState = null;
  let currentCase = null;
  let currentRoles = [];
  let onHotspotTap = null;
  let onPortalTap = null;
  let onFallback = null;

  let mountedLocationId = null;
  let ready = false;
  let mountSeq = 0;
  let mountPromise = null;
  let pins = [];

  const player = { x: 0, z: 0, yaw: 0, pitch: 0, velYaw: 0, velPitch: 0 };
  const keys = { f: 0, b: 0, l: 0, r: 0 };
  const joy = { active: false, id: null, x: 0, y: 0 };

  let drag = null;
  let suppressSpotClickUntil = 0;
  let rafId = 0;
  let lastT = 0;
  let bobPhase = 0;
  let resizeObs = null;
  let listeners = [];
  let tmpVec = null;
  let tmpDir = null;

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

  function getDef(locId) {
    const rooms = global.CD_ROOM3D_ROOMS;
    const def = rooms && locId ? rooms[locId] : null;
    return def && typeof def.build === 'function' ? def : null;
  }

  function applyOptions(options) {
    currentLocation = options.location || null;
    currentState = options.state || null;
    currentCase = options.caseDef || null;
    currentRoles = Array.isArray(options.roles) ? options.roles.slice() : [];
    onHotspotTap = typeof options.onHotspotTap === 'function' ? options.onHotspotTap : null;
    onPortalTap = typeof options.onPortalTap === 'function' ? options.onPortalTap : null;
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

  function disposeWorld() {
    if (world) {
      world.traverse(function (obj) {
        if (!obj) return;
        if (obj.geometry) {
          try { obj.geometry.dispose(); } catch (e) {}
        }
        const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
        mats.forEach(function (mat) {
          if (!mat) return;
          ['map', 'alphaMap', 'emissiveMap', 'lightMap', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach(function (k) {
            if (mat[k] && mat[k].dispose) { try { mat[k].dispose(); } catch (e) {} }
          });
          try { mat.dispose(); } catch (e) {}
        });
      });
    }
    world = null;
    if (scene) {
      try { scene.clear ? scene.clear() : null; } catch (e) {}
    }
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
    exitFullscreenIfActive();
    clearListeners();
    disposeWorld();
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
    stickEl = null;
    stickKnob = null;
    fullscreenBtn = null;
    stageEl = null;
    scene = null;
    camera = null;
    roomDef = null;
    bounds = null;
    colliders = [];
    pins = [];
    ready = false;
    drag = null;
    suppressSpotClickUntil = 0;
    rafId = 0;
    lastT = 0;
    bobPhase = 0;
    keys.f = keys.b = keys.l = keys.r = 0;
    joy.active = false;
    joy.id = null;
    joy.x = 0;
    joy.y = 0;
    player.x = 0; player.z = 0; player.yaw = 0; player.pitch = 0;
    player.velYaw = 0; player.velPitch = 0;
    tmpVec = null;
    tmpDir = null;
  }

  function unmount() {
    mountSeq++;
    disposeInternal();
    mountedLocationId = null;
    mountPromise = null;
    currentLocation = null;
    currentState = null;
    currentCase = null;
    currentRoles = [];
    onHotspotTap = null;
    onPortalTap = null;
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

  function buildSpot(h) {
    const searched = !!(currentState && currentState.searched && currentState.searched[h.id]);
    const role = h.role || null;
    const roleOk = !role || !currentRoles.length || currentRoles.indexOf(role) >= 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotspot room3d-spot' + (searched ? ' is-searched' : '') + (role ? ' has-role' : '');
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

  function portalOpen(p) {
    const doorId = p && p.doorId;
    if (!doorId) return true;
    const G = global.CDG;
    if (!G || !currentCase || !currentState) return true;
    try { return !!G.doorStatus(currentState, currentCase, doorId).open; } catch (e) { return true; }
  }

  function buildPortalSpot(p) {
    const open = portalOpen(p);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotspot room3d-spot room3d-portal' + (open ? ' is-open' : ' is-locked');
    btn.setAttribute('data-act', 'portal');
    btn.setAttribute('data-portal', p.id);
    btn.setAttribute('aria-label', p.name + (open ? '（前往）' : '（尚未解锁）'));
    btn.title = p.name + (open ? ' · 前往' : ' · 需先解锁');
    btn.innerHTML = '<span class="hotspot-ring"></span>'
      + '<span class="hotspot-core">' + (open ? '往' : '锁') + '</span>'
      + '<span class="hotspot-label">' + esc(p.name) + '</span>';
    return btn;
  }

  function portalAnchor(p, anchors) {
    const list = [p.id, 'portal:' + p.id, p.to];
    for (let i = 0; i < list.length; i++) {
      if (anchors[list[i]]) return anchors[list[i]];
    }
    const extra = roomDef && roomDef.portals;
    if (extra && extra[p.id]) return extra[p.id];
    return null;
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

  function rebuildOverlay() {
    if (!layer || !currentLocation || !roomDef || !three) return;
    layer.innerHTML = '';
    pins = [];
    const anchors = roomDef.anchors || {};
    const roomReveal = Number(roomDef.hotspotRevealDist) > 0 ? Number(roomDef.hotspotRevealDist) : HOTSPOT_REVEAL_DIST;
    const frag = document.createDocumentFragment();
    const G = global.CDG;
    (currentLocation.hotspots || []).forEach(function (h) {
      if (G && currentCase && G.hotspotVisible && currentState && !G.hotspotVisible(currentState, currentCase, h)) return;
      const a = anchors[h.id];
      if (!a) return;
      const btn = buildSpot(h);
      setPinVisible(btn, false);
      frag.appendChild(btn);
      pins.push({
        el: btn,
        pos: new three.Vector3(Number(a.x) || 0, Number(a.y) || 0, Number(a.z) || 0),
        revealDist: Number(a.dist) > 0 ? Number(a.dist) : roomReveal
      });
    });
    const portalReveal = Number(roomDef.portalRevealDist) > 0 ? Number(roomDef.portalRevealDist) : Math.max(roomReveal, 2.6);
    (currentLocation.portals || []).forEach(function (p) {
      const a = portalAnchor(p, anchors);
      if (!a) return;
      const btn = buildPortalSpot(p);
      setPinVisible(btn, false);
      frag.appendChild(btn);
      pins.push({
        el: btn,
        pos: new three.Vector3(Number(a.x) || 0, Number(a.y) || 0, Number(a.z) || 0),
        revealDist: Number(a.dist) > 0 ? Number(a.dist) : portalReveal
      });
    });
    layer.appendChild(frag);
  }

  function collides(x, z) {
    if (!bounds) return false;
    if (x < bounds.minX + PLAYER_RADIUS || x > bounds.maxX - PLAYER_RADIUS) return true;
    if (z < bounds.minZ + PLAYER_RADIUS || z > bounds.maxZ - PLAYER_RADIUS) return true;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (x > c.minX - PLAYER_RADIUS && x < c.maxX + PLAYER_RADIUS
        && z > c.minZ - PLAYER_RADIUS && z < c.maxZ + PLAYER_RADIUS) return true;
    }
    return false;
  }

  function movePlayer(dx, dz) {
    const nx = player.x + dx;
    if (!collides(nx, player.z)) player.x = nx;
    const nz = player.z + dz;
    if (!collides(player.x, nz)) player.z = nz;
  }

  function updateCamera(bob) {
    if (!camera) return;
    camera.position.set(player.x, eyeHeight + (bob || 0), player.z);
    camera.rotation.y = player.yaw * RAD;
    camera.rotation.x = player.pitch * RAD;
    camera.rotation.z = 0;
    camera.updateMatrixWorld(true);
  }

  function updatePins() {
    if (!camera || !root || !tmpVec || !tmpDir) return;
    const w = Math.max(1, root.clientWidth || 1);
    const h = Math.max(1, root.clientHeight || 1);
    camera.getWorldDirection(tmpDir);
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i];
      if (pin.revealDist > 0) {
        const hx = pin.pos.x - camera.position.x;
        const hz = pin.pos.z - camera.position.z;
        if (hx * hx + hz * hz > pin.revealDist * pin.revealDist) { setPinVisible(pin.el, false); continue; }
      }
      tmpVec.copy(pin.pos).sub(camera.position);
      const dist = tmpVec.length();
      if (dist < 0.05) { setPinVisible(pin.el, false); continue; }
      tmpVec.multiplyScalar(1 / dist);
      const dot = tmpVec.x * tmpDir.x + tmpVec.y * tmpDir.y + tmpVec.z * tmpDir.z;
      if (dot <= 0.05) { setPinVisible(pin.el, false); continue; }
      tmpVec.copy(pin.pos).project(camera);
      if (tmpVec.z < -1 || tmpVec.z > 1) { setPinVisible(pin.el, false); continue; }
      const sx = (tmpVec.x * 0.5 + 0.5) * w;
      const sy = (-tmpVec.y * 0.5 + 0.5) * h;
      const inside = sx > -26 && sx < w + 26 && sy > -26 && sy < h + 26;
      if (!inside) { setPinVisible(pin.el, false); continue; }
      pin.el.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) translate(-50%,-50%)';
      setPinVisible(pin.el, true);
    }
  }

  function requestRender() {
    if (!renderer || !scene || !camera) return;
    if (document.hidden) return;
    if (!rafId) rafId = global.requestAnimationFrame(frame);
  }

  function frame(now) {
    rafId = 0;
    if (!renderer || !scene || !camera) return;
    if (document.hidden) { lastT = 0; return; }
    const reduced = isReducedMotion();
    const dt = lastT ? clamp((now - lastT) / 1000, 0, 0.05) : 0;
    lastT = now;

    let f = (keys.f ? 1 : 0) - (keys.b ? 1 : 0) - joy.y;
    let s = (keys.r ? 1 : 0) - (keys.l ? 1 : 0) + joy.x;
    const len = Math.sqrt(f * f + s * s);
    if (len > 1) { f /= len; s /= len; }
    const movingInput = len > 0.01;

    if (movingInput && dt > 0) {
      const yr = player.yaw * RAD;
      const dx = (f * -Math.sin(yr) + s * Math.cos(yr)) * MOVE_SPEED * dt;
      const dz = (f * -Math.cos(yr) + s * -Math.sin(yr)) * MOVE_SPEED * dt;
      const ox = player.x;
      const oz = player.z;
      movePlayer(dx, dz);
      if (player.x !== ox || player.z !== oz) {
        if (!reduced) bobPhase += Math.sqrt(dx * dx + dz * dz) * 8;
      }
    }

    let keep = false;
    if (!drag && !reduced && (Math.abs(player.velYaw) > 0.03 || Math.abs(player.velPitch) > 0.03)) {
      player.yaw = wrapYaw(player.yaw + player.velYaw);
      player.pitch = clampPitch(player.pitch + player.velPitch);
      player.velYaw *= 0.92;
      player.velPitch *= 0.92;
      if (Math.abs(player.velYaw) < 0.03) player.velYaw = 0;
      if (Math.abs(player.velPitch) < 0.03) player.velPitch = 0;
      keep = true;
    }

    const bob = (!reduced && movingInput) ? Math.sin(bobPhase) * 0.018 : 0;
    updateCamera(bob);
    updatePins();
    renderer.render(scene, camera);

    if (movingInput || drag || keep) {
      if (!rafId) rafId = global.requestAnimationFrame(frame);
    } else {
      lastT = 0;
    }
  }

  function resizeNow() {
    if (!renderer || !camera || !root) return;
    const box = root.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width || root.clientWidth || 320));
    const h = Math.max(1, Math.round(box.height || root.clientHeight || 180));
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function onPointerDown(e) {
    if (!ready) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag) return;
    if (e.target && e.target.closest && e.target.closest('.room3d-fs-btn')) return;
    if (e.pointerType === 'touch' && root && !root.classList.contains('is-touch')) {
      root.classList.add('is-touch');
    }
    const fromSpot = !!(e.target && e.target.closest && e.target.closest('.room3d-spot'));
    drag = {
      id: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      lastT: performance.now(),
      fromSpot: fromSpot,
      moved: false
    };
    if (fromSpot) return;
    player.velYaw = 0;
    player.velPitch = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (root) root.classList.add('is-dragging');
    if (e.preventDefault) e.preventDefault();
    requestRender();
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.fromSpot && !drag.moved) {
      if (Math.abs(e.clientX - drag.startX) + Math.abs(e.clientY - drag.startY) < 6) return;
      drag.moved = true;
      player.velYaw = 0;
      player.velPitch = 0;
      if (root) root.classList.add('is-dragging');
    }
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    if (!dx && !dy) return;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastT = performance.now();
    player.yaw = wrapYaw(player.yaw + dx * ROT_DEG_PER_PX);
    player.pitch = clampPitch(player.pitch + dy * ROT_DEG_PER_PX);
    player.velYaw = clamp(dx * ROT_DEG_PER_PX * 0.72, -9, 9);
    player.velPitch = clamp(dy * ROT_DEG_PER_PX * 0.72, -9, 9);
    requestRender();
    if (e.preventDefault) e.preventDefault();
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const idle = performance.now() - drag.lastT;
    const moved = drag.moved;
    const fromSpot = drag.fromSpot;
    if (!fromSpot) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    drag = null;
    if (root) root.classList.remove('is-dragging');
    if (idle > 80 || isReducedMotion()) {
      player.velYaw = 0;
      player.velPitch = 0;
    }
    if (fromSpot && moved) suppressSpotClickUntil = performance.now() + 350;
    requestRender();
  }

  function onPointerCancel(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const fromSpot = drag.fromSpot;
    if (!fromSpot) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    drag = null;
    player.velYaw = 0;
    player.velPitch = 0;
    if (root) root.classList.remove('is-dragging');
    requestRender();
  }

  function resetJoy() {
    joy.active = false;
    joy.id = null;
    joy.x = 0;
    joy.y = 0;
    if (stickKnob) stickKnob.style.transform = '';
  }

  function updateJoyFromEvent(e) {
    if (!stickEl) return;
    const r = stickEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const max = Math.max(18, r.width * 0.32);
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    joy.x = clamp(dx / max, -1, 1);
    joy.y = clamp(dy / max, -1, 1);
    if (stickKnob) stickKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
  }

  function onStickDown(e) {
    if (!ready) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    joy.active = true;
    joy.id = e.pointerId;
    try { stickEl.setPointerCapture(e.pointerId); } catch (err) {}
    updateJoyFromEvent(e);
    if (e.preventDefault) e.preventDefault();
    if (e.stopPropagation) e.stopPropagation();
    requestRender();
  }

  function onStickMove(e) {
    if (!joy.active || e.pointerId !== joy.id) return;
    updateJoyFromEvent(e);
    if (e.preventDefault) e.preventDefault();
    requestRender();
  }

  function onStickUp(e) {
    if (!joy.active || e.pointerId !== joy.id) return;
    try { stickEl.releasePointerCapture(e.pointerId); } catch (err) {}
    resetJoy();
    requestRender();
  }

  function onRootClick(e) {
    const spot = e.target && e.target.closest ? e.target.closest('.room3d-spot') : null;
    if (!spot) return;
    if (performance.now() < suppressSpotClickUntil) {
      e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      return;
    }
    const portal = spot.classList.contains('room3d-portal');
    if (portal) {
      if (typeof onPortalTap !== 'function') return;
      e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      if (isRootFullscreen()) exitFullscreenIfActive();
      const id = spot.getAttribute('data-portal');
      if (id) onPortalTap(id);
      return;
    }
    if (typeof onHotspotTap === 'function') {
      e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      if (isRootFullscreen()) exitFullscreenIfActive();
      const id = spot.getAttribute('data-hotspot');
      if (id) onHotspotTap(id);
    }
  }

  function onKeyDown(e) {
    if (!ready) return;
    if (document.body && document.body.classList.contains('modal-open')) return;
    const t = e.target;
    const tag = (t && t.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (t && t.isContentEditable)) return;
    const dir = MOVE_KEYS[e.code];
    if (!dir) return;
    if (e.preventDefault) e.preventDefault();
    if (!keys[dir]) {
      keys[dir] = 1;
      requestRender();
    }
  }

  function onKeyUp(e) {
    const dir = MOVE_KEYS[e.code];
    if (!dir) return;
    keys[dir] = 0;
    if (ready) requestRender();
  }

  function onBlur() {
    keys.f = keys.b = keys.l = keys.r = 0;
    resetJoy();
    if (drag) {
      drag = null;
      if (root) root.classList.remove('is-dragging');
    }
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
      lastT = 0;
      keys.f = keys.b = keys.l = keys.r = 0;
      resetJoy();
      return;
    }
    requestRender();
  }

  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function isRootFullscreen() {
    return !!(root && getFullscreenElement() === root);
  }

  function fullscreenSupported() {
    if (!root) return false;
    if (!(root.requestFullscreen || root.webkitRequestFullscreen)) return false;
    if (document.fullscreenEnabled === false) return false;
    if (document.fullscreenEnabled === undefined && document.webkitFullscreenEnabled === false) return false;
    return !!(document.exitFullscreen || document.webkitExitFullscreen || document.webkitCancelFullScreen);
  }

  function exitFullscreenIfActive() {
    if (!isRootFullscreen()) return;
    const exit = document.exitFullscreen || document.webkitExitFullscreen || document.webkitCancelFullScreen;
    if (!exit) return;
    try {
      const p = exit.call(document);
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }

  function updateFullscreenBtn(active) {
    if (!fullscreenBtn) return;
    fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    fullscreenBtn.setAttribute('aria-label', active ? '退出全屏' : '进入全屏');
    fullscreenBtn.title = active ? '退出全屏' : '全屏';
    fullscreenBtn.innerHTML = (active ? FS_ICON_EXIT : FS_ICON_ENTER)
      + '<span class="room3d-fs-label">' + (active ? '退出全屏' : '全屏') + '</span>';
    if (root) root.classList.toggle('is-fullscreen', active);
  }

  function onFullscreenChange() {
    updateFullscreenBtn(isRootFullscreen());
    onResize();
  }

  function toggleFullscreen() {
    if (!root) return;
    if (isRootFullscreen()) {
      exitFullscreenIfActive();
      return;
    }
    const req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!req) return;
    try {
      const p = req.call(root);
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }

  function onFullscreenBtnClick(e) {
    if (e) {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
    }
    toggleFullscreen();
  }

  function bindViewEvents() {
    track(root, 'pointerdown', onPointerDown);
    track(global, 'pointermove', onPointerMove);
    track(global, 'pointerup', onPointerUp);
    track(global, 'pointercancel', onPointerCancel);
    track(canvas, 'webglcontextlost', function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (typeof onFallback === 'function') onFallback('context-lost');
    });
    if (stickEl) {
      track(stickEl, 'pointerdown', onStickDown);
      track(stickEl, 'pointermove', onStickMove);
      track(stickEl, 'pointerup', onStickUp);
      track(stickEl, 'pointercancel', onStickUp);
    }
    track(global, 'keydown', onKeyDown);
    track(global, 'keyup', onKeyUp);
    track(global, 'blur', onBlur);
    track(global, 'resize', onResize);
    track(document, 'visibilitychange', onVisibilityChange);
    track(document, 'fullscreenchange', onFullscreenChange);
    track(document, 'webkitfullscreenchange', onFullscreenChange);
    if (typeof global.ResizeObserver !== 'undefined' && root) {
      resizeObs = new global.ResizeObserver(function () {
        resizeNow();
        requestRender();
      });
      resizeObs.observe(root);
    }
  }

  function init(seq, loc, def) {
    return loadThree().then(function (T) {
      if (seq !== mountSeq || !root) return false;
      tmpVec = new T.Vector3();
      tmpDir = new T.Vector3();
      let gl = null;
      try {
        const attrs = { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: 'default' };
        gl = canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
      } catch (err) {
        gl = null;
      }
      if (!gl) return failMount(seq, 'webgl');
      try {
        renderer = new T.WebGLRenderer({ canvas: canvas, context: gl, antialias: true, alpha: false, powerPreference: 'default' });
      } catch (err) {
        return failMount(seq, 'webgl');
      }
      renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x050607, 1);
      if (T.SRGBColorSpace) renderer.outputColorSpace = T.SRGBColorSpace;
      if (T.ACESFilmicToneMapping) {
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
      }
      scene = new T.Scene();
      if (def.fog) scene.fog = new T.FogExp2(def.fog.color, def.fog.density);
      camera = new T.PerspectiveCamera(FOV, 16 / 9, 0.05, 80);
      camera.rotation.order = 'YXZ';
      roomDef = def;
      bounds = def.bounds || { minX: -5, maxX: 5, minZ: -5, maxZ: 5, height: 3 };
      colliders = Array.isArray(def.colliders) ? def.colliders : [];
      eyeHeight = Number(def.eyeHeight) || EYE_DEFAULT;
      try {
        world = def.build({ THREE: T });
      } catch (err) {
        return failMount(seq, 'init');
      }
      if (!world) return failMount(seq, 'init');
      scene.add(world);
      const sp = def.spawn || { x: 0, z: 0, yaw: 0, pitch: 0 };
      player.x = Number(sp.x) || 0;
      player.z = Number(sp.z) || 0;
      player.yaw = Number(sp.yaw) || 0;
      player.pitch = Number(sp.pitch) || 0;
      player.velYaw = 0;
      player.velPitch = 0;
      bobPhase = 0;
      lastT = 0;
      ready = true;
      bindViewEvents();
      root.classList.remove('is-loading');
      root.setAttribute('data-room3d-ready', '1');
      root.setAttribute('data-room3d-location', loc.id);
      rebuildOverlay();
      resizeNow();
      updateCamera(0);
      updatePins();
      renderer.render(scene, camera);
      return true;
    }, function () {
      return failMount(seq, 'import');
    }).catch(function () {
      return failMount(seq, 'init');
    });
  }

  function mount(container, options) {
    if (!container || !options || !options.location) return Promise.resolve(false);
    const loc = options.location;
    const def = getDef(loc.id);
    if (!def) return Promise.resolve(false);
    if (mountedLocationId === loc.id && root) {
      stageEl = container;
      applyOptions(options);
      if (root.parentNode !== container) container.appendChild(root);
      if (ready) {
        rebuildOverlay();
        resizeNow();
        updateCamera(0);
        updatePins();
        requestRender();
      }
      return mountPromise || Promise.resolve(ready);
    }
    unmount();
    const seq = ++mountSeq;
    stageEl = container;
    applyOptions(options);
    mountedLocationId = loc.id;
    ready = false;
    player.x = 0; player.z = 0; player.yaw = 0; player.pitch = 0;
    player.velYaw = 0; player.velPitch = 0;

    root = document.createElement('div');
    root.className = 'room3d-root is-loading';
    root.setAttribute('data-room3d-root', '');
    root.setAttribute('data-room3d-location', loc.id);
    root.setAttribute('role', 'application');
    root.setAttribute('aria-label', loc.name + ' 3D 房间');

    const isTouch = !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
    if (isTouch) root.classList.add('is-touch');

    canvas = document.createElement('canvas');
    canvas.className = 'room3d-canvas';
    canvas.setAttribute('aria-label', loc.name + ' 3D 画面');

    layer = document.createElement('div');
    layer.className = 'room3d-layer';

    loadingEl = document.createElement('div');
    loadingEl.className = 'room3d-loading';
    loadingEl.innerHTML = '<span>正在构建 3D 房间…</span>';

    stickEl = document.createElement('div');
    stickEl.className = 'room3d-stick';
    stickEl.setAttribute('aria-hidden', 'true');
    stickKnob = document.createElement('div');
    stickKnob.className = 'room3d-stick-knob';
    stickEl.appendChild(stickKnob);

    if (fullscreenSupported()) {
      fullscreenBtn = document.createElement('button');
      fullscreenBtn.type = 'button';
      fullscreenBtn.className = 'room3d-fs-btn';
      fullscreenBtn.setAttribute('aria-pressed', 'false');
      fullscreenBtn.setAttribute('aria-label', '进入全屏');
      fullscreenBtn.title = '全屏';
      fullscreenBtn.innerHTML = FS_ICON_ENTER + '<span class="room3d-fs-label">全屏</span>';
      track(fullscreenBtn, 'click', onFullscreenBtnClick);
    } else {
      fullscreenBtn = null;
    }

    root.appendChild(canvas);
    root.appendChild(layer);
    root.appendChild(loadingEl);
    root.appendChild(stickEl);
    if (fullscreenBtn) root.appendChild(fullscreenBtn);
    container.appendChild(root);

    track(root, 'click', onRootClick);
    mountPromise = init(seq, loc, def);
    return mountPromise;
  }

  function getPose() {
    return { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
  }

  global.CDRoom3D = {
    mount: mount,
    unmount: unmount,
    getPose: getPose
  };
})(window);
