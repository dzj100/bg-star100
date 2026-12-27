/* game.js — 传情画意OL 纯规则引擎（无 DOM / 网络 / 存储）
 * 阶段：PROMPT → TASK×N-1 → 各自本地逐本 REVEAL（共享阶段停留在 REVEAL，结果本地计算）
 * 所有随机通过注入 rng；时间通过注入 now；严格归一化自动计分。
 */
(function (root) {
  'use strict';

  var SCHEMA = 1;
  var MIN_PLAYERS = 3;
  var MAX_PLAYERS = 10;
  var HOST_SEAT = 0;
  var WORD_MODES = ['cards', 'free'];
  var PHASES = ['waiting', 'PROMPT', 'TASK', 'REVEAL', 'RESULT'];
  var GAME_PHASES = ['PROMPT', 'TASK', 'REVEAL', 'RESULT'];
  var ACT_TYPES = ['submit'];
  var TIMERS = { answer: 90000, grace: 4000, autoSubmitLead: 1300 };
  var GRACE_MS = TIMERS.grace;
  var AUTO_SUBMIT_LEAD_MS = TIMERS.autoSubmitLead;
  var LIMITS = {
    maxName: 12,
    maxText: 40,
    wordOffers: 3,
    wordRerolls: 2,
    maxStrokes: 160,
    maxStrokePoints: 128,
    minStrokePoints: 2,
    maxTotalPoints: 1000
  };
  var COLORS = ['#242333', '#ed5368', '#e6a52d', '#25a78c', '#4576dc', '#a658c7', '#ce6f30', '#45a9bf', '#d6408f', '#6f9a2a', '#f3c19a', '#7a4a2b', '#ffffff'];
  var PEN_WIDTHS = [4, 8, 16, 28];
  var ERASER_WIDTHS = [16, 28, 48, 80];
  var HOST_FIELDS = [
    'phase', 'stageSeq', 'order', 'names', 'departed', 'wordMode', 'timed',
    'wordOffers', 'deadline', 'hostNow', 'step', 'albums'
  ];
  var PHASE_LABELS = {
    waiting: '等候室',
    PROMPT: '出题',
    TASK_DRAW: '画',
    TASK_GUESS: '猜',
    REVEAL: '揭晓',
    RESULT: '全场结果'
  };
  var OUTCOME_LABEL = {
    success: '居然传到了',
    half: '一半一半',
    offtrack: '跑偏了'
  };
  var OUTCOME_SUB = {
    success: '最后一猜和原题一模一样',
    half: '最后一猜接住了上一棒，但和原题不一样',
    offtrack: '最后一猜和原题不一样'
  };
  var ERROR_TEXT = {
    INVALID_ACT: '无效操作',
    NOT_ACTIVE: '你已不在本局中',
    NOT_HOST: '只有房主可以这样做',
    WRONG_PHASE: '现在不能这样做',
    PENDING: '上一份还在确认，稍等一下',
    'already-submitted': '这一步已经提交过了，不能修改',
    'text-invalid': '请输入 1~40 个字',
    'drawing-invalid': '这幅画无效，请重画后再提交',
    'invalid-kind': '提交内容与当前任务不符',
    'no-rerolls': '换一组次数用完了',
    'STALE_STAGE': '这一步已经翻页了，请按最新进度继续',
    GAME_OVER: '本局已经结束',
    NOT_ENOUGH_PLAYERS: '在座人数不足'
  };

  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var COMPRESS_PREFIX = '~';
  var POW2 = (function () {
    var a = [1];
    for (var i = 1; i <= 21; i++) a[i] = a[i - 1] * 2;
    return a;
  })();
  var _actSeq = 0;

  function clone(v) {
    if (v === undefined) return undefined;
    return JSON.parse(JSON.stringify(v));
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function codeOf(seat) { return String(seat); }
  function rand(rng) {
    var r = typeof rng === 'function' ? rng() : Math.random();
    if (!(r >= 0 && r < 1)) r = Math.random();
    return r;
  }
  function shuffle(arr, rng) {
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand(rng) * (i + 1));
      var t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }

  /* ============================================================
     基础校验与归一化
     ============================================================ */

  function validateName(raw) {
    var name = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    var chars = Array.from(name);
    if (chars.length < 1) return { ok: false, error: '请输入昵称' };
    if (chars.length > LIMITS.maxName) return { ok: false, error: '昵称最多 12 个字' };
    return { ok: true, name: name };
  }

  function normalizeText(raw) {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\r\n]+/g, '').trim().replace(/\s+/g, ' ');
  }

  function validateText(raw) {
    if (typeof raw !== 'string') return { ok: false, reason: 'text-invalid', text: '' };
    var text = normalizeText(raw);
    var len = Array.from(text).length;
    if (len < 1 || len > LIMITS.maxText) return { ok: false, reason: 'text-invalid', text: text };
    return { ok: true, text: text };
  }

  function normalizePending(pending) {
    var p = (pending && typeof pending === 'object') ? pending : {};
    var wordMode = WORD_MODES.indexOf(p.wordMode) >= 0 ? p.wordMode : 'cards';
    var timed = typeof p.timed === 'boolean' ? p.timed : true;
    return { wordMode: wordMode, timed: timed };
  }

  function validWordMode(v) { return WORD_MODES.indexOf(v) >= 0; }

  function normalizeKey(raw) {
    if (typeof raw !== 'string') return '';
    try {
      return raw.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
    } catch (e) {
      return raw.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
    }
  }

  function sameKey(a, b) {
    var ka = normalizeKey(a);
    var kb = normalizeKey(b);
    return !!ka && ka === kb;
  }

  /* ============================================================
     画作编码 / 校验（与 canvas.js 对齐）
     ============================================================ */

  function bytesToB64url(bytes) {
    var out = [];
    for (var i = 0; i < bytes.length; i += 3) {
      var b0 = bytes[i];
      var has1 = i + 1 < bytes.length;
      var has2 = i + 2 < bytes.length;
      var b1 = has1 ? bytes[i + 1] : 0;
      var b2 = has2 ? bytes[i + 2] : 0;
      var n = (b0 << 16) | (b1 << 8) | b2;
      out.push(B64.charAt((n >> 18) & 63));
      out.push(B64.charAt((n >> 12) & 63));
      if (has1) out.push(B64.charAt((n >> 6) & 63));
      if (has2) out.push(B64.charAt(n & 63));
    }
    return out.join('');
  }

  function b64urlToBytes(str) {
    if (typeof str !== 'string') throw new Error('invalid base64url');
    if (str.length === 0) return [];
    if (!/^[A-Za-z0-9_-]+$/.test(str)) throw new Error('invalid base64url char');
    if (str.length % 4 === 1) throw new Error('invalid base64url length');
    var bytes = [];
    var buf = 0, nbits = 0;
    for (var i = 0; i < str.length; i++) {
      var val = B64.indexOf(str.charAt(i));
      if (val < 0) throw new Error('invalid base64url char');
      buf = (buf << 6) | val;
      nbits += 6;
      while (nbits >= 8) {
        nbits -= 8;
        bytes.push((buf >> nbits) & 255);
      }
    }
    if (nbits > 0) {
      var mask = (1 << nbits) - 1;
      if ((buf & mask) !== 0) throw new Error('invalid base64url padding');
    }
    return bytes;
  }

  function BitWriter() {
    this.bytes = [];
    this.acc = 0;
    this.bits = 0;
  }
  BitWriter.prototype.write = function (value, n) {
    var v = value >>> 0;
    while (n > 0) {
      var take = n > 16 ? 16 : n;
      var mask = POW2[take] - 1;
      this.acc |= (v & mask) << this.bits;
      this.bits += take;
      v = v >>> take;
      n -= take;
      while (this.bits >= 8) {
        this.bytes.push(this.acc & 255);
        this.acc >>>= 8;
        this.bits -= 8;
      }
    }
  };
  BitWriter.prototype.writeRice = function (u, k) {
    var q = Math.floor(u / POW2[k]);
    for (var i = 0; i < q; i++) this.write(0, 1);
    this.write(1, 1);
    if (k > 0) this.write(u % POW2[k], k);
  };
  BitWriter.prototype.finish = function () {
    if (this.bits > 0) {
      this.bytes.push(this.acc & 255);
      this.acc = 0;
      this.bits = 0;
    }
    return this.bytes;
  };

  function BitReader(bytes) {
    this.bytes = bytes || [];
    this.pos = 0;
  }
  BitReader.prototype.read = function (n) {
    if (n <= 0) return 0;
    if (this.pos + n > this.bytes.length * 8) throw new Error('truncated point data');
    var val = 0;
    var shift = 0;
    var rem = n;
    var pos = this.pos;
    while (rem > 0) {
      var bi = pos >> 3;
      var off = pos & 7;
      var take = 8 - off;
      if (take > rem) take = rem;
      var chunk = (this.bytes[bi] >> off) & ((1 << take) - 1);
      val += chunk * POW2[shift];
      shift += take;
      pos += take;
      rem -= take;
    }
    this.pos = pos;
    return val;
  };
  BitReader.prototype.readRice = function (k) {
    var q = 0;
    while (true) {
      if (this.read(1) === 1) break;
      q++;
      if (q > 4096) throw new Error('invalid rice code');
    }
    var u = q * POW2[k];
    if (u > 4094) throw new Error('invalid rice code');
    if (k > 0) u += this.read(k);
    if (u > 4094) throw new Error('invalid rice code');
    return u;
  };
  BitReader.prototype.finish = function () {
    var rem = this.bytes.length * 8 - this.pos;
    if (rem >= 8) throw new Error('non-canonical point data');
    if (rem > 0 && this.read(rem) !== 0) throw new Error('invalid point padding');
  };

  function zigzagEncode(d) { return d >= 0 ? d * 2 : -d * 2 - 1; }
  function zigzagDecode(u) { return (u % 2 === 0) ? (u / 2) : (-((u + 1) / 2)); }
  function bitLengthForSpan(span) {
    var bits = 0;
    var maxVal = span - 1;
    while (maxVal > 0) { bits++; maxVal = Math.floor(maxVal / 2); }
    return bits;
  }
  function base64CharsForBits(bits) {
    var bytes = Math.ceil(bits / 8);
    return bytes === 0 ? 0 : Math.ceil(bytes * 8 / 6);
  }
  function findBestRice(vals) {
    var bestK = 0;
    var bestBits = Infinity;
    for (var k = 0; k <= 12; k++) {
      var p2 = POW2[k];
      var bits = 0;
      for (var i = 0; i < vals.length; i++) bits += Math.floor(vals[i] / p2) + 1 + k;
      if (bits < bestBits) { bestBits = bits; bestK = k; }
    }
    return { k: bestK, bits: bestBits };
  }
  function buildRiceResiduals(pts, order) {
    var xs = [];
    var ys = [];
    var px = pts[0][0], py = pts[0][1];
    var ppx = px, ppy = py;
    for (var i = 1; i < pts.length; i++) {
      var x = pts[i][0], y = pts[i][1];
      var predx = px, predy = py;
      if (order === 2 && i >= 2) {
        predx = 2 * px - ppx;
        predy = 2 * py - ppy;
      }
      xs.push(zigzagEncode(x - predx));
      ys.push(zigzagEncode(y - predy));
      ppx = px; ppy = py;
      px = x; py = y;
    }
    return { xs: xs, ys: ys };
  }

  function encodeLegacyCoords(pts) {
    if (!pts.length) return '';
    var bytes = [];
    var acc = 0, nbits = 0;
    for (var i = 0; i < pts.length; i++) {
      var v = pts[i][0] | (pts[i][1] << 10);
      acc |= v << nbits;
      nbits += 20;
      while (nbits >= 8) {
        bytes.push(acc & 255);
        acc = acc >>> 8;
        nbits -= 8;
      }
    }
    if (nbits > 0) bytes.push(acc & 255);
    return bytesToB64url(bytes);
  }

  function encodeCompactCoords(pts) {
    var n = pts.length;
    var legacyChars = base64CharsForBits(20 * n);
    if (n < 2 || n > LIMITS.maxStrokePoints) return encodeLegacyCoords(pts);

    var i;
    var minx = 1023, maxx = 0;
    var miny = 1023, maxy = 0;
    for (i = 0; i < n; i++) {
      var px = pts[i][0], py = pts[i][1];
      if (px < minx) minx = px;
      if (px > maxx) maxx = px;
      if (py < miny) miny = py;
      if (py > maxy) maxy = py;
    }
    var wx = bitLengthForSpan(maxx - minx + 1);
    var wy = bitLengthForSpan(maxy - miny + 1);
    var r1 = buildRiceResiduals(pts, 1);
    var r2 = buildRiceResiduals(pts, 2);
    var rb1x = findBestRice(r1.xs);
    var rb1y = findBestRice(r1.ys);
    var rb2x = findBestRice(r2.xs);
    var rb2y = findBestRice(r2.ys);

    var candidates = [
      { mode: 0, payloadBits: 20 + 4 + 4 + n * (wx + wy), wx: wx, wy: wy },
      { mode: 1, payloadBits: 20 + 4 + 4 + rb1x.bits + rb1y.bits, kx: rb1x.k, ky: rb1y.k, xs: r1.xs, ys: r1.ys },
      { mode: 2, payloadBits: 20 + 4 + 4 + rb2x.bits + rb2y.bits, kx: rb2x.k, ky: rb2y.k, xs: r2.xs, ys: r2.ys }
    ];
    var best = null;
    var bestChars = legacyChars;
    for (i = 0; i < candidates.length; i++) {
      var cand = candidates[i];
      var chars = 1 + base64CharsForBits(9 + cand.payloadBits);
      if (chars < bestChars) {
        bestChars = chars;
        best = cand;
      }
    }
    if (!best) return encodeLegacyCoords(pts);

    var bw = new BitWriter();
    bw.write(best.mode, 2);
    bw.write(n - 1, 7);
    if (best.mode === 0) {
      bw.write(minx, 10);
      bw.write(miny, 10);
      bw.write(best.wx, 4);
      bw.write(best.wy, 4);
      for (i = 0; i < n; i++) {
        bw.write(pts[i][0] - minx, best.wx);
        bw.write(pts[i][1] - miny, best.wy);
      }
    } else {
      bw.write(best.kx, 4);
      bw.write(best.ky, 4);
      bw.write(pts[0][0], 10);
      bw.write(pts[0][1], 10);
      for (i = 0; i < best.xs.length; i++) {
        bw.writeRice(best.xs[i], best.kx);
        bw.writeRice(best.ys[i], best.ky);
      }
    }
    return COMPRESS_PREFIX + bytesToB64url(bw.finish());
  }

  function encodePoints(points) {
    if (!Array.isArray(points) || !points.length) return '';
    var pts = [];
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      if (!Array.isArray(p) || p.length < 2) throw new Error('invalid point');
      var x = Number(p[0]), y = Number(p[1]);
      if (!isFinite(x) || !isFinite(y)) throw new Error('invalid point');
      pts.push([clamp(Math.round(x), 0, 1023), clamp(Math.round(y), 0, 1023)]);
    }
    if (!pts.length) return '';
    return encodeCompactCoords(pts);
  }

  function decodeLegacyPoints(str) {
    var bytes = b64urlToBytes(str);
    if (!bytes.length) return [];
    var pts = [];
    var acc = 0, nbits = 0;
    for (var i = 0; i < bytes.length; i++) {
      acc |= bytes[i] << nbits;
      nbits += 8;
      while (nbits >= 20) {
        var v = acc & 0xFFFFF;
        pts.push([v & 1023, (v >> 10) & 1023]);
        acc = acc >>> 20;
        nbits -= 20;
      }
    }
    if (nbits > 0 && (acc & ((1 << nbits) - 1)) !== 0) throw new Error('invalid point padding');
    if (bytes.length !== Math.ceil(pts.length * 20 / 8)) throw new Error('non-canonical point data');
    return pts;
  }

  function decodeCompactPoints(payload) {
    var bytes = b64urlToBytes(payload);
    if (!bytes.length) throw new Error('empty compressed data');
    var br = new BitReader(bytes);
    var mode = br.read(2);
    if (mode === 3) throw new Error('unsupported compact mode');
    var n = br.read(7) + 1;
    var pts = new Array(n);
    var i;
    if (mode === 0) {
      var minx = br.read(10);
      var miny = br.read(10);
      var wx = br.read(4);
      var wy = br.read(4);
      if (wx > 10 || wy > 10) throw new Error('invalid bbox width');
      for (i = 0; i < n; i++) {
        var x = minx + br.read(wx);
        var y = miny + br.read(wy);
        if (x > 1023 || y > 1023) throw new Error('point out of range');
        pts[i] = [x, y];
      }
    } else {
      var kx = br.read(4);
      var ky = br.read(4);
      if (kx > 12 || ky > 12) throw new Error('invalid rice parameter');
      var px = br.read(10);
      var py = br.read(10);
      if (px > 1023 || py > 1023) throw new Error('point out of range');
      pts[0] = [px, py];
      var ppx = px, ppy = py;
      for (i = 1; i < n; i++) {
        var predx = px, predy = py;
        if (mode === 2 && i >= 2) {
          predx = 2 * px - ppx;
          predy = 2 * py - ppy;
        }
        var ux = br.readRice(kx);
        var uy = br.readRice(ky);
        var x2 = predx + zigzagDecode(ux);
        var y2 = predy + zigzagDecode(uy);
        if (x2 < 0 || x2 > 1023 || y2 < 0 || y2 > 1023) throw new Error('point out of range');
        pts[i] = [x2, y2];
        ppx = px; ppy = py;
        px = x2; py = y2;
      }
    }
    br.finish();
    return pts;
  }

  function decodePoints(str) {
    if (typeof str !== 'string') throw new Error('decodePoints: input must be a string');
    if (str.length && str.charAt(0) === COMPRESS_PREFIX) {
      return decodeCompactPoints(str.slice(1));
    }
    return decodeLegacyPoints(str);
  }

  function hasOnlyKeys(obj, allowed) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      if (allowed.indexOf(keys[i]) < 0) return false;
    }
    return true;
  }

  function validateDrawing(drawing) {
    if (!drawing || typeof drawing !== 'object' || Array.isArray(drawing)) {
      return { ok: false, error: 'drawing-invalid' };
    }
    if (!hasOnlyKeys(drawing, ['v', 'strokes'])) return { ok: false, error: 'drawing-invalid' };
    if (drawing.v !== 1) return { ok: false, error: 'drawing-invalid' };
    if (!Array.isArray(drawing.strokes) || drawing.strokes.length < 1 || drawing.strokes.length > LIMITS.maxStrokes) {
      return { ok: false, error: 'drawing-invalid' };
    }
    var outStrokes = [];
    var total = 0;
    for (var i = 0; i < drawing.strokes.length; i++) {
      var s = drawing.strokes[i];
      if (!hasOnlyKeys(s, ['c', 'w', 'p'])) return { ok: false, error: 'drawing-invalid' };
      if (!Number.isInteger(s.c) || s.c < 0 || s.c > 12) return { ok: false, error: 'drawing-invalid' };
      if (!Number.isInteger(s.w) || s.w < 0 || s.w > 3) return { ok: false, error: 'drawing-invalid' };
      if (typeof s.p !== 'string' || !s.p.length) return { ok: false, error: 'drawing-invalid' };
      var pts;
      try { pts = decodePoints(s.p); } catch (e) { return { ok: false, error: 'drawing-invalid' }; }
      var dedup = [];
      for (var k = 0; k < pts.length; k++) {
        var prev = dedup[dedup.length - 1];
        if (!prev || prev[0] !== pts[k][0] || prev[1] !== pts[k][1]) dedup.push(pts[k]);
      }
      if (dedup.length < LIMITS.minStrokePoints || dedup.length > LIMITS.maxStrokePoints) {
        return { ok: false, error: 'drawing-invalid' };
      }
      total += dedup.length;
      if (total > LIMITS.maxTotalPoints) return { ok: false, error: 'drawing-invalid' };
      outStrokes.push({ c: s.c, w: s.w, p: encodePoints(dedup) });
    }
    return { ok: true, drawing: { v: 1, strokes: outStrokes } };
  }

  /* ============================================================
     等候室 / 开局
     ============================================================ */

  function createWaitingState(opts) {
    opts = opts || {};
    var gameNo = Number(opts.gameNo);
    if (!isFinite(gameNo) || gameNo < 0) gameNo = 0;
    var p = normalizePending(opts.pending && typeof opts.pending === 'object'
      ? opts.pending
      : { wordMode: opts.wordMode, timed: opts.timed });
    return {
      schema: SCHEMA,
      phase: 'waiting',
      gameNo: Math.floor(gameNo),
      pending: p
    };
  }

  function normalizeSeatInput(opts) {
    var seatMap = {};
    var source = opts.seats || opts.seatNames || opts.names;
    if (Array.isArray(source)) {
      for (var i = 0; i < source.length; i++) {
        var s = source[i];
        if (!s || typeof s !== 'object') return { error: 'INVALID_SEATS' };
        var idx = Number(s.seatIndex != null ? s.seatIndex : s.seat);
        if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_PLAYERS) return { error: 'INVALID_SEATS' };
        if (seatMap[idx] !== undefined) return { error: 'DUPLICATE_SEAT' };
        var nm = validateName(s.name);
        if (!nm.ok) return { error: 'INVALID_NAME' };
        seatMap[idx] = nm.name;
      }
    } else if (source && typeof source === 'object') {
      var keys = Object.keys(source);
      for (var k = 0; k < keys.length; k++) {
        var si = Number(keys[k]);
        if (!Number.isInteger(si) || si < 0 || si >= MAX_PLAYERS) return { error: 'INVALID_SEATS' };
        if (source[keys[k]] == null || source[keys[k]] === '') continue;
        if (seatMap[si] !== undefined) return { error: 'DUPLICATE_SEAT' };
        var vv = validateName(source[keys[k]]);
        if (!vv.ok) return { error: 'INVALID_NAME' };
        seatMap[si] = vv.name;
      }
    } else {
      return { error: 'INVALID_SEATS' };
    }
    var order = Object.keys(seatMap).map(Number).sort(function (a, b) { return a - b; });
    var names = {};
    for (var o = 0; o < order.length; o++) names[codeOf(order[o])] = seatMap[order[o]];
    return { order: order, names: names };
  }

  function startAllowed(seats) {
    if (typeof seats === 'number') return seats >= MIN_PLAYERS && seats <= MAX_PLAYERS;
    var norm = normalizeSeatInput({ seats: seats });
    if (norm.error) return false;
    return norm.order.length >= MIN_PLAYERS && norm.order.length <= MAX_PLAYERS;
  }
  var canStart = startAllowed;

  function bankWords(bank) {
    if (!bank) return [];
    if (typeof bank.allWords === 'function') {
      try {
        var a = bank.allWords();
        if (Array.isArray(a)) return a.filter(function (w) { return typeof w === 'string' && w.trim(); });
      } catch (e) {}
    }
    if (Array.isArray(bank)) return bank.filter(function (w) { return typeof w === 'string' && w.trim(); });
    if (Array.isArray(bank.categories)) {
      var out = [];
      for (var i = 0; i < bank.categories.length; i++) {
        var ws = bank.categories[i] && bank.categories[i].words;
        if (Array.isArray(ws)) {
          for (var j = 0; j < ws.length; j++) {
            if (typeof ws[j] === 'string' && ws[j].trim()) out.push(ws[j]);
          }
        }
      }
      return out;
    }
    return [];
  }

  function _dealWordOffers(order, bank, rng) {
    var words = bankWords(bank);
    if (words.length < LIMITS.wordOffers) return null;
    var groups = LIMITS.wordRerolls + 1;
    var wordOffers = {};
    var pool = [];
    var cursor = 0;
    var seq = 0;
    for (var oi = 0; oi < order.length; oi++) wordOffers[codeOf(order[oi])] = [];
    for (var g = 0; g < groups; g++) {
      for (var si = 0; si < order.length; si++) {
        if (pool.length - cursor < LIMITS.wordOffers) {
          pool = shuffle(words, rng);
          cursor = 0;
        }
        var offers = wordOffers[codeOf(order[si])];
        for (var c = 0; c < LIMITS.wordOffers; c++) {
          offers.push({ id: 'w' + seq, text: pool[cursor] });
          cursor += 1;
          seq += 1;
        }
      }
    }
    return wordOffers;
  }

  function createGame(opts) {
    opts = opts || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var wordMode = opts.wordMode === undefined ? 'cards' : opts.wordMode;
    var timed = opts.timed === undefined ? true : opts.timed;
    if (!validWordMode(wordMode)) return null;
    if (typeof timed !== 'boolean') return null;
    var seatInfo = normalizeSeatInput(opts);
    if (seatInfo.error) return null;
    var order = seatInfo.order;
    var N = order.length;
    if (N < MIN_PLAYERS || N > MAX_PLAYERS) return null;

    var wordOffers = {};
    if (wordMode === 'cards') {
      wordOffers = _dealWordOffers(order, opts.bank, rng);
      if (!wordOffers) return null;
    }

    var now = Number(opts.now);
    if (!isFinite(now)) now = Date.now();
    var gameNo = Number(opts.gameNo);
    if (!Number.isInteger(gameNo) || gameNo < 1) gameNo = 1;

    var albums = [];
    for (var j = 0; j < N; j++) {
      var pages = [];
      for (var p = 0; p < N; p++) pages.push(null);
      albums.push({ owner: order[j], pages: pages });
    }

    return {
      schema: SCHEMA,
      gameNo: gameNo,
      phase: 'PROMPT',
      stageSeq: 1,
      order: order,
      names: seatInfo.names,
      departed: [],
      wordMode: wordMode,
      timed: timed,
      wordOffers: wordOffers,
      deadline: timed ? now + TIMERS.answer : null,
      hostNow: now,
      step: 0,
      albums: albums,
      acts: {},
      closed: null
    };
  }

  /* ============================================================
     派生信息
     ============================================================ */

  function activeSeats(S) {
    if (!S || !Array.isArray(S.order)) return [];
    var dep = S.departed || [];
    return S.order.filter(function (s) { return dep.indexOf(s) < 0; });
  }
  function isActive(S, seat) {
    seat = Number(seat);
    return !!S && Array.isArray(S.order) && S.order.indexOf(seat) >= 0 && (S.departed || []).indexOf(seat) < 0;
  }
  function orderIndex(S, seat) {
    if (!S || !Array.isArray(S.order)) return -1;
    return S.order.indexOf(Number(seat));
  }
  function pageKind(step) {
    if (Number(step) === 0) return 'prompt';
    return (Number(step) % 2 === 1) ? 'draw' : 'guess';
  }
  function pageFor(S, seat, step) {
    if (!S || !Array.isArray(S.order) || !S.order.length) return null;
    var idx = orderIndex(S, seat);
    if (idx < 0) return null;
    var N = S.order.length;
    var st = Number(step);
    if (!Number.isInteger(st) || st < 0 || st >= N) return null;
    var j = ((idx - st) % N + N) % N;
    return {
      albumIndex: j,
      pageIndex: st,
      ownerSeat: S.order[j],
      kind: pageKind(st)
    };
  }
  function authorOf(S, albumIndex, pageIndex) {
    if (!S || !Array.isArray(S.order) || !S.order.length) return null;
    var N = S.order.length;
    var j = Number(albumIndex), k = Number(pageIndex);
    if (!Number.isInteger(j) || !Number.isInteger(k) || j < 0 || j >= N || k < 0 || k >= N) return null;
    return S.order[(j + k) % N];
  }
  function prevPage(S, pf) {
    if (!S || !pf || !Array.isArray(S.albums)) return null;
    var k = Number(pf.pageIndex);
    if (!Number.isInteger(k) || k <= 0) return null;
    var album = S.albums[pf.albumIndex];
    if (!album || !Array.isArray(album.pages)) return null;
    var page = album.pages[k - 1];
    return page || null;
  }
  function pageAt(S, pf) {
    if (!S || !pf || !Array.isArray(S.albums)) return null;
    var album = S.albums[pf.albumIndex];
    if (!album || !Array.isArray(album.pages)) return null;
    return album.pages[pf.pageIndex] || null;
  }
  function hasPage(S, seat, step) {
    var pf = pageFor(S, seat, step);
    if (!pf) return false;
    var page = pageAt(S, pf);
    return !!(page && page.missing === false);
  }
  function submittedSeats(S, step) {
    var active = activeSeats(S);
    return active.filter(function (seat) { return hasPage(S, seat, step); });
  }
  function pendingSeats(S, step) {
    var active = activeSeats(S);
    return active.filter(function (seat) { return !hasPage(S, seat, step); });
  }
  function allSubmitted(S) {
    if (!S || (S.phase !== 'PROMPT' && S.phase !== 'TASK')) return false;
    var active = activeSeats(S);
    return active.length > 0 && pendingSeats(S, S.step).length === 0;
  }
  function revealOrder(S, seat) {
    var N = pageCount(S);
    var idx = orderIndex(S, seat);
    if (N <= 0 || idx < 0) return [];
    var out = [];
    for (var t = 0; t < N; t++) out.push((idx + t) % N);
    return out;
  }
  function pageCount(S) {
    return (S && Array.isArray(S.order)) ? S.order.length : 0;
  }
  function lastGuessPageIndex(S) {
    var N = pageCount(S);
    var k = N - 1;
    if (k % 2 === 1) k -= 1;
    return k >= 2 ? k : 2;
  }
  function deadlineFor(S, now) {
    if (!S || S.timed !== true) return null;
    var t = Number(now);
    if (!isFinite(t)) t = Date.now();
    if (S.phase === 'PROMPT') return t + TIMERS.answer;
    if (S.phase === 'TASK' && (Number(S.step) % 2 === 1)) return t + TIMERS.answer;
    return null;
  }

  /* ============================================================
     自动计分 / 独立翻看 / 全场结果
     ============================================================ */

  function _pageInfo(page, isText) {
    var missing = !page || page.missing === true;
    var text = null;
    if (!missing && isText && typeof page.text === 'string') text = page.text;
    var key = !missing && isText ? normalizeKey(text) : '';
    return { missing: missing, text: text, key: key };
  }

  function scoreAlbum(S, albumIndex) {
    if (!S || !Array.isArray(S.albums)) return null;
    var N = Array.isArray(S.order) ? S.order.length : 0;
    var j = Number(albumIndex);
    if (!Number.isInteger(j) || j < 0 || j >= N || !S.albums[j]) return null;
    var album = S.albums[j];
    var pages = Array.isArray(album.pages) ? album.pages : [];
    var order = S.order;
    var scores = {}, drawCredits = {};
    for (var si = 0; si < order.length; si++) {
      scores[codeOf(order[si])] = 0;
      drawCredits[codeOf(order[si])] = 0;
    }
    var originalInfo = _pageInfo(pages[0], true);
    var origKey = originalInfo.key;

    var guesses = [];
    var draws = [];
    for (var k = 2; k <= N - 1; k += 2) {
      var guessSeat = authorOf(S, j, k);
      var gp = pages[k];
      var gInfo = _pageInfo(gp, true);
      var sp = pages[k - 2];
      var sInfo = _pageInfo(sp, true);
      var matchSource = !!(gInfo.key && sInfo.key && gInfo.key === sInfo.key);
      var matchOriginal = !!(gInfo.key && origKey && gInfo.key === origKey);
      var point = (matchSource || matchOriginal) ? 1 : 0;
      if (point) scores[codeOf(guessSeat)] += 1;
      guesses.push({
        page: k,
        seat: guessSeat,
        text: gInfo.text,
        missing: gInfo.missing,
        sourceText: sInfo.text,
        originalText: originalInfo.text,
        matchSource: matchSource,
        matchOriginal: matchOriginal,
        point: point
      });

      var drawSeat = authorOf(S, j, k - 1);
      var dp = pages[k - 1];
      var dMissing = !dp || dp.missing === true;
      var hasDrawing = !dMissing && !!dp.drawing && Array.isArray(dp.drawing.strokes) && dp.drawing.strokes.length > 0;
      var credited = hasDrawing && matchSource;
      if (credited) {
        drawCredits[codeOf(drawSeat)] += 1;
        scores[codeOf(drawSeat)] += 1;
      }
      draws.push({
        page: k - 1,
        seat: drawSeat,
        nextGuessPage: k,
        missing: dMissing,
        credited: credited
      });
    }

    var kLast = lastGuessPageIndex(S);
    var lastRec = null;
    for (var gi = 0; gi < guesses.length; gi++) {
      if (guesses[gi].page === kLast) { lastRec = guesses[gi]; break; }
    }
    if (!lastRec) {
      var gs = authorOf(S, j, kLast);
      lastRec = {
        page: kLast, seat: gs, text: null, missing: true,
        sourceText: null, originalText: originalInfo.text,
        matchSource: false, matchOriginal: false, point: 0
      };
      guesses.push(lastRec);
    }

    var ownerSeat = order[j];
    var ownerCredited = !!lastRec.matchOriginal;
    if (ownerCredited) scores[codeOf(ownerSeat)] += 1;

    var outcome = lastRec.matchOriginal ? 'success' : (lastRec.matchSource ? 'half' : 'offtrack');

    var mvp = [];
    var maxDraw = 0;
    for (var m = 0; m < order.length; m++) {
      var ds = drawCredits[codeOf(order[m])];
      if (ds > maxDraw) maxDraw = ds;
    }
    if (maxDraw > 0) {
      for (var m2 = 0; m2 < order.length; m2++) {
        if (drawCredits[codeOf(order[m2])] === maxDraw) mvp.push(order[m2]);
      }
      mvp.sort(function (a, b) { return a - b; });
    }

    return {
      album: j,
      outcome: outcome,
      lastGuess: {
        page: kLast,
        seat: lastRec.seat,
        text: lastRec.text,
        missing: lastRec.missing,
        matchOriginal: lastRec.matchOriginal
      },
      guesses: guesses,
      draws: draws,
      owner: { seat: ownerSeat, credited: ownerCredited },
      scores: scores,
      drawCredits: drawCredits,
      mvp: mvp
    };
  }

  function sumAlbumScores(S) {
    var order = (S && Array.isArray(S.order)) ? S.order : [];
    var guess = {}, draw = {}, owner = {}, scores = {};
    for (var i = 0; i < order.length; i++) {
      var sk = codeOf(order[i]);
      guess[sk] = 0; draw[sk] = 0; owner[sk] = 0; scores[sk] = 0;
    }
    var albumsCount = 0;
    var successAlbums = 0;
    for (var j = 0; j < order.length; j++) {
      var detail = scoreAlbum(S, j);
      if (!detail) continue;
      albumsCount += 1;
      if (detail.outcome === 'success') successAlbums += 1;
      for (var g = 0; g < detail.guesses.length; g++) {
        var gr = detail.guesses[g];
        if (gr.point) {
          var gk = codeOf(gr.seat);
          guess[gk] = (guess[gk] || 0) + 1;
          scores[gk] = (scores[gk] || 0) + 1;
        }
      }
      for (var d = 0; d < detail.draws.length; d++) {
        var dr = detail.draws[d];
        if (dr.credited) {
          var dk = codeOf(dr.seat);
          draw[dk] = (draw[dk] || 0) + 1;
          scores[dk] = (scores[dk] || 0) + 1;
        }
      }
      if (detail.owner.credited) {
        var ok = codeOf(detail.owner.seat);
        owner[ok] = (owner[ok] || 0) + 1;
        scores[ok] = (scores[ok] || 0) + 1;
      }
    }
    return {
      albumsCount: albumsCount,
      successAlbums: successAlbums,
      guess: guess,
      draw: draw,
      owner: owner,
      scores: scores
    };
  }

  function resultInfo(S) {
    var order = (S && Array.isArray(S.order)) ? S.order : [];
    var total = order.length;
    var sum = sumAlbumScores(S);
    var successAlbums = sum.successAlbums;
    var scores = sum.scores;
    var ranking = order.slice().sort(function (a, b) {
      var d = (scores[codeOf(b)] || 0) - (scores[codeOf(a)] || 0);
      return d !== 0 ? d : a - b;
    }).map(function (seat) { return { seat: seat, score: scores[codeOf(seat)] || 0 }; });

    var mvpWinners = [];
    var best = 0;
    for (var m = 0; m < order.length; m++) {
      var sc = scores[codeOf(order[m])] || 0;
      if (sc > best) best = sc;
    }
    if (best > 0) {
      for (var m2 = 0; m2 < order.length; m2++) {
        if ((scores[codeOf(order[m2])] || 0) === best) mvpWinners.push(order[m2]);
      }
      mvpWinners.sort(function (a, b) { return a - b; });
    }

    var headline, subline;
    if (total > 0 && successAlbums === total) {
      headline = '全都传到了';
      subline = '你们是不是会读心';
    } else if (successAlbums > 0) {
      headline = total + ' 本传到了 ' + successAlbums + ' 本';
      subline = '跑偏的才最好笑';
    } else {
      headline = '一本都没传到';
      subline = '跑偏的才最好笑';
    }
    return {
      successAlbums: successAlbums,
      totalAlbums: total,
      scores: scores,
      ranking: ranking,
      mvpWinners: mvpWinners,
      headline: headline,
      subline: subline
    };
  }

  /* ============================================================
     动作与推进
     ============================================================ */

  function _removeAct(S, act) {
    if (!S || !S.acts || !act) return;
    var key = codeOf(act.seat);
    var cur = S.acts[key];
    if (!cur) return;
    if (cur.id === act.id) delete S.acts[key];
  }
  function _reject(S, act, reason) {
    if (act) _removeAct(S, act);
    return { state: S, accepted: false, reason: reason || 'INVALID_ACT' };
  }

  function _missingPage(kind, seat) {
    if (kind === 'draw') return { author: seat, missing: true, drawing: null };
    return { author: seat, missing: true, text: null };
  }

  function _fillMissingForAll(S, step) {
    if (!S || !Array.isArray(S.order)) return;
    for (var i = 0; i < S.order.length; i++) {
      var seat = S.order[i];
      var pf = pageFor(S, seat, step);
      if (!pf) continue;
      var album = S.albums[pf.albumIndex];
      if (!album || !Array.isArray(album.pages)) continue;
      if (album.pages[pf.pageIndex] == null) {
        album.pages[pf.pageIndex] = _missingPage(pf.kind, seat);
      }
    }
  }

  function _nextStepState(S, now) {
    var N = S.order.length;
    if (S.step >= N - 1) {
      S.phase = 'REVEAL';
      S.deadline = null;
      S.hostNow = now;
      S.stageSeq = (Number(S.stageSeq) || 0) + 1;
      return;
    }
    var nextStep = (Number(S.step) || 0) + 1;
    S.step = nextStep;
    S.phase = 'TASK';
    S.deadline = deadlineFor(S, now);
    S.hostNow = now;
    S.stageSeq = (Number(S.stageSeq) || 0) + 1;
  }

  function applyAct(S, act, ctx) {
    ctx = ctx || {};
    if (!S || !act || typeof act !== 'object') return _reject(S, null, 'INVALID_ACT');
    var seat = Number(act.seat);
    if (!Number.isInteger(seat)) return _reject(S, null, 'INVALID_ACT');
    var type = act.type;
    if (ACT_TYPES.indexOf(type) < 0) return { state: S, accepted: false, reason: 'INVALID_ACT' };

    var stored = S.acts && S.acts[codeOf(seat)];
    var fromStore = !!(stored && act.id !== undefined && stored.id !== act.id);
    if (fromStore) return { state: S, accepted: false, reason: 'INVALID_ACT' };

    if (!S.phase || S.phase === 'waiting' || S.phase === 'RESULT') {
      return _reject(S, act, 'GAME_OVER');
    }
    if (!S.order || S.order.indexOf(seat) < 0) return _reject(S, act, 'NOT_ACTIVE');
    if (!isActive(S, seat)) return _reject(S, act, 'NOT_ACTIVE');
    if (act.stageSeq !== S.stageSeq) return _reject(S, act, 'STALE_STAGE');

    if (type === 'submit') {
      if (S.phase !== 'PROMPT' && S.phase !== 'TASK') return _reject(S, act, 'WRONG_PHASE');
      var pf = pageFor(S, seat, S.step);
      if (!pf) return _reject(S, act, 'NOT_ACTIVE');
      var album = S.albums[pf.albumIndex];
      if (!album || album.pages[pf.pageIndex] != null) return _reject(S, act, 'already-submitted');
      var payload = (act.payload && typeof act.payload === 'object') ? act.payload : {};
      if (payload.kind !== pf.kind) return _reject(S, act, 'invalid-kind');
      if (pf.kind === 'draw') {
        var vd = validateDrawing(payload.drawing);
        if (!vd.ok) return _reject(S, act, 'drawing-invalid');
        album.pages[pf.pageIndex] = { author: seat, missing: false, drawing: vd.drawing };
      } else {
        var vt = validateText(payload.text);
        if (!vt.ok) return _reject(S, act, 'text-invalid');
        album.pages[pf.pageIndex] = { author: seat, missing: false, text: vt.text };
      }
      _removeAct(S, act);
      if (!ctx.deferAdvance) hostAdvance(S, ctx);
      return { state: S, accepted: true };
    }

    return _reject(S, act, 'INVALID_ACT');
  }

  function makeAct(seat, type, payload, at, stageSeq) {
    at = Number(at);
    if (!isFinite(at) || at <= 0) at = Date.now();
    _actSeq = (_actSeq + 1) % 1000000;
    var out = {
      id: codeOf(seat) + '-' + String(stageSeq != null ? stageSeq : 0) + '-' + String(Math.floor(at)) + '-' + String(_actSeq),
      seat: seat,
      type: type,
      payload: payload || {},
      at: Math.floor(at)
    };
    if (stageSeq != null) out.stageSeq = stageSeq;
    return out;
  }

  function submitAct(S, seat, type, payload, at) {
    if (!S || !Number.isInteger(seat)) return { ok: false, error: 'INVALID_ACT' };
    if (ACT_TYPES.indexOf(type) < 0) return { ok: false, error: 'INVALID_ACT' };
    if (!S.acts) S.acts = {};
    var key = codeOf(seat);
    var existing = S.acts[key];
    if (existing) return { ok: false, error: 'PENDING' };
    if (!S.phase || S.phase === 'waiting' || S.phase === 'RESULT') {
      return { ok: false, error: 'GAME_OVER' };
    }
    if (!S.order || S.order.indexOf(seat) < 0) return { ok: false, error: 'NOT_ACTIVE' };
    if (!isActive(S, seat)) return { ok: false, error: 'NOT_ACTIVE' };

    payload = (payload && typeof payload === 'object') ? payload : {};
    var normPayload = {};
    if (type === 'submit') {
      if (S.phase !== 'PROMPT' && S.phase !== 'TASK') return { ok: false, error: 'WRONG_PHASE' };
      var pf = pageFor(S, seat, S.step);
      if (!pf) return { ok: false, error: 'NOT_ACTIVE' };
      var album = S.albums[pf.albumIndex];
      if (!album || album.pages[pf.pageIndex] != null) return { ok: false, error: 'already-submitted' };
      if (payload.kind !== pf.kind) return { ok: false, error: 'invalid-kind' };
      if (pf.kind === 'draw') {
        var vd = validateDrawing(payload.drawing);
        if (!vd.ok) return { ok: false, error: 'drawing-invalid' };
        normPayload = { kind: 'draw', drawing: vd.drawing };
      } else {
        var vt = validateText(payload.text);
        if (!vt.ok) return { ok: false, error: 'text-invalid' };
        normPayload = { kind: pf.kind, text: vt.text };
      }
    } else {
      return { ok: false, error: 'INVALID_ACT' };
    }
    var act = makeAct(seat, type, normPayload, at, S.stageSeq);
    S.acts[key] = act;
    return { ok: true, act: clone(act) };
  }

  function hostAdvance(S, ctx) {
    ctx = ctx || {};
    if (!S || !S.phase) return S;
    var now = Number(ctx.now);
    if (!isFinite(now)) now = Date.now();
    if (S.phase === 'REVEAL') return S;
    if (S.phase !== 'PROMPT' && S.phase !== 'TASK') return S;
    var active = activeSeats(S);
    if (active.length < 2) return S;
    var N = Array.isArray(S.order) ? S.order.length : 0;
    if (N < MIN_PLAYERS) return S;

    if (allSubmitted(S)) {
      _fillMissingForAll(S, S.step);
      _nextStepState(S, now);
      return S;
    }
    var deadlineActive = S.timed === true && typeof S.deadline === 'number'
      && (S.phase === 'PROMPT' || (S.phase === 'TASK' && (Number(S.step) % 2 === 1)));
    if (deadlineActive && now >= S.deadline + GRACE_MS) {
      _fillMissingForAll(S, S.step);
      _nextStepState(S, now);
    }
    return S;
  }

  function _stateSig(S) {
    if (!S) return '';
    var pendingCount = 0;
    if (S.order && S.albums) {
      for (var i = 0; i < S.order.length; i++) {
        if (hasPage(S, S.order[i], S.step)) pendingCount += 1;
      }
    }
    return [
      S.phase, S.stageSeq, S.step,
      pendingCount,
      S.acts ? Object.keys(S.acts).length : 0,
      S.wordOffers ? JSON.stringify(S.wordOffers) : ''
    ].join('|');
  }

  function hostTick(S, ctx) {
    if (!S) return false;
    ctx = ctx || {};
    var before = _stateSig(S);
    if (S.acts && typeof S.acts === 'object') {
      var tickCtx = {};
      var ck;
      for (ck in ctx) {
        if (Object.prototype.hasOwnProperty.call(ctx, ck)) tickCtx[ck] = ctx[ck];
      }
      tickCtx.deferAdvance = true;
      var keys = Object.keys(S.acts).sort(function (a, b) { return Number(a) - Number(b); });
      for (var i = 0; i < keys.length; i++) {
        var act = S.acts[keys[i]];
        if (!act) continue;
        applyAct(S, act, tickCtx);
      }
    }
    hostAdvance(S, ctx);
    return _stateSig(S) !== before;
  }

  function hostControl(S, action, ctx) {
    ctx = ctx || {};
    if (!S) return { state: S, accepted: false, reason: 'INVALID_ACT' };
    if (Number(ctx.seat) !== HOST_SEAT) return { state: S, accepted: false, reason: 'NOT_HOST' };
    if (action === 'endGame') {
      if (S.phase === 'waiting') return { state: S, accepted: false, reason: 'WRONG_PHASE' };
      if (S.phase === 'PROMPT' || S.phase === 'TASK' || S.phase === 'REVEAL' || S.phase === 'RESULT') {
        return { state: toWaiting(S), accepted: true };
      }
      return { state: S, accepted: false, reason: 'WRONG_PHASE' };
    }
    return { state: S, accepted: false, reason: 'INVALID_ACT' };
  }

  function toWaiting(S, opts) {
    opts = opts || {};
    var p;
    if (S && S.phase === 'waiting') {
      p = normalizePending(S.pending || {});
    } else if (S) {
      p = normalizePending({ wordMode: S.wordMode, timed: S.timed });
    } else {
      p = normalizePending({});
    }
    if (opts.wordMode !== undefined || opts.timed !== undefined) {
      p = normalizePending({
        wordMode: opts.wordMode !== undefined ? opts.wordMode : p.wordMode,
        timed: opts.timed !== undefined ? opts.timed : p.timed
      });
    }
    var gameNo = S ? (Number(S.gameNo) || 0) : 0;
    return createWaitingState({ gameNo: gameNo, wordMode: p.wordMode, timed: p.timed });
  }

  function markDeparted(S, seat, ctx) {
    ctx = ctx || {};
    if (!S || !Array.isArray(S.order)) return S;
    seat = Number(seat);
    if (S.order.indexOf(seat) < 0) return S;
    if (!Array.isArray(S.departed)) S.departed = [];
    if (S.departed.indexOf(seat) >= 0) return S;
    if (S.phase === 'waiting') return S;
    S.departed.push(seat);
    S.departed.sort(function (a, b) { return a - b; });
    if (S.acts) delete S.acts[codeOf(seat)];

    var active = activeSeats(S);
    if (active.length < 2) {
      return toWaiting(S);
    }
    if (S.phase === 'RESULT') return S;
    if (S.phase === 'PROMPT' || S.phase === 'TASK' || S.phase === 'REVEAL') {
      hostAdvance(S, ctx);
    }
    return S;
  }

  function shouldAbort(S) {
    if (!S || !S.phase || S.phase === 'waiting') return false;
    return activeSeats(S).length < 2;
  }

  /* ============================================================
     合并规则
     ============================================================ */

  function copyMeta(out, remote) {
    if (!remote) return out;
    if (remote.rev !== undefined) out.rev = remote.rev;
    if (remote._ts !== undefined) out._ts = remote._ts;
    if (remote._pushId !== undefined) out._pushId = remote._pushId;
    return out;
  }
  function actNewer(a, b) {
    if (!a) return !!b;
    if (!b) return true;
    var aa = Number(a.at) || 0, ba = Number(b.at) || 0;
    if (aa !== ba) return aa > ba;
    var aid = String(a.id || ''), bid = String(b.id || '');
    if (aid !== bid) return aid > bid;
    return false;
  }
  function mergeActsMaps(a, b) {
    var out = {};
    var keys = {};
    Object.keys(a || {}).forEach(function (k) { keys[k] = true; });
    Object.keys(b || {}).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      var x = a && a[k], y = b && b[k];
      if (!x) { if (y) out[k] = clone(y); return; }
      if (!y) { out[k] = clone(x); return; }
      out[k] = clone(actNewer(x, y) ? x : y);
    });
    return out;
  }

  function actRelevantToState(S, act) {
    if (!S || !act || typeof act !== 'object') return false;
    if (!S.phase || S.phase === 'waiting' || S.phase === 'RESULT') return false;
    var seat = Number(act.seat);
    if (!Number.isInteger(seat) || !Array.isArray(S.order) || S.order.indexOf(seat) < 0) return false;
    if (act.stageSeq !== S.stageSeq) return false;
    if (!isActive(S, seat)) return false;
    if (act.type !== 'submit') return false;
    var payload = (act.payload && typeof act.payload === 'object') ? act.payload : {};
    if (S.phase !== 'PROMPT' && S.phase !== 'TASK') return false;
    var pf = pageFor(S, seat, S.step);
    if (!pf) return false;
    var album2 = S.albums && S.albums[pf.albumIndex];
    if (!album2 || album2.pages[pf.pageIndex] != null) return false;
    if (payload.kind !== pf.kind) return false;
    if (pf.kind === 'draw') return validateDrawing(payload.drawing).ok;
    return validateText(payload.text).ok;
  }

  function actStillRelevant(remote, localState, act) {
    if (!remote || !act) return false;
    if (remote.phase === 'waiting' || remote.phase === 'RESULT') return false;
    if (remote.acts && remote.acts[codeOf(act.seat)] && remote.acts[codeOf(act.seat)].id === act.id) return true;
    return actRelevantToState(remote, act);
  }

  function mergeState(local, remote, opts) {
    opts = opts || {};
    if (!local && !remote) return null;
    if (!local) return clone(remote);
    if (!remote) return clone(local);
    var isHost = !!opts.isHost;
    var seat = opts.seat;
    var lw = local.phase === 'waiting';
    var rw = remote.phase === 'waiting';

    if (lw || rw) {
      if (lw && rw) {
        var baseW = isHost ? local : remote;
        var outW = createWaitingState({
          gameNo: Math.max(Number(local.gameNo) || 0, Number(remote.gameNo) || 0),
          pending: baseW.pending || {}
        });
        if (remote.closed && !outW.closed) outW.closed = remote.closed;
        return copyMeta(outW, remote);
      }
      if (lw && !rw) {
        return copyMeta(clone(remote), remote);
      }
      if (!isHost) {
        var outM = createWaitingState({
          gameNo: Number(remote.gameNo) || 0,
          pending: remote.pending || {}
        });
        if (remote.closed && !outM.closed) outM.closed = remote.closed;
        return copyMeta(outM, remote);
      }
      return copyMeta(clone(local), remote);
    }

    var lg = Number(local.gameNo) || 0;
    var rg = Number(remote.gameNo) || 0;
    if (lg !== rg) {
      var newer = lg > rg ? local : remote;
      var outG = clone(newer);
      outG.acts = clone(newer.acts || {});
      outG.departed = outG.departed || [];
      if (remote.closed && !outG.closed) outG.closed = remote.closed;
      return copyMeta(outG, remote);
    }

    var out;
    if (isHost) {
      out = clone(local);
      var depSet = {};
      (local.departed || []).concat(remote.departed || []).forEach(function (s) { depSet[s] = true; });
      out.departed = Object.keys(depSet).map(Number).sort(function (a, b) { return a - b; });
      var candActs = mergeActsMaps(local.acts, remote.acts);
      var liveActs = {};
      Object.keys(candActs).forEach(function (k) {
        if (actRelevantToState(out, candActs[k])) liveActs[k] = clone(candActs[k]);
      });
      out.acts = liveActs;
    } else {
      out = clone(remote);
      var mergedActs = {};
      var ra = remote.acts || {};
      Object.keys(ra).forEach(function (k) {
        if (ra[k] && actRelevantToState(remote, ra[k])) mergedActs[k] = clone(ra[k]);
      });
      var la = local.acts || {};
      Object.keys(la).forEach(function (k) {
        var lact = la[k];
        if (!lact) return;
        if (!actStillRelevant(remote, local, lact)) return;
        var ract = remote.acts && remote.acts[k];
        if (seat !== undefined && lact.seat === seat) {
          if (!ract || actNewer(lact, ract)) mergedActs[k] = clone(lact);
        } else {
          var existing = mergedActs[k];
          if (!existing || actNewer(lact, existing)) mergedActs[k] = clone(lact);
        }
      });
      out.acts = mergedActs;
    }
    out.closed = out.closed || remote.closed || null;
    return copyMeta(out, remote);
  }

  /* ============================================================
     文案辅助
     ============================================================ */

  function nameOf(S, seat) {
    if (!S || !S.names) return '';
    return S.names[codeOf(seat)] || ('玩家' + (Number(seat) + 1));
  }
  function phaseLabel(SOrPhase) {
    var p = typeof SOrPhase === 'string' ? SOrPhase : (SOrPhase && SOrPhase.phase);
    if (p === 'TASK') {
      var step = typeof SOrPhase === 'object' ? SOrPhase.step : 1;
      return pageKind(step) === 'draw' ? PHASE_LABELS.TASK_DRAW : PHASE_LABELS.TASK_GUESS;
    }
    return PHASE_LABELS[p] || '等候室';
  }
  function pageKindLabel(kind) {
    if (kind === 'prompt') return '出题';
    if (kind === 'draw') return '画';
    if (kind === 'guess') return '猜';
    return '';
  }
  function outcomeLabel(outcome) { return OUTCOME_LABEL[outcome] || ''; }
  function outcomeSubtitle(outcome) { return OUTCOME_SUB[outcome] || ''; }
  function missingPlaceholder(kind) {
    if (kind === 'prompt') return '未出题';
    if (kind === 'draw') return '（这页没来得及画）';
    return '（没来得及猜）';
  }
  function errorText(code) {
    if (!code) return '操作失败，请重试';
    return ERROR_TEXT[code] || '操作失败，请重试';
  }

  var CQGame = {
    SCHEMA: SCHEMA,
    MIN_PLAYERS: MIN_PLAYERS,
    MAX_PLAYERS: MAX_PLAYERS,
    HOST_SEAT: HOST_SEAT,
    WORD_MODES: WORD_MODES,
    PHASES: PHASES,
    GAME_PHASES: GAME_PHASES,
    ACT_TYPES: ACT_TYPES,
    TIMERS: TIMERS,
    GRACE_MS: GRACE_MS,
    AUTO_SUBMIT_LEAD_MS: AUTO_SUBMIT_LEAD_MS,
    LIMITS: LIMITS,
    COLORS: COLORS,
    PEN_WIDTHS: PEN_WIDTHS,
    ERASER_WIDTHS: ERASER_WIDTHS,
    HOST_FIELDS: HOST_FIELDS,
    PHASE_LABELS: PHASE_LABELS,
    OUTCOME_LABEL: OUTCOME_LABEL,
    OUTCOME_SUB: OUTCOME_SUB,

    validateName: validateName,
    normalizePending: normalizePending,
    createWaitingState: createWaitingState,
    startAllowed: startAllowed,
    canStart: canStart,
    createGame: createGame,
    activeSeats: activeSeats,
    isActive: isActive,
    orderIndex: orderIndex,
    pageKind: pageKind,
    pageFor: pageFor,
    authorOf: authorOf,
    prevPage: prevPage,
    pageAt: pageAt,
    submittedSeats: submittedSeats,
    pendingSeats: pendingSeats,
    allSubmitted: allSubmitted,
    revealOrder: revealOrder,
    pageCount: pageCount,
    lastGuessPageIndex: lastGuessPageIndex,
    deadlineFor: deadlineFor,

    normalizeText: normalizeText,
    validateText: validateText,
    normalizeKey: normalizeKey,
    sameKey: sameKey,
    encodePoints: encodePoints,
    decodePoints: decodePoints,
    validateDrawing: validateDrawing,

    scoreAlbum: scoreAlbum,
    sumAlbumScores: sumAlbumScores,
    resultInfo: resultInfo,

    applyAct: applyAct,
    submitAct: submitAct,
    makeAct: makeAct,
    hostTick: hostTick,
    hostAdvance: hostAdvance,
    hostControl: hostControl,
    markDeparted: markDeparted,
    shouldAbort: shouldAbort,
    toWaiting: toWaiting,
    mergeState: mergeState,
    actRelevantToState: actRelevantToState,

    nameOf: nameOf,
    phaseLabel: phaseLabel,
    pageKindLabel: pageKindLabel,
    outcomeLabel: outcomeLabel,
    outcomeSubtitle: outcomeSubtitle,
    missingPlaceholder: missingPlaceholder,
    errorText: errorText,
    clone: clone
  };

  root.CQGame = CQGame;
  if (typeof module !== 'undefined' && module.exports) module.exports = CQGame;
})(typeof window !== 'undefined' ? window : globalThis);
