/**
 * scenes-t3.js — T3 妆房 程序化场景（第三章《夜戏台》）
 * 挂到 global.ES_SCENES.t3
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  var GOLD = 0xc9a24a;
  var GOLD_LIT = 0xf0cf7a;
  var CANDLE = 0xffb463;
  var MOON = 0x8ea6b2;

  SCENES.t3 = {
    bounds: { minX: -6.5, maxX: 6.5, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: 0, z: 3.9, face: Math.PI },
    lighting: {
      hemiSky: 0x8c7868, hemiGround: 0x2b1c16, hemiIntensity: 0.82,
      ambColor: 0x9c8874, ambIntensity: 0.3,
      dirColor: 0x9aa8b8, dirIntensity: 0.42,
      bg: 0x0a0706, ringColor: GOLD_LIT
    },
    colliders: [
      { x: -1.3, z: -4.85, w: 3.8, d: 1.0 },     // 梳妆台
      { x: -1.6, z: -2.9, r: 0.34 },             // 妆凳
      { x: -5.85, z: -0.4, w: 0.75, d: 2.9 },    // 西墙戏服架
      { x: 5.95, z: 0.5, w: 0.75, d: 2.2 }       // 东墙衣柜
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 2.85;

      /* ---------- 贴图 / 材质 ---------- */
      var floorMat = K.std(0xffffff, { map: K.texLib.floorStagePlank(), roughness: 0.92 });
      var plasterMat = K.std(0xffffff, { map: K.texLib.wallPlaster(), roughness: 0.94 });
      var latticeMat = K.std(0xffffff, { map: K.texLib.wallLattice(), roughness: 0.9 });
      var darkWood = K.std(0xd8c0a8, { map: K.texLib.wood(), roughness: 0.85 });
      var redWood = K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.78 });
      var lacquer = K.std(0x9c2019, { roughness: 0.4, metalness: 0.08, emissive: 0x240605, emissiveIntensity: 0.3 });
      var brass = K.std(GOLD, { metalness: 0.55, roughness: 0.45, emissive: 0x2a1d06, emissiveIntensity: 0.35 });
      var tealMat = K.std(0x2f8f9a, { roughness: 0.45, metalness: 0.25, emissive: 0x0c3a40, emissiveIntensity: 0.55 });
      var pearlMat = K.std(0xf2ead8, { roughness: 0.35, metalness: 0.15, emissive: 0x3a3226, emissiveIntensity: 0.4 });

      /* ---------- 地面 ---------- */
      var floor = K.ground(13, 11, floorMat);
      W.add(floor);
      var rug = K.ground(4.0, 2.8, K.std(0xffffff, { map: K.texLib.floorRedCarpet(), roughness: 0.95 }));
      rug.position.set(-0.3, 0.015, 0.9);
      W.add(rug);

      /* ---------- 墙体 ---------- */
      var north = K.box(13.3, WALL_H, 0.24, plasterMat); north.position.set(0, 0, -5.5); W.add(north);
      var west = K.box(0.24, WALL_H, 11.2, plasterMat); west.position.set(-6.5, 0, 0); W.add(west);
      var east = K.box(0.24, WALL_H, 11.2, plasterMat); east.position.set(6.5, 0, 0); W.add(east);

      // 南侧矮墙 +「后台」门洞
      var southL = K.box(5.35, 1.15, 0.24, plasterMat); southL.position.set(-3.825, 0, 5.5); W.add(southL);
      var southR = K.box(5.35, 1.15, 0.24, plasterMat); southR.position.set(3.825, 0, 5.5); W.add(southR);
      var southCapL = K.box(5.35, 0.07, 0.3, darkWood); southCapL.position.set(-3.825, 1.15, 5.5); W.add(southCapL);
      var southCapR = K.box(5.35, 0.07, 0.3, darkWood); southCapR.position.set(3.825, 1.15, 5.5); W.add(southCapR);
      var jambL = K.box(0.18, 2.0, 0.34, darkWood); jambL.position.set(-1.14, 0, 5.36); W.add(jambL);
      var jambR = K.box(0.18, 2.0, 0.34, darkWood); jambR.position.set(1.14, 0, 5.36); W.add(jambR);
      var threshold = K.box(2.2, 0.05, 0.34, darkWood); threshold.position.set(0, 0, 5.36); W.add(threshold);

      var backSignGroup = new T.Group();
      backSignGroup.position.set(1.14, 1.32, 5.54);
      var backBoard = K.box(0.44, 0.98, 0.05, darkWood); backBoard.position.set(0, -0.5, 0); backSignGroup.add(backBoard);
      var backSign = K.plane(0.36, 0.9, K.std(0xffffff, {
        map: K.textTex('nt_t3_backsign', '后台', {
          w: 128, h: 256, bg: '#1c1110', color: '#e7c66a', fontSize: 54, vertical: true,
          border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.82, emissive: 0x201408, emissiveIntensity: 0.45
      }));
      backSign.position.set(0, 0.01, 0.034);
      backSignGroup.add(backSign);
      W.add(backSignGroup);

      // 墙裙
      var skirtN = K.box(13.1, 0.5, 0.12, darkWood); skirtN.position.set(0, 0, -5.38); W.add(skirtN);
      var skirtW = K.box(0.12, 0.5, 11.0, darkWood); skirtW.position.set(-6.38, 0, 0); W.add(skirtW);
      var skirtE = K.box(0.12, 0.5, 11.0, darkWood); skirtE.position.set(6.38, 0, 0); W.add(skirtE);
      var skirtSL = K.box(5.2, 0.45, 0.1, darkWood); skirtSL.position.set(-3.825, 0, 5.39); W.add(skirtSL);
      var skirtSR = K.box(5.2, 0.45, 0.1, darkWood); skirtSR.position.set(3.825, 0, 5.39); W.add(skirtSR);

      // 北墙木格窗棂装饰与顶梁
      var latticeBack = K.plane(5.4, 2.5, latticeMat);
      latticeBack.position.set(-0.2, 0.28, -5.37);
      latticeBack.material = K.std(0x8a7666, { map: K.texLib.wallLattice(), roughness: 0.9, transparent: true, opacity: 0.45 });
      W.add(latticeBack);
      var beam = K.box(13.0, 0.16, 0.18, darkWood);
      beam.position.set(0, 2.56, -1.6);
      W.add(beam);

      /* ---------- 梳妆台 ---------- */
      var dresser = new T.Group();
      dresser.position.set(-1.3, 0, -4.85);
      W.add(dresser);
      var dBody = K.box(3.35, 0.74, 0.64, redWood); dBody.position.set(0, 0.02, 0); dresser.add(dBody);
      var dTop = K.box(3.62, 0.08, 0.78, darkWood); dTop.position.set(0, 0.78, 0.04); dresser.add(dTop);
      var dEdge = K.box(3.64, 0.03, 0.05, brass); dEdge.position.set(0, 0.76, 0.44); dresser.add(dEdge);
      for (var di = 0; di < 3; di++) {
        var dx = -1.05 + di * 1.05;
        var dFront = K.box(0.92, 0.5, 0.04, K.std(0xd0b89c, { map: K.texLib.wood(), roughness: 0.82 }));
        dFront.position.set(dx, 0.14, 0.33);
        dresser.add(dFront);
        var dKnob = K.sphere(0.045, brass, 10);
        dKnob.position.set(dx, 0.39, 0.37);
        dresser.add(dKnob);
      }
      // 桌上脂粉盒、梳子、小瓷瓶
      var jarPos = [[-1.35, 0.86, 0.08], [-1.05, 0.86, 0.16], [-0.82, 0.86, 0.02], [-0.55, 0.86, 0.12]];
      for (var ji = 0; ji < jarPos.length; ji++) {
        var jar = K.cyl(0.075, 0.085, 0.1 + (ji % 2) * 0.04, ji % 2 ? lacquer : K.std(0xd8c8ae, { roughness: 0.5 }), 10);
        jar.position.set(jarPos[ji][0], jarPos[ji][1], -4.85 + jarPos[ji][2]);
        W.add(jar);
        var lid = K.cyl(0.06, 0.07, 0.025, brass, 10);
        lid.position.set(jarPos[ji][0], jarPos[ji][1] + 0.1 + (ji % 2) * 0.04, -4.85 + jarPos[ji][2]);
        W.add(lid);
      }

      /* ---------- 梳妆镜（红布 → 白雾 → 描眉人影） ---------- */
      var mirrorGroup = new T.Group();
      mirrorGroup.position.set(-1.6, 0, -5.16);
      W.add(mirrorGroup);

      var mFrameL = K.box(0.12, 1.9, 0.14, darkWood); mFrameL.position.set(-0.92, 0.88, 0); mirrorGroup.add(mFrameL);
      var mFrameR = K.box(0.12, 1.9, 0.14, darkWood); mFrameR.position.set(0.92, 0.88, 0); mirrorGroup.add(mFrameR);
      var mFrameT = K.box(2.0, 0.16, 0.16, darkWood); mFrameT.position.set(0, 2.64, 0.01); mirrorGroup.add(mFrameT);
      var mFrameB = K.box(1.96, 0.14, 0.14, darkWood); mFrameB.position.set(0, 0.88, 0.01); mirrorGroup.add(mFrameB);
      var mFinialL = K.sphere(0.09, brass, 10); mFinialL.position.set(-0.92, 2.82, 0.04); mirrorGroup.add(mFinialL);
      var mFinialR = K.sphere(0.09, brass, 10); mFinialR.position.set(0.92, 2.82, 0.04); mirrorGroup.add(mFinialR);
      var mCarve = K.box(0.7, 0.12, 0.06, redWood); mCarve.position.set(0, 2.7, 0.1); mirrorGroup.add(mCarve);

      var mirrorTex = K.tex('nt_t3_mirror', 256, 320, function (c, w, h) {
        var g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#2a363e');
        g.addColorStop(0.42, '#50636c');
        g.addColorStop(0.55, '#263239');
        g.addColorStop(1, '#10171b');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 26; i++) {
          c.strokeStyle = 'rgba(200,224,232,' + (0.03 + Math.random() * 0.07) + ')';
          c.lineWidth = 1 + Math.random() * 4;
          c.beginPath();
          var x0 = -30 + Math.random() * w;
          c.moveTo(x0, 0);
          c.lineTo(x0 + 80 + Math.random() * 70, h);
          c.stroke();
        }
        c.fillStyle = 'rgba(8,12,14,0.35)';
        c.fillRect(0, 0, w, 30);
      });
      var mirrorMat = K.std(0xffffff, {
        map: mirrorTex, roughness: 0.32, metalness: 0.28,
        emissive: 0x182228, emissiveIntensity: 0.35
      });
      var mirrorFace = K.plane(1.66, 1.62, mirrorMat);
      mirrorFace.position.set(0, 1.02, 0.05);
      mirrorGroup.add(mirrorFace);

      // 白雾层
      var fogTex = K.tex('nt_t3_fog', 256, 256, function (c, w, h) {
        c.clearRect(0, 0, w, h);
        for (var i = 0; i < 46; i++) {
          var x = Math.random() * w, y = Math.random() * h, r = 18 + Math.random() * 46;
          var g = c.createRadialGradient(x, y, 2, x, y, r);
          g.addColorStop(0, 'rgba(226,234,236,0.24)');
          g.addColorStop(0.55, 'rgba(206,218,222,0.1)');
          g.addColorStop(1, 'rgba(200,214,220,0)');
          c.fillStyle = g;
          c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
        }
      });
      var fogMat = K.basic(0xffffff, { map: fogTex, transparent: true, opacity: 0.88, depthWrite: false });
      var fogPlane = new T.Mesh(new T.PlaneGeometry(1.64, 1.6), fogMat);
      fogPlane.position.set(0, 1.83, 0.066);
      mirrorGroup.add(fogPlane);

      // 镜中描眉人影
      var ghostTex = K.tex('nt_t3_ghost', 256, 320, function (c, w, h) {
        c.clearRect(0, 0, w, h);
        // 戏衣肩袖
        var robeG = c.createLinearGradient(0, 230, 0, h);
        robeG.addColorStop(0, '#8e1f18');
        robeG.addColorStop(1, '#4a0f0c');
        c.fillStyle = robeG;
        c.beginPath();
        c.moveTo(40, h); c.quadraticCurveTo(58, 250, 104, 226);
        c.lineTo(152, 226); c.quadraticCurveTo(198, 250, 216, h);
        c.closePath(); c.fill();
        // 白色水领
        c.fillStyle = 'rgba(226,214,190,0.85)';
        c.beginPath(); c.moveTo(104, 226); c.lineTo(128, 262); c.lineTo(152, 226); c.closePath(); c.fill();
        // 头发与头面
        c.fillStyle = '#120d0c';
        c.beginPath(); c.ellipse(128, 124, 58, 68, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(128, 72, 44, 24, 0, 0, Math.PI * 2); c.fill();
        // 点翠头饰
        c.strokeStyle = '#3aa2ac'; c.lineWidth = 6;
        c.beginPath(); c.arc(128, 66, 38, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
        c.fillStyle = '#d8b25a';
        for (var oi = 0; oi < 5; oi++) {
          var ang = Math.PI * (1.14 + oi * 0.18);
          c.beginPath(); c.arc(128 + Math.cos(ang) * 38, 66 + Math.sin(ang) * 38, 5, 0, Math.PI * 2); c.fill();
        }
        // 脸
        c.fillStyle = '#e6dcc8';
        c.beginPath(); c.ellipse(128, 128, 37, 47, 0, 0, Math.PI * 2); c.fill();
        // 眉眼（半侧）
        c.strokeStyle = '#2a1512'; c.lineWidth = 4;
        c.beginPath(); c.moveTo(102, 120); c.quadraticCurveTo(112, 113, 121, 120); c.stroke();
        c.beginPath(); c.moveTo(135, 120); c.quadraticCurveTo(145, 113, 154, 120); c.stroke();
        c.strokeStyle = '#b3261e'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(100, 124); c.quadraticCurveTo(112, 128, 122, 123); c.stroke();
        c.beginPath(); c.moveTo(134, 123); c.quadraticCurveTo(145, 128, 156, 124); c.stroke();
        c.fillStyle = '#2a1512';
        c.beginPath(); c.arc(112, 124, 3.2, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(144, 124, 3.2, 0, Math.PI * 2); c.fill();
        // 唇
        c.fillStyle = '#a81c16';
        c.beginPath(); c.ellipse(128, 154, 9, 4.5, 0, 0, Math.PI * 2); c.fill();
        // 抬起的描眉手与笔
        c.strokeStyle = '#e6dcc8'; c.lineWidth = 9; c.lineCap = 'round';
        c.beginPath(); c.moveTo(196, 250); c.quadraticCurveTo(190, 186, 164, 146); c.stroke();
        c.strokeStyle = '#7a4a26'; c.lineWidth = 3.5;
        c.beginPath(); c.moveTo(164, 146); c.lineTo(150, 116); c.stroke();
      });
      var ghostMat = K.basic(0xffffff, { map: ghostTex, transparent: true, opacity: 0, depthWrite: false });
      var ghostMesh = new T.Mesh(new T.PlaneGeometry(1.3, 1.56), ghostMat);
      ghostMesh.position.set(0.04, 1.85, 0.078);
      mirrorGroup.add(ghostMesh);

      // 蒙镜红布
      var clothTex = K.tex('nt_t3_cloth', 256, 256, function (c, w, h) {
        var g = c.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#7a1512');
        g.addColorStop(0.35, '#a6221b');
        g.addColorStop(0.62, '#c02a20');
        g.addColorStop(0.85, '#8c1b16');
        g.addColorStop(1, '#65120f');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 14; i++) {
          var x = (i / 14) * w;
          c.fillStyle = 'rgba(40,6,6,' + (0.08 + Math.random() * 0.1) + ')';
          c.fillRect(x, 0, 5 + Math.random() * 6, h);
        }
        // 半朵牡丹
        c.strokeStyle = 'rgba(232,196,110,0.6)'; c.lineWidth = 3;
        for (var p = 0; p < 5; p++) {
          c.beginPath();
          c.ellipse(178, 150, 26, 12, p * 1.1, 0, Math.PI * 2);
          c.stroke();
        }
        c.fillStyle = 'rgba(232,196,110,0.6)';
        c.beginPath(); c.arc(178, 150, 7, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(210,170,90,0.35)'; c.lineWidth = 2;
        c.strokeRect(8, 8, w - 16, h - 16);
      });
      var clothMat = K.std(0xffffff, {
        map: clothTex, roughness: 0.9, emissive: 0x260605, emissiveIntensity: 0.25,
        transparent: true, opacity: 0.96
      });
      var clothMesh = new T.Mesh(new T.PlaneGeometry(1.82, 1.78), clothMat);
      clothMesh.position.set(0, 1.84, 0.115);
      mirrorGroup.add(clothMesh);

      ctx.reg('o_t3_mirror', mirrorGroup, { anchor: [-1.55, 1.6, -4.72], radius: 2.2 });

      /* ---------- 五盏镜前灯 ---------- */
      var lampGroup = new T.Group();
      W.add(lampGroup);
      var glowTex = K.tex('nt_t3_bulbglow', 128, 128, function (c, w, h) {
        var g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(255,224,168,0.95)');
        g.addColorStop(0.35, 'rgba(255,190,110,0.45)');
        g.addColorStop(1, 'rgba(255,170,90,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
      });
      var lampX = [-0.66, -0.33, 0, 0.33, 0.66];
      var bulbs = [];
      for (var bi = 0; bi < 5; bi++) {
        var bxw = -1.6 + lampX[bi];
        var bMat = K.std(0xffe2ba, { roughness: 0.4, emissive: CANDLE, emissiveIntensity: 0.12 });
        var bulb = K.sphere(0.085, bMat, 12);
        bulb.position.set(bxw, 2.62, -4.88);
        lampGroup.add(bulb);
        var socket = K.cyl(0.052, 0.06, 0.08, brass, 10);
        socket.rotation.x = Math.PI / 2;
        socket.position.set(bxw, 2.58, -4.96);
        lampGroup.add(socket);
        var gMat = K.basic(0xffd08a, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
        var glow = new T.Mesh(new T.PlaneGeometry(0.42, 0.42), gMat);
        glow.position.set(bxw, 2.62, -4.86);
        lampGroup.add(glow);
        bulbs.push({ mat: bMat, glowMat: gMat, glow: glow });
      }
      ctx.reg('o_t3_lamps', lampGroup, { anchor: [-2.3, 2.45, -4.8], radius: 2.6 });

      /* ---------- 镜框后票根 ---------- */
      var ticketGroup = new T.Group();
      ticketGroup.position.set(-0.64, 1.52, -5.02);
      ticketGroup.rotation.y = -0.16;
      var ticketMat = K.std(0xffffff, {
        map: K.textTex('nt_t3_ticket', '天字四号', {
          w: 96, h: 192, bg: '#d8c8a0', color: '#5a1a12', fontSize: 34, vertical: true,
          pad: 8, border: '#8a6a2a', borderWidth: 3, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.92, emissive: 0x241a0c, emissiveIntensity: 0.35
      });
      var ticketPlane = K.plane(0.17, 0.34, ticketMat);
      ticketGroup.add(ticketPlane);
      W.add(ticketGroup);
      ctx.reg('o_t3_ticket', ticketGroup, { anchor: [-0.64, 1.72, -4.74], radius: 2.0 });

      /* ---------- 妆奁（四位铜锁 + 点翠头面） ---------- */
      var vanityGroup = new T.Group();
      vanityGroup.position.set(0.05, 0.86, -4.72);
      W.add(vanityGroup);
      var vBody = K.box(0.84, 0.32, 0.52, lacquer); vanityGroup.add(vBody);
      var vTrim = K.box(0.88, 0.04, 0.56, brass); vTrim.position.y = 0.3; vanityGroup.add(vTrim);
      var vLid = K.box(0.78, 0.05, 0.46, darkWood); vLid.position.set(0, 0.34, 0); vanityGroup.add(vLid);
      var vLockPlate = K.box(0.42, 0.14, 0.03, brass); vLockPlate.position.set(0, 0.18, 0.265); vanityGroup.add(vLockPlate);
      for (var vdi = 0; vdi < 4; vdi++) {
        var dial = K.cyl(0.028, 0.028, 0.03, K.std(0x2a1c14, { metalness: 0.4, roughness: 0.5 }), 8);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(-0.135 + vdi * 0.09, 0.25, 0.285);
        vanityGroup.add(dial);
      }
      // 抽屉
      var drawerGroup = new T.Group();
      drawerGroup.position.set(0, 0.04, 0.26);
      vanityGroup.add(drawerGroup);
      var drFront = K.box(0.76, 0.17, 0.045, redWood); drFront.position.set(0, 0, 0); drawerGroup.add(drFront);
      var drFace = K.box(0.64, 0.11, 0.025, K.std(0xd8c0a0, { map: K.texLib.wood(), roughness: 0.8 }));
      drFace.position.set(0, 0.03, 0.026); drawerGroup.add(drFace);
      var drKnob = K.sphere(0.032, brass, 8); drKnob.position.set(0, 0.085, 0.048); drawerGroup.add(drKnob);
      var drTray = K.box(0.7, 0.08, 0.4, K.std(0x5c1410, { roughness: 0.88, emissive: 0x1c0504, emissiveIntensity: 0.3 }));
      drTray.position.set(0, -0.02, -0.22); drawerGroup.add(drTray);
      // 点翠头面
      var toumianGroup = new T.Group();
      toumianGroup.position.set(0, 0.09, -0.1);
      drawerGroup.add(toumianGroup);
      var tmBand = K.box(0.34, 0.05, 0.12, brass); toumianGroup.add(tmBand);
      for (var ti = 0; ti < 5; ti++) {
        var ang = -0.85 + ti * 0.425;
        var feather = K.box(0.035, 0.2, 0.02, tealMat);
        feather.position.set(Math.sin(ang) * 0.1, 0.14, 0);
        feather.rotation.z = -ang * 0.7;
        toumianGroup.add(feather);
        var bead = K.sphere(0.022, ti % 2 ? pearlMat : brass, 8);
        bead.position.set(Math.sin(ang) * 0.22, 0.15 + Math.cos(ang) * 0.07, 0.015);
        toumianGroup.add(bead);
      }
      var tmCenter = K.sphere(0.035, K.std(0xb3261e, { roughness: 0.35, metalness: 0.2, emissive: 0x3a0806, emissiveIntensity: 0.5 }), 10);
      tmCenter.position.set(0, 0.11, 0.03);
      toumianGroup.add(tmCenter);
      var drawerGlowMat = K.basic(0xffd68a, { map: glowTex, transparent: true, opacity: 0, depthWrite: false });
      var drawerGlow = new T.Mesh(new T.PlaneGeometry(0.9, 0.55), drawerGlowMat);
      drawerGlow.rotation.x = -Math.PI / 2;
      drawerGlow.position.set(0, 0.19, 0.1);
      vanityGroup.add(drawerGlow);
      var vanityLight = new T.PointLight(CANDLE, 0, 3.8, 1.8);
      vanityLight.position.set(0.05, 1.35, -4.2);
      W.add(vanityLight);
      ctx.reg('o_t3_vanity', vanityGroup, { anchor: [0.05, 1.05, -4.35], radius: 2.2 });

      /* ---------- 墙上戏装照 ---------- */
      var photoGroup = new T.Group();
      photoGroup.position.set(1.95, 1.02, -5.36);
      W.add(photoGroup);
      var phBack = K.box(1.08, 1.42, 0.06, darkWood); photoGroup.add(phBack);
      var phFrameL = K.box(0.09, 1.42, 0.08, redWood); phFrameL.position.set(-0.5, 0, 0.02); photoGroup.add(phFrameL);
      var phFrameR = K.box(0.09, 1.42, 0.08, redWood); phFrameR.position.set(0.5, 0, 0.02); photoGroup.add(phFrameR);
      var phFrameT = K.box(1.08, 0.09, 0.08, redWood); phFrameT.position.set(0, 1.33, 0.02); photoGroup.add(phFrameT);
      var phFrameB = K.box(1.08, 0.09, 0.08, redWood); phFrameB.position.set(0, 0, 0.02); photoGroup.add(phFrameB);
      var portraitTex = K.tex('nt_t3_portrait', 256, 340, function (c, w, h) {
        var g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#6e5a42');
        g.addColorStop(0.55, '#4e3d2c');
        g.addColorStop(1, '#2a1f16');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        for (var i = 0; i < 80; i++) {
          c.fillStyle = 'rgba(30,20,12,' + Math.random() * 0.12 + ')';
          c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 10, 1 + Math.random() * 3);
        }
        // 戏衣肩部
        c.fillStyle = '#8e1f18';
        c.beginPath();
        c.moveTo(36, h - 30); c.quadraticCurveTo(52, 250, 102, 226);
        c.lineTo(154, 226); c.quadraticCurveTo(204, 250, 220, h - 30);
        c.closePath(); c.fill();
        c.strokeStyle = 'rgba(232,196,110,0.65)'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(46, h - 44); c.quadraticCurveTo(128, 286, 210, h - 44); c.stroke();
        // 白领
        c.fillStyle = '#e2d4b8';
        c.beginPath(); c.moveTo(102, 226); c.lineTo(128, 264); c.lineTo(154, 226); c.closePath(); c.fill();
        // 发髻与头面
        c.fillStyle = '#140e0c';
        c.beginPath(); c.ellipse(128, 128, 60, 70, 0, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(128, 72, 46, 24, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#b3261e';
        for (var pi = 0; pi < 5; pi++) {
          var pa = Math.PI * (1.08 + pi * 0.21);
          c.beginPath(); c.arc(128 + Math.cos(pa) * 46, 76 + Math.sin(pa) * 34, 10, 0, Math.PI * 2); c.fill();
        }
        c.strokeStyle = '#3aa2ac'; c.lineWidth = 5;
        c.beginPath(); c.arc(128, 72, 40, Math.PI * 1.02, Math.PI * 1.98); c.stroke();
        c.fillStyle = '#e8c66a';
        for (var gi = 0; gi < 7; gi++) {
          var ga = Math.PI * (1.06 + gi * 0.147);
          c.beginPath(); c.arc(128 + Math.cos(ga) * 40, 72 + Math.sin(ga) * 40, 3.5, 0, Math.PI * 2); c.fill();
        }
        // 脸
        c.fillStyle = '#dfd0b6';
        c.beginPath(); c.ellipse(128, 134, 38, 48, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#2a1512'; c.lineWidth = 4;
        c.beginPath(); c.moveTo(101, 126); c.quadraticCurveTo(112, 118, 121, 126); c.stroke();
        c.beginPath(); c.moveTo(135, 126); c.quadraticCurveTo(145, 118, 156, 126); c.stroke();
        c.strokeStyle = '#b3261e'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(99, 130); c.quadraticCurveTo(112, 135, 123, 129); c.stroke();
        c.beginPath(); c.moveTo(133, 129); c.quadraticCurveTo(145, 135, 158, 130); c.stroke();
        c.fillStyle = '#2a1512';
        c.beginPath(); c.arc(112, 130, 3.2, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(144, 130, 3.2, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#a81c16';
        c.beginPath(); c.ellipse(128, 160, 9, 4.5, 0, 0, Math.PI * 2); c.fill();
        // 题字
        c.fillStyle = 'rgba(232,206,150,0.82)';
        c.font = '700 20px "KaiTi","STKaiti",serif';
        c.textAlign = 'center';
        c.fillText('沈浮生', w / 2, h - 14);
      });
      var portrait = K.plane(0.88, 1.24, K.std(0xffffff, {
        map: portraitTex, roughness: 0.9, emissive: 0x1e150c, emissiveIntensity: 0.4
      }));
      portrait.position.set(0, 0.09, 0.035);
      photoGroup.add(portrait);
      var phGlare = K.plane(0.88, 1.24, K.std(0xbfd4dd, {
        roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.08, depthWrite: false
      }));
      phGlare.position.set(0, 0.09, 0.045);
      photoGroup.add(phGlare);
      ctx.reg('o_t3_photo', photoGroup, { anchor: [1.95, 2.3, -4.96], radius: 2.1 });

      /* ---------- 衣箱库门（北墙东端） ---------- */
      var doorGroup = new T.Group();
      doorGroup.position.set(5.35, 0, -5.34);
      W.add(doorGroup);
      var doorVoidMat = K.std(0x1a0f09, { roughness: 0.95, emissive: 0x3a2410, emissiveIntensity: 0.32 });
      var doorVoid = K.plane(1.5, 2.3, doorVoidMat);
      doorVoid.position.set(0, 0.02, -0.04);
      doorGroup.add(doorVoid);
      var dFrameL = K.box(0.14, 2.36, 0.18, darkWood); dFrameL.position.set(-0.82, 0, 0.04); doorGroup.add(dFrameL);
      var dFrameR = K.box(0.14, 2.36, 0.18, darkWood); dFrameR.position.set(0.82, 0, 0.04); doorGroup.add(dFrameR);
      var dFrameT = K.box(1.78, 0.16, 0.18, darkWood); dFrameT.position.set(0, 2.34, 0.04); doorGroup.add(dFrameT);
      var doorPlaque = K.plane(1.0, 0.28, K.std(0xffffff, {
        map: K.textTex('nt_t3_doorname', '衣箱库', {
          w: 256, h: 72, bg: '#1c1110', color: '#e7c66a', fontSize: 44,
          border: '#8a6a2a', borderWidth: 4, font: '"KaiTi","STKaiti",serif'
        }),
        roughness: 0.84, emissive: 0x201408, emissiveIntensity: 0.4
      }));
      doorPlaque.position.set(0, 2.46, 0.14);
      doorGroup.add(doorPlaque);
      var doorHinge = new T.Group();
      doorHinge.position.set(-0.68, 0, 0.075);
      doorGroup.add(doorHinge);
      var doorPanel = K.box(1.36, 2.28, 0.09, K.std(0xe0cbb4, { map: K.texLib.wood(), roughness: 0.82 }));
      doorPanel.position.set(0.68, 0.01, 0);
      doorHinge.add(doorPanel);
      var doorInset = K.box(0.92, 1.42, 0.03, darkWood);
      doorInset.position.set(0.68, 0.44, 0.06);
      doorHinge.add(doorInset);
      var doorLock = K.box(0.18, 0.24, 0.08, brass);
      doorLock.position.set(1.12, 1.0, 0.09);
      doorHinge.add(doorLock);
      var doorKeyhole = K.box(0.045, 0.09, 0.02, K.std(0x1a100c, { roughness: 0.8 }));
      doorKeyhole.position.set(1.12, 1.07, 0.14);
      doorHinge.add(doorKeyhole);
      var doorGlowMat = K.basic(0xffc27a, { transparent: true, opacity: 0, depthWrite: false });
      var doorGlow = K.plane(1.4, 2.0, doorGlowMat);
      doorGlow.position.set(0, 0.08, 0.0);
      doorGroup.add(doorGlow);
      var doorLight = new T.PointLight(CANDLE, 0, 5.5, 1.7);
      doorLight.position.set(5.2, 1.5, -4.55);
      W.add(doorLight);
      ctx.reg('o_t3_door', doorGroup, { anchor: [5.35, 1.25, -4.92], radius: 2.0 });

      /* ---------- 妆凳 ---------- */
      var stool = new T.Group();
      stool.position.set(-1.6, 0, -2.9);
      W.add(stool);
      var stLeg = K.cyl(0.1, 0.15, 0.38, darkWood, 10); stool.add(stLeg);
      var stSeat = K.cyl(0.28, 0.28, 0.09, K.std(0x8a1c18, { roughness: 0.85 }), 14); stSeat.position.y = 0.38; stool.add(stSeat);
      var stTrim = K.cyl(0.29, 0.29, 0.025, brass, 14); stTrim.position.y = 0.36; stool.add(stTrim);
      var stShadow = K.blobShadow(0.8, 0.8, 0.3); stool.add(stShadow);

      /* ---------- 西墙戏服架 ---------- */
      var rack = new T.Group();
      rack.position.set(-5.9, 0, -0.4);
      W.add(rack);
      var rackPostL = K.cyl(0.055, 0.065, 2.1, darkWood, 8); rackPostL.position.set(0, 0, -1.35); rack.add(rackPostL);
      var rackPostR = K.cyl(0.055, 0.065, 2.1, darkWood, 8); rackPostR.position.set(0, 0, 1.35); rack.add(rackPostR);
      var rackBaseL = K.box(0.5, 0.07, 0.3, darkWood); rackBaseL.position.set(0, 0, -1.35); rack.add(rackBaseL);
      var rackBaseR = K.box(0.5, 0.07, 0.3, darkWood); rackBaseR.position.set(0, 0, 1.35); rack.add(rackBaseR);
      var rackBar = K.cyl(0.04, 0.04, 2.78, darkWood, 8);
      rackBar.rotation.x = Math.PI / 2;
      rackBar.position.set(0, 2.05, -1.38);
      rack.add(rackBar);
      var robeCols = [0x8e1f18, 0x2f5d7a, 0xd0c0a0];
      for (var ri = 0; ri < 3; ri++) {
        var robe = K.box(0.16, 1.25 + (ri % 2) * 0.1, 0.62, K.std(robeCols[ri], {
          roughness: 0.9, map: K.texLib.curtainVelvet(), emissive: 0x180a08, emissiveIntensity: 0.25
        }));
        robe.position.set(0.18, 0.72, -0.85 + ri * 0.82);
        rack.add(robe);
        var hanger = K.box(0.03, 0.03, 0.45, darkWood);
        hanger.position.set(0.18, 1.98, -0.85 + ri * 0.82);
        rack.add(hanger);
      }

      /* ---------- 东墙衣柜 ---------- */
      var cabinet = new T.Group();
      cabinet.position.set(5.95, 0, 0.5);
      W.add(cabinet);
      var cabBody = K.box(0.72, 2.1, 2.2, redWood); cabinet.add(cabBody);
      var cabTop = K.box(0.8, 0.1, 2.3, darkWood); cabTop.position.y = 2.1; cabinet.add(cabTop);
      for (var cd = 0; cd < 2; cd++) {
        var cabDoor = K.box(0.03, 1.7, 0.92, K.std(0xd0b89c, { map: K.texLib.wood(), roughness: 0.82 }));
        cabDoor.position.set(-0.375, 0.2, -0.5 + cd * 1.0);
        cabinet.add(cabDoor);
        var cabKnob = K.sphere(0.04, brass, 8);
        cabKnob.position.set(-0.41, 1.08, -0.06 + cd * 1.0);
        cabinet.add(cabKnob);
      }
      var cabShadow = K.blobShadow(1.25, 2.5, 0.3); cabShadow.position.set(0.1, 0.02, 0); cabinet.add(cabShadow);

      /* ---------- 灯光 ---------- */
      var vanityLightMain = new T.PointLight(CANDLE, 0.9, 10.5, 1.7);
      vanityLightMain.position.set(-1.6, 2.35, -3.9);
      W.add(vanityLightMain);
      var roomFill = new T.PointLight(0xffc890, 0.58, 11, 1.7);
      roomFill.position.set(1.3, 2.15, 0.5);
      W.add(roomFill);
      var coldFill = new T.PointLight(0x7f98aa, 0.42, 10, 1.7);
      coldFill.position.set(3.6, 2.25, 2.8);
      W.add(coldFill);

      /* ---------- 尘埃 ---------- */
      var dust = K.particles({
        count: 64, mode: 'dust', color: 0xd8c6a8, size: 0.032, opacity: 0.2,
        area: { x: -0.4, z: 0, y: 2.4, w: 11, d: 8, h: 2.5 }
      });
      W.add(dust);

      /* ---------- 状态钩子 ---------- */
      var mirrorLit = false, dresserDone = false;
      var clothCur = 0, mirrorCur = 0, fogCur = 0, ghostCur = 0, drawerCur = 0, doorCur = 0;
      var INIT_LAMPS = [true, false, true, false, true];

      ctx.hook(function (state) {
        if (!state) return;
        var fl = state.flags || {};
        var so = state.solved || {};
        mirrorLit = !!(fl.t3_mirror_lit || so.p3_1);
        dresserDone = !!(fl.t3_dresser_done || so.p3_2 || fl.t3_dresser_done);
        doorLock.visible = !dresserDone;
        var lit = dresserDone || mirrorLit ? [true, true, true, true, true] : INIT_LAMPS;
        for (var i = 0; i < bulbs.length; i++) bulbs[i].lit = !!lit[i];
      });

      /* ---------- 逐帧动画 ---------- */
      ctx.anim(function (dt, t, state) {
        dt = Math.min(dt || 0, 0.1);

        var clothTarget = mirrorLit ? 1 : 0;
        clothCur += (clothTarget - clothCur) * Math.min(1, dt * 3.4);
        clothMesh.position.x = -0.95 * clothCur;
        clothMat.opacity = 0.96 * (1 - clothCur * 0.96);
        clothMesh.visible = clothCur < 0.985;

        mirrorCur += ((mirrorLit ? 1 : 0) - mirrorCur) * Math.min(1, dt * 3);
        fogCur += ((dresserDone ? 0.1 : (mirrorLit ? 0.72 : 0.9)) - fogCur) * Math.min(1, dt * 2.4);
        ghostCur += ((dresserDone ? 0.72 : (mirrorLit ? 0.17 : 0)) - ghostCur) * Math.min(1, dt * 2.2);
        fogMat.opacity = fogCur + Math.sin(t * 0.9) * 0.025;
        ghostMat.opacity = ghostCur + Math.sin(t * 1.1 + 0.6) * 0.035 * ghostCur;
        ghostMesh.position.x = 0.04 + Math.sin(t * 0.8) * 0.012;

        // 镜前灯
        var litCount = 0;
        for (var i = 0; i < bulbs.length; i++) {
          var b = bulbs[i];
          var on = !!b.lit;
          if (on) litCount++;
          var flick = on ? (0.92 + Math.sin(t * 7.5 + i * 1.7) * 0.06 + Math.sin(t * 13.1 + i) * 0.03) : 0;
          b.mat.emissiveIntensity = on ? 1.35 * flick : 0.1;
          b.glowMat.opacity = on ? 0.52 * flick : 0;
          b.glow.visible = on;
        }
        vanityLightMain.intensity = (0.58 + litCount * 0.19) + Math.sin(t * 7.2) * 0.035;
        roomFill.intensity = 0.58 + mirrorCur * 0.18 + Math.sin(t * 1.1) * 0.02;
        coldFill.intensity = 0.42 + Math.sin(t * 0.8 + 0.5) * 0.025;

        // 妆奁抽屉 + 头面
        drawerCur += ((dresserDone ? 1 : 0) - drawerCur) * Math.min(1, dt * 4);
        drawerGroup.position.z = 0.26 + 0.42 * drawerCur;
        drawerGlowMat.opacity = 0.4 * drawerCur;
        vanityLight.intensity = 0.85 * drawerCur;
        toumianGroup.position.y = 0.09 + Math.sin(t * 2.2) * 0.006 * drawerCur;

        // 衣箱库门
        doorCur += ((dresserDone ? 1 : 0) - doorCur) * Math.min(1, dt * 3.8);
        doorHinge.rotation.y = -1.15 * doorCur;
        doorGlowMat.opacity = 0.34 * doorCur;
        doorLight.intensity = 0.8 * doorCur;

        dust.userData.update(dt);
      });
    }
  };
})(window);
