/**
 * engine.js — 密室逃脱 45° 俯视探索引擎（window.ESEngine）
 * 只负责渲染、相机、输入、碰撞、靠近高亮、场景生命周期；不包含章节规则。
 * 依赖：vendor/three.global.js（window.THREE）、scene-kit.js（window.ESKit，可选）。
 */
(function (global) {
  'use strict';

  var T = null;
  var canvas = null, labelLayer = null, appEl = null;
  var renderer = null, scene = null, camera = null, world = null;
  var playerMesh = null, playerShadow = null, ringMesh = null;
  var def = null, sceneKey = '';
  var registered = new Map();
  var meta = {};
  var hooks = [];
  var animators = [];
  var colliders = [];
  var stateRef = null;
  var visibilityFn = null;
  var labelNodes = new Map();
  var exitEl = null, exitAnchor = null;

  var player = { x: 0, z: 0, r: 0.4, speed: 3.6, moving: false, facing: 0 };
  var playerStyle = 'paper';
  var moveTarget = null, stuckTime = 0;
  var moveAnchor = { x: 0, z: 0 };
  var keys = Object.create(null);
  var joy = { active: false, id: null, cx: 0, cy: 0, dx: 0, dz: 0, el: null, thumb: null, radius: 44 };
  var ptr = { down: false, id: null, x: 0, y: 0, moved: false, t: 0 };
  var mouse = { x: 0, y: 0, inside: false, down: false };

  var camCfg = { pitch: 48 * Math.PI / 180, fov: 42, minDist: 12.5, maxDist: 25, fitWidth: 3.9 };
  var camTarget = { x: 0, z: 0 };
  var camDist = 15;
  var globalLighting = null;
  var elapsed = 0, lastT = 0, rafId = 0, running = false, tabVisible = true;
  var nearId = null;
  var raycaster = null, groundPlane = null;
  var tmpV = null, tmpV2 = null, tmpBox = null;
  var callbacks = { onInteract: null, onNearChange: null, onTapGround: null, onMove: null };
  var inited = false;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dist2D(ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); }

  function isShown(obj) {
    var o = obj;
    while (o) {
      if (o.visible === false) return false;
      o = o.parent;
    }
    return true;
  }

  function findEsId(obj) {
    var o = obj;
    while (o) {
      if (o.userData && o.userData.esId) return o.userData.esId;
      o = o.parent;
    }
    return null;
  }

  function getAnchor(id) {
    var e = registered.get(id);
    if (!e) return null;
    if (e.anchorAbs) return e.anchorAbs.clone();
    var v = new T.Vector3();
    e.root.updateWorldMatrix(true, false);
    e.root.getWorldPosition(v);
    v.add(e.offset);
    return v;
  }

  function entryRadius(id) {
    var m = meta[id];
    var e = registered.get(id);
    if (m && m.radius) return m.radius;
    if (e && e.radius) return e.radius;
    if (def && def.defaultRadius) return def.defaultRadius;
    return 2.2;
  }

  /* ---------------- 初始化 ---------------- */

  function init(opts) {
    if (inited) return true;
    opts = opts || {};
    T = global.THREE;
    if (!T || !T.WebGLRenderer) throw new Error('three-missing');
    canvas = opts.canvas;
    labelLayer = opts.labels;
    appEl = opts.app || canvas.parentElement;
    joy.el = opts.joy || null;
    joy.thumb = opts.joyThumb || null;
    callbacks.onInteract = opts.onInteract || null;
    callbacks.onNearChange = opts.onNearChange || null;
    callbacks.onTapGround = opts.onTapGround || null;
    callbacks.onMove = opts.onMove || null;
    exitEl = opts.exit || null;
    playerStyle = normalizePlayerStyle(opts.playerStyle);

    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = T.SRGBColorSpace || renderer.outputColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping || renderer.toneMapping;
    renderer.toneMappingExposure = 1.05;

    scene = new T.Scene();
    scene.background = new T.Color(0x140d0a);
    camera = new T.PerspectiveCamera(camCfg.fov, 1, 0.1, 90);

    var hemiL = new T.HemisphereLight(0xffe2c2, 0x2a1813, 0.95);
    scene.add(hemiL);
    var ambL = new T.AmbientLight(0xffd9b0, 0.22);
    scene.add(ambL);
    var dirL = new T.DirectionalLight(0xffd9a8, 0.7);
    dirL.position.set(-5, 12, 7);
    scene.add(dirL);
    globalLighting = { hemi: hemiL, amb: ambL, dir: dirL };

    raycaster = new T.Raycaster();
    groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    tmpV = new T.Vector3();
    tmpV2 = new T.Vector3();

    ringMesh = new T.Mesh(
      new T.RingGeometry(0.55, 0.78, 32),
      new T.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.04;
    ringMesh.visible = false;
    ringMesh.renderOrder = 2;

    buildPlayer();
    bindEvents();
    resize();
    inited = true;
    return true;
  }

  function makePaperPlayer() {
    var g = new T.Group();
    var paper = new T.MeshStandardMaterial({ color: 0xf3e9d6, roughness: 0.9, metalness: 0, emissive: 0x2a2118, emissiveIntensity: 0.35 });
    var dark = new T.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.9 });
    var red = new T.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.8, emissive: 0x3a0705, emissiveIntensity: 0.5 });
    var robe = new T.Mesh(new T.CylinderGeometry(0.16, 0.34, 0.72, 10), paper);
    robe.position.y = 0.36;
    g.add(robe);
    var sash = new T.Mesh(new T.CylinderGeometry(0.235, 0.27, 0.12, 10), red);
    sash.position.y = 0.46;
    g.add(sash);
    var head = new T.Mesh(new T.SphereGeometry(0.19, 14, 12), paper);
    head.position.y = 0.93;
    g.add(head);
    var hair = new T.Mesh(new T.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), dark);
    hair.position.y = 0.96;
    g.add(hair);
    var bun = new T.Mesh(new T.SphereGeometry(0.085, 10, 8), dark);
    bun.position.set(0, 1.13, -0.06);
    g.add(bun);
    var ribbon = new T.Mesh(new T.BoxGeometry(0.05, 0.34, 0.02), red);
    ribbon.position.set(0, 1.02, -0.19);
    ribbon.rotation.x = 0.25;
    g.add(ribbon);
    var eyes = new T.Mesh(new T.BoxGeometry(0.2, 0.025, 0.02), dark);
    eyes.position.set(0, 0.95, 0.175);
    g.add(eyes);
    return g;
  }

  function makeCyberPlayer() {
    var g = new T.Group();
    var suit = new T.MeshStandardMaterial({ color: 0x2a4364, roughness: 0.55, metalness: 0.25 });
    var armor = new T.MeshStandardMaterial({ color: 0x16263a, roughness: 0.4, metalness: 0.35 });
    var glow = new T.MeshStandardMaterial({ color: 0x28e0c8, emissive: 0x28e0c8, emissiveIntensity: 1.4, roughness: 0.35 });
    var blue = new T.MeshStandardMaterial({ color: 0x6fb4ff, emissive: 0x3a8fe0, emissiveIntensity: 1.0, roughness: 0.4 });
    var boots = new T.MeshStandardMaterial({ color: 0x16263a, roughness: 0.65, metalness: 0.2 });

    var legL = new T.Mesh(new T.CylinderGeometry(0.07, 0.085, 0.4, 8), armor);
    legL.position.set(-0.1, 0.22, 0);
    g.add(legL);
    var legR = new T.Mesh(new T.CylinderGeometry(0.07, 0.085, 0.4, 8), armor);
    legR.position.set(0.1, 0.22, 0);
    g.add(legR);
    var bootL = new T.Mesh(new T.BoxGeometry(0.15, 0.09, 0.22), boots);
    bootL.position.set(-0.1, 0.045, 0.03);
    g.add(bootL);
    var bootR = new T.Mesh(new T.BoxGeometry(0.15, 0.09, 0.22), boots);
    bootR.position.set(0.1, 0.045, 0.03);
    g.add(bootR);

    var hips = new T.Mesh(new T.CylinderGeometry(0.22, 0.25, 0.16, 10), armor);
    hips.position.y = 0.46;
    g.add(hips);
    var belt = new T.Mesh(new T.CylinderGeometry(0.235, 0.235, 0.035, 12), glow);
    belt.position.y = 0.45;
    g.add(belt);

    var torso = new T.Mesh(new T.CylinderGeometry(0.2, 0.24, 0.36, 10), suit);
    torso.position.y = 0.68;
    g.add(torso);
    var chest = new T.Mesh(new T.BoxGeometry(0.3, 0.2, 0.07), armor);
    chest.position.set(0, 0.68, 0.18);
    g.add(chest);
    var chestLight = new T.Mesh(new T.BoxGeometry(0.12, 0.025, 0.02), glow);
    chestLight.position.set(0, 0.72, 0.22);
    g.add(chestLight);

    var shoulderL = new T.Mesh(new T.BoxGeometry(0.14, 0.1, 0.2), armor);
    shoulderL.position.set(-0.245, 0.82, 0);
    g.add(shoulderL);
    var shoulderR = new T.Mesh(new T.BoxGeometry(0.14, 0.1, 0.2), armor);
    shoulderR.position.set(0.245, 0.82, 0);
    g.add(shoulderR);

    var armL = new T.Mesh(new T.CylinderGeometry(0.055, 0.065, 0.36, 8), suit);
    armL.position.set(-0.27, 0.62, 0.02);
    armL.rotation.z = -0.1;
    g.add(armL);
    var armR = new T.Mesh(new T.CylinderGeometry(0.055, 0.065, 0.36, 8), suit);
    armR.position.set(0.27, 0.62, 0.02);
    armR.rotation.z = 0.1;
    g.add(armR);
    var gloveL = new T.Mesh(new T.SphereGeometry(0.065, 8, 6), armor);
    gloveL.position.set(-0.29, 0.43, 0.03);
    g.add(gloveL);
    var gloveR = new T.Mesh(new T.SphereGeometry(0.065, 8, 6), armor);
    gloveR.position.set(0.29, 0.43, 0.03);
    g.add(gloveR);

    var collar = new T.Mesh(new T.CylinderGeometry(0.19, 0.21, 0.07, 10), armor);
    collar.position.y = 0.875;
    g.add(collar);
    var head = new T.Mesh(new T.SphereGeometry(0.175, 14, 12), armor);
    head.position.y = 1.0;
    g.add(head);
    var visor = new T.Mesh(new T.BoxGeometry(0.24, 0.06, 0.04), glow);
    visor.position.set(0, 1.01, 0.15);
    g.add(visor);
    var earL = new T.Mesh(new T.BoxGeometry(0.04, 0.1, 0.09), suit);
    earL.position.set(-0.17, 1.0, 0);
    g.add(earL);
    var earR = new T.Mesh(new T.BoxGeometry(0.04, 0.1, 0.09), suit);
    earR.position.set(0.17, 1.0, 0);
    g.add(earR);
    var antenna = new T.Mesh(new T.BoxGeometry(0.025, 0.13, 0.025), blue);
    antenna.position.set(0.19, 1.1, -0.02);
    g.add(antenna);

    var pack = new T.Mesh(new T.BoxGeometry(0.27, 0.3, 0.12), armor);
    pack.position.set(0, 0.66, -0.21);
    g.add(pack);
    var packLight = new T.Mesh(new T.BoxGeometry(0.075, 0.23, 0.02), glow);
    packLight.position.set(0, 0.66, -0.28);
    g.add(packLight);
    var packLedL = new T.Mesh(new T.BoxGeometry(0.025, 0.04, 0.02), blue);
    packLedL.position.set(-0.09, 0.79, -0.28);
    g.add(packLedL);
    var packLedR = new T.Mesh(new T.BoxGeometry(0.025, 0.04, 0.02), blue);
    packLedR.position.set(0.09, 0.79, -0.28);
    g.add(packLedR);

    var coatTail = new T.Mesh(new T.BoxGeometry(0.28, 0.22, 0.05), suit);
    coatTail.position.set(0, 0.3, -0.16);
    coatTail.rotation.x = -0.12;
    g.add(coatTail);
    return g;
  }

  function normalizePlayerStyle(style) {
    if (style === 'cyber' || style === 'theatre') return style;
    return 'paper';
  }

  function buildPlayerMesh() {
    if (playerStyle === 'cyber') return makeCyberPlayer();
    if (playerStyle === 'theatre') return makeTheatrePlayer();
    return makePaperPlayer();
  }

  function makeTheatrePlayer() {
    var g = new T.Group();
    var skin = new T.MeshStandardMaterial({ color: 0xe6c3a1, roughness: 0.85 });
    var robe = new T.MeshStandardMaterial({ color: 0x34566a, roughness: 0.85 });
    var vest = new T.MeshStandardMaterial({ color: 0x22211f, roughness: 0.8 });
    var cream = new T.MeshStandardMaterial({ color: 0xe9dcc3, roughness: 0.9 });
    var red = new T.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.75, emissive: 0x3a0705, emissiveIntensity: 0.45 });
    var gold = new T.MeshStandardMaterial({ color: 0xd9b45f, roughness: 0.5, metalness: 0.25 });
    var black = new T.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.85 });

    var shoeL = new T.Mesh(new T.BoxGeometry(0.15, 0.09, 0.24), black);
    shoeL.position.set(-0.11, 0.045, 0.03);
    g.add(shoeL);
    var shoeR = new T.Mesh(new T.BoxGeometry(0.15, 0.09, 0.24), black);
    shoeR.position.set(0.11, 0.045, 0.03);
    g.add(shoeR);

    var skirt = new T.Mesh(new T.CylinderGeometry(0.21, 0.32, 0.58, 12), robe);
    skirt.position.y = 0.33;
    g.add(skirt);

    var vestBody = new T.Mesh(new T.CylinderGeometry(0.215, 0.255, 0.34, 12), vest);
    vestBody.position.y = 0.76;
    g.add(vestBody);
    var trim = new T.Mesh(new T.BoxGeometry(0.035, 0.32, 0.02), cream);
    trim.position.set(0, 0.76, 0.236);
    g.add(trim);
    for (var bi = 0; bi < 3; bi++) {
      var knot = new T.Mesh(new T.BoxGeometry(0.085, 0.022, 0.026), gold);
      knot.position.set(0, 0.87 - bi * 0.095, 0.244);
      g.add(knot);
    }

    var sash = new T.Mesh(new T.CylinderGeometry(0.252, 0.262, 0.09, 12), red);
    sash.position.y = 0.6;
    g.add(sash);
    var tassel = new T.Mesh(new T.BoxGeometry(0.05, 0.32, 0.03), red);
    tassel.position.set(0.1, 0.45, 0.272);
    tassel.rotation.z = -0.06;
    g.add(tassel);

    var armL = new T.Mesh(new T.CylinderGeometry(0.065, 0.09, 0.38, 8), vest);
    armL.position.set(-0.28, 0.74, 0.02);
    armL.rotation.z = -0.1;
    g.add(armL);
    var armR = new T.Mesh(new T.CylinderGeometry(0.065, 0.09, 0.38, 8), vest);
    armR.position.set(0.28, 0.74, 0.02);
    armR.rotation.z = 0.1;
    g.add(armR);
    var cuffL = new T.Mesh(new T.CylinderGeometry(0.072, 0.072, 0.05, 8), cream);
    cuffL.position.set(-0.3, 0.56, 0.02);
    cuffL.rotation.z = -0.1;
    g.add(cuffL);
    var cuffR = new T.Mesh(new T.CylinderGeometry(0.072, 0.072, 0.05, 8), cream);
    cuffR.position.set(0.3, 0.56, 0.02);
    cuffR.rotation.z = 0.1;
    g.add(cuffR);
    var handL = new T.Mesh(new T.SphereGeometry(0.06, 8, 6), skin);
    handL.position.set(-0.315, 0.51, 0.03);
    g.add(handL);
    var handR = new T.Mesh(new T.SphereGeometry(0.06, 8, 6), skin);
    handR.position.set(0.315, 0.51, 0.03);
    g.add(handR);

    var collar = new T.Mesh(new T.CylinderGeometry(0.12, 0.135, 0.08, 10), vest);
    collar.position.y = 0.95;
    g.add(collar);
    var head = new T.Mesh(new T.SphereGeometry(0.175, 14, 12), skin);
    head.position.y = 1.01;
    g.add(head);
    var cap = new T.Mesh(new T.SphereGeometry(0.19, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), black);
    cap.position.y = 1.045;
    g.add(cap);
    var capBand = new T.Mesh(new T.CylinderGeometry(0.19, 0.19, 0.035, 14), gold);
    capBand.position.y = 1.045;
    g.add(capBand);
    var capKnob = new T.Mesh(new T.SphereGeometry(0.045, 10, 8), red);
    capKnob.position.y = 1.235;
    g.add(capKnob);
    var eyeL = new T.Mesh(new T.BoxGeometry(0.045, 0.022, 0.02), black);
    eyeL.position.set(-0.065, 1.03, 0.161);
    g.add(eyeL);
    var eyeR = new T.Mesh(new T.BoxGeometry(0.045, 0.022, 0.02), black);
    eyeR.position.set(0.065, 1.03, 0.161);
    g.add(eyeR);
    var mouth = new T.Mesh(new T.BoxGeometry(0.062, 0.018, 0.02), red);
    mouth.position.set(0, 0.945, 0.163);
    g.add(mouth);
    return g;
  }

  function buildPlayer() {
    playerMesh = buildPlayerMesh();
    playerMesh.scale.setScalar(0.95);
    if (!playerShadow) {
      playerShadow = new T.Mesh(
        new T.CircleGeometry(0.36, 20),
        new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false })
      );
      playerShadow.rotation.x = -Math.PI / 2;
      playerShadow.position.y = 0.02;
    }
  }

  function setPlayerStyle(style) {
    style = normalizePlayerStyle(style);
    if (style === playerStyle) return;
    playerStyle = style;
    if (!inited || !scene || !playerMesh) return;
    var attached = playerMesh.parent === scene;
    if (attached) scene.remove(playerMesh);
    playerMesh = buildPlayerMesh();
    playerMesh.scale.setScalar(0.95);
    if (attached) {
      playerMesh.position.set(player.x, 0, player.z);
      playerMesh.rotation.y = player.facing;
      scene.add(playerMesh);
    }
  }

  function bindEvents() {
    canvas.addEventListener('pointerdown', onCanvasDown);
    canvas.addEventListener('pointermove', onCanvasMove);
    canvas.addEventListener('pointerup', onCanvasUp);
    canvas.addEventListener('pointercancel', onCanvasUp);
    canvas.addEventListener('pointerleave', function () { mouse.inside = false; });
    global.addEventListener('resize', resize);
    global.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    global.addEventListener('keydown', onKeyDown);
    global.addEventListener('keyup', onKeyUp);
    global.addEventListener('blur', function () { keys = Object.create(null); endJoy(); moveTarget = null; });
    document.addEventListener('visibilitychange', onVisibility);
    if (joy.el) {
      joy.el.addEventListener('pointerdown', onJoyDown);
      joy.el.addEventListener('pointermove', onJoyMove);
      joy.el.addEventListener('pointerup', onJoyUp);
      joy.el.addEventListener('pointercancel', onJoyUp);
    }
  }

  /* ---------------- 尺寸 / 相机 ---------------- */

  function fitCamDist() {
    var halfTan = Math.tan((camCfg.fov / 2) * Math.PI / 180);
    var aspect = camera.aspect || 1;
    var d = camCfg.fitWidth / (halfTan * aspect);
    camDist = clamp(d, camCfg.minDist, camCfg.maxDist);
  }

  function resize() {
    if (!renderer) return;
    var w = appEl.clientWidth || global.innerWidth;
    var h = appEl.clientHeight || global.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    fitCamDist();
    if (def) updateCamera(1, true);
  }

  function updateCamera(dt, snap) {
    if (!def) return;
    var b = def.bounds || { minX: -5, maxX: 5, minZ: -4, maxZ: 4 };
    var halfW = (b.maxX - b.minX) / 2, halfD = (b.maxZ - b.minZ) / 2;
    var margin = def.camMargin || { x: Math.min(halfW, 2.8), z: Math.min(halfD, 2.2) };
    var tx = clamp(player.x, b.minX + margin.x, b.maxX - margin.x);
    var tz = clamp(player.z, b.minZ + margin.z, b.maxZ - margin.z);
    var k = snap ? 1 : Math.min(1, dt * 6.5);
    camTarget.x += (tx - camTarget.x) * k;
    camTarget.z += (tz - camTarget.z) * k;
    camera.position.set(camTarget.x, Math.sin(camCfg.pitch) * camDist, camTarget.z + Math.cos(camCfg.pitch) * camDist);
    camera.lookAt(camTarget.x, 0.7, camTarget.z);
  }

  /* ---------------- 房间装载 ---------------- */

  function disposeWorld() {
    if (world) {
      scene.remove(world);
      world.traverse(function (o) {
        if (o.geometry && o.geometry.dispose) o.geometry.dispose();
        if (o.material) {
          var mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach(function (m) { if (m && m.dispose) m.dispose(); });
        }
      });
      world = null;
    }
    if (playerMesh) {
      scene.remove(playerMesh);
      scene.remove(playerShadow);
    }
    if (ringMesh && ringMesh.parent) ringMesh.parent.remove(ringMesh);
    labelNodes.forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
    labelNodes.clear();
    registered.clear();
    hooks = [];
    animators = [];
    colliders = [];
    nearId = null;
    moveTarget = null;
    stuckTime = 0;
    if (global.ESKit && global.ESKit.release) {
      try { global.ESKit.release(); } catch (e) {}
    }
  }

  function unload() {
    disposeWorld();
    def = null;
    sceneKey = '';
    stopLoop();
  }

  function applyLighting(lg) {
    if (!globalLighting) return;
    var d = lg || {};
    globalLighting.hemi.color.set(d.hemiSky != null ? d.hemiSky : 0xffe2c2);
    globalLighting.hemi.groundColor.set(d.hemiGround != null ? d.hemiGround : 0x2a1813);
    globalLighting.hemi.intensity = d.hemiIntensity != null ? d.hemiIntensity : 0.95;
    globalLighting.amb.color.set(d.ambColor != null ? d.ambColor : 0xffd9b0);
    globalLighting.amb.intensity = d.ambIntensity != null ? d.ambIntensity : 0.22;
    globalLighting.dir.color.set(d.dirColor != null ? d.dirColor : 0xffd9a8);
    globalLighting.dir.intensity = d.dirIntensity != null ? d.dirIntensity : 0.7;
    if (scene.background && scene.background.isColor) {
      scene.background.set(d.bg != null ? d.bg : 0x140d0a);
    }
    if (ringMesh && ringMesh.material) {
      ringMesh.material.color.set(d.ringColor != null ? d.ringColor : 0xffd28a);
    }
  }

  function loadRoom(key, sceneDef, state) {
    if (!inited) throw new Error('engine-not-inited');
    disposeWorld();
    sceneKey = key;
    def = sceneDef || {};
    applyLighting(def.lighting);
    stateRef = state || null;
    world = new T.Group();
    scene.add(world);

    var kit = global.ESKit ? global.ESKit.get(T) : null;
    var ctx = {
      THREE: T,
      scene: world,
      kit: kit,
      reg: reg,
      hook: hook,
      anim: anim,
      addCollider: addCollider,
      getState: function () { return stateRef; },
      getMeta: function (id) { return meta[id] || null; }
    };
    if (typeof def.build === 'function') def.build(ctx);

    if (def.bounds) {
      bounds = def.bounds;
    } else {
      bounds = { minX: -5, maxX: 5, minZ: -4, maxZ: 4 };
    }
    colliders = colliders.concat(Array.isArray(def.colliders) ? def.colliders : []);

    var sp = def.spawn || { x: 0, z: 0 };
    player.x = sp.x;
    player.z = sp.z;
    player.facing = typeof sp.face === 'number' ? sp.face : Math.PI;
    player.moving = false;
    moveAnchor.x = player.x;
    moveAnchor.z = player.z;

    scene.add(playerShadow);
    scene.add(playerMesh);
    scene.add(ringMesh);
    playerMesh.position.set(player.x, 0, player.z);
    playerMesh.rotation.y = player.facing;
    playerShadow.position.set(player.x, 0.02, player.z);

    camTarget.x = player.x;
    camTarget.z = player.z;
    fitCamDist();
    updateCamera(1, true);
    applyState();
    startLoop();
  }

  var bounds = { minX: -5, maxX: 5, minZ: -4, maxZ: 4 };

  function reg(id, obj, opts) {
    opts = opts || {};
    if (!obj) return;
    obj.userData.esId = id;
    var e = {
      id: id,
      root: obj,
      offset: new T.Vector3(0, 0.9, 0),
      radius: opts.radius || 0,
      anchorAbs: null
    };
    if (opts.offset) e.offset.set(opts.offset[0] || 0, opts.offset[1] || 0, opts.offset[2] || 0);
    if (opts.anchor) e.anchorAbs = new T.Vector3(opts.anchor[0], opts.anchor[1], opts.anchor[2]);
    registered.set(id, e);
  }

  function hook(fn) {
    if (typeof fn === 'function') {
      hooks.push(fn);
      if (stateRef) { try { fn(stateRef); } catch (e) { console.error('[ESEngine] hook:', e); } }
    }
  }

  function anim(fn) { if (typeof fn === 'function') animators.push(fn); }

  function addCollider(c) { if (c) colliders.push(c); }

  function setMeta(map) { meta = map || {}; }

  function syncState(state, visFn) {
    stateRef = state;
    if (typeof visFn === 'function') visibilityFn = visFn;
    applyState();
  }

  function applyState() {
    for (var i = 0; i < hooks.length; i++) {
      try { hooks[i](stateRef); } catch (e) { console.error('[ESEngine] hook:', e); }
    }
    registered.forEach(function (e, id) {
      var vis = true;
      if (typeof visibilityFn === 'function') {
        try { vis = !!visibilityFn(id); } catch (err) { vis = true; }
      }
      e.root.visible = vis;
    });
  }

  /* ---------------- 碰撞与移动 ---------------- */

  function collidesAt(x, z) {
    var r = player.r;
    if (x < bounds.minX + r || x > bounds.maxX - r || z < bounds.minZ + r || z > bounds.maxZ - r) return true;
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (c.type === 'circle' || (c.r != null && c.w == null)) {
        var dx = x - c.x, dz = z - c.z;
        var rr = r + (c.r || 0);
        if (dx * dx + dz * dz < rr * rr) return true;
      } else {
        var hw = (c.w || 0) / 2, hd = (c.d || 0) / 2;
        if (x > c.x - hw - r && x < c.x + hw + r && z > c.z - hd - r && z < c.z + hd + r) return true;
      }
    }
    return false;
  }

  function tryMove(dx, dz) {
    var moved = 0;
    if (dx !== 0) {
      var nx = player.x + dx;
      if (!collidesAt(nx, player.z)) { player.x = nx; moved += Math.abs(dx); }
    }
    if (dz !== 0) {
      var nz = player.z + dz;
      if (!collidesAt(player.x, nz)) { player.z = nz; moved += Math.abs(dz); }
    }
    return moved;
  }

  function updateMovement(dt) {
    var ix = 0, iz = 0;
    if (joy.active) {
      ix = joy.dx; iz = joy.dz;
      moveTarget = null;
      if (Math.abs(ix) + Math.abs(iz) > 0.12) {
        var len = Math.sqrt(ix * ix + iz * iz);
        if (len > 1) { ix /= len; iz /= len; }
      } else { ix = 0; iz = 0; }
    } else {
      if (keys['ArrowLeft'] || keys['a'] || keys['A']) ix -= 1;
      if (keys['ArrowRight'] || keys['d'] || keys['D']) ix += 1;
      if (keys['ArrowUp'] || keys['w'] || keys['W']) iz -= 1;
      if (keys['ArrowDown'] || keys['s'] || keys['S']) iz += 1;
      if (ix || iz) {
        moveTarget = null;
        var l2 = Math.sqrt(ix * ix + iz * iz);
        if (l2 > 1) { ix /= l2; iz /= l2; }
      }
    }

    player.moving = false;
    var moved = 0;
    if (ix || iz) {
      var step = player.speed * dt;
      moved = tryMove(ix * step, iz * step);
      player.facing = Math.atan2(ix, iz);
      player.moving = true;
    } else if (moveTarget) {
      var dx = moveTarget.x - player.x, dz = moveTarget.z - player.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d < 0.07) {
        moveTarget = null;
      } else {
        var st = Math.min(player.speed * dt, d);
        var mx = (dx / d) * st, mz = (dz / d) * st;
        moved = tryMove(mx, mz);
        player.facing = Math.atan2(dx, dz);
        player.moving = true;
        if (moved < st * 0.25) {
          stuckTime += dt;
          if (stuckTime > 0.42) { moveTarget = null; stuckTime = 0; }
        } else {
          stuckTime = 0;
        }
      }
    }
    if (moved > 0.0001) {
      var adx = player.x - moveAnchor.x, adz = player.z - moveAnchor.z;
      if (adx * adx + adz * adz >= 0.15 * 0.15) {
        moveAnchor.x = player.x;
        moveAnchor.z = player.z;
        if (typeof callbacks.onMove === 'function') {
          try { callbacks.onMove(); } catch (e) {}
        }
      }
    }
    if (player.moving && moved > 0.0001) {
      // 平滑转向
      var cur = playerMesh.rotation.y;
      var target = player.facing;
      var diff = target - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerMesh.rotation.y = cur + diff * Math.min(1, dt * 14);
    }
    playerMesh.position.set(player.x, player.moving ? Math.abs(Math.sin(elapsed * 9)) * 0.035 : 0, player.z);
    playerShadow.position.set(player.x, 0.02, player.z);
  }

  /* ---------------- 靠近 / 标签 ---------------- */

  function updateNear() {
    var best = null, bestD = 1e9;
    registered.forEach(function (e, id) {
      if (!meta[id]) return;
      if (!e.root.visible || !isShown(e.root)) return;
      if (meta[id].inactive) return;
      var a = getAnchor(id);
      if (!a) return;
      var d = dist2D(player.x, player.z, a.x, a.z);
      var rad = entryRadius(id);
      if (d <= rad && d < bestD) { best = id; bestD = d; }
    });
    if (best !== nearId) {
      nearId = best;
      if (typeof callbacks.onNearChange === 'function') {
        try { callbacks.onNearChange(nearId); } catch (e) {}
      }
      if (canvas) canvas.style.cursor = nearId ? 'pointer' : 'default';
    }
  }

  function ensureLabel(id) {
    var el = labelNodes.get(id);
    if (el) return el;
    el = document.createElement('button');
    el.type = 'button';
    el.className = 'es-label';
    el.setAttribute('data-id', id);
    var m = meta[id] || {};
    var verb = m.verb || '调查';
    var name = m.name || id;
    el.innerHTML = '<span class="es-label-verb">' + escapeHtml(verb) + '</span><span class="es-label-name">' + escapeHtml(name) + '</span>';
    el.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
    el.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      if (typeof callbacks.onInteract === 'function') callbacks.onInteract(id);
    });
    labelLayer.appendChild(el);
    labelNodes.set(id, el);
    return el;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function updateLabels() {
    if (!labelLayer) return;
    if (nearId) ensureLabel(nearId);
    var w = appEl.clientWidth || global.innerWidth;
    var h = appEl.clientHeight || global.innerHeight;
    labelNodes.forEach(function (el, id) {
      if (id !== nearId) { el.classList.remove('is-visible'); el.style.pointerEvents = 'none'; return; }
      var a = getAnchor(id);
      if (!a) { el.classList.remove('is-visible'); return; }
      tmpV.set(a.x, a.y, a.z).project(camera);
      var sx = (tmpV.x * 0.5 + 0.5) * w;
      var sy = (-tmpV.y * 0.5 + 0.5) * h;
      sx = clamp(sx, 64, w - 64);
      sy = clamp(sy, 86, h - 96);
      el.style.left = sx + 'px';
      el.style.top = sy + 'px';
      el.classList.add('is-visible');
      el.style.pointerEvents = 'auto';
    });
    if (ringMesh) {
      if (nearId) {
        var ra = getAnchor(nearId);
        ringMesh.position.set(ra.x, 0.05, ra.z);
        ringMesh.visible = true;
        ringMesh.material.opacity = 0.55 + Math.sin(elapsed * 4) * 0.25;
        ringMesh.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.06);
      } else {
        ringMesh.visible = false;
      }
    }
  }

  function setExitAnchor(pos) {
    exitAnchor = pos && typeof pos.x === 'number' && typeof pos.z === 'number'
      ? { x: pos.x, y: typeof pos.y === 'number' ? pos.y : 1.0, z: pos.z, object: pos.object || null }
      : null;
    updateExitAnchor();
  }

  function updateExitAnchor() {
    if (!exitEl) return;
    if (!exitAnchor || exitEl.hidden || !exitEl.innerHTML) return;
    var w = appEl.clientWidth || global.innerWidth;
    var h = appEl.clientHeight || global.innerHeight;
    // 出口 UI 只锚定其绑定的出口对象（如员工电梯），绝不跟随玩家最近交互对象，
    // 否则"乘电梯下行"会挂在别的物件（如配电柜）头上造成误会
    var objAnchor = exitAnchor.object ? getAnchor(exitAnchor.object) : null;
    var a = objAnchor || { x: exitAnchor.x, y: exitAnchor.y, z: exitAnchor.z };
    var ew = exitEl.offsetWidth || 120;
    var eh = exitEl.offsetHeight || 44;
    tmpV.set(a.x, a.y, a.z).project(camera);
    if (!objAnchor && tmpV.z > 1) {
      exitEl.style.opacity = '0';
      exitEl.style.pointerEvents = 'none';
      return;
    }
    if (objAnchor) {
      var sx = clamp((tmpV.x * 0.5 + 0.5) * w, 64, w - 64);
      var sy = clamp((-tmpV.y * 0.5 + 0.5) * h, 86, h - 96);
      var left = clamp(sx, ew / 2 + 8, w - ew / 2 - 8);
      var top = sy + 8;
      if (top + eh > h - 118) top = Math.max(8, sy - 52 - eh - 8);
      exitEl.style.left = left + 'px';
      exitEl.style.top = top + 'px';
      exitEl.style.transform = 'translate(-50%, 0)';
    } else {
      var wx = clamp((tmpV.x * 0.5 + 0.5) * w, ew / 2 + 8, w - ew / 2 - 8);
      var wy = clamp((-tmpV.y * 0.5 + 0.5) * h, 100, h - 180 - eh / 2);
      exitEl.style.left = wx + 'px';
      exitEl.style.top = wy + 'px';
      exitEl.style.transform = 'translate(-50%, -50%)';
    }
    exitEl.style.opacity = '';
    exitEl.style.pointerEvents = '';
  }

  /* ---------------- 指针交互 ---------------- */

  function canvasNdc(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -((clientY - rect.top) / rect.height) * 2 + 1
    };
  }

  function pickObject(clientX, clientY) {
    var ndc = canvasNdc(clientX, clientY);
    raycaster.setFromCamera(ndc, camera);
    var roots = [];
    registered.forEach(function (e, id) {
      if (!meta[id]) return;
      if (!e.root.visible || !isShown(e.root)) return;
      roots.push(e.root);
    });
    if (!roots.length) return null;
    var hits = raycaster.intersectObjects(roots, true);
    for (var i = 0; i < hits.length; i++) {
      var id = findEsId(hits[i].object);
      if (id && meta[id] && registered.has(id)) {
        return { id: id, point: hits[i].point };
      }
    }
    return null;
  }

  function groundPoint(clientX, clientY) {
    var ndc = canvasNdc(clientX, clientY);
    raycaster.setFromCamera(ndc, camera);
    var out = new T.Vector3();
    var hit = raycaster.ray.intersectPlane(groundPlane, out);
    if (!hit) return null;
    return { x: out.x, z: out.z };
  }

  function clampToFloor(p) {
    var r = player.r + 0.12;
    return {
      x: clamp(p.x, bounds.minX + r, bounds.maxX - r),
      z: clamp(p.z, bounds.minZ + r, bounds.maxZ - r)
    };
  }

  function moveTowardObject(id) {
    var a = getAnchor(id);
    if (!a) return;
    var dx = player.x - a.x, dz = player.z - a.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.001) { dx = 0; dz = 1; d = 1; }
    var stand = entryRadius(id) * 0.72;
    var p = clampToFloor({ x: a.x + (dx / d) * stand, z: a.z + (dz / d) * stand });
    if (collidesAt(p.x, p.z)) {
      // 尝试沿八个方向找最近可站立点
      var best = null, bestD = 1e9;
      for (var i = 0; i < 16; i++) {
        var ang = (i / 16) * Math.PI * 2;
        var cx = clamp(a.x + Math.cos(ang) * stand, bounds.minX + 0.5, bounds.maxX - 0.5);
        var cz = clamp(a.z + Math.sin(ang) * stand, bounds.minZ + 0.5, bounds.maxZ - 0.5);
        if (collidesAt(cx, cz)) continue;
        var dd = dist2D(cx, cz, player.x, player.z);
        if (dd < bestD) { bestD = dd; best = { x: cx, z: cz }; }
      }
      if (best) p = best;
    }
    moveTarget = p;
    stuckTime = 0;
  }

  function handleTap(clientX, clientY) {
    if (!def) return;
    var pick = pickObject(clientX, clientY);
    if (pick) {
      if (pick.id === nearId) {
        if (typeof callbacks.onInteract === 'function') callbacks.onInteract(pick.id);
      } else {
        moveTowardObject(pick.id);
      }
      return;
    }
    var gp = groundPoint(clientX, clientY);
    if (!gp) return;
    moveTarget = clampToFloor(gp);
    stuckTime = 0;
    if (typeof callbacks.onTapGround === 'function') callbacks.onTapGround(moveTarget);
  }

  function onCanvasDown(e) {
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
    ptr.down = true; ptr.id = e.pointerId;
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = false; ptr.t = performance.now();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (e.pointerType === 'mouse') mouse.down = true;
  }

  function onCanvasMove(e) {
    if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = true; }
    if (ptr.down && e.pointerId === ptr.id) {
      if (Math.abs(e.clientX - ptr.x) > 9 || Math.abs(e.clientY - ptr.y) > 9) ptr.moved = true;
    }
  }

  function onCanvasUp(e) {
    if (!ptr.down || e.pointerId !== ptr.id) return;
    ptr.down = false;
    if (e.pointerType === 'mouse') mouse.down = false;
    var dt = performance.now() - ptr.t;
    if (!ptr.moved && dt < 700) {
      handleTap(e.clientX, e.clientY);
    }
  }

  /* ---------------- 摇杆 / 键盘 ---------------- */

  function onJoyDown(e) {
    e.preventDefault(); e.stopPropagation();
    if (joy.active) return;
    var rect = joy.el.getBoundingClientRect();
    joy.cx = rect.left + rect.width / 2;
    joy.cy = rect.top + rect.height / 2;
    joy.radius = Math.max(36, Math.min(rect.width, rect.height) * 0.38);
    joy.active = true; joy.id = e.pointerId;
    joy.el.classList.add('is-active');
    updateJoy(e.clientX, e.clientY);
    try { joy.el.setPointerCapture(e.pointerId); } catch (err) {}
  }

  function onJoyMove(e) {
    if (!joy.active || e.pointerId !== joy.id) return;
    e.preventDefault();
    updateJoy(e.clientX, e.clientY);
  }

  function onJoyUp(e) {
    if (!joy.active || e.pointerId !== joy.id) return;
    endJoy();
  }

  function updateJoy(cx, cy) {
    var dx = cx - joy.cx, dy = cy - joy.cy;
    var len = Math.sqrt(dx * dx + dy * dy);
    var max = joy.radius;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; len = max; }
    var nx = dx / max, ny = dy / max;
    joy.dx = nx; joy.dz = ny;
    if (joy.thumb) joy.thumb.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  }

  function endJoy() {
    joy.active = false; joy.id = null; joy.dx = 0; joy.dz = 0;
    if (joy.el) joy.el.classList.remove('is-active');
    if (joy.thumb) joy.thumb.style.transform = 'translate(0,0)';
  }

  function onKeyDown(e) {
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    keys[e.key] = true;
    if (e.key === 'Escape') {
      if (typeof global.ESApp !== 'undefined' && global.ESApp && typeof global.ESApp.onEscape === 'function') global.ESApp.onEscape();
    }
  }
  function onKeyUp(e) { keys[e.key] = false; }

  function onVisibility() {
    tabVisible = !document.hidden;
    if (tabVisible && running) { lastT = performance.now(); requestTick(); }
  }

  /* ---------------- 主循环 ---------------- */

  function frame(now) {
    rafId = 0;
    if (!running) return;
    if (!tabVisible) return;
    var dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    elapsed += dt;
    updateMovement(dt);
    updateCamera(dt, false);
    for (var i = 0; i < animators.length; i++) {
      try { animators[i](dt, elapsed, stateRef); } catch (e) { /* 保持循环 */ }
    }
    updateNear();
    updateLabels();
    updateExitAnchor();
    if (renderer && scene && camera) renderer.render(scene, camera);
    requestTick();
  }

  function requestTick() {
    if (rafId || !running) return;
    rafId = global.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (running) return;
    running = true;
    lastT = performance.now();
    requestTick();
  }

  function stopLoop() {
    running = false;
    if (rafId) { global.cancelAnimationFrame(rafId); rafId = 0; }
  }

  /* ---------------- 对外 API ---------------- */

  function getPlayerPos() { return { x: player.x, z: player.z, facing: player.facing }; }
  function teleport(x, z) {
    var p = clampToFloor({ x: x, z: z });
    player.x = p.x; player.z = p.z;
    moveAnchor.x = p.x; moveAnchor.z = p.z;
    moveTarget = null;
    playerMesh.position.set(player.x, 0, player.z);
    updateCamera(1, true);
  }
  function getNearId() { return nearId; }
  function isNear(id) { return nearId === id; }
  function projectObject(id) {
    var a = getAnchor(id);
    if (!a) return null;
    var w = appEl.clientWidth || global.innerWidth;
    var h = appEl.clientHeight || global.innerHeight;
    tmpV2.set(a.x, a.y, a.z).project(camera);
    if (tmpV2.z > 1) return null;
    return {
      x: (tmpV2.x * 0.5 + 0.5) * w,
      y: (-tmpV2.y * 0.5 + 0.5) * h,
      visible: !!registered.get(id) && registered.get(id).root.visible
    };
  }
  function getSceneKey() { return sceneKey; }
  function getAnchorOf(id) { return getAnchor(id); }
  function setPlayerSpeed(s) { player.speed = s; }
  function getColliders() { return colliders.slice(); }

  global.ESEngine = {
    init: init,
    loadRoom: loadRoom,
    unload: unload,
    syncState: syncState,
    setMeta: setMeta,
    getPlayerPos: getPlayerPos,
    teleport: teleport,
    getNearId: getNearId,
    isNear: isNear,
    projectObject: projectObject,
    setExitAnchor: setExitAnchor,
    refreshExit: updateExitAnchor,
    getAnchorOf: getAnchorOf,
    getSceneKey: getSceneKey,
    resize: resize,
    handleTapAt: function (x, y) { handleTap(x, y); },
    setMoveTarget: function (x, z) { moveTarget = clampToFloor({ x: x, z: z }); stuckTime = 0; },
    getMoveTarget: function () { return moveTarget ? { x: moveTarget.x, z: moveTarget.z } : null; },
    getColliders: getColliders,
    setPlayerSpeed: setPlayerSpeed,
    setPlayerStyle: setPlayerStyle,
    getPlayerStyle: function () { return playerStyle; }
  };
})(window);
