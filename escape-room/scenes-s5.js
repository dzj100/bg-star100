/**
 * scenes-s5.js — S5 核心舱 程序化场景（第二章《子夜上载》）
 * 挂到 global.ES_SCENES.s5
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var CYAN = 0x28e0c8;
  var BLUE = 0x6fb4ff;
  var AMBER = 0xffb648;

  SCENES.s5 = {
    bounds: { minX: -5.5, maxX: 5.5, minZ: -5, maxZ: 5 },
    spawn: { x: 1.6, z: 4.15, face: Math.PI },
    lighting: {
      hemiSky: 0xa9c6e4, hemiGround: 0x3a4656, hemiIntensity: 1.15,
      ambColor: 0x6a86a0, ambIntensity: 0.72,
      dirColor: 0xe2f1ff, dirIntensity: 0.55,
      bg: 0x030509, ringColor: CYAN
    },
    colliders: [
      { x: 0, z: 0, r: 1.35 },                 // 中央主核
      { x: 0, z: -3.3, w: 1.1, d: 0.9 },       // 备份舱·北
      { x: 3.3, z: 0, w: 0.9, d: 1.1 },        // 备份舱·东
      { x: -3.3, z: 0, w: 0.9, d: 1.1 },       // 备份舱·西
      { x: 0, z: 3.3, w: 1.1, d: 0.9 },        // 备份舱·南
      { x: -4.6, z: -2.4, w: 1.0, d: 1.2 },    // 全息签名屏
      { x: 4.4, z: 2.2, w: 0.9, d: 1.0 }       // 上载槽
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 3.0;

      /* ---------- 贴图 / 材质 ---------- */
      var floorTex = K.texLib.floorMetalGrid();
      var floorMat = K.std(0xaab6c6, { map: floorTex, roughness: 0.42, metalness: 0.155 });
      var wallMat = K.std(0xffffff, { map: K.texLib.wallPanel(), roughness: 0.6, metalness: 0.155 });
      var darkMetal = K.std(0x3d5068, { roughness: 0.45, metalness: 0.15 });

      /* ---------- 地面（环形大厅） ---------- */
      var floor = K.ground(11.4, 10.4, floorMat);
      W.add(floor);
      // 核心同心脉冲环（一圈圈向外扩散，用多层环片代替）
      var pulseRings = [];
      for (var pri = 0; pri < 3; pri++) {
        var ring = new T.Mesh(
          new T.RingGeometry(1.6 + pri * 0.5, 1.66 + pri * 0.5, 48),
          K.basic(CYAN, { transparent: true, opacity: 0.0, side: T.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.025;
        W.add(ring);
        pulseRings.push(ring);
      }

      /* ---------- 墙体 ---------- */
      var north = K.box(11.6, WALL_H, 0.24, wallMat); north.position.set(0, 0, -5); W.add(north);
      var west = K.box(0.24, WALL_H, 10.2, wallMat); west.position.set(-5.5, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 10.2, wallMat); east.position.set(5.5, 0, 0); W.add(east);
      var south = K.box(11.6, 1.5, 0.24, wallMat); south.position.set(0, 0, 5); W.add(south);
      function neonLine(x1, z1, x2, z2, y) {
        var dx = x2 - x1, dz = z2 - z1;
        var strip = K.box(Math.sqrt(dx * dx + dz * dz), 0.045, 0.045, K.emissive(CYAN, 0.7));
        strip.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
        strip.rotation.y = -Math.atan2(dz, dx);
        W.add(strip);
        return strip.material;
      }
      neonLine(-5.1, -4.75, 5.1, -4.75, 0.34);
      neonLine(-5.25, -4.5, -5.25, 4.5, 0.34);
      neonLine(5.25, -4.5, 5.25, 4.5, 0.34);
      neonLine(-5.1, 4.75, 5.1, 4.75, 0.34);

      /* ---------- 中央主核 ---------- */
      var coreGroup = new T.Group();
      coreGroup.position.set(0, 0, 0);
      W.add(coreGroup);
      var coreBase = K.cyl(1.15, 1.3, 0.35, darkMetal, 24); coreGroup.add(coreBase);
      var coreBody = K.cyl(0.55, 0.75, 2.0, K.std(0x12222e, { roughness: 0.3, metalness: 0.15, transparent: true, opacity: 0.9 }), 20);
      coreBody.position.y = 0.35;
      coreGroup.add(coreBody);
      var coreInner = K.cyl(0.3, 0.4, 1.7, K.emissive(CYAN, 0.9, { base: 0x0a2a30 }), 16);
      coreInner.position.y = 0.55;
      coreGroup.add(coreInner);
      var coreRings = [];
      for (var cri = 0; cri < 3; cri++) {
        var cring = K.cyl(0.62 + cri * 0.12, 0.62 + cri * 0.12, 0.045, K.emissive(CYAN, 0.7), 20);
        cring.position.y = 0.9 + cri * 0.42;
        coreGroup.add(cring);
        coreRings.push(cring);
      }
      var coreLight = new T.PointLight(CYAN, 1.2, 12, 1.7);
      coreLight.position.set(0, 2.0, 0);
      coreGroup.add(coreLight);
      // 资产铭牌
      var coreLabel = K.plane(0.9, 0.4, K.std(0xffffff, {
        map: K.textTex('s5_corelabel', ['资产托管中', '回声集团'], { w: 224, h: 96, bg: '#0c1620', color: '#d8b86a', fontSize: 30, lineHeight: 38, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.6, emissive: 0x1a2836, emissiveIntensity: 0.6
      }));
      coreLabel.position.set(0, 0.65, 0.78);
      coreGroup.add(coreLabel);
      ctx.reg('o_s5_core', coreGroup, { offset: [0, 1.6, 0.6], radius: 2.6 });

      /* ---------- 四个备份舱（N/E/S/W） ---------- */
      var podGroup = new T.Group();
      W.add(podGroup);
      var podDoorMats = [];
      var podGlowMats = [];
      var podDefs = [
        { x: 0, z: -3.3, ry: 0, label: '舱·壹（青环）', color: 0x28e0c8 },
        { x: 3.3, z: 0, ry: -Math.PI / 2, label: '舱·贰（琥环）', color: 0xffb648 },
        { x: 0, z: 3.3, ry: Math.PI, label: '舱·叁（绯环）', color: 0xd8455a },
        { x: -3.3, z: 0, ry: Math.PI / 2, label: '舱·肆（曜环）', color: 0x8a5ad8 }
      ];
      for (var pdi = 0; pdi < 4; pdi++) {
        var pd = podDefs[pdi];
        var pod = new T.Group();
        pod.position.set(pd.x, 0, pd.z);
        pod.rotation.y = pd.ry;
        var pBase = K.box(1.1, 1.0, 0.85, darkMetal); pod.add(pBase);
        var pGlass = K.box(0.9, 1.15, 0.1, K.std(0xa8d8ff, { roughness: 0.15, metalness: 0.15, transparent: true, opacity: 0.3 }));
        pGlass.position.set(0, 0.6, 0.42);
        pod.add(pGlass);
        var pRing = K.box(0.95, 0.045, 0.06, K.emissive(pd.color, 0.12));
        pRing.position.set(0, 0.28, 0.44);
        pod.add(pRing);
        podGlowMats.push(pRing.material);
        var pKeyhole = K.cyl(0.055, 0.055, 0.08, K.std(pd.color, { emissive: pd.color, emissiveIntensity: 0.1, roughness: 0.4 }), 10);
        pKeyhole.rotation.x = Math.PI / 2;
        pKeyhole.position.set(0, 0.85, 0.44);
        pod.add(pKeyhole);
        podDoorMats.push(pKeyhole.material);
        var pLbl = K.plane(0.62, 0.2, K.std(0xffffff, {
          map: K.textTex('s5_pod_' + pdi, pd.label, { w: 192, h: 56, bg: '#101c28', color: '#8fb8d8', fontSize: 24, font: '"Microsoft YaHei",sans-serif' }),
          roughness: 0.8
        }));
        pLbl.position.set(0, 1.12, 0.44);
        pod.add(pLbl);
        podGroup.add(pod);
      }
      ctx.reg('o_s5_pods', podGroup, { anchor: [0, 1.1, 0], radius: 3.4 });

      /* ---------- 全息签名屏（西侧） ---------- */
      var scrGroup = new T.Group();
      scrGroup.position.set(-4.6, 0, -2.4);
      scrGroup.rotation.y = Math.PI / 2;
      W.add(scrGroup);
      var scrFrame = K.box(1.7, 1.3, 0.14, darkMetal); scrFrame.position.y = 1.3; scrGroup.add(scrFrame);
      var scrOff = K.plane(1.5, 1.1, K.std(0x050a10, { roughness: 0.3, metalness: 0.15 }));
      scrOff.position.set(0, 1.3, 0.09);
      scrGroup.add(scrOff);
      var scrSign = K.holoPanel(['归属签名', '回声集团', '资产 0001-0004'], { w: 1.45, h: 1.05, tw: 320, th: 224, fontSize: 34, lineHeight: 46, color: 0xffb648, textColor: '#ffd88f' });
      scrSign.position.set(0, 1.3, 0.1);
      scrSign.visible = false;
      scrGroup.add(scrSign);
      var scrGlowLight = new T.PointLight(AMBER, 0, 5, 1.8);
      scrGlowLight.position.set(-4.0, 1.6, -2.4);
      W.add(scrGlowLight);
      ctx.reg('o_s5_screen', scrGroup, { offset: [0, 1.4, 0.3], radius: 2.2 });

      /* ---------- 上载槽（东侧） ---------- */
      var slotGroup = new T.Group();
      slotGroup.position.set(4.4, 0, 2.2);
      slotGroup.rotation.y = -Math.PI / 2;
      W.add(slotGroup);
      var sPedestal = K.box(0.85, 1.0, 0.75, darkMetal); slotGroup.add(sPedestal);
      var sTop = K.box(0.95, 0.08, 0.85, K.std(0x2c3e52, { roughness: 0.3, metalness: 0.15 })); sTop.position.y = 1.0; slotGroup.add(sTop);
      var sMouth = K.box(0.45, 0.12, 0.3, K.emissive(BLUE, 0.55));
      sMouth.position.set(0, 1.06, 0);
      slotGroup.add(sMouth);
      var sBeam = K.cyl(0.16, 0.22, 0.9, K.basic(BLUE, { transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide }));
      sBeam.position.set(0, 1.5, 0);
      slotGroup.add(sBeam);
      var sLabel = K.plane(0.5, 0.16, K.std(0xffffff, {
        map: K.textTex('s5_slotlabel', '公共记忆链 · 上载', { w: 160, h: 44, bg: '#0e1822', color: '#6fa0c0', fontSize: 20, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.7, emissive: 0x0e2030, emissiveIntensity: 0.4
      }));
      sLabel.position.set(0, 0.62, 0.39);
      slotGroup.add(sLabel);
      ctx.reg('o_s5_slot', slotGroup, { offset: [0, 1.2, 0.3], radius: 2.2 });

      /* ---------- 数据雨（结局氛围） ---------- */
      var rain = K.particles({ count: 110, mode: 'rain', color: 0x5fd8c8, size: 0.045, opacity: 0.0, area: { x: 0, z: 0, y: 2.8, w: 9, d: 8, h: 2.8 } });
      W.add(rain);

      /* ---------- 灯光 ---------- */
      var hall1 = new T.PointLight(0x8fc0ff, 0.7, 10, 1.9);
      hall1.position.set(-2.8, 2.6, 1.8);
      W.add(hall1);
      var hall2 = new T.PointLight(0x7fb8e8, 0.6, 10, 1.9);
      hall2.position.set(2.8, 2.6, -1.6);
      W.add(hall2);

      /* ---------- 状态钩子 ---------- */
      ctx.hook(function (state) {
        if (!state) return;
        var keysDone = !!(state.solved && state.solved.p5_1);
        var erased = !!(state.flags && state.flags.s5_signed_erased);
        for (var i = 0; i < 4; i++) {
          podGlowMats[i].emissiveIntensity = keysDone ? 1.3 : 0.12;
          podDoorMats[i].emissiveIntensity = keysDone ? 1.2 : 0.1;
        }
        coreLabel.visible = !erased;
        scrSign.visible = keysDone;
        scrSign.material.opacity = keysDone ? 0.85 : 0;
        scrGlowLight.intensity = keysDone && !erased ? 0.9 : 0;
        coreInner.material.emissiveIntensity = keysDone ? 1.3 : 0.9;
        rain.material.opacity = erased ? 0.3 : 0.0;
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        var keysDone = state && state.solved && state.solved.p5_1;
        var erased = state && state.flags && state.flags.s5_signed_erased;
        // 核心脉冲：同心环波纹
        for (var i = 0; i < pulseRings.length; i++) {
          var phase = ((t * 0.5) + i / pulseRings.length) % 1;
          pulseRings[i].scale.setScalar(0.7 + phase * 1.9);
          pulseRings[i].material.opacity = keysDone ? (0.35 * (1 - phase)) : (0.18 * (1 - phase));
        }
        coreLight.intensity = (keysDone ? 1.4 : 1.1) + Math.sin(t * 2.4) * 0.18;
        for (var j = 0; j < coreRings.length; j++) {
          coreRings[j].position.y = 0.9 + j * 0.42 + Math.sin(t * 1.7 + j * 1.1) * 0.03;
          coreRings[j].material.emissiveIntensity = (keysDone ? 1.0 : 0.65) + Math.sin(t * 3.1 + j * 2.0) * 0.2;
        }
        if (keysDone) {
          rain.userData.update(dt);
        }
        if (keysDone && !erased) {
          scrSign.position.y = 1.3 + Math.sin(t * 2.1) * 0.015;
          scrGlowLight.intensity = 0.8 + Math.sin(t * 4.3) * 0.15;
        }
        if (erased) {
          sBeam.material.opacity = 0.14 + Math.sin(t * 5.2) * 0.05;
          sMouth.material.emissiveIntensity = 0.8 + Math.sin(t * 3.6) * 0.25;
        }
      });
    }
  };
})(window);
