/**
 * scenes-s3.js — S3 冷却机房 + 维修竖井（solo 分支）程序化场景（第二章《子夜上载》）
 * 挂到 global.ES_SCENES.s3 / global.ES_SCENES.s3_shaft
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var CYAN = 0x28e0c8;
  var BLUE = 0x6fb4ff;
  var AMBER = 0xffb648;
  var PINK = 0xff4fa3;

  /* =====================================================================
   * SCENE A：s3 冷却机房
   * ===================================================================== */
  SCENES.s3 = {
    bounds: { minX: -6, maxX: 6, minZ: -5, maxZ: 5 },
    spawn: { x: 0, z: 3.5, face: Math.PI },
    lighting: {
      hemiSky: 0xa9c6e4, hemiGround: 0x3a4656, hemiIntensity: 1.15,
      ambColor: 0x6a86a0, ambIntensity: 0.72,
      dirColor: 0xe2f1ff, dirIntensity: 0.55,
      bg: 0x04070c, ringColor: CYAN
    },
    colliders: [
      { x: -3.6, z: -4.25, w: 2.0, d: 0.8 },   // 冷却塔控制台
      { x: -4.8, z: 1.6, w: 1.0, d: 1.5 },     // 工具车
      { x: 1.0, z: -1.8, w: 1.6, d: 1.0 },     // 倒伏机柜
      { x: 5.35, z: -0.6, w: 0.7, d: 1.6 },    // 竖井口旁箱体（让开后位置）
      { x: 4.6, z: -4.75, w: 1.8, d: 0.5 },    // 气密门
      { x: -5.3, z: -2.2, w: 0.7, d: 2.4 },    // 西墙管道架
      { x: 2.9, z: 2.6, w: 1.7, d: 0.8 }       // 服务器机架堆
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 3.0;

      /* ---------- 贴图 / 材质 ---------- */
      var floorTex = K.texLib.floorMetalGrid();
      var panelTex = K.texLib.wallPanel();

      var floorMat = K.std(0xaab6c6, { map: floorTex, roughness: 0.5, metalness: 0.155 });
      var wallMat = K.std(0xffffff, { map: panelTex, roughness: 0.65, metalness: 0.15 });
      var darkMetal = K.std(0x3d5068, { roughness: 0.45, metalness: 0.15 });
      var pipeMat = K.std(0x3c5068, { roughness: 0.4, metalness: 0.15 });
      var rackMat = K.std(0x35465c, { roughness: 0.5, metalness: 0.15 });

      /* ---------- 地面 ---------- */
      var floor = K.ground(12.2, 10.2, floorMat);
      W.add(floor);

      /* ---------- 墙体 ---------- */
      var north = K.box(12.4, WALL_H, 0.24, wallMat); north.position.set(0, 0, -5); W.add(north);
      var west = K.box(0.24, WALL_H, 10.2, wallMat); west.position.set(-6, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 10.2, wallMat); east.position.set(6, 0, 0); W.add(east);
      var south = K.box(12.4, 1.5, 0.24, wallMat); south.position.set(0, 0, 5); W.add(south);

      /* ---------- 头顶管道阵列 + 灯带 ---------- */
      var pipeGlowMats = [];
      for (var pi = 0; pi < 3; pi++) {
        var pz = -3.2 + pi * 1.6;
        var pipe = K.cyl(0.09, 0.09, 11.8, pipeMat, 10);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(0, 2.55, pz);
        W.add(pipe);
        if (pi === 1) {
          var glow = K.cyl(0.035, 0.035, 11.0, K.emissive(CYAN, 0.55), 6);
          glow.rotation.z = Math.PI / 2;
          glow.position.set(0, 2.46, pz + 0.13);
          W.add(glow);
          pipeGlowMats.push(glow.material);
        }
      }
      // 墙裙灯带
      function neonLine(x1, z1, x2, z2, y) {
        var dx = x2 - x1, dz = z2 - z1;
        var strip = K.box(Math.sqrt(dx * dx + dz * dz), 0.04, 0.04, K.emissive(CYAN, 0.5));
        strip.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
        strip.rotation.y = -Math.atan2(dz, dx);
        W.add(strip);
        return strip.material;
      }
      neonLine(-5.6, -4.75, 5.6, -4.75, 0.32);
      neonLine(-5.75, -4.5, -5.75, 4.5, 0.32);
      neonLine(5.75, -4.5, 5.75, 4.5, 0.32);

      /* ---------- 冷却塔控制台（西北） ---------- */
      var consoleGroup = new T.Group();
      consoleGroup.position.set(-3.6, 0, -4.25);
      W.add(consoleGroup);
      var cBody = K.box(1.9, 1.0, 0.75, darkMetal); consoleGroup.add(cBody);
      var cTop = K.box(2.0, 0.07, 0.85, K.std(0x2c3e52, { roughness: 0.3, metalness: 0.15 })); cTop.position.y = 1.0; consoleGroup.add(cTop);
      var btnDefs = ['排空', '注液', '加压', '循环'];
      var btnGlows = [];
      for (var bi = 0; bi < 4; bi++) {
        var btn = K.cyl(0.13, 0.13, 0.06, K.std(0x39506a, { metalness: 0.155, roughness: 0.35 }), 12);
        btn.position.set(-0.63 + bi * 0.42, 1.06, 0.18);
        consoleGroup.add(btn);
        var bg = K.cyl(0.09, 0.09, 0.02, K.emissive(CYAN, 0.1), 10);
        bg.position.set(-0.63 + bi * 0.42, 1.1, 0.18);
        consoleGroup.add(bg);
        btnGlows.push(bg);
        var lbl = K.plane(0.3, 0.13, K.std(0xffffff, {
          map: K.textTex('s3_btn_' + bi, btnDefs[bi], { w: 84, h: 40, bg: '#101c28', color: '#8fb8d8', fontSize: 24, font: '"Microsoft YaHei",sans-serif' }),
          roughness: 0.8
        }));
        lbl.rotation.x = -Math.PI / 2.6;
        lbl.position.set(-0.63 + bi * 0.42, 1.11, 0.38);
        consoleGroup.add(lbl);
      }
      // 塔体
      var tower = K.cyl(0.75, 0.9, 1.7, rackMat, 14);
      tower.position.set(0.4, 0, -4.1);
      W.add(tower);
      var towerRing = K.cyl(0.82, 0.82, 0.05, K.emissive(CYAN, 0.1), 16);
      towerRing.position.set(0.4, 1.6, -4.1);
      W.add(towerRing);
      var towerRingMat = towerRing.material;
      // 暗格（p3_1 后弹出）
      var secretDrawer = K.box(0.4, 0.16, 0.4, K.std(0x2c3e52, { metalness: 0.15, roughness: 0.3 }));
      secretDrawer.position.set(-0.75, 0.35, -3.7);
      secretDrawer.visible = false;
      W.add(secretDrawer);
      var secretGlow = K.box(0.42, 0.18, 0.42, K.emissive(AMBER, 0.0));
      secretGlow.position.set(-0.75, 0.35, -3.7);
      secretGlow.visible = false;
      W.add(secretGlow);
      ctx.reg('o_s3_console', consoleGroup, { offset: [0, 1.3, 0.3], radius: 2.6 });

      /* ---------- 启动规程标语（北墙） ---------- */
      var ruleGroup = new T.Group();
      ruleGroup.position.set(0.4, 0, -4.86);
      W.add(ruleGroup);
      var rule = K.plane(1.9, 0.9, K.std(0xffffff, {
        map: K.textTex('s3_rule', ['启动规程', '排空 → 注液 → 加压 → 循环', '跳过任何一步，塔会记住'], { w: 384, h: 176, bg: '#0e1a26', color: '#8fb8d8', fontSize: 26, lineHeight: 40, border: '#2c5a78', borderWidth: 4, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.85, emissive: 0x0e2030, emissiveIntensity: 0.5
      }));
      rule.position.set(0, 1.9, 0.02);
      ruleGroup.add(rule);
      ctx.reg('o_s3_rule', ruleGroup, { offset: [0, 2.0, 0.3], radius: 2.1 });

      /* ---------- 值日表（西墙） ---------- */
      var schedGroup = new T.Group();
      schedGroup.position.set(-5.86, 0, -2.2);
      schedGroup.rotation.y = Math.PI / 2;
      W.add(schedGroup);
      var sched = K.plane(0.9, 1.2, K.std(0xffffff, {
        map: K.textTex('s3_sched', ['值日表', '王成 · 白班', '李慕 · 中班', '林岸 · 夜班', '永不调休'], { w: 192, h: 256, bg: '#d8dce2', color: '#22303e', fontSize: 26, lineHeight: 40, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.9, emissive: 0x1a2028, emissiveIntensity: 0.35
      }));
      sched.position.set(0, 1.5, 0.02);
      schedGroup.add(sched);
      // 手写横线（林岸那行）
      var heavyLine = K.box(0.7, 0.025, 0.005, K.basic(0x8a2222));
      heavyLine.position.set(0, 0.62, 0.03);
      schedGroup.add(heavyLine);
      ctx.reg('o_s3_schedule', schedGroup, { anchor: [-5.6, 1.6, -2.2], radius: 2.0 });

      /* ---------- 西墙管道架 ---------- */
      var rackW = new T.Group();
      rackW.position.set(-5.3, 0, -2.2);
      W.add(rackW);
      for (var wi = 0; wi < 3; wi++) {
        var wp = K.cyl(0.12, 0.12, 2.4, pipeMat, 10);
        wp.position.set(0, 1.3 + wi * 0.5, 0);
        rackW.add(wp);
      }

      /* ---------- 工具车（西侧） ---------- */
      var cartGroup = new T.Group();
      cartGroup.position.set(-4.8, 0, 1.6);
      W.add(cartGroup);
      var cartTop = K.box(0.95, 0.06, 1.4, K.std(0x2c3e52, { roughness: 0.35, metalness: 0.15 })); cartTop.position.y = 0.82; cartGroup.add(cartTop);
      var cartBody = K.box(0.85, 0.7, 1.3, rackMat); cartBody.position.y = 0.42; cartGroup.add(cartBody);
      [[-0.35, -0.55], [-0.35, 0.55], [0.35, -0.55], [0.35, 0.55]].forEach(function (p) {
        var wheel = K.cyl(0.08, 0.08, 0.05, K.std(0x0e1620, { roughness: 0.8 }), 10);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(p[0], 0.08, p[1]);
        cartGroup.add(wheel);
      });
      var cartShelf = K.box(0.85, 0.04, 1.3, rackMat); cartShelf.position.y = 0.52; cartGroup.add(cartShelf);

      // 权限芯片（可拾取）
      var chipGroup = new T.Group();
      chipGroup.position.set(-4.65, 0.88, 1.3);
      chipGroup.rotation.y = 0.4;
      W.add(chipGroup);
      var chipBody = K.box(0.16, 0.03, 0.24, K.emissive(AMBER, 0.7));
      chipGroup.add(chipBody);
      var chipPin = K.box(0.1, 0.02, 0.14, K.std(0x0e1620, { metalness: 0.15 }));
      chipPin.position.y = -0.025;
      chipGroup.add(chipPin);
      var chipGlint = new T.PointLight(AMBER, 0.25, 2.2, 2.0);
      chipGlint.position.set(0, 0.25, 0);
      chipGroup.add(chipGlint);
      ctx.reg('o_s3_chip', chipGroup, { offset: [0, 0.35, 0], radius: 1.9 });

      // 绝缘焊枪（可拾取）
      var welderGroup = new T.Group();
      welderGroup.position.set(-4.95, 0.9, 1.95);
      welderGroup.rotation.y = -0.5;
      W.add(welderGroup);
      var wBody = K.box(0.1, 0.1, 0.3, K.std(0xd8552a, { roughness: 0.5, metalness: 0.15, emissive: 0x3a1004, emissiveIntensity: 0.5 }));
      welderGroup.add(wBody);
      var wNozzle = K.cyl(0.02, 0.03, 0.16, K.std(0x8a94a4, { metalness: 0.15, roughness: 0.3 }), 8);
      wNozzle.rotation.x = Math.PI / 2;
      wNozzle.position.set(0, 0.02, 0.22);
      welderGroup.add(wNozzle);
      ctx.reg('o_s3_welder', welderGroup, { offset: [0, 0.3, 0], radius: 1.9 });

      /* ---------- 倒伏机柜 + 维修机械臂（轨道） ---------- */
      var railBar = K.box(4.2, 0.1, 0.12, darkMetal);
      railBar.position.set(1.6, 2.5, -1.8);
      W.add(railBar);

      var armGroup = new T.Group();
      armGroup.position.set(0.9, 0, -1.8);
      W.add(armGroup);
      var armTrolley = K.box(0.3, 0.16, 0.24, K.std(0x39506a, { metalness: 0.15, roughness: 0.35 })); armTrolley.position.y = 2.32; armGroup.add(armTrolley);
      var armPillar = K.cyl(0.07, 0.09, 1.0, darkMetal, 10); armPillar.position.y = 1.4; armGroup.add(armPillar);
      var armJoint = K.sphere(0.12, K.std(0x39506a, { metalness: 0.15, roughness: 0.3 }), 10); armJoint.position.y = 2.0; armGroup.add(armJoint);
      var armBeam = K.box(0.12, 0.9, 0.12, darkMetal); armBeam.position.set(0, 1.75, 0.1); armBeam.rotation.x = 0.5; armGroup.add(armBeam);
      var armClaw = K.box(0.3, 0.08, 0.14, K.std(0x2c3e52, { metalness: 0.15, roughness: 0.35 })); armClaw.position.set(0, 1.32, 0.28); armGroup.add(armClaw);
      var armLight = K.sphere(0.04, K.emissive(CYAN, 0.6), 8); armLight.position.set(0.06, 2.16, 0); armGroup.add(armLight);
      var armLampMat = armLight.material;
      ctx.reg('o_s3_arm', armGroup, { offset: [0, 1.9, 0.3], radius: 2.4 });

      // 倒伏的服务器机柜（挡住东墙竖井口）
      var cabinets = new T.Group();
      cabinets.position.set(1.0, 0, -1.8);
      cabinets.rotation.z = 1.35;
      W.add(cabinets);
      var cabBody = K.box(0.8, 1.9, 0.9, rackMat);
      cabBody.position.y = 0.4;
      cabinets.add(cabBody);
      for (var ci = 0; ci < 5; ci++) {
        var slot = K.box(0.6, 0.05, 0.02, K.std(0x0c1420, { roughness: 0.5 }));
        slot.position.set(0, 0.45 + ci * 0.28, 0.46);
        cabinets.add(slot);
        var led = K.box(0.05, 0.02, 0.01, K.emissive(0x35e08a, ci === 2 ? 0.0 : 0.0));
        led.position.set(-0.22, 0.45 + ci * 0.28, 0.47);
        cabinets.add(led);
      }
      var cab2 = new T.Group();
      cab2.position.set(1.85, 0, -1.55);
      cab2.rotation.z = 1.5;
      cab2.rotation.y = 0.3;
      W.add(cab2);
      var cab2Body = K.box(0.7, 1.7, 0.8, rackMat);
      cab2Body.position.y = 0.35;
      cab2.add(cab2Body);

      /* ---------- 维修竖井入口（东墙，机柜让开后显现） ---------- */
      var shaftGroup = new T.Group();
      shaftGroup.position.set(5.84, 0, -2.4);
      shaftGroup.rotation.y = -Math.PI / 2;
      W.add(shaftGroup);
      var shOpen = K.plane(0.8, 1.9, K.basic(0x030508));
      shOpen.position.set(0, 0.05, 0.02); shaftGroup.add(shOpen);
      var shGlow = K.plane(0.76, 1.8, K.basic(0x28b4d8, { transparent: true, opacity: 0.0, depthWrite: false }));
      shGlow.position.set(0, 0.1, 0.03); shaftGroup.add(shGlow);
      var shFrameL = K.box(0.09, 2.0, 0.1, darkMetal); shFrameL.position.set(-0.46, 0, 0.05); shaftGroup.add(shFrameL);
      var shFrameR = K.box(0.09, 2.0, 0.1, darkMetal); shFrameR.position.set(0.46, 0, 0.05); shaftGroup.add(shFrameR);
      var shLintel = K.box(1.0, 0.1, 0.12, darkMetal); shLintel.position.set(0, 1.95, 0.05); shaftGroup.add(shLintel);
      var shSign = K.plane(0.6, 0.18, K.std(0xffffff, {
        map: K.textTex('s3_shasign', '维修竖井', { w: 160, h: 48, bg: '#0e1822', color: '#6fa0c0', fontSize: 28, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.7, emissive: 0x0e2030, emissiveIntensity: 0.5
      }));
      shSign.position.set(0, 2.1, 0.06);
      shaftGroup.add(shSign);
      ctx.reg('o_s3_shaft', shaftGroup, { anchor: [5.35, 1.1, -2.4], radius: 1.8 });

      /* ---------- 气密门（东北角） ---------- */
      var doorGroup = new T.Group();
      doorGroup.position.set(4.6, 0, -4.75);
      W.add(doorGroup);
      var dFrame = K.box(1.8, 2.4, 0.22, darkMetal); doorGroup.add(dFrame);
      var dPanel = K.box(1.4, 2.1, 0.1, K.std(0x36485c, { roughness: 0.45, metalness: 0.15 }));
      dPanel.position.set(0, 0.03, 0.14);
      doorGroup.add(dPanel);
      var dWheel = K.cyl(0.18, 0.18, 0.06, K.std(0x7f8fa0, { metalness: 0.15, roughness: 0.3 }), 14);
      dWheel.rotation.x = Math.PI / 2;
      dWheel.position.set(0.42, 1.15, 0.22);
      doorGroup.add(dWheel);
      var dGlow = K.plane(1.35, 2.0, K.emissive(CYAN, 0.0));
      dGlow.position.set(0, 0.05, 0.08);
      doorGroup.add(dGlow);
      var dLock = K.sphere(0.045, K.emissive(0xd83a3a, 0.8), 8);
      dLock.position.set(-0.45, 1.5, 0.22);
      doorGroup.add(dLock);
      var dLockMat = dLock.material;
      ctx.reg('o_s3_door', doorGroup, { offset: [0, 1.5, 0.35], radius: 2.1 });

      /* ---------- 服务器机架堆（东南，装饰） ---------- */
      var racks = new T.Group();
      racks.position.set(2.9, 0, 2.6);
      W.add(racks);
      for (var ri = 0; ri < 2; ri++) {
        var rack = K.box(0.75, 1.7, 0.75, rackMat);
        rack.position.set(ri * 0.85, 0, 0);
        racks.add(rack);
        for (var rl = 0; rl < 6; rl++) {
          var rled = K.box(0.4, 0.015, 0.01, K.emissive(BLUE, 0.35 + (rl % 3) * 0.15));
          rled.position.set(ri * 0.85, 0.35 + rl * 0.24, 0.38);
          racks.add(rled);
        }
      }

      /* ---------- 冷雾 + 灯光 ---------- */
      var mist = K.particles({ count: 130, mode: 'mist', color: 0x5a8ab8, size: 0.16, opacity: 0.12, area: { x: 0, z: 0, y: 1.0, w: 11, d: 9, h: 1.0 } });
      W.add(mist);
      var workLight1 = new T.PointLight(0x8fc0ff, 0.85, 9, 1.9);
      workLight1.position.set(-2.8, 2.5, 0.8);
      W.add(workLight1);
      var workLight2 = new T.PointLight(0x7fb8e8, 0.7, 9, 1.9);
      workLight2.position.set(3.0, 2.5, -2.6);
      W.add(workLight2);

      /* ---------- 状态钩子 ---------- */
      ctx.hook(function (state) {
        if (!state) return;
        var towerOn = !!(state.solved && state.solved.p3_1);
        var armMoved = !!(state.flags && state.flags.s3_arm_moved);
        var passageDone = !!(state.flags && state.flags.s3_passage_done);
        for (var i = 0; i < 4; i++) btnGlows[i].material.emissiveIntensity = towerOn ? 1.3 : 0.1;
        towerRingMat.emissiveIntensity = towerOn ? 1.1 : 0.1;
        for (var g = 0; g < pipeGlowMats.length; g++) pipeGlowMats[g].emissiveIntensity = towerOn ? 1.0 : 0.45;
        secretDrawer.visible = towerOn;
        secretGlow.visible = towerOn;
        secretGlow.material.emissiveIntensity = towerOn ? 0.8 : 0.0;
        armGroup.position.x = armMoved ? 3.1 : 0.9;
        armGroup.rotation.y = armMoved ? 0.5 : 0;
        armLight.material.emissive.set(armMoved ? 0x35e08a : 0x28e0c8);
        cabinets.position.set(armMoved ? 3.6 : 1.0, 0, armMoved ? -1.8 : -1.8);
        cabinets.rotation.z = armMoved ? 0 : 1.35;
        cab2.position.set(armMoved ? 4.5 : 1.85, 0, armMoved ? -1.4 : -1.55);
        cab2.rotation.z = armMoved ? 0 : 1.5;
        shGlow.material.opacity = armMoved ? 0.16 : 0.0;
        dGlow.material.emissiveIntensity = passageDone ? 0.4 : 0.0;
        dLock.material.emissive.set(passageDone ? 0x35e08a : 0xd83a3a);
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        mist.userData.update(dt);
        workLight1.intensity = 0.82 + Math.sin(t * 2.3) * 0.06;
        armLampMat.emissiveIntensity = 0.5 + Math.sin(t * 5.1) * 0.3;
        if (state && state.flags && state.flags.s3_arm_moved) {
          shGlow.material.opacity = 0.13 + Math.sin(t * 2.6) * 0.05;
        }
      });
    }
  };

  /* =====================================================================
   * SCENE B：s3_shaft 维修竖井（单人分支）
   * ===================================================================== */
  SCENES.s3_shaft = {
    bounds: { minX: -1.8, maxX: 1.8, minZ: -4, maxZ: 4 },
    spawn: { x: 0, z: 2.8, face: Math.PI },
    lighting: {
      hemiSky: 0xa9c6e4, hemiGround: 0x3a4656, hemiIntensity: 1.05,
      ambColor: 0x6a86a0, ambIntensity: 0.62,
      dirColor: 0xe2f1ff, dirIntensity: 0.35,
      bg: 0x030509, ringColor: CYAN
    },
    colliders: [
      { x: 0, z: -3.5, w: 1.3, d: 0.7 },       // 配电匣
      { x: -1.5, z: 0.2, w: 0.45, d: 3.0 },    // 西侧线缆架
      { x: 1.5, z: -0.6, w: 0.45, d: 3.4 }     // 东侧线缆架
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;

      var panelTex = K.texLib.wallPanel();
      var wallMat = K.std(0xffffff, { map: panelTex, roughness: 0.68, metalness: 0.15 });
      var darkMetal = K.std(0x3d5068, { roughness: 0.45, metalness: 0.15 });

      /* ---------- 地面 / 墙体 ---------- */
      var floor = K.ground(3.6, 8.0, K.std(0x8fa0b2, { map: K.texLib.floorMetalGrid(), roughness: 0.5, metalness: 0.155 }));
      W.add(floor);
      var mWest = K.box(0.24, 2.5, 8.2, wallMat); mWest.position.set(-1.8, 0, 0); W.add(mWest);
      var mEast = K.box(0.24, 2.5, 8.2, wallMat); mEast.position.set(1.8, 0, 0); W.add(mEast);
      var mNorth = K.box(3.8, 2.5, 0.24, wallMat); mNorth.position.set(0, 0, -4); W.add(mNorth);
      var mSouthL = K.box(1.3, 1.6, 0.24, wallMat); mSouthL.position.set(-1.15, 0, 4); W.add(mSouthL);
      var mSouthR = K.box(1.3, 1.6, 0.24, wallMat); mSouthR.position.set(1.15, 0, 4); W.add(mSouthR);
      var mLintel = K.box(1.06, 0.5, 0.24, wallMat); mLintel.position.set(0, 1.6, 4); W.add(mLintel);

      // 出口蓝光
      var exGlow = K.plane(0.98, 1.55, K.basic(0x28e0c8, { transparent: true, opacity: 0.3, depthWrite: false, side: T.DoubleSide }));
      exGlow.position.set(0, 0, 4.12);
      W.add(exGlow);
      var exitLight = new T.PointLight(CYAN, 0.8, 4.5, 1.8);
      exitLight.position.set(0, 1.5, 3.0);
      W.add(exitLight);

      /* ---------- 断线配电匣（北端） ---------- */
      var boxGroup = new T.Group();
      boxGroup.position.set(0, 0, -3.5);
      W.add(boxGroup);
      var bxBody = K.box(0.85, 1.1, 0.4, darkMetal); bxBody.position.y = 0.75; boxGroup.add(bxBody);
      var bxPanel = K.box(0.65, 0.75, 0.06, K.std(0x35465c, { roughness: 0.5, metalness: 0.15 })); bxPanel.position.set(0, 0.78, 0.2); boxGroup.add(bxPanel);
      // 断开的线缆（焊接前）
      var wireL = K.cyl(0.028, 0.028, 0.5, K.std(0x8a2a1e, { roughness: 0.6, emissive: 0x2a0804, emissiveIntensity: 0.4 }), 6);
      wireL.rotation.z = Math.PI / 2 - 0.3;
      wireL.position.set(-0.3, 0.95, 0.26);
      boxGroup.add(wireL);
      var wireR = K.cyl(0.028, 0.028, 0.5, K.std(0x8a2a1e, { roughness: 0.6, emissive: 0x2a0804, emissiveIntensity: 0.4 }), 6);
      wireR.rotation.z = Math.PI / 2 + 0.3;
      wireR.position.set(0.3, 0.95, 0.26);
      boxGroup.add(wireR);
      // 焊点（焊接后）
      var sparkMat = K.emissive(AMBER, 0.0);
      var weldDot = K.sphere(0.045, sparkMat, 8);
      weldDot.position.set(0, 0.95, 0.28);
      weldDot.visible = false;
      boxGroup.add(weldDot);
      // 火花点光
      var sparkLight = new T.PointLight(AMBER, 0, 2.5, 2.0);
      sparkLight.position.set(0, 1.1, 0.5);
      boxGroup.add(sparkLight);
      ctx.reg('o_s3sp_line', boxGroup, { offset: [0, 1.0, 0.3], radius: 2.1 });

      /* ---------- 线缆束（两侧） ---------- */
      var cableGroupW = new T.Group();
      cableGroupW.position.set(-1.5, 0, 0.2);
      W.add(cableGroupW);
      for (var ci = 0; ci < 4; ci++) {
        var cable = K.cyl(0.04, 0.05, 3.0, K.std(ci % 2 ? 0x3c5068 : 0x35465c, { roughness: 0.6, metalness: 0.15 }), 7);
        cable.position.set(0, 1.1, -1.2 + ci * 0.75);
        cable.rotation.x = 0;
        cableGroupW.add(cable);
      }
      ctx.reg('o_s3sp_cable', cableGroupW, { offset: [0, 1.4, 0], radius: 2.0 });

      /* ---------- 井壁刻字（东墙） ---------- */
      var wallGroup = new T.Group();
      wallGroup.position.set(1.66, 0, 1.1);
      wallGroup.rotation.y = -Math.PI / 2;
      W.add(wallGroup);
      var wallText = K.plane(0.5, 1.6, K.std(0xffffff, {
        map: K.textTex('s3sp_char', ['如果系统烧了', '名字别一起烧', '—— 林'], { w: 128, h: 320, bg: '#0c1420', color: '#7cd8c8', fontSize: 26, lineHeight: 44, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.95, emissive: 0x0c2828, emissiveIntensity: 0.7
      }));
      wallText.position.set(0, 1.3, 0.02);
      wallGroup.add(wallText);
      ctx.reg('o_s3sp_wall', wallGroup, { anchor: [1.4, 1.5, 1.1], radius: 2.2 });

      /* ---------- 头顶检修灯 ---------- */
      var shaftLamp = new T.PointLight(0x8fc0ff, 0.85, 6, 1.8);
      shaftLamp.position.set(0, 2.3, -0.5);
      W.add(shaftLamp);
      var lampFixture = K.cyl(0.12, 0.14, 0.1, darkMetal, 10);
      lampFixture.position.set(0, 2.4, -0.5);
      W.add(lampFixture);

      /* ---------- 状态钩子 ---------- */
      ctx.hook(function (state) {
        if (!state) return;
        var welded = !!(state.solved && state.solved.p3_3);
        wireL.visible = !welded;
        wireR.visible = !welded;
        weldDot.visible = welded;
        sparkLight.intensity = welded ? 0.0 : 0.0; // 火花在 anim 里控制
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        var welded = state && state.solved && state.solved.p3_3;
        if (!welded) {
          var s = (Math.sin(t * 17.0) > 0.86) ? 1.0 : 0.0;
          sparkLight.intensity = s * 1.6;
          sparkMat.emissiveIntensity = s * 1.2;
        } else {
          sparkMat.emissiveIntensity = 0.8 + Math.sin(t * 2.2) * 0.15;
          sparkLight.intensity = 0.35;
        }
        exitLight.intensity = 0.75 + Math.sin(t * 2.8) * 0.08;
      });
    }
  };
})(window);
