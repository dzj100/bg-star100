/* canvas.js — 传情画意OL 画布与绘画编码（window.CQCanvas / Node module.exports）
 *
 * 逻辑坐标固定 1024×1024（方形逻辑坐标映射到 4:3 画纸：x → 宽、y → 高）。
 * 只在本地/状态中保存最终矢量笔画：{ v:1, strokes:[{ c:0..12, w:0..3, p:'<点列编码>' }] }
 * 点列编码（SPEC §3.5）：兼容旧版固定 20bit/点（x 10bit + y 10bit 小端位流 + base64url）；
 * 新版以 '~' 开头，后接无损压缩位流 base64url（每笔自动选 bbox / 差值 Rice 等最短表示）。
 *
 * 坐标范围说明：10 bit 只能表示 0..1023，因此存储坐标被钳制在 0..1023（MAX_COORD）。
 * encodePoints 接受 0..1024（及浮点/越界值），四舍五入后钳到 [0,1023]；decodePoints 只产出 0..1023。
 * 1024 与 1023 在编码后同为 1023（不可区分）。
 *
 * 编辑器草稿笔画（内存/IndexedDB）：{ c:0..12, w:0..3, points:[[x,y],...] }
 * c=12 为白色不透明橡皮（宽度取 ERASER_WIDTHS[w]，其余颜色取 PEN_WIDTHS[w]）。
 * 画布本身透明（背景纸张由 CSS / 长图合成方绘制）。
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.CQCanvas = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 常量
   * ------------------------------------------------------------------ */

  var SIZE = 1024;
  var W = 1024;
  var H = 1024;
  var LOGICAL = 1024;
  var MAX_COORD = 1023;
  var DPR_CAP = 2;
  var DEFAULT_WIDTH_IDX = 1;

  // 13 色：0..9 彩笔、10 肤色、11 棕色、12 白色（橡皮）
  var COLORS = [
    '#242333', '#ed5368', '#e6a52d', '#25a78c', '#4576dc',
    '#a658c7', '#ce6f30', '#45a9bf', '#d6408f', '#6f9a2a',
    '#f3c19a', '#7a4a2b', '#ffffff'
  ];
  var ERASER_COLOR = 12;
  var ERASER_INDEX = 12;

  // 逻辑线宽（UI 索引 w 为 0..3）
  var PEN_WIDTHS = [4, 8, 16, 28];
  var ERASER_WIDTHS = [16, 28, 48, 80];

  // 上限（SPEC §3.5）
  var MAX_STROKE_POINTS = 128;
  var MAX_STROKES = 160;
  var MAX_TOTAL_POINTS = 1000;
  var MIN_STROKE_POINTS = 2;

  // 采样最小间距（逻辑像素）
  var PEN_MIN_DIST = 2.5;
  var ERASER_MIN_DIST = 5;
  var MAX_RAW_POINTS = 1024;
  var RAW_SIMPLIFY_TO = 512;

  var PAPER_BG = '#fbf4e4';
  var DEFAULT_BORDER_COLOR = '#242333';
  var DEFAULT_BORDER_WIDTH = 2;

  /* ------------------------------------------------------------------ *
   * 基础工具
   * ------------------------------------------------------------------ */

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function toFinite(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v === 'string' && v.trim() !== '') {
      var n = Number(v);
      return isFinite(n) ? n : NaN;
    }
    return NaN;
  }

  function isIntNum(v, lo, hi) {
    return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= lo && v <= hi;
  }

  // 四舍五入并钳到 [0, 1023]（无效值回 0）
  function clampCoord(v) {
    var n = toFinite(v);
    if (!isFinite(n)) return 0;
    n = Math.round(n);
    return n < 0 ? 0 : (n > MAX_COORD ? MAX_COORD : n);
  }

  function toClampedInt(v, lo, hi, def) {
    var n = toFinite(v);
    if (!isFinite(n)) return def;
    n = Math.round(n);
    return n < lo ? lo : (n > hi ? hi : n);
  }

  function widthFor(wIdx, isEraser) {
    var arr = isEraser ? ERASER_WIDTHS : PEN_WIDTHS;
    var idx = toFinite(wIdx);
    idx = isFinite(idx) ? Math.round(idx) : DEFAULT_WIDTH_IDX;
    if (idx < 0 || idx > 3) idx = DEFAULT_WIDTH_IDX;
    return arr[idx];
  }

  function colorFor(c) {
    var idx = toFinite(c);
    idx = isFinite(idx) ? Math.round(idx) : 0;
    if (idx < 0 || idx > 12) idx = 0;
    return COLORS[idx];
  }

  function isPlainObject(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
    var proto = Object.getPrototypeOf(o);
    return proto === Object.prototype || proto === null;
  }

  function hasExactKeys(o, keys) {
    var ks = Object.keys(o);
    if (ks.length !== keys.length) return false;
    for (var i = 0; i < ks.length; i++) {
      var found = false;
      for (var j = 0; j < keys.length; j++) {
        if (ks[i] === keys[j]) { found = true; break; }
      }
      if (!found) return false;
    }
    return true;
  }

  // 清洗点列：只保留有限数值，四舍五入钳到 0..1023，去除相邻重复点
  function cleanPoints(raw) {
    var out = [];
    if (!Array.isArray(raw)) return out;
    for (var i = 0; i < raw.length; i++) {
      var p = raw[i];
      if (!p || typeof p !== 'object' || p.length === undefined || p.length < 2) continue;
      var x = toFinite(p[0]);
      var y = toFinite(p[1]);
      if (!isFinite(x) || !isFinite(y)) continue;
      x = clamp(Math.round(x), 0, MAX_COORD);
      y = clamp(Math.round(y), 0, MAX_COORD);
      var last = out[out.length - 1];
      if (last && last[0] === x && last[1] === y) continue;
      out.push([x, y]);
    }
    return out;
  }

  // 已解码的整数点列：仅去相邻重复（返回副本）
  function dedupeConsecutive(pts) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      var last = out[out.length - 1];
      if (last && last[0] === p[0] && last[1] === p[1]) continue;
      out.push([p[0], p[1]]);
    }
    return out;
  }

  function cloneStrokes(list) {
    var out = [];
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || typeof s !== 'object') continue;
      var pts = [];
      if (Array.isArray(s.points)) {
        for (var j = 0; j < s.points.length; j++) {
          var p = s.points[j];
          if (p && p.length >= 2) pts.push([p[0], p[1]]);
        }
      }
      out.push({ c: s.c, w: s.w, points: pts });
    }
    return out;
  }

  function cloneUndone(stack) {
    var out = [];
    if (!Array.isArray(stack)) return stack;
    for (var i = 0; i < stack.length; i++) out.push(cloneStrokes(stack[i]));
    return out;
  }

  function strokesEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      var sa = a[i], sb = b[i];
      if (!sa || !sb) return false;
      if (sa.c !== sb.c || sa.w !== sb.w) return false;
      var pa = sa.points, pb = sb.points;
      if (!Array.isArray(pa) || !Array.isArray(pb) || pa.length !== pb.length) return false;
      for (var j = 0; j < pa.length; j++) {
        if (pa[j][0] !== pb[j][0] || pa[j][1] !== pb[j][1]) return false;
      }
    }
    return true;
  }

  /* ------------------------------------------------------------------ *
   * base64url（无 '='）+ 点位无损压缩编码
   * - 旧版 p：每点 x(10bit)+y(10bit)=20bit 小端位流打包为 base64url；
   * - 新版 p：以 '~' 开头，后接压缩位流的 base64url（无损，可还原完全相同的整数坐标）。
   *   每笔独立选择最短表示：旧版固定 20bit / bbox 局部坐标 / 差值 Rice（一阶/二阶预测）。
   * ------------------------------------------------------------------ */

  var COMPRESS_PREFIX = '~';
  var B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var B64_DECODE = (function () {
    var arr = new Array(128);
    for (var i = 0; i < 128; i++) arr[i] = -1;
    for (var j = 0; j < 64; j++) arr[B64_CHARS.charCodeAt(j)] = j;
    return arr;
  })();
  var POW2 = (function () {
    var a = [1];
    for (var i = 1; i <= 21; i++) a[i] = a[i - 1] * 2;
    return a;
  })();
  var BIT20 = 1048576; // 2^20
  var MAX_POINTS_PER_STROKE = 128;

  function bytesToBase64Url(bytes) {
    var out = '';
    var len = bytes.length;
    var i = 0;
    for (; i + 2 < len; i += 3) {
      var n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      out += B64_CHARS.charAt((n >> 18) & 63) +
        B64_CHARS.charAt((n >> 12) & 63) +
        B64_CHARS.charAt((n >> 6) & 63) +
        B64_CHARS.charAt(n & 63);
    }
    var rem = len - i;
    if (rem === 1) {
      var a = bytes[i];
      out += B64_CHARS.charAt(a >> 2) + B64_CHARS.charAt((a & 3) << 4);
    } else if (rem === 2) {
      var b = (bytes[i] << 8) | bytes[i + 1];
      out += B64_CHARS.charAt(b >> 10) +
        B64_CHARS.charAt((b >> 4) & 63) +
        B64_CHARS.charAt((b & 15) << 2);
    }
    return out;
  }

  function base64UrlToBytes(str) {
    if (typeof str !== 'string') throw new Error('decodePoints: input must be a string');
    if (str.length === 0) return [];
    var len = str.length;
    if (len % 4 === 1) throw new Error('decodePoints: invalid length');
    var bytes = [];
    var acc = 0;
    var nbits = 0;
    for (var i = 0; i < len; i++) {
      var code = str.charCodeAt(i);
      var d = code < 128 ? B64_DECODE[code] : -1;
      if (d < 0) throw new Error('decodePoints: invalid character');
      acc = (acc << 6) | d;
      nbits += 6;
      while (nbits >= 8) {
        nbits -= 8;
        bytes.push((acc >> nbits) & 255);
        acc &= POW2[nbits] - 1;
      }
    }
    if (nbits > 0 && acc !== 0) throw new Error('decodePoints: non-zero trailing bits');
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
    if (this.pos + n > this.bytes.length * 8) throw new Error('decodePoints: truncated data');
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
      if (q > 4096) throw new Error('decodePoints: invalid rice code');
    }
    var u = q * POW2[k];
    if (u > 4094) throw new Error('decodePoints: invalid rice code');
    if (k > 0) u += this.read(k);
    if (u > 4094) throw new Error('decodePoints: invalid rice code');
    return u;
  };
  BitReader.prototype.finish = function () {
    var rem = this.bytes.length * 8 - this.pos;
    if (rem >= 8) throw new Error('decodePoints: non-canonical encoding');
    if (rem > 0 && this.read(rem) !== 0) throw new Error('decodePoints: non-zero trailing bits');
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
    var acc = 0;
    var nbits = 0;
    for (var i = 0; i < pts.length; i++) {
      var v = pts[i][0] + pts[i][1] * 1024;
      acc += v * POW2[nbits];
      nbits += 20;
      while (nbits >= 8) {
        bytes.push(acc % 256);
        acc = Math.floor(acc / 256);
        nbits -= 8;
      }
    }
    if (nbits > 0) bytes.push(acc % 256);
    return bytesToBase64Url(bytes);
  }

  function encodeCompactCoords(pts) {
    var n = pts.length;
    var legacyChars = base64CharsForBits(20 * n);
    if (n < 2 || n > MAX_POINTS_PER_STROKE) return encodeLegacyCoords(pts);

    var i;
    var minx = MAX_COORD, maxx = 0;
    var miny = MAX_COORD, maxy = 0;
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
    return COMPRESS_PREFIX + bytesToBase64Url(bw.finish());
  }

  /**
   * encodePoints(points) → string
   * points: [[x,y], ...]；坐标四舍五入并钳到 [0,1023]（1024 → 1023），无效点跳过，不去重。
   * 返回旧版 base64url 或 '~' + 无损压缩位流 base64url（选更短者，丢失点不丢失精度）。
   */
  function encodePoints(points) {
    if (!Array.isArray(points) || !points.length) return '';
    var pts = [];
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      if (!p || typeof p !== 'object' || p.length === undefined || p.length < 2) continue;
      var x = toFinite(p[0]);
      var y = toFinite(p[1]);
      if (!isFinite(x) || !isFinite(y)) continue;
      pts.push([clamp(Math.round(x), 0, MAX_COORD), clamp(Math.round(y), 0, MAX_COORD)]);
    }
    if (!pts.length) return '';
    return encodeCompactCoords(pts);
  }

  function decodeLegacyPoints(str) {
    var bytes = base64UrlToBytes(str);
    var len = str.length;
    if (len === 0) return [];
    var vals = [];
    var acc2 = 0;
    var bits2 = 0;
    for (var b = 0; b < bytes.length; b++) {
      acc2 += bytes[b] * POW2[bits2];
      bits2 += 8;
      while (bits2 >= 20) {
        vals.push(acc2 % BIT20);
        acc2 = Math.floor(acc2 / BIT20);
        bits2 -= 20;
      }
    }
    if (acc2 !== 0) throw new Error('decodePoints: non-zero trailing bits');
    var n = vals.length;
    var needBytes = n === 0 ? 0 : Math.ceil(n * 20 / 8);
    var needChars = needBytes === 0 ? 0 : Math.ceil(needBytes * 8 / 6);
    if (bytes.length !== needBytes || len !== needChars) {
      throw new Error('decodePoints: non-canonical encoding');
    }
    if (n === 0) return [];
    var pts = new Array(n);
    for (var k = 0; k < n; k++) {
      var v = vals[k];
      pts[k] = [v & 1023, (v >> 10) & 1023];
    }
    return pts;
  }

  function decodeCompactPoints(payload) {
    var bytes = base64UrlToBytes(payload);
    if (!bytes.length) throw new Error('decodePoints: empty compressed data');
    var br = new BitReader(bytes);
    var mode = br.read(2);
    if (mode === 3) throw new Error('decodePoints: unsupported compact mode');
    var n = br.read(7) + 1;
    var pts = new Array(n);
    var i;
    if (mode === 0) {
      var minx = br.read(10);
      var miny = br.read(10);
      var wx = br.read(4);
      var wy = br.read(4);
      if (wx > 10 || wy > 10) throw new Error('decodePoints: invalid bbox width');
      for (i = 0; i < n; i++) {
        var x = minx + br.read(wx);
        var y = miny + br.read(wy);
        if (x > MAX_COORD || y > MAX_COORD) throw new Error('decodePoints: point out of range');
        pts[i] = [x, y];
      }
    } else {
      var kx = br.read(4);
      var ky = br.read(4);
      if (kx > 12 || ky > 12) throw new Error('decodePoints: invalid rice parameter');
      var px = br.read(10);
      var py = br.read(10);
      if (px > MAX_COORD || py > MAX_COORD) throw new Error('decodePoints: point out of range');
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
        if (x2 < 0 || x2 > MAX_COORD || y2 < 0 || y2 > MAX_COORD) {
          throw new Error('decodePoints: point out of range');
        }
        pts[i] = [x2, y2];
        ppx = px; ppy = py;
        px = x2; py = y2;
      }
    }
    br.finish();
    return pts;
  }

  /**
   * decodePoints(str) → [[x,y], ...]
   * 兼容旧版固定 20bit 与新版 '~' 压缩格式；严格校验字符、长度、填充位与数值范围。
   * 非法输入抛 Error；'' 返回 []。
   */
  function decodePoints(str) {
    if (typeof str !== 'string') throw new Error('decodePoints: input must be a string');
    if (str.length && str.charAt(0) === COMPRESS_PREFIX) {
      return decodeCompactPoints(str.slice(1));
    }
    return decodeLegacyPoints(str);
  }

  /* ------------------------------------------------------------------ *
   * 校验 / 清洗 / 抽稀 / 转换
   * ------------------------------------------------------------------ */

  /**
   * validateDrawing(drawing) → { ok:true, drawing } | { ok:false, error }
   * 严格要求 { v:1, strokes:[{ c, w, p }] } 且无额外字段；限制见 SPEC §3.5。
   * 连续重复点先去重再计数；返回规范化后的 drawing（p 重新编码为规范形式）。
   */
  function validateDrawing(drawing) {
    if (!isPlainObject(drawing)) return { ok: false, error: 'drawing must be a plain object' };
    if (!hasExactKeys(drawing, ['v', 'strokes'])) {
      return { ok: false, error: 'drawing must have exactly keys v, strokes' };
    }
    if (drawing.v !== 1) return { ok: false, error: 'unsupported drawing version' };
    var strokes = drawing.strokes;
    if (!Array.isArray(strokes)) return { ok: false, error: 'strokes must be an array' };
    if (strokes.length < 1) return { ok: false, error: 'strokes must not be empty' };
    if (strokes.length > MAX_STROKES) return { ok: false, error: 'too many strokes' };

    var total = 0;
    var normalized = [];
    for (var i = 0; i < strokes.length; i++) {
      var s = strokes[i];
      if (!isPlainObject(s)) return { ok: false, error: 'stroke must be a plain object' };
      if (!hasExactKeys(s, ['c', 'w', 'p'])) {
        return { ok: false, error: 'stroke must have exactly keys c, w, p' };
      }
      if (!isIntNum(s.c, 0, 12)) return { ok: false, error: 'invalid stroke color' };
      if (!isIntNum(s.w, 0, 3)) return { ok: false, error: 'invalid stroke width' };
      if (typeof s.p !== 'string') return { ok: false, error: 'invalid stroke points' };
      var pts;
      try {
        pts = decodePoints(s.p);
      } catch (err) {
        return { ok: false, error: 'invalid stroke points encoding' };
      }
      pts = dedupeConsecutive(pts);
      if (pts.length < MIN_STROKE_POINTS) return { ok: false, error: 'stroke has too few points' };
      if (pts.length > MAX_STROKE_POINTS) return { ok: false, error: 'stroke has too many points' };
      total += pts.length;
      if (total > MAX_TOTAL_POINTS) return { ok: false, error: 'too many points in drawing' };
      normalized.push({ c: s.c, w: s.w, p: encodePoints(pts) });
    }
    return { ok: true, drawing: { v: 1, strokes: normalized } };
  }

  /**
   * sanitizeStrokes(draftStrokes) → [{ c, w, points }]
   * 编辑器草稿清洗：宽松钳制颜色/粗细索引与坐标，去相邻重复点，丢弃不足 2 点的笔画。
   */
  function sanitizeStrokes(draftStrokes) {
    var out = [];
    if (!Array.isArray(draftStrokes)) return out;
    for (var i = 0; i < draftStrokes.length; i++) {
      var s = draftStrokes[i];
      if (!s || typeof s !== 'object') continue;
      var c = toClampedInt(s.c, 0, 12, 0);
      var w = toClampedInt(s.w, 0, 3, DEFAULT_WIDTH_IDX);
      var pts = cleanPoints(s.points);
      if (pts.length < MIN_STROKE_POINTS) continue;
      out.push({ c: c, w: w, points: pts });
    }
    return out;
  }

  /**
   * simplifyPoints(points, max) → 清洗后的点列（≤ max，保留首尾）
   * Ramer–Douglas–Peucker 抽稀；仍超上限时按等距保留首尾与中间点。
   */
  function simplifyPoints(points, max) {
    var clean = cleanPoints(points);
    var m = Math.floor(toFinite(max));
    if (!isFinite(m) || m <= 0) m = MAX_STROKE_POINTS;
    if (m < MIN_STROKE_POINTS) m = MIN_STROKE_POINTS;
    if (clean.length <= MIN_STROKE_POINTS || clean.length <= m) return clean;

    var tol = 1.2;
    var n = clean.length;
    var keep = new Array(n);
    keep[0] = true;
    keep[n - 1] = true;
    var stack = [[0, n - 1]];
    var tol2 = tol * tol;
    while (stack.length) {
      var seg = stack.pop();
      var a = seg[0], b = seg[1];
      if (b - a < 2) continue;
      var ax = clean[a][0], ay = clean[a][1];
      var bx = clean[b][0], by = clean[b][1];
      var dx = bx - ax, dy = by - ay;
      var len2 = dx * dx + dy * dy;
      var maxDist = -1;
      var idx = -1;
      for (var i = a + 1; i < b; i++) {
        var px = clean[i][0] - ax, py = clean[i][1] - ay;
        var d2;
        if (len2 === 0) {
          d2 = px * px + py * py;
        } else {
          var t = (px * dx + py * dy) / len2;
          if (t < 0) t = 0; else if (t > 1) t = 1;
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
    for (var k = 0; k < n; k++) {
      if (keep[k]) out.push([clean[k][0], clean[k][1]]);
    }
    if (out.length > m) {
      // 等距重采样（m >= 2，首尾必留）
      var res = [out[0]];
      var step = (out.length - 1) / (m - 1);
      for (var j = 1; j < m - 1; j++) res.push(out[Math.round(j * step)]);
      res.push(out[out.length - 1]);
      out = res;
    }
    return out;
  }

  /**
   * drawingToStrokes(drawing) → [{ c, w, points }]
   * 安全解码（只读渲染/再编辑用）：永不抛错；非法笔画跳过，整体非法返回 []。
   */
  function drawingToStrokes(drawing) {
    var out = [];
    try {
      if (!drawing || typeof drawing !== 'object') return out;
      var strokes = drawing.strokes;
      if (!Array.isArray(strokes)) return out;
      for (var i = 0; i < strokes.length; i++) {
        if (out.length >= MAX_STROKES) break;
        var s = strokes[i];
        if (!s || typeof s !== 'object') continue;
        if (!isIntNum(s.c, 0, 12) || !isIntNum(s.w, 0, 3)) continue;
        if (typeof s.p !== 'string') continue;
        var pts;
        try {
          pts = decodePoints(s.p);
        } catch (err) {
          continue;
        }
        pts = dedupeConsecutive(pts);
        if (pts.length < MIN_STROKE_POINTS || pts.length > MAX_STROKE_POINTS) continue;
        out.push({ c: s.c, w: s.w, points: pts });
      }
    } catch (err) {
      return out;
    }
    return out;
  }

  /**
   * budgetStrokes(cleaned) → 简化后的点列数组
   * 每笔先按 RDP 抽稀到 ≤128 点；若总点数超 1000，则每笔至少保留首尾 2 点，
   * 剩余预算按各笔复杂度（抽稀后点数 - 2）加权公平分配，避免复杂画作整笔丢失。
   */
  function budgetStrokes(cleaned) {
    var full = [];
    var totalFull = 0;
    var i;
    for (i = 0; i < cleaned.length; i++) {
      var f = simplifyPoints(cleaned[i].points, MAX_STROKE_POINTS);
      full.push(f);
      totalFull += f.length;
    }
    var caps = [];
    if (totalFull <= MAX_TOTAL_POINTS) {
      for (i = 0; i < full.length; i++) caps.push(full[i].length);
    } else {
      var n = full.length;
      var extra = MAX_TOTAL_POINTS - n * MIN_STROKE_POINTS;
      var weights = [];
      var totalW = 0;
      for (i = 0; i < n; i++) {
        var wt = Math.max(0, full[i].length - MIN_STROKE_POINTS);
        weights.push(wt);
        totalW += wt;
      }
      var used = 0;
      for (i = 0; i < n; i++) {
        var cap = MIN_STROKE_POINTS;
        if (totalW > 0) cap += Math.floor(extra * weights[i] / totalW);
        caps.push(cap);
        used += cap;
      }
      var left = MAX_TOTAL_POINTS - used;
      if (left > 0 && totalW > 0) {
        var order = [];
        for (i = 0; i < n; i++) {
          if (weights[i] > 0 && caps[i] < full[i].length) {
            order.push({ i: i, rem: (extra * weights[i]) % totalW });
          }
        }
        order.sort(function (a, b) { return b.rem - a.rem || a.i - b.i; });
        var p = 0;
        while (left > 0 && order.length) {
          var item = order[p % order.length];
          p++;
          if (caps[item.i] < full[item.i].length) {
            caps[item.i]++;
            left--;
          }
          if (p >= order.length * 2 && left > 0) {
            // 所有可扩展笔画都已到上限时退出
            var canGrow = false;
            for (var q = 0; q < order.length; q++) {
              if (caps[order[q].i] < full[order[q].i].length) { canGrow = true; break; }
            }
            if (!canGrow) break;
          }
        }
      }
    }
    var chosen = [];
    for (i = 0; i < full.length; i++) {
      chosen.push(simplifyPoints(cleaned[i].points, Math.min(MAX_STROKE_POINTS, caps[i])));
    }
    // RDP 可能少用预算：把剩余点数继续回补给仍有简化空间的笔画
    for (var pass = 0; pass < 6; pass++) {
      var usedNow = 0;
      var grow = [];
      for (i = 0; i < chosen.length; i++) {
        usedNow += chosen[i].length;
        if (chosen[i].length < full[i].length) grow.push(i);
      }
      var remain = MAX_TOTAL_POINTS - usedNow;
      if (remain <= 0 || !grow.length) break;
      var each = Math.max(1, Math.floor(remain / grow.length));
      var progressed = false;
      for (var g = 0; g < grow.length && remain > 0; g++) {
        var idx = grow[g];
        var oldLen = chosen[idx].length;
        var want = Math.min(full[idx].length, oldLen + Math.min(each, remain));
        var next = simplifyPoints(cleaned[idx].points, want);
        if (next.length > oldLen) {
          chosen[idx] = next;
          remain -= next.length - oldLen;
          progressed = true;
        }
      }
      if (!progressed) break;
    }
    return chosen;
  }

  /**
   * exportDrawing(strokes) / drawingToDrawing(strokes) → drawing | null
   * 编辑器笔画（或已有 drawing）→ 合法压缩 drawing：
   * - 丢弃非法笔画与不足 2 点的笔画；每笔简化到 ≤128 点；
   * - 笔画数超 160：只保留最新的 160 笔；
   * - 总点数超 1000：保留每一笔（至少 2 点），剩余预算按笔画复杂度公平分配并抽稀。
   */
  function exportDrawing(strokes) {
    var input = strokes;
    if (input && !Array.isArray(input) && typeof input === 'object' && Array.isArray(input.strokes)) {
      input = drawingToStrokes(input);
    }
    if (!Array.isArray(input) || !input.length) return null;

    var cleaned = [];
    for (var i = 0; i < input.length; i++) {
      var s = input[i];
      if (!s || typeof s !== 'object') continue;
      if (!isIntNum(s.c, 0, 12) || !isIntNum(s.w, 0, 3)) continue;
      var pts = cleanPoints(s.points);
      if (pts.length < MIN_STROKE_POINTS) continue;
      cleaned.push({ c: s.c, w: s.w, points: pts });
    }
    if (!cleaned.length) return null;
    if (cleaned.length > MAX_STROKES) cleaned = cleaned.slice(cleaned.length - MAX_STROKES);

    var simpList = budgetStrokes(cleaned);
    var out = [];
    for (var k = 0; k < cleaned.length; k++) {
      var simp = simpList[k];
      if (!simp || simp.length < MIN_STROKE_POINTS) continue;
      out.push({ c: cleaned[k].c, w: cleaned[k].w, p: encodePoints(simp) });
    }
    if (!out.length) return null;

    var drawing = { v: 1, strokes: out };
    var res = validateDrawing(drawing);
    return res.ok ? res.drawing : null;
  }

  /* ------------------------------------------------------------------ *
   * 渲染辅助（浏览器；Node 中仅定义不调用）
   * ------------------------------------------------------------------ */

  function resolveStrokePoints(s) {
    if (!s || typeof s !== 'object') return null;
    if (Array.isArray(s.points)) return s.points;
    if (typeof s.p === 'string') {
      try { return decodePoints(s.p); } catch (err) { return null; }
    }
    return null;
  }

  /**
   * drawStrokes(ctx, strokes, map)
   * strokes 使用逻辑 1024 坐标（编辑器 {c,w,points} 或存储 {c,w,p} 均可）。
   * map = { x, y, w, h }（目标像素/逻辑单位）；线宽 = 逻辑线宽 / 1024 * map.w；
   * px = map.x + x/1024*map.w，py = map.y + y/1024*map.h。
   * 相邻点中点二次贝塞尔平滑；圆头圆角；单点画圆点。返回实际绘制的笔画数。
   */
  function drawStrokes(ctx, strokes, map) {
    if (!ctx || !Array.isArray(strokes) || !strokes.length) return 0;
    if (!map) map = { x: 0, y: 0, w: ctx.canvas ? ctx.canvas.width : 0, h: ctx.canvas ? ctx.canvas.height : 0 };
    var mw = toFinite(map.w);
    var mh = toFinite(map.h);
    var mx = toFinite(map.x);
    var my = toFinite(map.y);
    if (!isFinite(mx)) mx = 0;
    if (!isFinite(my)) my = 0;
    if (!isFinite(mw) || !isFinite(mh) || mw <= 0 || mh <= 0) return 0;

    var sx = mw / LOGICAL;
    var sy = mh / LOGICAL;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var drawn = 0;

    for (var i = 0; i < strokes.length; i++) {
      var s = strokes[i];
      if (!s || typeof s !== 'object') continue;
      var raw = resolveStrokePoints(s);
      if (!raw || !raw.length) continue;

      var xs = [];
      var ys = [];
      for (var j = 0; j < raw.length; j++) {
        var p = raw[j];
        if (!p || typeof p !== 'object' || p.length === undefined || p.length < 2) continue;
        var lx = toFinite(p[0]);
        var ly = toFinite(p[1]);
        if (!isFinite(lx) || !isFinite(ly)) continue;
        xs.push(mx + lx * sx);
        ys.push(my + ly * sy);
      }
      var count = xs.length;
      if (!count) continue;

      var cIdx = toClampedInt(s.c, 0, 12, 0);
      var wIdx = toClampedInt(s.w, 0, 3, DEFAULT_WIDTH_IDX);
      var isEraser = cIdx === ERASER_COLOR;
      var color = COLORS[cIdx] || COLORS[0];
      var lw = widthFor(wIdx, isEraser) * sx;
      if (!(lw > 0.5)) lw = 0.5;

      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = lw;

      if (count === 1) {
        ctx.beginPath();
        ctx.arc(xs[0], ys[0], Math.max(lw / 2, 0.25), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(xs[0], ys[0]);
        if (count === 2) {
          ctx.lineTo(xs[1], ys[1]);
        } else {
          for (var k = 1; k < count - 1; k++) {
            var midx = (xs[k] + xs[k + 1]) / 2;
            var midy = (ys[k] + ys[k + 1]) / 2;
            ctx.quadraticCurveTo(xs[k], ys[k], midx, midy);
          }
          ctx.lineTo(xs[count - 1], ys[count - 1]);
        }
        ctx.stroke();
      }
      drawn++;
    }

    ctx.restore();
    return drawn;
  }

  function effectiveDpr(given) {
    var d = toFinite(given);
    if (!(d > 0)) d = toFinite(root && root.devicePixelRatio);
    if (!(d > 0)) d = 1;
    return Math.min(Math.max(d, 1), DPR_CAP);
  }

  /**
   * renderDrawing(canvas, drawing, opts) → boolean（是否实际画了笔画）
   * 按 CSS 尺寸（getBoundingClientRect 或 opts.width/height）* dpr（上限 2）设置 backing store，
   * 清空后绘制；非法 drawing / 尺寸为 0 时安全返回 false（不抛错）。
   * 画布透明（不画纸张背景）；不支持逐笔回放动画，一次性渲染。
   * opts: { width, height, dpr, background? }
   */
  function renderDrawing(canvas, drawing, opts) {
    if (!canvas || typeof canvas.getContext !== 'function') return false;
    opts = opts || {};

    var strokes = Array.isArray(drawing) ? sanitizeStrokes(drawing) : drawingToStrokes(drawing);

    var cw = toFinite(opts.width);
    var ch = toFinite(opts.height);
    if (!(cw > 0)) cw = 0;
    if (!(ch > 0)) ch = 0;
    if (cw && !ch) ch = cw * 3 / 4;
    if (ch && !cw) cw = ch * 4 / 3;
    if (!cw || !ch) {
      var rect = null;
      try { if (canvas.getBoundingClientRect) rect = canvas.getBoundingClientRect(); } catch (err) { rect = null; }
      if (rect && rect.width > 0 && rect.height > 0) {
        cw = rect.width;
        ch = rect.height;
      } else {
        cw = toFinite(canvas.clientWidth);
        ch = toFinite(canvas.clientHeight);
        if (!(cw > 0) || !(ch > 0)) return false;
      }
    }

    var ratio = effectiveDpr(opts.dpr);
    var bw = Math.max(1, Math.round(cw * ratio));
    var bh = Math.max(1, Math.round(ch * ratio));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    var ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var bg = opts.background !== undefined ? opts.background : opts.bg;
    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (!strokes.length) return false;
    var done = drawStrokes(ctx, strokes, { x: 0, y: 0, w: canvas.width, h: canvas.height });
    return done > 0;
  }

  function makeThumbnail(canvas, drawing, opts) {
    return renderDrawing(canvas, drawing, opts);
  }

  /**
   * drawDrawingToCanvas(ctx, drawing, rect, opts) → boolean
   * 长图合成用：在目标 2D canvas 的 rect = {x,y,w,h} 区域画纸张底色（默认 #fbf4e4）+ 画作，
   * 裁剪到 rect；可选边框。无 DPR 处理。
   * opts: { bg/background, border, borderWidth, borderColor }
   *   border: true | number(宽度) | string(颜色)；borderWidth 也可单独给出。
   * drawing 为 null/非法时只画纸张底色。
   */
  function drawDrawingToCanvas(ctx, drawing, rect, opts) {
    if (!ctx || !rect) return false;
    var x = toFinite(rect.x);
    var y = toFinite(rect.y);
    var w = toFinite(rect.w !== undefined ? rect.w : rect.width);
    var h = toFinite(rect.h !== undefined ? rect.h : rect.height);
    if (!isFinite(x)) x = 0;
    if (!isFinite(y)) y = 0;
    if (!(w > 0) || !(h > 0)) return false;

    if (typeof opts === 'boolean' || typeof opts === 'number' || typeof opts === 'string') {
      opts = { border: opts };
    }
    opts = opts || {};

    var strokes = Array.isArray(drawing) ? sanitizeStrokes(drawing) : drawingToStrokes(drawing);
    var bg = opts.bg !== undefined ? opts.bg : (opts.background !== undefined ? opts.background : PAPER_BG);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
    }
    if (strokes.length) {
      drawStrokes(ctx, strokes, { x: x, y: y, w: w, h: h });
    }

    // 可选边框（画在 rect 内部，保持裁剪内）
    var bw = 0;
    var bc = opts.borderColor || DEFAULT_BORDER_COLOR;
    var optBw = toFinite(opts.borderWidth);
    if (opts.border === true) {
      bw = optBw > 0 ? optBw : DEFAULT_BORDER_WIDTH;
    } else if (typeof opts.border === 'number') {
      bw = opts.border > 0 ? opts.border : 0;
    } else if (typeof opts.border === 'string') {
      bc = opts.border;
      bw = optBw > 0 ? optBw : DEFAULT_BORDER_WIDTH;
    } else if (optBw > 0) {
      bw = optBw;
    }
    if (bw > 0) {
      ctx.lineWidth = bw;
      ctx.strokeStyle = bc;
      ctx.strokeRect(x + bw / 2, y + bw / 2, Math.max(0, w - bw), Math.max(0, h - bw));
    }
    ctx.restore();
    return true;
  }

  /* ------------------------------------------------------------------ *
   * 交互式编辑器 create(opts)
   * ------------------------------------------------------------------ */

  /**
   * create(opts)
   * 双画布模式：opts = { base, draft, onDraftChange?, onHistory? }
   *   base 画已提交笔画；draft 画当前进行中笔画并接收指针事件（两者由调用方叠放）。
   * 单画布模式：只给 opts.canvas（或只给 base/draft 之一）→ 全部笔画与实时笔画画在同一画布。
   *
   * 工具栏共享状态：_tool = { color: 0..11, widthIdx: 0..3, eraser: false }
   *   （画笔/橡皮各自记住粗细由界面层负责：切橡皮时 setWidthIdx(橡皮档)，切回时 setWidthIdx(画笔档)）
   * 颜色/粗细切换只影响新笔画（进行中的笔画保持落笔时的颜色与粗细）。
   */
  function create(opts) {
    opts = opts || {};

    var base, draft;
    if (opts.base && opts.draft && opts.base !== opts.draft &&
        typeof opts.base.getContext === 'function' && typeof opts.draft.getContext === 'function') {
      base = opts.base;
      draft = opts.draft;
    } else {
      var only = opts.canvas || opts.base || opts.draft;
      if (!only || typeof only.getContext !== 'function') {
        throw new Error('CQCanvas.create: base/draft (or canvas) canvas required');
      }
      base = only;
      draft = only;
    }
    var single = base === draft;
    var baseCtx = base.getContext('2d');
    var draftCtx = single ? baseCtx : draft.getContext('2d');
    if (!baseCtx || !draftCtx) throw new Error('CQCanvas.create: 2d context unavailable');

    var onDraftChange = typeof opts.onDraftChange === 'function' ? opts.onDraftChange : null;
    var onHistory = typeof opts.onHistory === 'function' ? opts.onHistory : null;

    var _strokes = [];     // 已提交笔画（编辑器格式）
    var _undo = [];        // 撤销栈：快照数组（每项为笔画数组）
    var _undone = [];      // 重做栈：快照数组（每项为笔画数组）
    var _current = null;   // 进行中笔画 { c, w, points }
    var _drawing = false;
    var _pointerId = null;
    var _minDist2 = PEN_MIN_DIST * PEN_MIN_DIST;
    var _tool = { color: 0, widthIdx: DEFAULT_WIDTH_IDX, eraser: false };
    var _canDraw = !!opts.canDraw;
    var _sizeChanged = false;
    var _destroyed = false;
    var _ro = null;

    try {
      if (draft.style) draft.style.touchAction = 'none';
    } catch (err) { /* ignore */ }

    /* ---------------- 提示回调 ---------------- */

    function emitDraft() {
      if (onDraftChange) onDraftChange(cloneStrokes(_strokes));
    }

    function emitHistory() {
      if (onHistory) onHistory({ canUndo: _undo.length > 0, canRedo: _undone.length > 0 });
    }

    /* ---------------- 尺寸与绘制 ---------------- */

    function dpr() {
      return effectiveDpr();
    }

    function getRect() {
      var r = null;
      try { if (draft.getBoundingClientRect) r = draft.getBoundingClientRect(); } catch (err) { r = null; }
      if (r && r.width > 0 && r.height > 0) return r;
      if (!single) {
        try { r = base.getBoundingClientRect ? base.getBoundingClientRect() : null; } catch (err2) { r = null; }
        if (r && r.width > 0 && r.height > 0) return r;
      }
      var cw = draft.clientWidth || 0;
      var ch = draft.clientHeight || 0;
      if (cw > 0 && ch > 0) return { left: 0, top: 0, width: cw, height: ch, right: cw, bottom: ch };
      return r || null;
    }

    function ensureSize() {
      _sizeChanged = false;
      var r = getRect();
      var cw = r && r.width > 0 ? r.width : 0;
      var ch = r && r.height > 0 ? r.height : 0;
      if (!(cw > 0) || !(ch > 0)) return false;
      var ratio = dpr();
      var bw = Math.max(1, Math.round(cw * ratio));
      var bh = Math.max(1, Math.round(ch * ratio));
      if (base.width !== bw || base.height !== bh) {
        base.width = bw;
        base.height = bh;
        _sizeChanged = true;
      }
      if (!single && (draft.width !== bw || draft.height !== bh)) {
        draft.width = bw;
        draft.height = bh;
        _sizeChanged = true;
      }
      return true;
    }

    function paintBaseNow() {
      baseCtx.setTransform(1, 0, 0, 1, 0, 0);
      baseCtx.clearRect(0, 0, base.width, base.height);
      if (_strokes.length) drawStrokes(baseCtx, _strokes, { x: 0, y: 0, w: base.width, h: base.height });
    }

    function paintDraftNow() {
      if (single) { paintSingleNow(); return; }
      draftCtx.setTransform(1, 0, 0, 1, 0, 0);
      draftCtx.clearRect(0, 0, draft.width, draft.height);
      if (_current) drawStrokes(draftCtx, [_current], { x: 0, y: 0, w: draft.width, h: draft.height });
    }

    function paintSingleNow() {
      baseCtx.setTransform(1, 0, 0, 1, 0, 0);
      baseCtx.clearRect(0, 0, base.width, base.height);
      if (_strokes.length) drawStrokes(baseCtx, _strokes, { x: 0, y: 0, w: base.width, h: base.height });
      if (_current) drawStrokes(baseCtx, [_current], { x: 0, y: 0, w: base.width, h: base.height });
    }

    function paintAllNow() {
      if (single) { paintSingleNow(); return; }
      paintBaseNow();
      paintDraftNow();
    }

    function repaintAll() {
      if (_destroyed) return false;
      if (!ensureSize()) return false;
      paintAllNow();
      return true;
    }

    // 指针移动时：双画布只重绘 draft 层；单画布或尺寸变化时整体重绘
    function repaintLive() {
      if (_destroyed) return;
      if (!ensureSize()) return;
      if (single || _sizeChanged) { paintAllNow(); return; }
      paintDraftNow();
    }

    /* ---------------- 笔画与历史 ---------------- */

    function getTool() {
      return { color: _tool.color, widthIdx: _tool.widthIdx, eraser: _tool.eraser };
    }

    function setToolInternal(tool) {
      tool = tool || {};
      if (tool.color !== undefined && tool.color !== null) {
        var ci = toFinite(tool.color);
        if (ci === 12) {
          _tool.eraser = true;
        } else if (isFinite(ci)) {
          ci = Math.round(ci);
          if (ci >= 0 && ci <= 11) {
            _tool.color = ci;
            // 指定颜色但未显式给 eraser 时，视为切回画笔
            if (tool.eraser === undefined) _tool.eraser = false;
          }
        }
      }
      if (tool.eraser !== undefined) _tool.eraser = !!tool.eraser;
      var wi = tool.widthIdx !== undefined ? tool.widthIdx : tool.w;
      if (wi !== undefined && wi !== null) {
        var w = toFinite(wi);
        if (isFinite(w)) {
          w = Math.round(w);
          if (w >= 0 && w <= 3) _tool.widthIdx = w;
        }
      }
      return getTool();
    }

    function setColorInternal(i) {
      var n = toFinite(i);
      if (!isFinite(n)) return getTool();
      n = Math.round(n);
      if (n === ERASER_COLOR) return setToolInternal({ eraser: true });
      if (n >= 0 && n <= 11) return setToolInternal({ color: n, eraser: false });
      return getTool();
    }

    function setWidthIdxInternal(i) {
      var n = toFinite(i);
      if (!isFinite(n)) return getTool();
      n = Math.round(n);
      if (n >= 0 && n <= 3) return setToolInternal({ widthIdx: n });
      return getTool();
    }

    function appendPoint(p) {
      if (!p || !_current) return false;
      var pts = _current.points;
      var last = pts[pts.length - 1];
      if (last) {
        var dx = p[0] - last[0];
        var dy = p[1] - last[1];
        if (dx * dx + dy * dy < _minDist2) return false;
      }
      pts.push(p);
      // 防止超长原始采样拖慢实时渲染
      if (pts.length > MAX_RAW_POINTS) {
        _current.points = simplifyPoints(pts, RAW_SIMPLIFY_TO);
      }
      return true;
    }

    function toLogical(e) {
      if (!e) return null;
      var r = getRect();
      if (!r || !(r.width > 0) || !(r.height > 0)) return null;
      var x = Math.round((e.clientX - r.left) * LOGICAL / r.width);
      var y = Math.round((e.clientY - r.top) * LOGICAL / r.height);
      return [clampCoord(x), clampCoord(y)];
    }

    function releaseCapture(pid) {
      if (pid === null || pid === undefined) return;
      try { if (draft.releasePointerCapture) draft.releasePointerCapture(pid); } catch (err) { /* ignore */ }
    }

    // 丢弃进行中的笔画（不改动已提交内容与历史）
    function abortStroke() {
      if (!_drawing) { _current = null; return; }
      _drawing = false;
      var pid = _pointerId;
      _pointerId = null;
      _current = null;
      releaseCapture(pid);
    }

    // 结束当前指针笔画；cancelled=true 丢弃，否则提交（单点自动扩展为 2 点）
    function finishStroke(cancelled) {
      if (!_drawing) return false;
      _drawing = false;
      var pid = _pointerId;
      _pointerId = null;
      releaseCapture(pid);
      var cur = _current;
      _current = null;

      if (cancelled || !cur || !cur.points || !cur.points.length) {
        repaintLive();
        return false;
      }
      if (cur.points.length === 1) {
        // 单点（点按）→ 自动补相邻 1 像素，保证有效（2 点）
        var p = cur.points[0];
        var x2 = p[0] < MAX_COORD ? p[0] + 1 : p[0] - 1;
        cur.points.push([x2, p[1]]);
      }
      _undo.push(cloneStrokes(_strokes));
      _strokes.push({ c: cur.c, w: cur.w, points: cur.points });
      _undone = [];
      repaintAll();
      emitDraft();
      emitHistory();
      return true;
    }

    /* ---------------- 指针事件 ---------------- */

    function onDown(e) {
      if (_destroyed || !_canDraw || _drawing) return;
      if (e.isPrimary === false) return;
      if (e.pointerType !== 'touch' && e.button !== undefined && e.button !== 0) return;
      var p = toLogical(e);
      if (!p) return;
      if (e.preventDefault) e.preventDefault();

      var eraser = !!_tool.eraser;
      var c = eraser ? ERASER_COLOR : _tool.color;
      var w = _tool.widthIdx;
      var th = eraser ? ERASER_MIN_DIST : PEN_MIN_DIST;
      _minDist2 = th * th;

      _current = { c: c, w: w, points: [p] };
      _drawing = true;
      _pointerId = e.pointerId;
      if (_pointerId !== undefined && _pointerId !== null) {
        try { if (draft.setPointerCapture) draft.setPointerCapture(_pointerId); } catch (err) { /* ignore */ }
      }
      repaintLive();
    }

    function onMove(e) {
      if (_destroyed || !_drawing) return;
      if (e.pointerId !== _pointerId) return;
      if (e.preventDefault) e.preventDefault();

      var evs = null;
      try {
        if (typeof e.getCoalescedEvents === 'function') evs = e.getCoalescedEvents();
      } catch (err) { evs = null; }

      var changed = false;
      if (evs && evs.length) {
        for (var i = 0; i < evs.length; i++) {
          var cp = toLogical(evs[i]);
          if (cp && appendPoint(cp)) changed = true;
        }
      }
      var pe = toLogical(e);
      if (pe && appendPoint(pe)) changed = true;
      if (changed) repaintLive();
    }

    function onUp(e) {
      if (!_drawing || e.pointerId !== _pointerId) return;
      if (e.preventDefault) e.preventDefault();
      var p = toLogical(e);
      if (p) appendPoint(p);
      finishStroke(false);
    }

    function onCancel(e) {
      if (!_drawing || e.pointerId !== _pointerId) return;
      finishStroke(true);
    }

    function onLostCapture(e) {
      if (!_drawing || e.pointerId !== _pointerId) return;
      // 指针捕获意外丢失：结束当前笔画并保留已画内容
      finishStroke(false);
    }

    function onLeave(e) {
      if (!_drawing || e.pointerId !== _pointerId) return;
      var captured = false;
      try {
        if (draft.hasPointerCapture && _pointerId !== null && _pointerId !== undefined) {
          captured = !!draft.hasPointerCapture(_pointerId);
        }
      } catch (err) { captured = false; }
      // 仍被捕获时离开画布继续绘制（端点钳到边缘）；未捕获则结束当前笔画
      if (!captured) finishStroke(false);
    }

    function onTouch(e) {
      if (!_drawing) return;
      if (e.cancelable && e.preventDefault) e.preventDefault();
    }

    function onContext(e) {
      if (!_canDraw) return;
      if (e.preventDefault) e.preventDefault();
      else e.returnValue = false;
    }

    function onWinResize() {
      repaintAll();
    }

    /* ---------------- 视图/草稿 API ---------------- */

    function applyCanDraw(v) {
      _canDraw = !!v;
      if (!_canDraw && (_drawing || _current)) {
        abortStroke();
        repaintAll();
      }
    }

    function loadStrokesInternal(input, notify) {
      abortStroke();
      _strokes = sanitizeStrokes(input);
      _undo = [];
      _undone = [];
      repaintAll();
      if (notify) {
        emitDraft();
        emitHistory();
      }
      return true;
    }

    function normalizeUndone(undone) {
      var out = [];
      if (!Array.isArray(undone)) return out;
      for (var i = 0; i < undone.length; i++) {
        var u = undone[i];
        if (Array.isArray(u)) {
          out.push(sanitizeStrokes(u));
        } else if (u && typeof u === 'object' && Array.isArray(u.points)) {
          out.push(sanitizeStrokes([u]));
        }
      }
      return out;
    }

    function loadDraftStateInternal(state, notify) {
      state = state || {};
      abortStroke();
      _strokes = sanitizeStrokes(state.strokes);
      _undone = normalizeUndone(state.undone);
      _undo = [];
      repaintAll();
      if (notify) {
        emitDraft();
        emitHistory();
      }
      return true;
    }

    function undo() {
      if (_drawing || _current) finishStroke(false);
      if (!_undo.length) return false;
      _undone.push(cloneStrokes(_strokes));
      _strokes = _undo.pop();
      repaintAll();
      emitDraft();
      emitHistory();
      return true;
    }

    function redo() {
      if (!_undone.length) return false;
      if (_drawing || _current) abortStroke();
      _undo.push(cloneStrokes(_strokes));
      _strokes = _undone.pop();
      repaintAll();
      emitDraft();
      emitHistory();
      return true;
    }

    function clearAll() {
      if (_drawing || _current) finishStroke(false);
      if (!_strokes.length) return false;
      _undo.push(cloneStrokes(_strokes));
      _strokes = [];
      _undone = [];
      repaintAll();
      emitDraft();
      emitHistory();
      return true;
    }

    function getStrokes() {
      if (_drawing || _current) finishStroke(false);
      return cloneStrokes(_strokes);
    }

    function hasStrokes() {
      return _strokes.length > 0 || !!(_current && _current.points && _current.points.length > 0);
    }

    function getDraftState() {
      return { strokes: cloneStrokes(_strokes), undone: cloneUndone(_undone) };
    }

    function setView(view) {
      view = view || {};
      if (view.canDraw !== undefined) applyCanDraw(!!view.canDraw);
      if (view.strokes !== undefined && view.strokes !== null) {
        var incoming = sanitizeStrokes(view.strokes);
        if (view.resetHistory === true) {
          abortStroke();
          _strokes = incoming;
          _undo = [];
          _undone = [];
          repaintAll();
          emitDraft();
          emitHistory();
          return { canDraw: _canDraw, hasStrokes: hasStrokes(), strokes: cloneStrokes(_strokes) };
        }
        if (!_drawing && !_current && !strokesEqual(_strokes, incoming)) {
          _strokes = incoming;
          // 默认：笔画确实变化时重置撤销/重做；resetHistory:false 时保留历史
          if (view.resetHistory !== false) {
            _undo = [];
            _undone = [];
          }
          repaintAll();
          emitDraft();
          emitHistory();
          return { canDraw: _canDraw, hasStrokes: hasStrokes(), strokes: cloneStrokes(_strokes) };
        }
      }
      repaintAll();
      return { canDraw: _canDraw, hasStrokes: hasStrokes(), strokes: cloneStrokes(_strokes) };
    }

    function destroy() {
      if (_destroyed) return;
      abortStroke();
      _destroyed = true;
      if (_ro) {
        try { _ro.disconnect(); } catch (err) { /* ignore */ }
        _ro = null;
      }
      if (root && root.removeEventListener) root.removeEventListener('resize', onWinResize);
      var t = draft;
      try {
        t.removeEventListener('pointerdown', onDown);
        t.removeEventListener('pointermove', onMove);
        t.removeEventListener('pointerup', onUp);
        t.removeEventListener('pointercancel', onCancel);
        t.removeEventListener('pointerleave', onLeave);
        t.removeEventListener('lostpointercapture', onLostCapture);
        t.removeEventListener('touchstart', onTouch);
        t.removeEventListener('touchmove', onTouch);
        t.removeEventListener('contextmenu', onContext);
      } catch (err) { /* ignore */ }
    }

    /* ---------------- 绑定与首帧 ---------------- */

    if (opts.tool) setToolInternal(opts.tool);

    draft.addEventListener('pointerdown', onDown);
    draft.addEventListener('pointermove', onMove);
    draft.addEventListener('pointerup', onUp);
    draft.addEventListener('pointercancel', onCancel);
    draft.addEventListener('pointerleave', onLeave);
    draft.addEventListener('lostpointercapture', onLostCapture);
    draft.addEventListener('touchstart', onTouch, { passive: false });
    draft.addEventListener('touchmove', onTouch, { passive: false });
    draft.addEventListener('contextmenu', onContext);

    if (root && typeof root.ResizeObserver === 'function') {
      _ro = new root.ResizeObserver(function () { repaintAll(); });
      try { _ro.observe(draft); } catch (err) { /* ignore */ }
      if (!single) {
        try { _ro.observe(base); } catch (err2) { /* ignore */ }
      }
    }
    if (root && root.addEventListener) root.addEventListener('resize', onWinResize);

    // 首帧
    repaintAll();

    return {
      setView: setView,
      loadStrokes: function (strokes) { return loadStrokesInternal(strokes, true); },
      setCanDraw: function (v) { applyCanDraw(v); return _canDraw; },
      setTool: setToolInternal,
      setPen: setToolInternal, // 别名
      setColor: setColorInternal,
      setWidthIdx: setWidthIdxInternal,
      getTool: getTool,
      undo: undo,
      redo: redo,
      canUndo: function () { return _undo.length > 0; },
      canRedo: function () { return _undone.length > 0; },
      clearAll: clearAll,
      getStrokes: getStrokes,
      hasStrokes: hasStrokes,
      exportDrawing: function () { return exportDrawing(getStrokes()); },
      getDraftState: getDraftState,
      loadDraftState: function (state) { return loadDraftStateInternal(state, true); },
      resize: function () { return repaintAll(); },
      isDrawing: function () { return _drawing; },
      cancelStroke: function () {
        if (_drawing || _current) {
          abortStroke();
          repaintLive();
        }
      },
      destroy: destroy
    };
  }

  /* ------------------------------------------------------------------ *
   * 导出
   * ------------------------------------------------------------------ */

  return {
    // 常量
    SIZE: SIZE,
    W: W,
    H: H,
    LOGICAL: LOGICAL,
    MAX_COORD: MAX_COORD,
    COLORS: COLORS,
    ERASER_COLOR: ERASER_COLOR,
    ERASER_INDEX: ERASER_INDEX,
    PEN_WIDTHS: PEN_WIDTHS,
    ERASER_WIDTHS: ERASER_WIDTHS,
    WIDTHS: PEN_WIDTHS,
    MAX_STROKE_POINTS: MAX_STROKE_POINTS,
    MAX_STROKES: MAX_STROKES,
    MAX_TOTAL_POINTS: MAX_TOTAL_POINTS,
    MIN_STROKE_POINTS: MIN_STROKE_POINTS,
    DPR_CAP: DPR_CAP,
    PAPER_BG: PAPER_BG,
    PEN_MIN_DIST: PEN_MIN_DIST,
    ERASER_MIN_DIST: ERASER_MIN_DIST,
    LIMITS: {
      maxStrokePoints: MAX_STROKE_POINTS,
      maxStrokes: MAX_STROKES,
      maxTotalPoints: MAX_TOTAL_POINTS,
      minStrokePoints: MIN_STROKE_POINTS
    },

    // 工具
    clampCoord: clampCoord,
    widthFor: widthFor,
    colorFor: colorFor,

    // 编码 / 校验 / 转换
    encodePoints: encodePoints,
    decodePoints: decodePoints,
    validateDrawing: validateDrawing,
    sanitizeStrokes: sanitizeStrokes,
    simplifyPoints: simplifyPoints,
    drawingToStrokes: drawingToStrokes,
    exportDrawing: exportDrawing,
    drawingToDrawing: exportDrawing,

    // 渲染
    drawStrokes: drawStrokes,
    renderDrawing: renderDrawing,
    makeThumbnail: makeThumbnail,
    drawDrawingToCanvas: drawDrawingToCanvas,

    // 编辑器
    create: create
  };
});
