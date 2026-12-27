/* canvas.js — 冒牌艺术家画布：双画布（底图已提交笔画 + 本地草稿层）
 * 逻辑坐标固定 1024×1024；草稿只在本地渲染，提交时抽稀到 ≤300 点。
 */
(function (root) {
  'use strict';

  var W = 1024;
  var H = 1024;
  var COLORS = ['#242333', '#ed5368', '#e6a52d', '#25a78c', '#4576dc', '#a658c7', '#ce6f30', '#45a9bf', '#d6408f', '#6f9a2a'];
  var WIDTHS = [4, 8, 16, 28];
  var MIN_DIST = 2;
  var MAX_STROKE_POINTS = 300;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function clonePoints(pts) {
    var out = [];
    for (var i = 0; i < pts.length; i++) out.push([pts[i][0], pts[i][1]]);
    return out;
  }
  function dist2(a, b) {
    var dx = a[0] - b[0], dy = a[1] - b[1];
    return dx * dx + dy * dy;
  }

  // Ramer–Douglas–Peucker 抽稀（保持首尾），再按上限等距重采样
  function simplifyPoints(points, max) {
    max = max || MAX_STROKE_POINTS;
    if (!Array.isArray(points) || points.length <= 2) return clonePoints(points || []);
    if (points.length <= max) return clonePoints(points);
    var tol = 1.2;
    var keep = new Array(points.length);
    keep[0] = true;
    keep[points.length - 1] = true;
    var stack = [[0, points.length - 1]];
    var tol2 = tol * tol;
    while (stack.length) {
      var seg = stack.pop();
      var a = seg[0], b = seg[1];
      if (b - a < 2) continue;
      var ax = points[a][0], ay = points[a][1];
      var bx = points[b][0], by = points[b][1];
      var dx = bx - ax, dy = by - ay;
      var len2 = dx * dx + dy * dy;
      var maxDist = -1, idx = -1;
      for (var i = a + 1; i < b; i++) {
        var px = points[i][0] - ax, py = points[i][1] - ay;
        var d2;
        if (len2 === 0) d2 = px * px + py * py;
        else {
          var t = (px * dx + py * dy) / len2;
          t = t < 0 ? 0 : (t > 1 ? 1 : t);
          var qx = px - t * dx, qy = py - t * dy;
          d2 = qx * qx + qy * qy;
        }
        if (d2 > maxDist) { maxDist = d2; idx = i; }
      }
      if (maxDist > tol2 && idx > 0) {
        keep[idx] = true;
        stack.push([a, idx]);
        stack.push([idx, b]);
      }
    }
    var out = [];
    for (var k = 0; k < points.length; k++) if (keep[k]) out.push([points[k][0], points[k][1]]);
    if (out.length <= max) return out;
    // 超上限：等距保留首尾与中间点
    var res = [out[0]];
    var step = (out.length - 1) / (max - 1);
    for (var m = 1; m < max - 1; m++) {
      res.push(out[Math.round(m * step)]);
    }
    res.push(out[out.length - 1]);
    return res;
  }

  function sanitizeStrokes(strokes) {
    var out = [];
    if (!Array.isArray(strokes)) return out;
    for (var i = 0; i < strokes.length; i++) {
      var s = strokes[i];
      if (!s || typeof s !== 'object') continue;
      if (COLORS.indexOf(s.color) < 0) continue;
      if (WIDTHS.indexOf(s.width) < 0) continue;
      if (!Array.isArray(s.points) || s.points.length < 1) continue;
      var pts = [];
      for (var j = 0; j < s.points.length; j++) {
        var p = s.points[j];
        if (!Array.isArray(p) || p.length < 2) continue;
        var x = Number(p[0]), y = Number(p[1]);
        if (!isFinite(x) || !isFinite(y)) continue;
        x = clamp(Math.round(x), 0, W);
        y = clamp(Math.round(y), 0, H);
        var prev = pts[pts.length - 1];
        if (prev && prev[0] === x && prev[1] === y) continue;
        pts.push([x, y]);
      }
      if (!pts.length) continue;
      out.push({ color: s.color, width: s.width, points: pts });
    }
    return out;
  }

  function strokePath(ctx, points) {
    if (!points.length) return;
    if (points.length === 1) {
      ctx.beginPath();
      ctx.arc(points[0][0], points[0][1], Math.max(1, ctx.lineWidth / 2), 0, Math.PI * 2);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    if (points.length === 2) {
      ctx.lineTo(points[1][0], points[1][1]);
    } else {
      for (var i = 1; i < points.length - 1; i++) {
        var mx = (points[i][0] + points[i + 1][0]) / 2;
        var my = (points[i][1] + points[i + 1][1]) / 2;
        ctx.quadraticCurveTo(points[i][0], points[i][1], mx, my);
      }
      var last = points[points.length - 1];
      ctx.lineTo(last[0], last[1]);
    }
    ctx.stroke();
  }

  function create(opts) {
    opts = opts || {};
    var base = opts.base;
    var draft = opts.draft;
    if (!base || !draft || !base.getContext || !draft.getContext) {
      throw new Error('FACanvas.create: base/draft canvas required');
    }
    var baseCtx = base.getContext('2d');
    var draftCtx = draft.getContext('2d');
    var onDraftChange = typeof opts.onDraftChange === 'function' ? opts.onDraftChange : function () {};

    var _strokes = [];
    var _canDraw = false;
    var _color = COLORS[0];
    var _width = 8;
    var _draftPoints = []; // 当前草稿的原始采样点（逻辑坐标整数）
    var _drawing = false;
    var _pointerId = null;
    var _lastNotified = false;
    var _ro = null;
    var _destroyed = false;
    var _cssW = 0, _cssH = 0;

    function syncTouchAction() {
      // 仅可起笔或正在落笔时禁止页面滚动；其余状态允许从画布区域上下滑动页面
      var blockScroll = _drawing || (_canDraw && _draftPoints.length === 0);
      draft.style.touchAction = blockScroll ? 'none' : 'pan-y';
    }

    function dpr() {
      return Math.min(root.devicePixelRatio || 1, 2);
    }

    function ensureSize() {
      var rect = draft.getBoundingClientRect();
      var cw = rect.width || base.clientWidth || 0;
      var ch = rect.height || base.clientHeight || 0;
      if (cw <= 0 || ch <= 0) return false;
      var ratio = dpr();
      var bw = Math.max(1, Math.round(cw * ratio));
      var bh = Math.max(1, Math.round(ch * ratio));
      if (base.width !== bw || base.height !== bh) {
        base.width = bw; base.height = bh;
      }
      if (draft.width !== bw || draft.height !== bh) {
        draft.width = bw; draft.height = bh;
      }
      _cssW = cw; _cssH = ch;
      return true;
    }

    function prepCtx(ctx) {
      ctx.setTransform(base.width / W, 0, 0, base.height / H, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    function paintBase() {
      baseCtx.setTransform(1, 0, 0, 1, 0, 0);
      baseCtx.clearRect(0, 0, base.width, base.height);
      prepCtx(baseCtx);
      for (var i = 0; i < _strokes.length; i++) {
        var s = _strokes[i];
        baseCtx.strokeStyle = s.color;
        baseCtx.fillStyle = s.color;
        baseCtx.lineWidth = s.width;
        strokePath(baseCtx, s.points);
      }
    }

    function paintDraft() {
      draftCtx.setTransform(1, 0, 0, 1, 0, 0);
      draftCtx.clearRect(0, 0, draft.width, draft.height);
      if (!_draftPoints.length) return;
      prepCtx(draftCtx);
      draftCtx.strokeStyle = _color;
      draftCtx.fillStyle = _color;
      draftCtx.lineWidth = _width;
      strokePath(draftCtx, _draftPoints);
    }

    function repaintAll() {
      if (_destroyed) return;
      if (!ensureSize()) return;
      paintBase();
      paintDraft();
    }

    function notify(force) {
      var has = _draftPoints.length > 0;
      if (!force && has === _lastNotified) return;
      _lastNotified = has;
      onDraftChange(has);
    }

    function toLogical(e) {
      var rect = draft.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      var x = clamp(Math.round((e.clientX - rect.left) * W / rect.width), 0, W);
      var y = clamp(Math.round((e.clientY - rect.top) * H / rect.height), 0, H);
      return [x, y];
    }

    function appendPoint(p) {
      if (!p) return false;
      var last = _draftPoints[_draftPoints.length - 1];
      if (last && dist2(last, p) < MIN_DIST * MIN_DIST) return false;
      _draftPoints.push(p);
      // 防止超长原始采样拖慢渲染；超过 600 点时抽稀回 300
      if (_draftPoints.length > 600) {
        _draftPoints = simplifyPoints(_draftPoints, 300);
      }
      return true;
    }

    function onDown(e) {
      if (!_canDraw || _drawing || _draftPoints.length) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.isPrimary === false) return;
      var p = toLogical(e);
      if (!p) return;
      e.preventDefault();
      _drawing = true;
      _pointerId = e.pointerId;
      _draftPoints = [];
      appendPoint(p);
      try { draft.setPointerCapture(e.pointerId); } catch (err) {}
      if (!ensureSize()) return;
      paintBase();
      paintDraft();
      notify(true);
    }

    function onMove(e) {
      if (!_drawing || e.pointerId !== _pointerId) return;
      e.preventDefault();
      var p = toLogical(e);
      if (appendPoint(p)) {
        if (!ensureSize()) return;
        paintDraft();
      }
    }

    function finish(e, cancelled) {
      if (!_drawing || (e && _pointerId !== null && e.pointerId !== _pointerId)) return;
      _drawing = false;
      var pid = _pointerId;
      _pointerId = null;
      if (pid !== null) {
        try { draft.releasePointerCapture(pid); } catch (err) {}
      }
      if (_draftPoints.length === 1) {
        var p = _draftPoints[0];
        _draftPoints.push([p[0] >= W ? W - 1 : p[0] + 1, p[1]]);
      }
      if (!cancelled && root.FAGame && root.FAGame.normalizePoints) {
        // 指针期间已保证整数与边界，这里仅做最后兜底
        _draftPoints = _draftPoints.map(function (pt) { return [clamp(pt[0], 0, W), clamp(pt[1], 0, H)]; });
      }
      if (ensureSize()) {
        paintBase();
        paintDraft();
      }
      syncTouchAction();
      notify(true);
    }

    function onUp(e) {
      if (!_drawing || e.pointerId !== _pointerId) return;
      var p = toLogical(e);
      appendPoint(p);
      finish(e, false);
    }
    function onCancel(e) { finish(e, true); }
    function onLeave(e) {
      // 指针捕获期间离开画布仍继续绘制；未捕获时（如异常）不主动结束
      if (!_drawing) return;
      if (e.pointerId !== _pointerId) return;
    }
    function preventTouch(e) { if (_drawing) e.preventDefault(); }

    draft.addEventListener('pointerdown', onDown);
    draft.addEventListener('pointermove', onMove);
    draft.addEventListener('pointerup', onUp);
    draft.addEventListener('pointercancel', onCancel);
    draft.addEventListener('pointerleave', onLeave);
    draft.addEventListener('touchstart', preventTouch, { passive: false });
    draft.addEventListener('touchmove', preventTouch, { passive: false });
    draft.addEventListener('contextmenu', function (e) { if (_canDraw) e.preventDefault(); });

    if (typeof root.ResizeObserver === 'function') {
      _ro = new root.ResizeObserver(function () { repaintAll(); });
      try { _ro.observe(draft); } catch (err) {}
    }
    var onWinResize = function () { repaintAll(); };
    root.addEventListener('resize', onWinResize);

    // 首帧
    ensureSize();
    paintBase();
    syncTouchAction();

    return {
      setView: function (view) {
        view = view || {};
        _strokes = sanitizeStrokes(view.strokes || []);
        _canDraw = !!view.canDraw;
        if (COLORS.indexOf(view.color) >= 0) _color = view.color;
        if (WIDTHS.indexOf(view.width) >= 0) _width = view.width;
        if (!_canDraw && _drawing) {
          // 状态变化导致不可继续绘制：结束当前草稿（保留已画内容）
          finish(null, true);
        }
        repaintAll();
        syncTouchAction();
        return { hasDraft: _draftPoints.length > 0 };
      },
      setCanDraw: function (v) {
        _canDraw = !!v;
        if (!_canDraw && _drawing) finish(null, true);
        syncTouchAction();
      },
      setPen: function (pen) {
        pen = pen || {};
        if (COLORS.indexOf(pen.color) >= 0) _color = pen.color;
        if (WIDTHS.indexOf(pen.width) >= 0) _width = pen.width;
        paintDraft();
      },
      resize: function () { repaintAll(); },
      hasDraft: function () { return _draftPoints.length > 0; },
      getDraftPoints: function () { return clonePoints(_draftPoints); },
      getStrokePoints: function (max) {
        return simplifyPoints(_draftPoints, max || MAX_STROKE_POINTS);
      },
      simplifyDraft: function (max) {
        _draftPoints = simplifyPoints(_draftPoints, max || MAX_STROKE_POINTS);
        repaintAll();
        return clonePoints(_draftPoints);
      },
      clearDraft: function () {
        _drawing = false;
        _pointerId = null;
        _draftPoints = [];
        if (ensureSize()) paintDraft();
        syncTouchAction();
        notify(true);
      },
      drawBase: function (strokes) {
        _strokes = sanitizeStrokes(strokes || []);
        repaintAll();
      },
      destroy: function () {
        _destroyed = true;
        if (_ro) { try { _ro.disconnect(); } catch (err) {} _ro = null; }
        root.removeEventListener('resize', onWinResize);
        draft.removeEventListener('pointerdown', onDown);
        draft.removeEventListener('pointermove', onMove);
        draft.removeEventListener('pointerup', onUp);
        draft.removeEventListener('pointercancel', onCancel);
        draft.removeEventListener('pointerleave', onLeave);
        draft.removeEventListener('touchstart', preventTouch);
        draft.removeEventListener('touchmove', preventTouch);
      }
    };
  }

  root.FACanvas = {
    W: W,
    H: H,
    COLORS: COLORS,
    WIDTHS: WIDTHS,
    MAX_STROKE_POINTS: MAX_STROKE_POINTS,
    create: create,
    simplifyPoints: simplifyPoints,
    sanitizeStrokes: sanitizeStrokes
  };
})(typeof window !== 'undefined' ? window : globalThis);
