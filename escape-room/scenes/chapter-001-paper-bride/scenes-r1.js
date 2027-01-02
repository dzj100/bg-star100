/**
 * scenes-r1.js — R1 门厅·喜堂前厅 程序化场景
 */
(function (global) {
  'use strict';
  var SCENES = global.ES_SCENES = global.ES_SCENES || {};

  SCENES.r1 = {
    bounds: { minX: -6.5, maxX: 6.5, minZ: -5.5, maxZ: 5.5 },
    spawn: { x: -4.4, z: 3.4, face: 1.35 },
    colliders: [
      { x: 0, z: -4.35, w: 3.5, d: 1.2 },
      { x: -3.6, z: 0.8, r: 1.25 },
      { x: 4.4, z: -2.6, w: 1.25, d: 0.95 },
      { x: 4.7, z: 2.75, w: 1.45, d: 0.85 },
      { x: -5.7, z: -0.9, r: 0.3 },
      { x: 5.7, z: -0.9, r: 0.3 },
      { x: -2.7, z: -4.85, r: 0.32 },
      { x: 2.7, z: -4.85, r: 0.32 },
      { x: -1.2, z: 3.2, r: 0.3 },
      { x: 2.2, z: 3.8, r: 0.3 }
    ],
    build: function (ctx) {
      var T = ctx.THREE, K = ctx.kit, W = ctx.scene;
      var WALL_H = 2.6;
      var floorTex = K.texLib.floorStone();
      var wallTex = K.texLib.wallRedPaper();
      var plasterTex = K.texLib.wallPlaster();

      /* ---------- 地面 ---------- */
      var floor = K.ground(13, 11, K.std(0xffffff, { map: floorTex, roughness: 0.95 }));
      W.add(floor);

      // 红毯：正门 → 供桌
      var carpet = K.ground(1.9, 9.6, K.std(0xffffff, { map: K.texLib.floorRedCarpet(), roughness: 0.95 }));
      carpet.position.set(0, 0.015, 0.2);
      W.add(carpet);

      /* ---------- 墙体 ---------- */
      var wallMat = K.std(0xffffff, { map: wallTex, roughness: 0.92 });
      var plasterMat = K.std(0xffffff, { map: plasterTex, roughness: 0.94 });
      var darkWood = K.std(0x2a1d15, { map: K.texLib.wood(), roughness: 0.85 });

      // 北墙（正面，红纸墙） + 墙裙
      var north = K.box(13.3, WALL_H, 0.24, wallMat);
      north.position.set(0, 0, -5.5);
      W.add(north);
      var northSkirt = K.box(13.3, 0.5, 0.3, darkWood);
      northSkirt.position.set(0, 0, -5.42);
      W.add(northSkirt);

      // 东西墙（半高，避免遮挡）
      var west = K.box(0.24, 2.2, 11.2, wallMat);
      west.position.set(-6.5, 0, 0);
      W.add(west);
      var east = K.box(0.24, 2.2, 11.2, wallMat);
      east.position.set(6.5, 0, 0);
      W.add(east);

      // 南墙（近侧略矮，挡住镜头外空洞）
      var south = K.box(13.3, 1.5, 0.24, plasterMat);
      south.position.set(0, 0, 5.5);
      W.add(south);

      // 梁柱
      function pillar(x, z) {
        var p = K.cyl(0.22, 0.24, 2.6, K.std(0x7a1a14, { map: K.texLib.redWood(), roughness: 0.7 }), 12);
        p.position.set(x, 0, z);
        var base = K.cyl(0.3, 0.34, 0.22, K.std(0x2c1f18, { roughness: 0.8 }), 12);
        base.position.set(x, 0, z);
        W.add(p); W.add(base);
        return p;
      }
      pillar(-5.7, -0.9);
      pillar(5.7, -0.9);

      /* ---------- 正门（西墙，被红纸封死） ---------- */
      var frontGroup = new T.Group();
      frontGroup.position.set(-6.36, 0, 3.4);
      frontGroup.rotation.y = Math.PI / 2;
      var doorBase = K.box(2.3, 2.5, 0.12, K.std(0x5a1410, { map: K.texLib.redWood(), roughness: 0.8 }));
      frontGroup.add(doorBase);
      var seal = K.plane(2.2, 2.35, K.std(0xffffff, {
        map: K.textTex('r1_sealed_door', ['囍', '囍'].join(''), { w: 256, h: 256, bg: '#8f1b15', color: '#e7c66a', fontSize: 190, border: '#c9a24a', borderWidth: 6 }),
        roughness: 0.85, emissive: 0x260806, emissiveIntensity: 0.5
      }));
      seal.position.set(0, 0.06, 0.085);
      frontGroup.add(seal);
      // 交叉封条
      var stripMat = K.std(0xffffff, { map: K.texLib.redPaper(), roughness: 0.9, emissive: 0x1e0605, emissiveIntensity: 0.5 });
      var s1 = K.box(3.1, 0.16, 0.02, stripMat);
      s1.position.set(0, 1.1, 0.1); s1.rotation.z = 0.5; frontGroup.add(s1);
      var s2 = K.box(3.1, 0.16, 0.02, stripMat);
      s2.position.set(0, 1.1, 0.105); s2.rotation.z = -0.5; frontGroup.add(s2);
      W.add(frontGroup);
      ctx.reg('o_r1_frontdoor', frontGroup, { offset: [0, 1.2, 0.2], radius: 2.0 });

      /* ---------- 供桌 / 中堂画 / 红烛 ---------- */
      var altar = new T.Group();
      var altarBody = K.box(3.4, 0.92, 1.0, K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.75 }));
      altarBody.position.set(0, 0, -4.35);
      W.add(altarBody);
      var cloth = K.box(3.5, 0.72, 0.04, K.std(0x9c1f19, { map: K.texLib.redPaper(), roughness: 0.9, emissive: 0x200605, emissiveIntensity: 0.4 }));
      cloth.position.set(0, 0.2, -3.83);
      W.add(cloth);
      // 桌旗金边
      var clothTrim = K.box(3.52, 0.06, 0.05, K.std(0xc9a24a, { metalness: 0.4, roughness: 0.55, emissive: 0x3a2a08, emissiveIntensity: 0.6 }));
      clothTrim.position.set(0, 0.9, -3.82);
      W.add(clothTrim);
      var altarTop = K.box(3.6, 0.08, 1.15, darkWood);
      altarTop.position.set(0, 0.92, -4.35);
      W.add(altarTop);

      // 香炉
      var censer = K.cyl(0.2, 0.24, 0.26, K.std(0x8a6a2a, { metalness: 0.55, roughness: 0.5 }), 14);
      censer.position.set(0, 1.0, -4.2);
      W.add(censer);
      for (var ci = 0; ci < 3; ci++) {
        var inc = K.cyl(0.008, 0.008, 0.42, K.std(0x7a3a22), 5);
        inc.position.set(-0.09 + ci * 0.09, 1.22, -4.2);
        inc.rotation.z = (ci - 1) * 0.12;
        W.add(inc);
      }

      // 中堂画（空白 / 烛光显字 两层）
      var paintW = 2.2, paintH = 1.75;
      var paintingBlank = K.plane(paintW, paintH, K.std(0xffffff, {
        map: K.textTex('r1_painting_blank', '', { w: 256, h: 256, bg: '#c9b68f', border: '#6a4a2a', borderWidth: 10 }),
        roughness: 0.95
      }));
      paintingBlank.position.set(0, 1.75, -5.36);
      W.add(paintingBlank);
      var paintingReveal = K.plane(paintW, paintH, K.std(0xffffff, {
        map: K.textTex('r1_painting_reveal', ['四席空待', '魂归其位'], { w: 256, h: 256, bg: '#c2ad84', color: '#7a1510', fontSize: 56, lineHeight: 78, font: '"KaiTi","STKaiti",serif' }),
        roughness: 0.95, emissive: 0x3a0a08, emissiveIntensity: 0.55
      }));
      paintingReveal.position.set(0, 1.76, -5.35);
      paintingReveal.visible = false;
      W.add(paintingReveal);
      // 画轴
      var rollerTop = K.box(2.4, 0.07, 0.08, darkWood);
      rollerTop.position.set(0, 3.5, -5.37); W.add(rollerTop);
      var rollerBot = K.box(2.4, 0.07, 0.08, darkWood);
      rollerBot.position.set(0, 1.72, -5.37); W.add(rollerBot);
      ctx.reg('o_r1_painting', paintingBlank, { anchor: [0.9, 2.2, -4.95], radius: 2.6 });

      // 对联
      var cl = K.couplet('囍字成双迎纸客', { h: 1.9, w: 0.4 });
      cl.position.set(-2.55, 1.35, -5.36);
      W.add(cl);
      var cr = K.couplet('红烛垂泪照空堂', { h: 1.9, w: 0.4 });
      cr.position.set(2.55, 1.35, -5.36);
      W.add(cr);

      // 供桌红烛
      var candleGroup = new T.Group();
      candleGroup.position.set(0, 1.0, -4.36);
      var c1 = K.candle({ h: 0.36 }); c1.position.set(-0.85, 0, 0); candleGroup.add(c1);
      var c2 = K.candle({ h: 0.36 }); c2.position.set(0.85, 0, 0); candleGroup.add(c2);
      // 烛台
      [-0.85, 0.85].forEach(function (x) {
        var stand = K.cyl(0.06, 0.11, 0.14, K.std(0x8a6a2a, { metalness: 0.5, roughness: 0.5 }), 10);
        stand.position.set(x, -0.14, 0); candleGroup.add(stand);
      });
      W.add(candleGroup);
      ctx.reg('o_r1_candle', candleGroup, { offset: [-1.05, 0.35, 0.25], radius: 1.75 });

      /* ---------- 礼箱（数字锁） ---------- */
      var boxGroup = new T.Group();
      boxGroup.position.set(4.4, 0, -2.6);
      var boxBody = K.box(1.05, 0.55, 0.72, K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.72 }));
      boxGroup.add(boxBody);
      // 铜包角
      var brass = K.std(0xc9a24a, { metalness: 0.6, roughness: 0.42, emissive: 0x2a1c06, emissiveIntensity: 0.3 });
      [[-0.47, 0.27, 0.33], [0.47, 0.27, 0.33], [-0.47, 0.27, -0.33], [0.47, 0.27, -0.33]].forEach(function (p) {
        var b = K.box(0.1, 0.9, 0.1, brass.clone());
        b.position.set(p[0], 0, p[2]);
        boxGroup.add(b);
      });
      var lidPivot = new T.Group();
      lidPivot.position.set(0, 0.55, -0.36);
      var lid = K.box(1.08, 0.16, 0.76, K.std(0xffffff, { map: K.texLib.redWood(), roughness: 0.72 }));
      lid.position.set(0, 0, 0.36);
      lidPivot.add(lid);
      var lidBand = K.box(1.1, 0.05, 0.1, brass);
      lidBand.position.set(0, 0.14, 0.36);
      lidPivot.add(lidBand);
      boxGroup.add(lidPivot);
      // 锁面与四个刻度盘
      var lockPlate = K.box(0.62, 0.26, 0.05, brass);
      lockPlate.position.set(0, 0.28, 0.37);
      boxGroup.add(lockPlate);
      for (var di = 0; di < 4; di++) {
        var dial = K.cyl(0.045, 0.045, 0.05, K.std(0x2a1c14, { metalness: 0.4, roughness: 0.6 }), 10);
        dial.rotation.x = Math.PI / 2;
        dial.position.set(-0.21 + di * 0.14, 0.44, 0.4);
        boxGroup.add(dial);
      }
      var shadow = K.blobShadow(1.5, 1.1, 0.32);
      boxGroup.add(shadow);
      W.add(boxGroup);
      ctx.reg('o_r1_box', boxGroup, { offset: [0, 0.7, 0], radius: 2.1 });

      /* ---------- 老黄历（西墙北段） ---------- */
      var alma = new T.Group();
      alma.position.set(-6.34, 1.25, -2.3);
      alma.rotation.y = Math.PI / 2;
      var almaPaper = K.plane(0.62, 0.86, K.std(0xffffff, {
        map: K.textTex('r1_almanac', ['老黄历', '十月廿三', '宜嫁娶', '忌安葬'], { w: 160, h: 224, bg: '#d8c9a4', color: '#3a1c12', fontSize: 26, lineHeight: 38, border: '#7a1a14', borderWidth: 3 }),
        roughness: 0.95
      }));
      alma.add(almaPaper);
      W.add(alma);
      ctx.reg('o_r1_almanac', alma, { offset: [0.1, 0.45, 0], radius: 2.0 });

      /* ---------- 圆桌 + 四副碗筷 + 四张空椅 ---------- */
      var tableGroup = new T.Group();
      tableGroup.position.set(-3.6, 0, 0.8);
      var tTop = K.cyl(0.82, 0.82, 0.08, K.std(0xffffff, { map: K.texLib.wood(), roughness: 0.78 }), 24);
      tTop.position.y = 0.72;
      tableGroup.add(tTop);
      var tLeg = K.cyl(0.12, 0.2, 0.72, darkWood, 12);
      tableGroup.add(tLeg);
      var tCloth = K.cyl(0.86, 0.86, 0.03, K.std(0x8f1b15, { map: K.texLib.redPaper(), roughness: 0.9 }), 24);
      tCloth.position.y = 0.79;
      tableGroup.add(tCloth);
      var bowlMat = K.std(0xd9d0bc, { roughness: 0.6 });
      var riceMat = K.std(0xe8dcc0, { roughness: 0.95 });
      for (var bi = 0; bi < 4; bi++) {
        var ang = bi * Math.PI / 2 + Math.PI / 4;
        var bx = Math.cos(ang) * 0.52, bz = Math.sin(ang) * 0.52;
        var bowl = K.cyl(0.11, 0.07, 0.07, bowlMat, 12);
        bowl.position.set(bx, 0.82, bz);
        tableGroup.add(bowl);
        var rice = K.sphere(0.09, riceMat, 10);
        rice.scale.set(1, 0.45, 1);
        rice.position.set(bx, 0.9, bz);
        tableGroup.add(rice);
        // 筷子
        var ch1 = K.box(0.02, 0.02, 0.28, darkWood);
        ch1.position.set(bx + 0.14, 0.83, bz);
        ch1.rotation.y = ang;
        tableGroup.add(ch1);
        var ch2 = K.box(0.02, 0.02, 0.28, darkWood);
        ch2.position.set(bx + 0.18, 0.83, bz);
        ch2.rotation.y = ang;
        tableGroup.add(ch2);
        // 椅子
        var chair = new T.Group();
        var cAng = ang;
        chair.position.set(Math.cos(cAng) * 1.12, 0, Math.sin(cAng) * 1.12);
        chair.rotation.y = -cAng + Math.PI / 2;
        var seat = K.box(0.44, 0.06, 0.44, darkWood);
        seat.position.y = 0.44;
        chair.add(seat);
        var back = K.box(0.44, 0.55, 0.06, darkWood);
        back.position.set(0, 0.5, -0.2);
        chair.add(back);
        [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(function (lp) {
          var leg = K.box(0.05, 0.44, 0.05, darkWood);
          leg.position.set(lp[0], 0, lp[1]);
          chair.add(leg);
        });
        tableGroup.add(chair);
      }
      var tShadow = K.blobShadow(2.4, 2.4, 0.3);
      tableGroup.add(tShadow);
      W.add(tableGroup);
      ctx.reg('o_r1_table', tableGroup, { offset: [0, 1.0, 0], radius: 2.3 });

      /* ---------- 角落柜子 + 洋火 ---------- */
      var cab = new T.Group();
      cab.position.set(4.7, 0, 2.75);
      var cabBody = K.box(1.2, 0.86, 0.62, K.std(0xffffff, { map: K.texLib.wood(), roughness: 0.82 }));
      cab.add(cabBody);
      var cabTop = K.box(1.3, 0.06, 0.7, darkWood);
      cabTop.position.y = 0.86;
      cab.add(cabTop);
      var cabShadow = K.blobShadow(1.5, 0.95, 0.3);
      cab.add(cabShadow);
      W.add(cab);
      // 洋火盒
      var matchGroup = new T.Group();
      matchGroup.position.set(4.7, 0.92, 2.75);
      var mbox = K.box(0.24, 0.08, 0.15, K.std(0xc23a2a, { roughness: 0.8, emissive: 0x2a0605, emissiveIntensity: 0.3 }));
      matchGroup.add(mbox);
      var mlabel = K.box(0.16, 0.09, 0.11, K.std(0xe8dcc0, { roughness: 0.9 }));
      mlabel.position.y = 0.005;
      matchGroup.add(mlabel);
      W.add(matchGroup);
      ctx.reg('o_r1_matches', matchGroup, { offset: [0, 0.16, 0], radius: 1.9 });

      /* ---------- 东厢门（东墙北段） ---------- */
      var eDoor = new T.Group();
      eDoor.position.set(6.36, 0, -3.0);
      eDoor.rotation.y = -Math.PI / 2;
      var frameMat = darkWood;
      var dFrameL = K.box(0.14, 2.25, 0.18, frameMat);
      dFrameL.position.set(-0.72, 0, 0.02); eDoor.add(dFrameL);
      var dFrameR = K.box(0.14, 2.25, 0.18, frameMat);
      dFrameR.position.set(0.72, 0, 0.02); eDoor.add(dFrameR);
      var dFrameT = K.box(1.58, 0.16, 0.18, frameMat);
      dFrameT.position.set(0, 2.25, 0.02); eDoor.add(dFrameT);
      var panel = K.box(1.3, 2.2, 0.09, K.std(0x5a3a26, { map: K.texLib.wood(), roughness: 0.8 }));
      eDoor.add(panel);
      var panelInset = K.box(0.9, 1.4, 0.03, K.std(0x432a1a, { map: K.texLib.wood(), roughness: 0.85 }));
      panelInset.position.set(0, 0.4, 0.06);
      eDoor.add(panelInset);
      // 铜锁
      var lock = K.box(0.18, 0.24, 0.08, brass);
      lock.position.set(0.42, 1.0, 0.1);
      eDoor.add(lock);
      W.add(eDoor);
      ctx.reg('o_r1_door', eDoor, { offset: [0.15, 1.15, 0], radius: 2.0 });

      /* ---------- 纸人（四只，点烛后转头） ---------- */
      var effigies = [];
      function effigyAt(x, z, ry) {
        var e = K.effigy({ h: 1.55, eyes: true });
        e.position.set(x, 0, z);
        e.rotation.y = ry;
        W.add(e);
        effigies.push({ obj: e, base: ry });
      }
      effigyAt(-2.7, -4.85, 0);
      effigyAt(2.7, -4.85, 0);
      effigyAt(-1.2, 3.2, Math.PI);
      effigyAt(2.2, 3.8, Math.PI);

      /* ---------- 灯笼装饰 ---------- */
      var lan1 = K.lantern({ r: 0.24, cord: 0.7, light: true, intensity: 0.7 });
      lan1.position.set(-3.4, 1.85, -3.4);
      W.add(lan1);
      var lan2 = K.lantern({ r: 0.24, cord: 0.7, light: true, intensity: 0.7 });
      lan2.position.set(3.4, 1.85, -3.4);
      W.add(lan2);

      /* ---------- 状态钩子 ---------- */
      ctx.hook(function (state) {
        if (!state) return;
        var lit = !!state.flags.r1_candle_lit;
        c1.userData.setLit(lit);
        c2.userData.setLit(lit);
        paintingReveal.visible = lit;
        var turned = lit ? 0.55 : 0;
        effigies.forEach(function (e, i) {
          // 朝向堂中供桌
          var dx = 0 - e.obj.position.x, dz = -4.3 - e.obj.position.z;
          var face = Math.atan2(dx, dz);
          e.obj.rotation.y = e.base + (lit ? shortestDelta(e.base, face) * 0.85 : 0);
        });
        var opened = !!state.solved.p1_2;
        lidPivot.rotation.x = opened ? -1.15 : 0;
        panel.position.y = state.flags.r1_door_open ? 0.0 : 0.0;
        lock.visible = !state.flags.r1_door_open;
      });

      ctx.anim(function (dt, t, state) {
        if (!state || !state.flags.r1_candle_lit) return;
        var f1 = c1.userData.flame, f2 = c2.userData.flame;
        var s1 = 1 + Math.sin(t * 17) * 0.16 + Math.sin(t * 7.3) * 0.08;
        f1.scale.set(0.7 * (1 + Math.sin(t * 13) * 0.1), 1.5 * s1, 0.7);
        f2.scale.set(0.7 * (1 + Math.cos(t * 11) * 0.1), 1.5 * (1 + Math.cos(t * 15) * 0.16), 0.7);
        c1.userData.light.intensity = 2.0 + Math.sin(t * 9) * 0.25;
        c2.userData.light.intensity = 2.0 + Math.cos(t * 8) * 0.25;
      });

      function shortestDelta(from, to) {
        var d = to - from;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        return d;
      }
    }
  };
})(window);
