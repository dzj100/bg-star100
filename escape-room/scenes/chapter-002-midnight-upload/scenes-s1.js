/**
 * scenes-s1.js — S1 第88层·接待中庭 程序化场景（第二章《子夜上载》）
 * 挂到 global.ES_SCENES.s1
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var CYAN = 0x28e0c8;
  var PINK = 0xff4fa3;
  var AMBER = 0xffb648;

  SCENES.s1 = {
    bounds: { minX: -7, maxX: 7, minZ: -6, maxZ: 6 },
    spawn: { x: 0, z: 4.2, face: Math.PI },
    lighting: {
      hemiSky: 0xa9c6e4, hemiGround: 0x3a4656, hemiIntensity: 1.15,
      ambColor: 0x6a86a0, ambIntensity: 0.72,
      dirColor: 0xe2f1ff, dirIntensity: 0.55,
      bg: 0x05080f, ringColor: CYAN
    },
    colliders: [
      { x: 0, z: -4.9, w: 3.4, d: 1.0 },       // 全息前台
      { x: 0.05, z: 0.3, r: 1.45 },            // 数据喷泉池
      { x: 5.8, z: -3.4, w: 1.0, d: 1.6 },     // 配电柜
      { x: -5.9, z: -2.6, w: 0.9, d: 2.2 },    // 储物柜
      { x: 1.7, z: -4.35, r: 0.4 },            // 前台绿植
      { x: -6.55, z: -1.0, w: 0.5, d: 3.6 },   // 广告牌基座
      { x: 4.8, z: -5.55, w: 2.2, d: 0.5 }     // 电梯口
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 3.2;

      /* ---------- 贴图 / 材质 ---------- */
      var floorTex = K.texLib.floorMetalGrid();
      var panelTex = K.texLib.wallPanel();
      var glassTex = K.texLib.glassFacade();

      var floorMat = K.std(0xcfd8e6, { map: floorTex, roughness: 0.4, metalness: 0.155 });
      var wallMat = K.std(0xffffff, { map: panelTex, roughness: 0.6, metalness: 0.155 });
      var darkMetal = K.std(0x3d5068, { roughness: 0.45, metalness: 0.15 });
      var glassMat = K.std(0x9fc8ff, { map: glassTex, roughness: 0.15, metalness: 0.15, transparent: true, opacity: 0.45 });

      /* ---------- 地面 ---------- */
      var floor = K.ground(14, 12, floorMat);
      W.add(floor);
      // 中央导光带
      var guideMat = K.emissive(CYAN, 0.1);
      var guide = K.ground(0.6, 11.2, guideMat);
      guide.position.set(0, 0.015, -0.4);
      W.add(guide);

      /* ---------- 墙体 ---------- */
      var north = K.box(14.2, WALL_H, 0.24, wallMat); north.position.set(0, 0, -6); W.add(north);
      var west = K.box(0.24, WALL_H, 12.2, wallMat); west.position.set(-7, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 12.2, wallMat); east.position.set(7, 0, 0); W.add(east);
      var south = K.box(14.2, 1.7, 0.24, wallMat); south.position.set(0, 0, 6); W.add(south);

      // 北墙高侧玻璃幕（透出城景）
      var skyGlass = K.box(13.6, 1.4, 0.08, glassMat); skyGlass.position.set(0, 2.0, -6.05); W.add(skyGlass);
      // 玻璃后的城市灯海（点阵）
      var cityPts = K.particles({ count: 90, mode: 'dust', color: 0x6fb4ff, size: 0.05, opacity: 0.7, area: { x: 0, z: -6.3, y: 1.6, w: 12, d: 0.4, h: 1.2 } });
      cityPts.position.y = 1.6;
      W.add(cityPts);

      /* ---------- 墙裙霓虹灯带（供电后点亮） ---------- */
      var stripMats = [];
      function neonLine(x1, z1, x2, z2, y) {
        var dx = x2 - x1, dz = z2 - z1;
        var len = Math.sqrt(dx * dx + dz * dz);
        var strip = K.box(len, 0.045, 0.045, null);
        strip.material = K.emissive(CYAN, 0.08);
        stripMats.push(strip.material);
        strip.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
        strip.rotation.y = -Math.atan2(dz, dx);
        W.add(strip);
        return strip;
      }
      neonLine(-6.6, -5.75, 6.6, -5.75, 0.34);
      neonLine(-6.75, -5.5, -6.75, 5.5, 0.34);
      neonLine(6.75, -5.5, 6.75, 5.5, 0.34);
      neonLine(-6.6, 5.75, 6.6, 5.75, 0.34);

      /* ---------- 全息前台（北墙中央） ---------- */
      var deskGroup = new T.Group();
      deskGroup.position.set(0, 0, -4.9);
      W.add(deskGroup);
      var deskBody = K.box(3.2, 1.05, 0.9, darkMetal); deskGroup.add(deskBody);
      var deskTop = K.box(3.4, 0.07, 1.05, K.std(0x2c3e52, { roughness: 0.3, metalness: 0.15 })); deskTop.position.y = 1.06; deskGroup.add(deskTop);
      var deskEdge = K.box(3.3, 0.03, 0.05, K.emissive(CYAN, 0.08)); deskEdge.position.set(0, 1.03, 0.5); deskGroup.add(deskEdge);
      var holo = K.holoPanel(['身份确认手续 · 待办理', '签名栏：＿＿＿＿'], { w: 1.9, h: 1.0, tw: 384, th: 192, fontSize: 34, lineHeight: 44 });
      holo.position.set(0, 1.85, -0.15);
      deskGroup.add(holo);
      var holoLight = new T.PointLight(CYAN, 0, 6, 1.8);
      holoLight.position.set(0, 2.0, -4.4);
      W.add(holoLight);
      ctx.reg('o_s1_desk', deskGroup, { offset: [0, 1.4, 0.3], radius: 2.4 });

      /* ---------- 霓虹广告牌（西墙） ---------- */
      var bbGroup = new T.Group();
      bbGroup.position.set(-6.82, 0, -1.0);
      bbGroup.rotation.y = Math.PI / 2;
      W.add(bbGroup);
      var bbFrame = K.box(4.4, 2.5, 0.18, darkMetal); bbGroup.add(bbFrame);
      var bbDark = K.plane(4.1, 2.2, K.std(0x050a12, { roughness: 0.25, metalness: 0.15 }));
      bbDark.position.set(0, 1.25, 0.1); bbGroup.add(bbDark);
      var bbGraffiti = K.plane(3.6, 0.5, K.std(0xffffff, {
        map: K.textTex('s1_graffiti', '88 层没有活人', { w: 512, h: 96, bg: '#050a12', color: '#ff4fa3', fontSize: 54, font: '"Microsoft YaHei",sans-serif' }),
        transparent: true, opacity: 0.9, emissive: 0xff4fa3, emissiveIntensity: 0.9, emissiveMap: K.textTex('s1_graffiti_e', '88 层没有活人', { w: 512, h: 96, bg: '#000000', color: '#ff4fa3', fontSize: 54, font: '"Microsoft YaHei",sans-serif' })
      }));
      bbGraffiti.position.set(0, 1.5, 0.13);
      bbGraffiti.visible = false;
      bbGroup.add(bbGraffiti);
      var bbAd = K.plane(3.9, 1.6, K.std(0xffffff, {
        map: K.textTex('s1_ad', ['回声集团', '把记忆交给我们'], { w: 512, h: 224, bg: '#0a1a2e', color: '#9fd8ff', fontSize: 56, lineHeight: 76, font: '"Microsoft YaHei",sans-serif' }),
        transparent: true, opacity: 0.0
      }));
      bbAd.position.set(0, 1.05, 0.14);
      bbGroup.add(bbAd);
      var bbLight = new T.PointLight(PINK, 0, 7, 1.8);
      bbLight.position.set(-6.0, 2.2, -1.0);
      W.add(bbLight);
      ctx.reg('o_s1_billboard', bbGroup, { anchor: [-6.0, 1.5, -1.0], radius: 2.6 });

      /* ---------- 城市导览壁报（东墙） ---------- */
      var posterGroup = new T.Group();
      posterGroup.position.set(6.86, 0, 0.6);
      posterGroup.rotation.y = -Math.PI / 2;
      W.add(posterGroup);
      var poster = K.plane(1.5, 2.0, K.std(0xffffff, {
        map: K.textTex('s1_poster', ['天穹合拢', '永昼始于', '2089', '回声塔 · 记忆安放之处'], { w: 256, h: 340, bg: '#10202e', color: '#bfe0ff', fontSize: 36, lineHeight: 62, border: '#2c5a78', borderWidth: 6, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.85, emissive: 0x10283e, emissiveIntensity: 0.5
      }));
      poster.position.set(0, 1.15, 0.02);
      posterGroup.add(poster);
      // 落成年份描粗（红色 underline 表示有人强调过）
      var underline = K.box(0.66, 0.035, 0.01, K.emissive(PINK, 0.7));
      underline.position.set(0, 1.62, 0.04);
      posterGroup.add(underline);
      ctx.reg('o_s1_poster', posterGroup, { anchor: [6.5, 1.4, 0.6], radius: 2.2 });

      /* ---------- 数据喷泉（中央） ---------- */
      var fountainGroup = new T.Group();
      fountainGroup.position.set(0.05, 0, 0.3);
      W.add(fountainGroup);
      var pool = K.cyl(1.5, 1.62, 0.42, darkMetal, 28); fountainGroup.add(pool);
      var water = K.cyl(1.34, 1.34, 0.1, K.std(0x0a2233, { roughness: 0.15, metalness: 0.15, transparent: true, opacity: 0.85 }), 24);
      water.position.y = 0.38; fountainGroup.add(water);
      var core = K.cyl(0.14, 0.2, 1.1, K.std(0x16222e, { roughness: 0.5, metalness: 0.15 }), 10);
      core.position.y = 0.3; fountainGroup.add(core);
      var coreRing = K.cyl(0.24, 0.24, 0.04, K.emissive(CYAN, 0.08), 14);
      coreRing.position.y = 1.2; fountainGroup.add(coreRing);
      var waterJet = K.particles({ count: 70, mode: 'dust', color: CYAN, size: 0.05, opacity: 0.0, area: { x: 0, z: 0, y: 1.8, w: 0.8, d: 0.8, h: 1.6 } });
      fountainGroup.add(waterJet);
      var poolGlow = K.cyl(1.44, 1.44, 0.02, K.emissive(CYAN, 0.0), 24);
      poolGlow.position.y = 0.43; fountainGroup.add(poolGlow);
      ctx.reg('o_s1_fountain', fountainGroup, { offset: [0, 1.1, 0], radius: 2.2 });

      /* ---------- 配电柜（东墙北段） ---------- */
      var powerGroup = new T.Group();
      powerGroup.position.set(5.8, 0, -3.4);
      powerGroup.rotation.y = -Math.PI / 2;
      W.add(powerGroup);
      var pBody = K.box(1.5, 1.9, 0.55, darkMetal); powerGroup.add(pBody);
      var pFace = K.box(1.3, 1.6, 0.06, K.std(0x36485c, { roughness: 0.4, metalness: 0.15 })); pFace.position.set(0, 0.98, 0.29); powerGroup.add(pFace);
      var levers = [];
      var leverDefs = ['主闸', '备援', '稳压', '回路'];
      for (var li = 0; li < 4; li++) {
        var lv = new T.Group();
        var stem = K.box(0.09, 0.34, 0.09, K.std(0x39506a, { metalness: 0.15, roughness: 0.35 }));
        stem.position.set(0, 0, 0.1);
        lv.add(stem);
        var knob = K.box(0.16, 0.1, 0.2, K.std(0x7f8fa0, { metalness: 0.155, roughness: 0.3 }));
        knob.position.set(0, 0.17, 0.1);
        lv.add(knob);
        lv.position.set(-0.45 + li * 0.3, 0.86, 0.2);
        lv.rotation.x = 0.9; // 未合闸（向下）
        powerGroup.add(lv);
        levers.push(lv);
        var lbl = K.plane(0.26, 0.11, K.std(0xffffff, {
          map: K.textTex('s1_lev_' + li, leverDefs[li], { w: 96, h: 44, bg: '#101c28', color: '#8fb8d8', fontSize: 26, font: '"Microsoft YaHei",sans-serif' }),
          roughness: 0.8
        }));
        lbl.position.set(-0.45 + li * 0.3, 1.62, 0.33);
        powerGroup.add(lbl);
      }
      var powerLamp = K.box(0.5, 0.07, 0.05, K.emissive(0x8a2222, 0.5));
      powerLamp.position.set(0, 0.35, 0.31);
      powerGroup.add(powerLamp);
      ctx.reg('o_s1_powerbox', powerGroup, { offset: [0, 1.3, 0.5], radius: 2.2 });

      /* ---------- 供电流程图（配电柜旁立牌） ---------- */
      var flowGroup = new T.Group();
      flowGroup.position.set(5.35, 0, -2.35);
      flowGroup.rotation.y = -Math.PI / 2;
      W.add(flowGroup);
      var flowPole = K.box(0.05, 1.15, 0.05, darkMetal); flowPole.position.y = 0.575; flowGroup.add(flowPole);
      var flowBase = K.box(0.34, 0.05, 0.34, darkMetal); flowBase.position.y = 0.025; flowGroup.add(flowBase);
      var flowPaper = K.plane(0.52, 0.66, K.std(0xffffff, {
        map: K.textTex('s1_flow', ['供电恢复流程', '① 主闸  ② 备援', '③ 稳压  ④ 回路', '值班工程师 · 林岸'], {
          w: 192, h: 244, bg: '#e2d6bc', color: '#3a2a1a', fontSize: 24, lineHeight: 52,
          paper: 'plain', border: '#8a744e', borderWidth: 5
        }),
        roughness: 0.85, emissive: 0x201808, emissiveIntensity: 0.35
      }));
      flowPaper.position.set(0, 1.32, 0.03);
      flowPaper.rotation.z = -0.04;
      flowGroup.add(flowPaper);
      var flowBack = K.box(0.54, 0.68, 0.02, darkMetal); flowBack.position.set(0, 1.32, 0.005); flowGroup.add(flowBack);
      ctx.reg('o_s1_flow', flowGroup, { offset: [0, 1.1, 0], radius: 2.0 });

      /* ---------- 访客储物柜（西墙） ---------- */
      var lockerGroup = new T.Group();
      lockerGroup.position.set(-5.9, 0, -2.6);
      lockerGroup.rotation.y = Math.PI / 2;
      W.add(lockerGroup);
      var lBody = K.box(2.0, 1.9, 0.5, darkMetal); lockerGroup.add(lBody);
      var lDoor = K.box(0.86, 1.6, 0.05, K.std(0x36485c, { roughness: 0.45, metalness: 0.15 }));
      lDoor.position.set(-0.5, 0.95, 0.27);
      lockerGroup.add(lDoor);
      var lDoor2 = K.box(0.86, 1.6, 0.05, K.std(0x1c2a38, { roughness: 0.45, metalness: 0.15 }));
      lDoor2.position.set(0.5, 0.95, 0.27);
      lockerGroup.add(lDoor2);
      /* 柜身谜面小字：“密码 = 本层最值得纪念的年份” */
      var lockerNote = K.plane(0.92, 0.15, K.std(0xffffff, {
        map: K.textTex('s1_locker_note', '密码 = 本层最值得纪念的年份', {
          w: 320, h: 52, bg: '#e2d6bc', color: '#3a2a1a', fontSize: 26, paper: 'plain'
        }),
        roughness: 0.85, emissive: 0x1c1408, emissiveIntensity: 0.3
      }));
      lockerNote.position.set(0, 1.72, 0.31);
      lockerGroup.add(lockerNote);
      var keypad = K.plane(0.3, 0.4, K.std(0xffffff, {
        map: K.textTex('s1_keypad', ['2089', '····'], { w: 96, h: 128, bg: '#060c14', color: '#2c4456', fontSize: 30, lineHeight: 44, font: '"Courier New",monospace' }),
        roughness: 0.6, emissive: 0x0a1826, emissiveIntensity: 0.4
      }));
      keypad.position.set(0.0, 1.5, 0.29);
      lockerGroup.add(keypad);
      var keypadGlow = K.plane(0.34, 0.44, K.emissive(CYAN, 0.0));
      keypadGlow.position.set(0, 1.5, 0.285);
      lockerGroup.add(keypadGlow);
      var lockerInner = K.box(0.8, 0.7, 0.04, K.emissive(AMBER, 0.0));
      lockerInner.position.set(-0.5, 0.7, 0.24);
      lockerGroup.add(lockerInner);
      ctx.reg('o_s1_locker', lockerGroup, { offset: [0, 1.4, 0.5], radius: 2.2 });

      /* ---------- 前台绿植 ---------- */
      var plantGroup = new T.Group();
      plantGroup.position.set(1.7, 0, -4.35);
      W.add(plantGroup);
      var pot = K.cyl(0.22, 0.28, 0.4, K.std(0x27313d, { roughness: 0.6, metalness: 0.15 }), 12);
      plantGroup.add(pot);
      var leafMat = K.std(0x1e4034, { roughness: 0.7 });
      for (var pi = 0; pi < 5; pi++) {
        var leaf = K.cyl(0.008, 0.05, 0.6 + (pi % 3) * 0.14, leafMat, 5);
        leaf.position.set(Math.sin(pi * 2.4) * 0.1, 0.3, Math.cos(pi * 2.4) * 0.1);
        leaf.rotation.z = Math.sin(pi * 2.4) * 0.35;
        leaf.rotation.x = Math.cos(pi * 2.4) * 0.3;
        plantGroup.add(leaf);
      }
      var badgeCard = K.plane(0.16, 0.24, K.std(0xffffff, {
        map: K.textTex('s1_badge', '林', { w: 48, h: 72, bg: '#c8ccd2', color: '#22303e', fontSize: 34, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.9
      }));
      badgeCard.rotation.x = -Math.PI / 2.4;
      badgeCard.position.set(0.14, 0.42, 0.1);
      plantGroup.add(badgeCard);
      ctx.reg('o_s1_plant', plantGroup, { offset: [0, 0.6, 0], radius: 1.9 });

      /* ---------- 员工电梯（东北角） ---------- */
      var elevGroup = new T.Group();
      elevGroup.position.set(4.8, 0, -5.55);
      W.add(elevGroup);
      var eFrame = K.box(2.2, 2.5, 0.3, darkMetal); elevGroup.add(eFrame);
      var eDoorL = K.box(0.55, 2.2, 0.08, K.std(0x2c3e52, { roughness: 0.3, metalness: 0.15 })); eDoorL.position.set(-0.29, 0, 0.2); elevGroup.add(eDoorL);
      var eDoorR = eDoorL.clone(); eDoorR.position.x = 0.29; elevGroup.add(eDoorR);
      var eSeam = K.box(0.02, 2.2, 0.06, K.emissive(CYAN, 0.0)); eSeam.position.set(0, 1.1, 0.24); elevGroup.add(eSeam);
      var reader = K.box(0.12, 0.18, 0.05, K.std(0x0a121c, { roughness: 0.4 }));
      reader.position.set(0.62, 1.3, 0.28);
      elevGroup.add(reader);
      var readerLight = K.sphere(0.035, K.emissive(0xd83a3a, 1.2), 8);
      readerLight.position.set(0.62, 1.42, 0.3);
      elevGroup.add(readerLight);
      var elevInner = K.plane(1.0, 2.1, K.emissive(0x1a4a50, 0.0));
      elevInner.position.set(0, 0, 0.05);
      elevInner.visible = false;
      elevGroup.add(elevInner);
      ctx.reg('o_s1_elevator', elevGroup, { offset: [0, 1.5, 0.35], radius: 2.2 });

      /* ---------- 应急红光（供电前） ---------- */
      var emLight1 = new T.PointLight(0xd8452a, 1.8, 12, 1.8);
      emLight1.position.set(-3.5, 2.6, 0);
      W.add(emLight1);
      var emLight2 = new T.PointLight(0xd8452a, 1.6, 12, 1.8);
      emLight2.position.set(3.5, 2.6, -2);
      W.add(emLight2);
      var emBeacons = [];
      for (var bi = 0; bi < 3; bi++) {
        var beacon = K.sphere(0.05, K.emissive(0xd8452a, 1.1), 8);
        beacon.position.set(-4 + bi * 4, 2.85, -5.7);
        W.add(beacon);
        emBeacons.push(beacon);
      }

      /* ---------- 尘埃粒子 ---------- */
      var dust = K.particles({ count: 100, mode: 'dust', color: 0x7fd8cc, size: 0.04, opacity: 0.28, area: { x: 0, z: 0, y: 2.6, w: 12, d: 10, h: 2.4 } });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      ctx.hook(function (state) {
        if (!state) return;
        var on = !!(state.flags && state.flags.s1_power_on);
        for (var i = 0; i < stripMats.length; i++) stripMats[i].emissiveIntensity = on ? 1.3 : 0.08;
        guideMat.emissiveIntensity = on ? 0.7 : 0.06;
        bbGraffiti.visible = on;
        bbAd.material.opacity = on ? 0.85 : 0.0;
        bbLight.intensity = on ? 1.1 : 0;
        holo.material.opacity = on ? 0.85 : 0.12;
        holoLight.intensity = on ? 1.0 : 0;
        deskEdge.material.emissiveIntensity = on ? 1.2 : 0.08;
        coreRing.material.emissiveIntensity = on ? 1.0 : 0.08;
        poolGlow.material.emissiveIntensity = on ? 0.5 : 0.0;
        waterJet.material.opacity = on ? 0.5 : 0.0;
        var opened = !!(state.solved && state.solved.p1_2);
        levers.forEach(function (lv) { lv.rotation.x = on ? -0.9 : 0.9; });
        powerLamp.material.emissive.set(on ? 0x28e0c8 : 0x8a2222);
        powerLamp.material.emissiveIntensity = on ? 1.4 : 0.5;
        keypadGlow.material.emissiveIntensity = on ? 0.8 : 0.0;
        lockerInner.material.emissiveIntensity = opened ? 0.9 : 0.0;
        lDoor.rotation.y = opened ? -0.5 : 0;
        lDoor.position.x = opened ? -0.92 : -0.5;
        var elevOpen = !!(state.flags && state.flags.s1_elevator_open);
        eDoorL.position.x = elevOpen ? -0.62 : -0.29;
        eDoorR.position.x = elevOpen ? 0.62 : 0.29;
        eSeam.material.emissiveIntensity = elevOpen ? 1.2 : 0.0;
        elevInner.visible = elevOpen;
        elevInner.material.emissiveIntensity = elevOpen ? 0.5 : 0.0;
        readerLight.material.emissive.set(elevOpen ? 0x35e08a : 0xd83a3a);
        emLight1.intensity = on ? 0.12 : 1.0;
        emLight2.intensity = on ? 0.1 : 0.9;
        emBeacons.forEach(function (b) { b.material.emissiveIntensity = on ? 0.08 : 1.1; });
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dust.userData.update(dt);
        cityPts.userData.update(dt);
        if (state && state.flags && state.flags.s1_power_on) {
          waterJet.userData.update(dt);
          guideMat.emissiveIntensity = 0.7 + Math.sin(t * 2.1) * 0.12;
          holo.material.opacity = 0.78 + Math.sin(t * 3.3) * 0.07;
        } else {
          emBeacons.forEach(function (b, i) { b.material.emissiveIntensity = 0.7 + Math.sin(t * 3.0 + i * 2.1) * 0.5; });
        }
      });
    }
  };
})(window);
