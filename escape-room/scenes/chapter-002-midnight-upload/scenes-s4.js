/**
 * scenes-s4.js — S4 观测穹顶 程序化场景（第二章《子夜上载》）
 * 挂到 global.ES_SCENES.s4
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var CYAN = 0x28e0c8;
  var BLUE = 0x6fb4ff;
  var AMBER = 0xffb648;
  var PINK = 0xff4fa3;

  SCENES.s4 = {
    bounds: { minX: -6, maxX: 6, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: 0, z: 4.0, face: Math.PI },
    lighting: {
      hemiSky: 0xa9c6e4, hemiGround: 0x3a4656, hemiIntensity: 1.15,
      ambColor: 0x6a86a0, ambIntensity: 0.72,
      dirColor: 0xe2f1ff, dirIntensity: 0.55,
      bg: 0x03060c, ringColor: CYAN
    },
    colliders: [
      { x: -2.8, z: -1.4, w: 2.4, d: 1.3 },    // 星图投影台
      { x: 0, z: -4.9, w: 2.4, d: 0.7 },       // 升降井盖
      { x: 3.6, z: -2.8, w: 1.0, d: 0.9 },     // 哨戒灯支柱座
      { x: -4.9, z: 1.6, w: 1.0, d: 1.4 },     // 天文望远镜架
      { x: 4.9, z: 1.9, w: 1.0, d: 1.2 }       // 观测设备架
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 2.6;

      /* ---------- 贴图 / 材质 ---------- */
      var floorTex = K.texLib.floorMetalGrid();
      var glassTex = K.texLib.glassFacade();

      var floorMat = K.std(0xaab6c6, { map: floorTex, roughness: 0.45, metalness: 0.15 });
      var wallMat = K.std(0xffffff, { map: K.texLib.wallPanel(), roughness: 0.6, metalness: 0.155 });
      var darkMetal = K.std(0x3d5068, { roughness: 0.45, metalness: 0.15 });
      var glassMat = K.std(0x8fc0ff, { map: glassTex, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.3 });

      /* ---------- 地面 ---------- */
      var floor = K.ground(12.4, 11.2, floorMat);
      W.add(floor);
      // 中央同心环光纹
      var ringGlow = K.ground(6.0, 6.0, K.std(0x0a1826, { roughness: 0.35, metalness: 0.15, transparent: true, opacity: 0.5 }));
      ringGlow.position.y = 0.012;
      W.add(ringGlow);
      var ringLine = new T.Mesh(new T.RingGeometry(2.55, 2.62, 48), K.basic(CYAN, { transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false }));
      ringLine.rotation.x = -Math.PI / 2;
      ringLine.position.y = 0.02;
      W.add(ringLine);

      /* ---------- 低墙 + 玻璃穹顶 ---------- */
      var north = K.box(12.6, WALL_H, 0.24, wallMat); north.position.set(0, 0, -5.5); W.add(north);
      var west = K.box(0.24, WALL_H, 11.2, wallMat); west.position.set(-6, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 11.2, wallMat); east.position.set(6, 0, 0); W.add(east);
      var south = K.box(12.6, 1.5, 0.24, wallMat); south.position.set(0, 0, 5.5); W.add(south);
      // 墙上沿玻璃幕墙
      var glass1 = K.box(12.2, 1.3, 0.08, glassMat); glass1.position.set(0, 2.0, -5.45); W.add(glass1);
      var glassW = K.box(0.08, 1.3, 10.8, glassMat); glassW.position.set(-5.95, 2.0, 0); W.add(glassW);
      var glassE = K.box(0.08, 1.3, 10.8, glassMat); glassE.position.set(5.95, 2.0, 0); W.add(glassE);
      // 穹顶骨架（辐射梁，装饰）
      for (var di = 0; di < 8; di++) {
        var rib = K.box(0.09, 0.09, 5.4, darkMetal);
        rib.position.set(Math.sin(di * Math.PI / 4) * 3.4, 3.1, Math.cos(di * Math.PI / 4) * 3.4);
        rib.rotation.x = Math.cos(di * Math.PI / 4) * 0.6;
        rib.rotation.z = -Math.sin(di * Math.PI / 4) * 0.6;
        W.add(rib);
      }

      /* ---------- 星海（穹顶外） ---------- */
      var stars = K.particles({ count: 260, mode: 'dust', color: 0xcfe8ff, size: 0.05, opacity: 0.75, area: { x: 0, z: -0.5, y: 4.4, w: 13, d: 12, h: 2.6 } });
      stars.position.y = 3.0;
      W.add(stars);
      // 城市灯海（低处远景）
      var cityGlow = K.particles({ count: 140, mode: 'dust', color: 0x4a9ad8, size: 0.06, opacity: 0.5, area: { x: 0, z: 0, y: 0.4, w: 14, d: 13, h: 0.7 } });
      cityGlow.position.y = 2.0;
      W.add(cityGlow);

      /* ---------- 穹顶铭文（北墙） ---------- */
      var domeGroup = new T.Group();
      domeGroup.position.set(-3.9, 0, -5.36);
      W.add(domeGroup);
      var domeText = K.plane(2.3, 0.5, K.std(0xffffff, {
        map: K.textTex('s4_dome', ['献给仍在上升的人', '＿＿ ＿＿ ＿＿ ＿＿'], { w: 512, h: 112, bg: '#0c1620', color: '#9fc8e8', fontSize: 34, lineHeight: 44, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.7, emissive: 0x10283e, emissiveIntensity: 0.6
      }));
      domeText.position.set(0, 2.1, 0.02);
      domeGroup.add(domeText);
      ctx.reg('o_s4_dome', domeGroup, { offset: [0, 2.2, 0.3], radius: 2.4 });

      /* ---------- 星图投影台（西侧） ---------- */
      var tableGroup = new T.Group();
      tableGroup.position.set(-2.8, 0, -1.4);
      W.add(tableGroup);
      var tbBase = K.cyl(1.05, 1.2, 0.5, darkMetal, 20); tableGroup.add(tbBase);
      var tbTop = K.cyl(1.15, 1.15, 0.08, K.std(0x2c3e52, { roughness: 0.3, metalness: 0.15 }), 20); tbTop.position.y = 0.5; tableGroup.add(tbTop);
      // 四个光路槽位
      var slotMats = [];
      var slotPos = [[-0.55, -0.3], [-0.2, 0.35], [0.25, -0.28], [0.55, 0.3]];
      var slotNames = ['壹', '贰', '叁', '肆'];
      for (var si = 0; si < 4; si++) {
        var slot = K.cyl(0.14, 0.16, 0.1, K.std(0x16222e, { roughness: 0.4, metalness: 0.15 }), 12);
        slot.position.set(slotPos[si][0], 0.58, slotPos[si][1]);
        tableGroup.add(slot);
        var groove = K.cyl(0.1, 0.1, 0.03, K.emissive(CYAN, 0.1), 10);
        groove.position.set(slotPos[si][0], 0.64, slotPos[si][1]);
        tableGroup.add(groove);
        slotMats.push(groove.material);
        var lbl = K.plane(0.26, 0.12, K.std(0xffffff, {
          map: K.textTex('s4_slot_' + si, '光路·' + slotNames[si], { w: 96, h: 44, bg: '#101c28', color: '#8fb8d8', fontSize: 22, font: '"Microsoft YaHei",sans-serif' }),
          roughness: 0.8
        }));
        lbl.rotation.x = -Math.PI / 2.5;
        lbl.position.set(slotPos[si][0], 0.67, slotPos[si][1] + 0.24);
        tableGroup.add(lbl);
      }
      // 悬浮棱镜（八面体，未归位时漂浮在台上空）
      var prisms = [];
      var prismColors = [CYAN, AMBER, 0xd8455a, 0x8a5ad8];
      var prismGroup = new T.Group();
      tableGroup.add(prismGroup);
      for (var pri = 0; pri < 4; pri++) {
        var prism = new T.Mesh(
          new T.OctahedronGeometry(0.14),
          K.std(0xffffff, { roughness: 0.15, metalness: 0.15, transparent: true, opacity: 0.65, emissive: prismColors[pri], emissiveIntensity: 0.5 })
        );
        prism.position.set(-0.9 + pri * 0.6, 1.7, 0.1);
        prismGroup.add(prism);
        prisms.push(prism);
      }
      // 穹顶投影字（解开后）
      var solveText = K.holoPanel(['归 还'], { w: 2.2, h: 1.1, tw: 320, th: 160, fontSize: 96, color: 0x8fc0ff, textColor: '#bfe0ff' });
      solveText.position.set(0, 2.9, -1.4);
      solveText.rotation.x = -0.5;
      solveText.visible = false;
      W.add(solveText);
      var projLight = new T.PointLight(BLUE, 0, 8, 1.8);
      projLight.position.set(-2.8, 2.6, -1.4);
      W.add(projLight);
      ctx.reg('o_s4_table', tableGroup, { offset: [0, 1.3, 0], radius: 2.9 });
      // 棱镜座刻痕线索（台旁斜牌）
      var clueGroup = new T.Group();
      clueGroup.position.set(-4.2, 0, -0.4);
      clueGroup.rotation.y = 0.7;
      W.add(clueGroup);
      var clueBoard = K.plane(0.75, 0.5, K.std(0xffffff, {
        map: K.textTex('s4_clue', ['色痕', '青 琥 绯 曜'], { w: 160, h: 96, bg: '#101c28', color: '#8fb8d8', fontSize: 28, lineHeight: 40, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.85, emissive: 0x0e2030, emissiveIntensity: 0.4
      }));
      clueBoard.position.set(0, 0.95, 0.02);
      clueGroup.add(clueBoard);
      var clueStand = K.cyl(0.05, 0.08, 0.7, darkMetal, 8);
      clueStand.position.set(0, 0, 0);
      clueGroup.add(clueStand);
      ctx.reg('o_s4_clue', clueGroup, { offset: [0, 1.0, 0], radius: 2.2 });

      /* ---------- 哨戒灯（东北） ---------- */
      var sentryGroup = new T.Group();
      sentryGroup.position.set(3.6, 0, -2.8);
      W.add(sentryGroup);
      var sentryPole = K.cyl(0.07, 0.1, 2.3, darkMetal, 10); sentryGroup.add(sentryPole);
      var sentryArms = [];
      var sentryMats = [];
      var sentryLights = [];
      for (var sei = 0; sei < 3; sei++) {
        var arm = K.cyl(0.03, 0.03, 0.55, darkMetal, 6);
        arm.rotation.z = Math.PI / 2;
        arm.position.set(-0.3 + sei * 0.3, 2.35, 0.1);
        sentryGroup.add(arm);
        var lamp = K.sphere(0.11, K.emissive(0xd8452a, 1.1), 12);
        lamp.position.set(-0.52 + sei * 0.36, 2.3, 0.22);
        sentryGroup.add(lamp);
        sentryMats.push(lamp.material);
        var sl = new T.PointLight(0xd8452a, 0.5, 4.5, 1.9);
        sl.position.set(-0.52 + sei * 0.36, 2.3, 0.4);
        sentryGroup.add(sl);
        sentryLights.push(sl);
        // 扫掠光束（贴地）
        var beam = new T.Mesh(
          new T.ConeGeometry(0.5, 2.6, 12, 1, true),
          K.basic(0xd8452a, { transparent: true, opacity: 0.07, side: T.DoubleSide, depthWrite: false })
        );
        beam.position.set(-0.52 + sei * 0.36, 1.15, 0.3);
        beam.rotation.x = Math.PI;
        sentryGroup.add(beam);
        sentryArms.push(beam);
      }
      ctx.reg('o_s4_sentry', sentryGroup, { offset: [0, 2.4, 0.3], radius: 2.6 });

      /* ---------- 全息伊芙（哨戒离线后显现，北墙前） ---------- */
      var eveGroup = new T.Group();
      eveGroup.position.set(1.6, 0, -4.5);
      W.add(eveGroup);
      var eveBody = K.cyl(0.16, 0.3, 1.05, K.emissive(CYAN, 0.35, { base: 0x0a2a30 }), 12);
      eveBody.position.y = 0.52;
      eveGroup.add(eveBody);
      var eveHead = K.sphere(0.16, K.emissive(CYAN, 0.45, { base: 0x0a2a30 }), 12);
      eveHead.position.y = 1.24;
      eveGroup.add(eveHead);
      var eveBadge = K.plane(0.22, 0.16, K.std(0xffffff, {
        map: K.textTex('s4_evebadge', '林岸', { w: 72, h: 52, bg: '#0a2a30', color: '#b8fff0', fontSize: 28, font: '"Microsoft YaHei",sans-serif' }),
        transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending
      }));
      eveBadge.position.set(0.1, 0.95, 0.18);
      eveGroup.add(eveBadge);
      eveGroup.visible = false;
      W.add(eveGroup);
      var eveLight = new T.PointLight(CYAN, 0, 6, 1.8);
      eveLight.position.set(1.6, 1.8, -4.0);
      W.add(eveLight);
      ctx.reg('o_s4_eve', eveGroup, { offset: [0, 1.4, 0.2], radius: 2.3 });

      /* ---------- 升降井（北侧中央） ---------- */
      var hatchGroup = new T.Group();
      hatchGroup.position.set(0, 0, -4.9);
      W.add(hatchGroup);
      var hFrame = K.box(2.3, 0.22, 0.7, darkMetal); hFrame.position.y = 0.1; hatchGroup.add(hFrame);
      var hCover = K.box(1.7, 0.1, 0.6, K.std(0x2c3e52, { roughness: 0.35, metalness: 0.155 }));
      hCover.position.set(0, 0.2, 0);
      hatchGroup.add(hCover);
      var hLocks = [];
      for (var hli = 0; hli < 2; hli++) {
        var lock = K.box(0.22, 0.06, 0.5, K.std(0x7f8fa0, { metalness: 0.15, roughness: 0.3 }));
        lock.position.set(-0.6 + hli * 1.2, 0.26, 0);
        hatchGroup.add(lock);
        hLocks.push(lock);
      }
      var hDeep = K.plane(1.6, 0.5, K.emissive(0x1a4a50, 0.0));
      hDeep.position.set(0, 0.06, 0);
      hatchGroup.add(hDeep);
      var hatchLabel = K.plane(0.7, 0.2, K.std(0xffffff, {
        map: K.textTex('s4_hatchlabel', '核心舱 · 升降井', { w: 192, h: 52, bg: '#0e1822', color: '#6fa0c0', fontSize: 26, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.7, emissive: 0x0e2030, emissiveIntensity: 0.5
      }));
      hatchLabel.position.set(0, 0.45, 0.42);
      hatchGroup.add(hatchLabel);
      ctx.reg('o_s4_hatch', hatchGroup, { offset: [0, 0.5, 0.3], radius: 2.2 });

      /* ---------- 观测设备（装饰） ---------- */
      var teleGroup = new T.Group();
      teleGroup.position.set(-4.9, 0, 1.6);
      W.add(teleGroup);
      var teleBase = K.cyl(0.3, 0.4, 0.5, darkMetal, 12); teleGroup.add(teleBase);
      var telePillar = K.cyl(0.09, 0.11, 1.0, K.std(0x2c3e52, { metalness: 0.15, roughness: 0.35 }), 10); telePillar.position.y = 0.5; teleGroup.add(telePillar);
      var teleTube = K.cyl(0.13, 0.16, 1.3, darkMetal, 12);
      teleTube.position.set(0, 1.35, 0);
      teleTube.rotation.z = 0.7;
      teleGroup.add(teleTube);
      var gearRack = new T.Group();
      gearRack.position.set(4.9, 0, 1.9);
      W.add(gearRack);
      var grBody = K.box(0.9, 1.4, 1.0, rackDark());
      gearRack.add(grBody);
      function rackDark() { return K.std(0x35465c, { roughness: 0.5, metalness: 0.15 }); }

      /* ---------- 灯光 ---------- */
      var hallLight = new T.PointLight(0x8fc0ff, 0.8, 11, 1.9);
      hallLight.position.set(0, 2.7, 0.5);
      W.add(hallLight);
      var hallLight2 = new T.PointLight(0x7fb8e8, 0.6, 9, 1.9);
      hallLight2.position.set(2.8, 2.5, 2.5);
      W.add(hallLight2);

      /* ---------- 状态钩子 ---------- */
      ctx.hook(function (state) {
        if (!state) return;
        var prismsDone = !!(state.solved && state.solved.p4_1);
        var sentryOff = !!(state.flags && state.flags.s4_sentry_off);
        for (var i = 0; i < 4; i++) {
          slotMats[i].emissiveIntensity = prismsDone ? 1.3 : 0.1;
          prisms[i].visible = !prismsDone;
        }
        for (var j = 0; j < 3; j++) {
          sentryMats[j].emissiveIntensity = sentryOff ? 0.06 : 1.1;
          sentryLights[j].intensity = sentryOff ? 0 : 0.5;
          sentryArms[j].visible = !sentryOff;
        }
        solveText.visible = prismsDone;
        solveText.material.opacity = prismsDone ? 0.85 : 0;
        projLight.intensity = prismsDone ? 1.1 : 0;
        eveGroup.visible = sentryOff;
        eveLight.intensity = sentryOff ? 0.9 : 0;
        hCover.position.y = sentryOff ? 0.75 : 0.2;
        hCover.rotation.x = sentryOff ? -0.9 : 0;
        hLocks.forEach(function (l) { l.visible = !sentryOff; });
        hDeep.material.emissiveIntensity = sentryOff ? 0.6 : 0.0;
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        stars.userData.update(dt * 0.15);
        cityGlow.userData.update(dt * 0.1);
        if (!(state && state.solved && state.solved.p4_1)) {
          for (var i = 0; i < prisms.length; i++) {
            prisms[i].rotation.y = t * 0.9 + i * 1.6;
            prisms[i].position.y = 1.7 + Math.sin(t * 1.8 + i * 1.4) * 0.09;
          }
        }
        if (state && !state.flags.s4_sentry_off) {
          // 扫掠光束摆动
          for (var j = 0; j < sentryArms.length; j++) {
            sentryArms[j].rotation.z = Math.sin(t * 0.9 + j * 2.1) * 0.35;
            sentryMats[j].emissiveIntensity = 0.9 + Math.sin(t * 4.2 + j) * 0.35;
          }
          hallLight.intensity = 0.75 + Math.sin(t * 1.3) * 0.05;
        }
        if (state && state.flags && state.flags.s4_sentry_off) {
          eveGroup.rotation.y = Math.sin(t * 0.7) * 0.15;
          eveBody.material.emissiveIntensity = 0.32 + Math.sin(t * 2.2) * 0.06;
        }
        if (state && state.solved && state.solved.p4_1) {
          solveText.material.opacity = 0.78 + Math.sin(t * 2.4) * 0.08;
        }
      });
    }
  };
})(window);
