/**
 * scenes-s2.js — S2 记忆陈列馆 程序化场景（第二章《子夜上载》）
 * 挂到 global.ES_SCENES.s2
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var CYAN = 0x28e0c8;
  var BLUE = 0x6fb4ff;
  var AMBER = 0xffb648;

  SCENES.s2 = {
    bounds: { minX: -6.5, maxX: 6.5, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: 0, z: 3.8, face: Math.PI },
    lighting: {
      hemiSky: 0xa9c6e4, hemiGround: 0x3a4656, hemiIntensity: 1.15,
      ambColor: 0x6a86a0, ambIntensity: 0.72,
      dirColor: 0xe2f1ff, dirIntensity: 0.55,
      bg: 0x05070d, ringColor: CYAN
    },
    colliders: [
      { x: -5.7, z: 0.6, w: 0.8, d: 1.8 },     // 光纤集线器
      { x: -3.2, z: -5.0, w: 1.8, d: 0.6 },    // 全息解说屏
      { x: 0.8, z: -4.7, w: 1.0, d: 0.7 },     // 事故纪念碑
      { x: -1.3, z: -4.8, w: 1.1, d: 0.6 },    // 纪念碑展柜
      { x: 3.4, z: 0.8, w: 1.4, d: 0.9 },      // 记忆读取台
      { x: 5.55, z: -4.45, w: 0.6, d: 1.6 },   // 楼梯间门
      { x: -4.9, z: 2.9, w: 1.0, d: 0.7 },     // 空展柜 W1
      { x: -2.6, z: 3.3, w: 0.9, d: 0.7 },     // 空展柜 W2
      { x: 2.4, z: 3.2, w: 0.9, d: 0.7 },      // 空展柜 E2
      { x: 4.9, z: 2.8, w: 1.0, d: 0.7 }       // 空展柜 E1
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 3.0;

      /* ---------- 贴图 / 材质 ---------- */
      var floorTex = K.texLib.floorMetalGrid();
      var panelTex = K.texLib.wallPanel();

      var floorMat = K.std(0xb8c4d4, { map: floorTex, roughness: 0.45, metalness: 0.15 });
      var wallMat = K.std(0xffffff, { map: panelTex, roughness: 0.62, metalness: 0.15 });
      var darkMetal = K.std(0x3d5068, { roughness: 0.45, metalness: 0.15 });
      var glassCaseMat = K.std(0xa8d8ff, { roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.22 });

      /* ---------- 地面 ---------- */
      var floor = K.ground(13, 11, floorMat);
      W.add(floor);
      // 环形导光槽（通向纪念碑）
      var guideMat = K.emissive(BLUE, 0.14);
      var guide = K.ground(0.35, 8.6, guideMat);
      guide.position.set(-1.3, 0.015, -0.3);
      W.add(guide);

      /* ---------- 墙体 ---------- */
      var north = K.box(13.2, WALL_H, 0.24, wallMat); north.position.set(0, 0, -5.5); W.add(north);
      var west = K.box(0.24, WALL_H, 11.2, wallMat); west.position.set(-6.5, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 11.2, wallMat); east.position.set(6.5, 0, 0); W.add(east);
      var south = K.box(13.2, 1.6, 0.24, wallMat); south.position.set(0, 0, 5.5); W.add(south);
      // 墙裙灯带
      var stripMats = [];
      function neonLine(x1, z1, x2, z2, y) {
        var dx = x2 - x1, dz = z2 - z1;
        var strip = K.box(Math.sqrt(dx * dx + dz * dz), 0.04, 0.04, K.emissive(CYAN, 0.1));
        stripMats.push(strip.material);
        strip.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
        strip.rotation.y = -Math.atan2(dz, dx);
        W.add(strip);
      }
      neonLine(-6.1, -5.25, 6.1, -5.25, 0.32);
      neonLine(-6.25, -5.0, -6.25, 5.0, 0.32);
      neonLine(6.25, -5.0, 6.25, 5.0, 0.32);
      neonLine(-6.1, 5.25, 6.1, 5.25, 0.32);

      /* ---------- 空置展柜（沿南墙一排 + 两侧，装饰） ---------- */
      function emptyCase(x, z, ry) {
        var g = new T.Group();
        g.position.set(x, 0, z);
        g.rotation.y = ry || 0;
        var base = K.box(0.95, 0.5, 0.65, darkMetal); g.add(base);
        var cover = K.box(0.85, 0.75, 0.55, glassCaseMat); cover.position.y = 0.88; g.add(cover);
        var inner = K.box(0.5, 0.02, 0.35, K.std(0x0c1420, { roughness: 0.4 })); inner.position.y = 0.52; g.add(inner);
        var tag = K.plane(0.4, 0.16, K.std(0xffffff, {
          map: K.textTex('s2_tag_' + x.toFixed(1) + '_' + z.toFixed(1), ['编号 00', '（空）'], { w: 96, h: 52, bg: '#101a26', color: '#3a5a72', fontSize: 20, lineHeight: 24, font: '"Microsoft YaHei",sans-serif' }),
          roughness: 0.8
        }));
        tag.position.set(0, 0.26, 0.34);
        g.add(tag);
        W.add(g);
        return g;
      }
      emptyCase(-4.9, 2.9, 0.15);
      emptyCase(-2.6, 3.3, -0.1);
      emptyCase(2.4, 3.2, 0.1);
      emptyCase(4.9, 2.8, -0.15);
      ctx.reg('o_s2_pods', (function () {
        var g = new T.Group();
        g.position.set(-2.6, 0, 3.3);
        W.add(g);
        return g;
      })(), { offset: [0, 1.0, 0], radius: 2.4 });

      /* ---------- 全息解说屏（北墙西侧） ---------- */
      var scrGroup = new T.Group();
      scrGroup.position.set(-3.2, 0, -5.15);
      W.add(scrGroup);
      var scrFrame = K.box(1.9, 1.25, 0.1, darkMetal); scrFrame.position.y = 1.5; scrGroup.add(scrFrame);
      var scrOff = K.plane(1.72, 1.05, K.std(0x050a10, { roughness: 0.3, metalness: 0.15 }));
      scrOff.position.set(0, 1.5, 0.06);
      scrGroup.add(scrOff);
      var scrNews = K.holoPanel(['回声塔九层数据中心', '垮塌 · 伤亡核实中', '名单：█████'], { w: 1.7, h: 1.0, tw: 384, th: 224, fontSize: 34, lineHeight: 50, color: 0x6fb4ff, textColor: '#9fc8ff' });
      scrNews.position.set(0, 1.5, 0.09);
      scrNews.visible = false;
      scrGroup.add(scrNews);
      var scrLight = new T.PointLight(BLUE, 0, 5, 1.8);
      scrLight.position.set(-3.2, 1.7, -4.5);
      W.add(scrLight);
      ctx.reg('o_s2_screen', scrGroup, { offset: [0, 1.6, 0.3], radius: 2.2 });

      /* ---------- 光纤集线器（西墙） ---------- */
      var hubGroup = new T.Group();
      hubGroup.position.set(-5.7, 0, 0.6);
      hubGroup.rotation.y = Math.PI / 2;
      W.add(hubGroup);
      var hubBody = K.box(1.4, 1.7, 0.4, darkMetal); hubGroup.add(hubBody);
      var hubFace = K.box(1.2, 1.4, 0.05, K.std(0x35465c, { roughness: 0.4, metalness: 0.15 })); hubFace.position.set(0, 0.9, 0.2); hubGroup.add(hubFace);
      var nodeMats = [];
      var nodeBulbs = [];
      for (var ni = 0; ni < 6; ni++) {
        var bulb = K.sphere(0.075, K.emissive(CYAN, 0.1), 10);
        bulb.position.set(-0.45 + ni * 0.18, 1.35, 0.26);
        hubGroup.add(bulb);
        nodeMats.push(bulb.material);
        nodeBulbs.push(bulb);
        var slot = K.box(0.1, 0.16, 0.03, K.std(0x0a121c, { roughness: 0.5 }));
        slot.position.set(-0.45 + ni * 0.18, 1.12, 0.24);
        hubGroup.add(slot);
        var lbl = K.plane(0.17, 0.09, K.std(0xffffff, {
          map: K.textTex('s2_node_' + ni, '节点' + '一二三四五六'.charAt(ni), { w: 72, h: 36, bg: '#0e1822', color: '#4a708c', fontSize: 20, font: '"Microsoft YaHei",sans-serif' }),
          roughness: 0.8
        }));
        lbl.position.set(-0.45 + ni * 0.18, 0.82, 0.24);
        hubGroup.add(lbl);
      }
      // 导光管（通向北墙纪念碑）
      var tubeMats = [];
      var tubeX = [-5.35, -4.4];
      for (var ti = 0; ti < tubeX.length; ti++) {
        var tube = K.cyl(0.035, 0.035, 1.2, K.emissive(BLUE, 0.1), 8);
        tube.rotation.x = Math.PI / 2;
        tube.position.set(tubeX[ti], 2.35, -2.2);
        W.add(tube);
        tubeMats.push(tube.material);
        var tube2 = K.cyl(0.035, 0.035, 4.0, K.emissive(BLUE, 0.1), 8);
        tube2.rotation.z = Math.PI / 2;
        tube2.position.set(tubeX[ti], 2.35, -4.2 + ti * 1.4);
        W.add(tube2);
        tubeMats.push(tube2.material);
      }
      var hubLamp = new T.PointLight(CYAN, 0.7, 5.5, 1.8);
      hubLamp.position.set(-5.0, 1.8, 0.6);
      W.add(hubLamp);
      ctx.reg('o_s2_hub', hubGroup, { offset: [0, 1.5, 0.4], radius: 2.6 });

      /* ---------- 事故纪念碑（北墙中央） ---------- */
      var memGroup = new T.Group();
      memGroup.position.set(0.8, 0, -4.7);
      W.add(memGroup);
      var mono = K.box(1.0, 2.1, 0.55, K.std(0x0b0f16, { roughness: 0.3, metalness: 0.15 }));
      memGroup.add(mono);
      var epitaph = K.plane(0.8, 0.5, K.std(0xffffff, {
        map: K.textTex('s2_epitaph', '塌塔之日', { w: 192, h: 96, bg: '#0b0f16', color: '#c8d8ea', fontSize: 46, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.5, emissive: 0x2a3c50, emissiveIntensity: 0.6
      }));
      epitaph.position.set(0, 1.55, 0.29);
      memGroup.add(epitaph);
      var epitaph2 = K.plane(0.72, 0.36, K.std(0xffffff, {
        map: K.textTex('s2_epitaph2', '九月十七', { w: 160, h: 72, bg: '#0b0f16', color: '#8fa8c0', fontSize: 40, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.5, emissive: 0x1a2a3c, emissiveIntensity: 0.5
      }));
      epitaph2.position.set(0, 1.12, 0.29);
      memGroup.add(epitaph2);
      var memSh = K.blobShadow(1.6, 1.0, 0.35);
      memGroup.add(memSh);
      ctx.reg('o_s2_memorial', memGroup, { offset: [0, 1.4, 0.3], radius: 2.3 });

      /* ---------- 纪念碑展柜（纪念碑左侧） ---------- */
      var caseGroup = new T.Group();
      caseGroup.position.set(-1.3, 0, -4.8);
      W.add(caseGroup);
      var caseBase = K.box(1.1, 0.55, 0.6, darkMetal); caseGroup.add(caseBase);
      var caseGlass = K.box(0.95, 0.95, 0.5, glassCaseMat); caseGlass.position.y = 1.02; caseGroup.add(caseGlass);
      var caseGlow = K.box(0.8, 0.06, 0.4, K.emissive(AMBER, 0.0));
      caseGlow.position.y = 0.58;
      caseGroup.add(caseGlow);
      // 锁孔面板
      var casePanel = K.plane(0.26, 0.34, K.std(0xffffff, {
        map: K.textTex('s2_casepad', '····', { w: 72, h: 96, bg: '#060c14', color: '#2c4456', fontSize: 30, font: '"Courier New",monospace' }),
        roughness: 0.6, emissive: 0x0a1826, emissiveIntensity: 0.3
      }));
      casePanel.position.set(0, 1.02, 0.31);
      caseGroup.add(casePanel);
      var casePadGlow = K.plane(0.3, 0.38, K.emissive(CYAN, 0.0));
      casePadGlow.position.set(0, 1.02, 0.305);
      caseGroup.add(casePadGlow);
      // 柜内水晶剪影
      var crystalGhost = K.cyl(0.09, 0.16, 0.34, K.emissive(AMBER, 0.0), 6);
      crystalGhost.position.y = 0.82;
      caseGroup.add(crystalGhost);
      ctx.reg('o_s2_case', caseGroup, { offset: [0, 1.2, 0.4], radius: 2.3 });

      /* ---------- 记忆读取台（东中部） ---------- */
      var readerGroup = new T.Group();
      readerGroup.position.set(3.4, 0, 0.8);
      W.add(readerGroup);
      var rTable = K.box(1.3, 0.85, 0.8, darkMetal); readerGroup.add(rTable);
      var rTop = K.box(1.45, 0.06, 0.95, K.std(0x2c3e52, { roughness: 0.3, metalness: 0.15 })); rTop.position.y = 0.86; readerGroup.add(rTop);
      // 防尘罩（搭在旁边的独立小边桌上）
      var coverStand = new T.Group();
      coverStand.position.set(2.2, 0, 2.3);
      W.add(coverStand);
      var csTable = K.box(0.85, 0.55, 0.6, darkMetal);
      coverStand.add(csTable);
      var cover = K.box(1.0, 0.8, 0.7, K.std(0x8a94a4, { roughness: 0.95, transparent: true, opacity: 0.75 }));
      cover.position.set(0, 0.95, 0.05);
      cover.rotation.z = 0.06;
      coverStand.add(cover);
      ctx.reg('o_s2_dust', coverStand, { offset: [0, 1.2, 0.2], radius: 2.0 });
      // 卡槽
      var rSlot = K.box(0.4, 0.06, 0.14, K.emissive(CYAN, 0.25));
      rSlot.position.set(0, 0.92, 0.28);
      readerGroup.add(rSlot);
      // 读取投影（p2_3 后升起）
      var rHolo = K.holoPanel(['记忆读取 · 完成', '标记：待归还 ×4'], { w: 1.1, h: 0.62, tw: 320, th: 160, fontSize: 32, lineHeight: 40 });
      rHolo.position.set(0, 1.75, 0);
      rHolo.visible = false;
      readerGroup.add(rHolo);
      var rHoloLight = new T.PointLight(CYAN, 0, 5, 1.8);
      rHoloLight.position.set(3.4, 1.9, 0.8);
      W.add(rHoloLight);
      ctx.reg('o_s2_reader', readerGroup, { offset: [0, 1.2, 0.35], radius: 2.2 });

      /* ---------- 维护楼梯间门（东南角） ---------- */
      var doorGroup = new T.Group();
      doorGroup.position.set(5.55, 0, -4.45);
      doorGroup.rotation.y = -Math.PI / 2 + Math.PI / 2;
      W.add(doorGroup);
      var dFrame = K.box(1.5, 2.3, 0.16, darkMetal); doorGroup.add(dFrame);
      var dPanel = K.box(1.15, 2.05, 0.07, K.std(0x36485c, { roughness: 0.5, metalness: 0.15 }));
      dPanel.position.set(0, 0.03, 0.1);
      doorGroup.add(dPanel);
      var dSign = K.plane(0.7, 0.22, K.std(0xffffff, {
        map: K.textTex('s2_doorsign', '维护楼梯间', { w: 192, h: 56, bg: '#0e1822', color: '#6fa0c0', fontSize: 30, font: '"Microsoft YaHei",sans-serif' }),
        roughness: 0.7, emissive: 0x0e2030, emissiveIntensity: 0.5
      }));
      dSign.position.set(0, 2.15, 0.12);
      doorGroup.add(dSign);
      var dLight = K.sphere(0.04, K.emissive(0xd83a3a, 0.9), 8);
      dLight.position.set(0.5, 1.7, 0.14);
      doorGroup.add(dLight);
      // 门内蓝光
      var dGlow = K.plane(1.1, 1.95, K.emissive(CYAN, 0.0));
      dGlow.position.set(0, 0.05, 0.02);
      doorGroup.add(dGlow);
      ctx.reg('o_s2_exitdoor', doorGroup, { offset: [0, 1.4, 0.3], radius: 1.6 });

      /* ---------- 灯光 ---------- */
      var hallLight1 = new T.PointLight(0x9fc8ff, 0.85, 10, 1.9);
      hallLight1.position.set(-2.5, 2.55, 1.5);
      W.add(hallLight1);
      var hallLight2 = new T.PointLight(0x7fb8e8, 0.75, 10, 1.9);
      hallLight2.position.set(2.8, 2.55, -2.2);
      W.add(hallLight2);

      /* ---------- 尘埃粒子 ---------- */
      var dust = K.particles({ count: 90, mode: 'dust', color: 0x8fd0e8, size: 0.035, opacity: 0.22, area: { x: 0, z: 0, y: 2.4, w: 11, d: 9, h: 2.2 } });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      ctx.hook(function (state) {
        if (!state) return;
        var fiberOn = !!(state.solved && state.solved.p2_1);
        var caseOpen = !!(state.solved && state.solved.p2_2);
        var read = !!(state.flags && state.flags.s2_crystal_read);
        var initial = [1, 0, 1, 0, 1, 0];
        for (var i = 0; i < 6; i++) {
          var lit = fiberOn ? true : !!initial[i];
          nodeMats[i].emissiveIntensity = lit ? 1.3 : 0.1;
        }
        for (var j = 0; j < tubeMats.length; j++) tubeMats[j].emissiveIntensity = fiberOn ? 1.0 : 0.1;
        guideMat.emissiveIntensity = fiberOn ? 0.8 : 0.14;
        scrNews.visible = fiberOn;
        scrNews.material.opacity = fiberOn ? 0.85 : 0;
        scrLight.intensity = fiberOn ? 0.9 : 0;
        caseGlow.material.emissiveIntensity = caseOpen ? 0.9 : 0.0;
        caseGlass.scale.y = caseOpen ? 0.16 : 1;
        caseGlass.position.y = caseOpen ? 1.62 : 1.02;
        casePadGlow.material.emissiveIntensity = fiberOn && !caseOpen ? 0.8 : 0.0;
        crystalGhost.material.emissiveIntensity = caseOpen ? 0.0 : 0.0;
        casePanel.visible = !caseOpen;
        rHolo.visible = read;
        rHolo.material.opacity = read ? 0.85 : 0;
        rHoloLight.intensity = read ? 0.9 : 0;
        rSlot.material.emissiveIntensity = read ? 0.08 : 0.35;
        cover.visible = !read;
        dLight.material.emissive.set(read ? 0x35e08a : 0xd83a3a);
        dGlow.material.emissiveIntensity = read ? 0.45 : 0.0;
      });

      /* ---------- 逐帧动画 ---------- */
      var glitchT = 0;
      ctx.anim(function (dt, t, state) {
        dust.userData.update(dt);
        if (state && state.solved && state.solved.p2_1) {
          // 导光脉冲
          var pulse = (t * 0.6) % 1;
          for (var j = 0; j < tubeMats.length; j++) {
            tubeMats[j].emissiveIntensity = 0.6 + Math.sin((t + j * 0.5) * 4.0) * 0.35;
          }
          // 解说屏 glitch 闪烁
          glitchT += dt;
          if (glitchT > 0.25) {
            glitchT = 0;
            if (scrNews.material.map && scrNews.material.map.offset) {
              scrNews.material.map.offset.x = Math.random() * 0.04;
            }
            scrNews.position.x = (Math.random() - 0.5) * 0.02;
          }
          scrLight.intensity = 0.8 + Math.sin(t * 13.7) * 0.25;
        }
        if (state && state.flags && state.flags.s2_crystal_read) {
          rHolo.material.opacity = 0.8 + Math.sin(t * 2.8) * 0.06;
        }
      });
    }
  };
})(window);
