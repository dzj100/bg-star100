/* ============================================================
   《方鸟》渲染层 · three.js r159（UMD 经典脚本，双击 file:// 可玩）
   只读 game.js 状态，负责场景、卡牌、布局、拾取与动画；
   不做任何规则判断。
   ============================================================ */
const THREE = window.THREE;

const CB = window.CuBirds;
const AI = window.CuBirdsAI;
const SPECIES = CB.SPECIES;

const SAVE_KEY = 'cubirds-save-v1';
const STATS_KEY = 'cubirds-stats-v1';
const FAST = /[?&]fast=1/.test(location.search) ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const DUR = FAST ? 0 : 420;
/* 重发演出节奏：弃牌飞行 → 停顿 → 轮转发牌（每人一张一圈） */
const DEAL_DISCARD = 460, DEAL_PAUSE = 180, DEAL_STAGGER = 55, DEAL_FLY = 340;
const LOW = (navigator.deviceMemory && navigator.deviceMemory <= 2) ||
  Math.min(window.screen.width, window.screen.height) < 380;

const CW = 0.68, CH = 0.94, TH = 0.03;
const ROW_Z = [-0.92, 0.3, 1.55, 2.8];
const HAND_Z = 4.55;
const OPP_Z = -2.6;
const PILE_DRAW = { x: -3.7, z: -1.7 };
const PILE_DISC = { x: 3.7, z: -1.7 };
const AI_NAMES = ['鸮鸮', '喜子', '知知', '苇苇'];

const $ = id => document.getElementById(id);
const el = {
  landing: $('screen-landing'), game: $('screen-game'), stage: $('stage'),
  round: $('hud-round'), draw: $('hud-draw'), discard: $('hud-discard'),
  banner: $('turn-banner'), seats: $('seats'), actionbar: $('actionbar'),
  toast: $('toast'), rotate: $('rotate-hint'),
  band: $('redeal-band'), bandText: $('redeal-band-text'),
  result: $('result'), resultTitle: $('result-title'), resultSub: $('result-sub'),
  resultStats: $('result-stats'), menu: $('menu'), rules: $('rules'),
  flock: $('flock-chooser'), flockList: $('flock-list'),
  btnStart: $('btn-start'), btnContinue: $('btn-continue'), btnFit: $('btn-fit')
};

/* ---------------- 状态 / 会话 ---------------- */
let S = null;
let humanSeat = 0;
let selectedSpecies = null;
let playerCount = 2;
let aiGen = 0;
let resultShown = false;
let lastToastSeq = -1;
let toastTimer = 0;

/* ---------------- Three 场景 ---------------- */
let renderer, scene, camera, raycaster;
const pointer = new THREE.Vector2();
const cardMap = new Map();      // cardId -> { g, front, back }
const ghostList = [];           // 8 个放置位
const rowInfo = [];             // 每行 { step, x0 }
let cardLayer, ghostLayer, oppLayer, collectionLayer;
let colBoxGeo, colPlaneGeo;
let maxAniso = 1;

/* ---------------- 程序化贴图 ---------------- */
function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (amt >= 0) { r += (255 - r) * amt; g += (255 - g) * amt; b += (255 - b) * amt; }
  else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
  const h = v => Math.round(clamp01(v / 255) * 255).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
const CJK = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif';

/* ---------- 卡面插画：低多边形扁平矢量（对齐官方卡面风格） ---------- */
const INK = '#22241F';
const CREAM = '#F6F2E7';

function poly(g, pts, fill) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
function ell(g, x, y, rx, ry, rot, fill) {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
  g.fillStyle = fill; g.fill();
}
function circ(g, x, y, r, fill) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill; g.fill();
}

/* 巨嘴鸟：对齐官方卡面——直立黑身、白面颊与纵向胸带、黄底红尖大喙、双脚抓铁丝 */
function drawToucan(g) {
  /* 尾羽（垂在身体左后侧） */
  poly(g, [[-48, 46], [-14, 62], [-18, 168], [-60, 178]], '#20262B');
  poly(g, [[-40, 80], [-20, 88], [-24, 158], [-50, 166]], '#12171B');
  /* 腿（藏在腹下，短而稳地抓在铁丝上） */
  g.strokeStyle = '#7C8B99'; g.lineWidth = 10; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-2, 116); g.lineTo(-8, 150); g.lineTo(-8, 184);
  g.moveTo(30, 114); g.lineTo(34, 148); g.lineTo(30, 184);
  g.stroke();
  /* 身体：左暗右亮的折面 */
  poly(g, [[0, -78], [30, -84], [58, -16], [58, 56], [34, 118], [-14, 126], [-46, 96], [-52, 24], [-44, -40]], '#252B31');
  poly(g, [[-44, -40], [-52, 24], [-46, 96], [-14, 126], [2, 84], [-4, 0], [-8, -64]], '#171D21');
  /* 收拢的右翼 */
  poly(g, [[40, -58], [60, -10], [58, 60], [40, 104], [28, 64], [36, 0]], '#1B2126');
  g.strokeStyle = '#3A434B'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(48, -34); g.lineTo(38, 40); g.moveTo(53, 8); g.lineTo(44, 80); g.stroke();
  /* 白色纵向胸带 */
  poly(g, [[18, -80], [38, -70], [44, 30], [32, 104], [8, 112], [2, 30], [4, -34]], CREAM);
  /* 头部（深色方块，右侧为白色面颊） */
  poly(g, [[-36, -176], [12, -180], [36, -150], [40, -100], [24, -78], [-8, -72], [-36, -96], [-48, -136]], '#20262B');
  poly(g, [[-36, -176], [-12, -150], [-16, -96], [-36, -96], [-48, -136]], '#171D21');
  poly(g, [[-24, -172], [4, -176], [10, -162], [-18, -158]], '#2E373F');
  poly(g, [[2, -162], [30, -150], [34, -104], [20, -82], [0, -88], [-4, -134]], CREAM);
  circ(g, 16, -130, 5, INK);
  /* 大喙：以基部为轴略向下倾，黄色主面 + 红色尖端 + 下缘阴影 */
  g.save();
  g.translate(30, -130); g.rotate(0.055); g.translate(-30, 130);
  poly(g, [[26, -162], [126, -158], [172, -134], [176, -106], [156, -86], [92, -92], [36, -102], [24, -130]], '#F5B62E');
  poly(g, [[122, -158], [172, -134], [176, -106], [158, -88], [122, -92]], '#E8452F');
  poly(g, [[26, -120], [92, -112], [150, -100], [156, -88], [92, -92], [36, -102]], '#D9951F');
  g.strokeStyle = '#1B1F22'; g.lineWidth = 3.5; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(30, -104); g.lineTo(152, -94); g.stroke();
  circ(g, 50, -146, 3, '#B47E18');
  g.restore();
  /* 抓握铁丝的三趾 */
  g.strokeStyle = '#5D6B77'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-24, 189); g.lineTo(-2, 191);
  g.moveTo(-8, 185); g.lineTo(-13, 197);
  g.moveTo(14, 189); g.lineTo(40, 191);
  g.moveTo(30, 185); g.lineTo(25, 197);
  g.stroke();
}

/* 火烈鸟：折纸粉身 + 折线长颈 + 白脸黑喙 */
function drawFlamingo(g) {
  g.strokeStyle = '#C9A7B4'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(2, 100); g.lineTo(-4, 158); g.lineTo(-8, 186);
  g.moveTo(30, 96); g.lineTo(36, 152); g.lineTo(42, 184);
  g.stroke();
  g.lineJoin = 'bevel'; g.lineCap = 'butt';
  g.strokeStyle = '#D96F9B'; g.lineWidth = 34;
  g.beginPath(); g.moveTo(8, 66); g.lineTo(-28, -30); g.lineTo(12, -102); g.lineTo(2, -136); g.stroke();
  g.strokeStyle = '#F49FC0'; g.lineWidth = 24;
  g.beginPath(); g.moveTo(8, 66); g.lineTo(-28, -30); g.lineTo(12, -102); g.lineTo(2, -136); g.stroke();
  ell(g, 0, -148, 30, 23, -0.12, '#F6F2E7');
  circ(g, 10, -156, 5, INK);
  poly(g, [[-20, -158], [-70, -146], [-20, -128]], '#1F1F1F');
  poly(g, [[-20, -150], [-52, -145], [-20, -138]], '#3A3A3A');
  poly(g, [[-36, 69], [-76, 81], [-66, 99], [-28, 91]], '#E57FA7');
  poly(g, [[-42, 31], [14, 7], [66, 35], [62, 107], [4, 125], [-42, 95]], '#F49FC0');
  poly(g, [[-42, 31], [-10, 19], [-6, 97], [-42, 95]], '#E57FA7');
  poly(g, [[-10, 19], [28, 15], [34, 89], [-6, 97]], '#F8B7D0');
  poly(g, [[-34, 73], [2, 57], [50, 73], [46, 95], [2, 111], [-34, 95]], '#F7B0CC');
  g.strokeStyle = '#D96F9B'; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-22, 45); g.lineTo(18, 31); g.lineTo(52, 49);
  g.moveTo(-30, 85); g.lineTo(6, 69); g.lineTo(42, 85);
  g.stroke();
}

/* 猫头鹰：奶油方身 + 橙色头冠 */
function drawOwl(g) {
  roundRect(g, -74, -42, 148, 172, 48); g.fillStyle = '#F4EDDB'; g.fill();
  roundRect(g, -72, -128, 144, 74, 30); g.fillStyle = '#E29B3F'; g.fill();
  roundRect(g, 48, -34, 44, 146, 20); g.fillStyle = '#DE9537'; g.fill();
  g.strokeStyle = '#C47F27'; g.lineWidth = 4;
  [-6, 28, 62].forEach(function (y) {
    g.beginPath(); g.moveTo(56, y); g.lineTo(84, y); g.stroke();
  });
  ell(g, -30, -46, 9, 12, 0, '#2B2B27');
  ell(g, 28, -46, 9, 12, 0, '#2B2B27');
  circ(g, -32, -50, 3, '#FFFFFF'); circ(g, 26, -50, 3, '#FFFFFF');
  poly(g, [[-8, -26], [10, -26], [1, -6]], '#E29B3F');
  g.strokeStyle = '#DE9537'; g.lineWidth = 8; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-22, 126); g.lineTo(-16, 182); g.moveTo(22, 126); g.lineTo(16, 182); g.stroke();
  g.strokeStyle = '#C47F27'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(-26, 182); g.lineTo(-6, 182); g.moveTo(6, 182); g.lineTo(26, 182); g.stroke();
  g.fillStyle = 'rgba(180,150,105,.35)';
  [[-40, 20], [-6, 52], [22, 16], [-20, 84]].forEach(function (p) {
    g.beginPath(); g.arc(p[0], p[1], 3, 0, Math.PI * 2); g.fill();
  });
}

/* 鹦鹉：红身白脸 + 蓝长尾 + 黄翅斑 */
function drawParrot(g) {
  poly(g, [[18, 44], [78, 74], [66, 206], [18, 188]], '#2C5AA8');
  poly(g, [[26, 60], [56, 78], [46, 198], [26, 190]], '#244A8C');
  poly(g, [[-54, -26], [-44, -96], [18, -112], [58, -74], [66, 12], [36, 76], [-22, 78], [-58, 16]], '#DE3B2E');
  poly(g, [[-54, -26], [-28, -14], [-24, 56], [-58, 18]], '#C22E24');
  circ(g, -20, -92, 44, '#DE3B2E');
  ell(g, -38, -88, 25, 30, -0.08, CREAM);
  circ(g, -42, -94, 9, '#FFFFFF');
  circ(g, -43, -94, 5, INK);
  poly(g, [[-60, -102], [-96, -94], [-64, -72]], '#9AA0A6');
  poly(g, [[-96, -94], [-106, -88], [-92, -82]], '#4A4E52');
  poly(g, [[-8, 8], [30, -4], [40, 48], [2, 60]], '#F2C23B');
  g.strokeStyle = '#9AA0A6'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-4, 74); g.lineTo(-6, 186); g.moveTo(20, 76); g.lineTo(22, 186); g.stroke();
  g.strokeStyle = '#7E8489'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-16, 186); g.lineTo(2, 186); g.moveTo(12, 186); g.lineTo(30, 186); g.stroke();
}

/* 绿头鸭：灰身绿头 + 橙扁喙 */
function drawDuck(g) {
  poly(g, [[30, 63], [78, 92], [62, 126], [16, 100]], '#6E4F3A');
  ell(g, -6, 52, 88, 56, -0.08, '#8E9297');
  poly(g, [[-94, 34], [-116, 52], [-96, 70], [-70, 58]], '#70767B');
  ell(g, 54, -38, 42, 38, 0, '#1F8C78');
  circ(g, 66, -50, 5, INK);
  poly(g, [[86, -46], [136, -40], [88, -18]], '#F0A32E');
  poly(g, [[34, -2], [74, 8], [70, 34], [30, 26]], '#F2EFE4');
  ell(g, 6, 62, 52, 34, -0.15, '#9DA1A5');
  poly(g, [[-30, 38], [18, 30], [26, 66], [-24, 74]], '#7F858A');
  g.strokeStyle = '#E58A2E'; g.lineWidth = 8; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-6, 100); g.lineTo(-10, 182); g.moveTo(30, 100); g.lineTo(34, 182); g.stroke();
  g.strokeStyle = '#C97625'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(-18, 182); g.lineTo(0, 182); g.moveTo(22, 182); g.lineTo(42, 182); g.stroke();
}

/* 喜鹊：黑白蓝 + 长斜尾 */
function drawMagpie(g) {
  poly(g, [[-58, -24], [-20, -58], [34, -34], [58, 16], [30, 62], [-30, 54], [-72, 12]], '#22262C');
  ell(g, 6, 30, 40, 34, -0.15, '#F2EFE4');
  poly(g, [[-14, -30], [30, -20], [44, 16], [2, 24]], '#2C4E8A');
  circ(g, -52, -56, 34, '#22262C');
  circ(g, -40, -62, 9, '#FFFFFF');
  circ(g, -40, -62, 5, INK);
  poly(g, [[-80, -58], [-108, -50], [-80, -42]], '#2A2D31');
  poly(g, [[16, 44], [56, 76], [128, 210], [102, 226], [8, 78]], '#24406E');
  poly(g, [[24, 54], [48, 78], [116, 200], [102, 208]], '#2F5EA8');
  g.strokeStyle = '#3A3F45'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-14, 60); g.lineTo(-18, 184); g.moveTo(12, 62); g.lineTo(10, 184); g.stroke();
  g.strokeStyle = '#24272B'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-26, 184); g.lineTo(-8, 184); g.moveTo(2, 184); g.lineTo(20, 184); g.stroke();
}

/* 知更鸟：个头小，橙头白身褐翅 */
function drawRobin(g) {
  g.strokeStyle = '#8C8577'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-10, 120); g.lineTo(-12, 184); g.moveTo(16, 120); g.lineTo(18, 184); g.stroke();
  g.strokeStyle = '#6E6154'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-20, 184); g.lineTo(-6, 184); g.moveTo(10, 184); g.lineTo(24, 184); g.stroke();
  poly(g, [[-34, 92], [-64, 104], [-56, 118], [-30, 110]], '#8F7350');
  poly(g, [[-40, 52], [0, 42], [42, 56], [46, 112], [6, 124], [-38, 112]], '#F4EFE2');
  poly(g, [[6, 46], [42, 56], [46, 112], [6, 124]], '#E6DECD');
  poly(g, [[16, 56], [54, 48], [62, 86], [48, 114], [18, 106]], '#A98A5F');
  poly(g, [[26, 66], [50, 60], [54, 86], [40, 102]], '#8F7350');
  roundRect(g, -38, -34, 76, 78, 14); g.fillStyle = '#E2703A'; g.fill();
  roundRect(g, -38, -34, 52, 32, 14); g.fillStyle = '#EE8351'; g.fill();
  g.fillStyle = '#A98A5F';
  g.beginPath(); g.moveTo(26, -30); g.lineTo(46, -16); g.lineTo(38, 12); g.lineTo(18, 4); g.closePath(); g.fill();
  roundRect(g, -34, -24, 30, 44, 6); g.fillStyle = '#F6F2E7'; g.fill();
  circ(g, -20, -2, 5, INK);
  poly(g, [[-48, -8], [-64, -3], [-48, 3]], '#6E6154');
}

/* 苇莺：细长奶油身 + 棕色顶冠 */
function drawWarbler(g) {
  poly(g, [[-14, 60], [-52, 118], [-34, 142], [6, 96]], '#A98A5F');
  ell(g, 0, 18, 40, 92, 0, '#EAD9B7');
  poly(g, [[-32, -36], [-6, -66], [8, 70], [-22, 84]], '#A98A5F');
  ell(g, 0, -76, 30, 24, 0, '#A98A5F');
  ell(g, 8, -68, 20, 18, 0, '#F1E6CB');
  circ(g, 16, -72, 5, INK);
  poly(g, [[30, -68], [56, -62], [30, -56]], '#6B5B44');
  poly(g, [[-10, 6], [12, 0], [18, 54], [-4, 60]], '#C9AE82');
  g.strokeStyle = '#B79A6C'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(16, 22); g.lineTo(22, 58); g.moveTo(8, 40); g.lineTo(13, 70); g.stroke();
  g.strokeStyle = '#8B6B4A'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-8, 106); g.lineTo(-12, 184); g.moveTo(12, 106); g.lineTo(16, 184); g.stroke();
  g.strokeStyle = '#6E5236'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-20, 184); g.lineTo(-4, 184); g.moveTo(8, 184); g.lineTo(24, 184); g.stroke();
}

/* 卡背纹章用的简约鸟形 */
function drawSimpleBird(g, color) {
  poly(g, [[-46, 6], [-104, 26], [-96, 52], [-38, 34]], color);
  ell(g, -4, 0, 64, 50, 0.08, color);
  circ(g, 48, -42, 30, color);
  poly(g, [[72, -50], [108, -40], [72, -28]], color);
  circ(g, 58, -50, 5, '#1B1B18');
}

const BIRDS = {
  toucan: drawToucan,
  flamingo: drawFlamingo,
  owl: drawOwl,
  parrot: drawParrot,
  duck: drawDuck,
  magpie: drawMagpie,
  robin: drawRobin,
  warbler: drawWarbler
};

/* 小卡标里个别小鸟按比例放大，避免显得过小 */
const TOKEN_FIT = { robin: { s: 0.5475, y: 183 } };

function cloud(g, x, y, s) {
  circ(g, x - s * 0.9, y + s * 0.2, s * 0.8, '#FFFFFF');
  circ(g, x, y - s * 0.2, s * 1.1, '#FFFFFF');
  circ(g, x + s, y + s * 0.1, s * 0.9, '#FFFFFF');
  g.fillStyle = '#FFFFFF';
  g.fillRect(x - s * 1.4, y + s * 0.2, s * 2.8, s * 0.8);
}

/* 天空 / 原野 / 木桩 / 铁丝：所有卡共用的取景 */
function paintScene(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#4BC3D6'); sky.addColorStop(1, '#8EDDE2');
  g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.62);
  const field = g.createLinearGradient(0, h * 0.58, 0, h);
  field.addColorStop(0, '#D6E87C'); field.addColorStop(0.4, '#9ED456'); field.addColorStop(1, '#5FAC3E');
  g.fillStyle = field; g.fillRect(0, h * 0.58, w, h * 0.42);
  /* 远处灌木 */
  [[64, 26], [92, 18], [452, 22], [486, 14]].forEach(function (t) {
    const bx = t[0], by = h * 0.605, s = t[1];
    poly(g, [[bx, by - s * 2.2], [bx - s, by], [bx + s, by]], '#2F7C46');
  });
  ell(g, 150, h * 0.605 + 6, 9, 6, 0, 'rgba(255,255,255,.55)');
  ell(g, 430, h * 0.615 + 8, 7, 5, 0, 'rgba(255,255,255,.45)');
  /* 云 */
  cloud(g, 96, 138, 26);
  cloud(g, 420, 222, 20);
  cloud(g, 300, 92, 13);
  /* 木桩 */
  g.fillStyle = '#8A6636'; g.fillRect(392, 372, 48, h - 372);
  g.fillStyle = '#6E4E25'; g.fillRect(422, 372, 18, h - 372);
  g.fillStyle = '#9C7743'; g.fillRect(392, 372, 10, h - 372);
  /* 铁丝 */
  g.strokeStyle = '#3C3C36'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, 520); g.lineTo(w, 516); g.stroke();
  g.strokeStyle = 'rgba(60,60,54,.5)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 574); g.lineTo(w, 570); g.stroke();
  circ(g, 416, 520, 5, '#4A4A44');
  circ(g, 416, 574, 4, '#4A4A44');
  /* 飞虫 */
  circ(g, 76, 262, 3, 'rgba(40,50,40,.45)');
  circ(g, 96, 236, 2, 'rgba(40,50,40,.35)');
}

/* 前景草叶（画在鸟腿之上） */
function drawGrass(g, w, h) {
  const blades = [[18, 120, -8], [52, 86, 6], [88, 140, -4], [118, 72, 8], [160, 110, -6],
    [196, 64, 4], [236, 96, -8], [278, 118, 6], [318, 78, -4], [352, 132, 8],
    [388, 92, -6], [430, 116, 6], [462, 76, -8], [492, 108, 4]];
  blades.forEach(function (b, i) {
    const x = b[0], bh = b[1], lean = b[2];
    g.fillStyle = i % 3 === 0 ? '#2F7B33' : i % 3 === 1 ? '#3E8F3C' : '#27692B';
    g.beginPath();
    g.moveTo(x - 9, h);
    g.quadraticCurveTo(x + lean, h - bh * 0.6, x + lean * 1.6, h - bh);
    g.quadraticCurveTo(x + lean * 0.4 + 4, h - bh * 0.55, x + 9, h);
    g.closePath(); g.fill();
  });
}

/* 左上物种小像 + 右上小鸟群/大鸟群阈值 + 左下张数 */
function cloudShape(g, cx, cy, r) {
  circ(g, cx - r * 0.8, cy + r * 0.15, r * 0.55, '#FFFFFF');
  circ(g, cx, cy - r * 0.25, r * 0.62, '#FFFFFF');
  circ(g, cx + r * 0.8, cy + r * 0.12, r * 0.55, '#FFFFFF');
  ell(g, cx, cy + r * 0.18, r * 1.05, r * 0.58, 0, '#FFFFFF');
}

function drawBadges(g, sp, w, h) {
  cloudShape(g, 76, 78, 40);
  const fn = BIRDS[sp.key];
  if (fn) {
    g.save();
    g.translate(76, 92);
    g.scale(0.14, 0.14);
    fn(g);
    g.restore();
  }
  cloudShape(g, w - 84, 78, 44);
  g.fillStyle = shade(sp.color, -0.22);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 54px ' + CJK;
  g.fillText(sp.small + '/' + sp.big, w - 84, 82);

  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.font = '800 46px ' + CJK;
  g.fillStyle = 'rgba(20,40,20,.28)';
  g.fillText(String(sp.count), 43, h - 46);
  g.fillStyle = '#FFFFFF';
  g.fillText(String(sp.count), 41, h - 48);
}

function makeFaceTexture(sp) {
  const w = 512, h = 704;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#FFFFFF';
  roundRect(g, 0, 0, w, h, 34); g.fill();

  /* 取景框内的插画 */
  g.save();
  roundRect(g, 12, 12, w - 24, h - 24, 26); g.clip();
  paintScene(g, w, h);
  g.save();
  g.translate(w / 2, 330);
  const fn = BIRDS[sp.key];
  if (fn) fn(g); else drawSimpleBird(g, sp.color);
  g.restore();
  drawGrass(g, w, h);
  g.restore();

  drawBadges(g, sp, w, h);

  g.strokeStyle = 'rgba(30,40,30,.10)'; g.lineWidth = 3;
  roundRect(g, 10.5, 10.5, w - 21, h - 21, 27); g.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/* 收藏小卡标：去掉场景、放大鸟只，右上角标注同种张数 */
function makeTokenTexture(sp, count) {
  const w = 256, h = 352;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = '#FFFFFF';
  roundRect(g, 0, 0, w, h, 26); g.fill();
  g.fillStyle = shade(sp.color, 0.62);
  roundRect(g, 9, 9, w - 18, h - 18, 20); g.fill();
  g.save();
  roundRect(g, 14, 14, w - 28, h - 28, 15); g.clip();
  g.fillStyle = sp.color;
  g.fillRect(14, h - 54, w - 28, 40);
  g.restore();
  g.strokeStyle = sp.color; g.lineWidth = 7;
  roundRect(g, 14, 14, w - 28, h - 28, 15); g.stroke();
  g.strokeStyle = shade(sp.color, -0.4); g.lineWidth = 5;
  g.beginPath(); g.moveTo(34, 284); g.lineTo(222, 284); g.stroke();
  const fit = TOKEN_FIT[sp.key] || { s: 0.58, y: 176 };
  g.save();
  g.translate(w / 2, fit.y);
  g.scale(fit.s, fit.s);
  const fn = BIRDS[sp.key];
  if (fn) fn(g); else drawSimpleBird(g, sp.color);
  g.restore();
  /* 张数徽记（左下，近端不会被手牌/牌堆遮挡） */
  circ(g, 60, 300, 44, '#FFFFFF');
  g.strokeStyle = sp.color; g.lineWidth = 6;
  g.beginPath(); g.arc(60, 300, 41, 0, Math.PI * 2); g.stroke();
  g.fillStyle = INK;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 ' + (count >= 10 ? 42 : 52) + 'px ' + CJK;
  g.fillText('×' + count, 60, 304);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

const tokenMatCache = new Map();
function tokenMatFor(sp, count) {
  const key = sp.key + ':' + count;
  let m = tokenMatCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      map: makeTokenTexture(sp, count), roughness: 0.9, alphaTest: 0.5
    });
    tokenMatCache.set(key, m);
  }
  return m;
}

function makeBackTexture() {
  const w = 512, h = 704;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = '#1C4534'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(232,196,106,.08)';
  for (let i = -h; i < w; i += 44) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.lineTo(i + h + 16, h); g.lineTo(i + 16, 0); g.closePath(); g.fill();
  }
  g.strokeStyle = 'rgba(232,196,106,.85)'; g.lineWidth = 8;
  roundRect(g, 22, 22, w - 44, h - 44, 26); g.stroke();
  g.lineWidth = 3;
  roundRect(g, 44, 44, w - 88, h - 88, 18); g.stroke();
  g.strokeStyle = 'rgba(232,196,106,.35)';
  g.beginPath(); g.arc(w / 2, h / 2, 150, 0, Math.PI * 2); g.stroke();
  g.save();
  g.translate(w / 2, h / 2 - 30);
  g.scale(1.5, 1.5);
  drawSimpleBird(g, '#C9A24C');
  g.restore();
  g.fillStyle = '#E8C46A'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 40px ' + CJK;
  g.fillText('方鸟', w / 2, h / 2 + 160);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

let sideMat, boxGeo, planeGeo, backMat, faceMats = {}, discardGroup, discardTop, turnGlow;

/* 当前回合玩家的区域光圈：圆角矩形柔光衬圈（SDF 绘制，线宽不随缩放变形） */
function createTurnGlowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uHalf: { value: new THREE.Vector2(1, 0.5) },
      uPad: { value: 0.6 },
      uRadius: { value: 0.4 },
      uOpacity: { value: 0.9 },
      uColor: { value: new THREE.Color(0xFFF0CE) }
    },
    vertexShader: [
      'varying vec2 vUv;',
      'void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
    ].join('\n'),
    fragmentShader: [
      'varying vec2 vUv;',
      'uniform vec2 uHalf;',
      'uniform float uPad;',
      'uniform float uRadius;',
      'uniform float uOpacity;',
      'uniform vec3 uColor;',
      'float sdRoundBox(vec2 p, vec2 b, float r){',
      '  vec2 q = abs(p) - b + r;',
      '  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;',
      '}',
      'void main(){',
      '  vec2 p = (vUv - 0.5) * 2.0 * (uHalf + uPad);',
      '  float d = sdRoundBox(p, uHalf, uRadius);',
      '  float line = exp(-pow(d / 0.05, 2.0));',
      '  float halo = exp(-pow(d / 0.34, 2.0));',
      '  float fill = smoothstep(0.0, -0.55, d);',
      '  float a = line * 0.08 + halo * 0.075 + fill * 0.028;',
      '  gl_FragColor = vec4(uColor, a * uOpacity);',
      '}'
    ].join('\n')
  });
}

/* ---------------- 初始化 ---------------- */
function initThree() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 2));
  if (!LOW) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  el.stage.appendChild(renderer.domElement);
  maxAniso = renderer.capabilities.getMaxAnisotropy();

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  raycaster = new THREE.Raycaster();

  const hemi = new THREE.HemisphereLight(0xFFF6E0, 0x163326, 0.95);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xFFEAC2, 1.25);
  dir.position.set(4.5, 9.5, 6);
  dir.target.position.set(0, 0, 1);
  scene.add(dir); scene.add(dir.target);
  if (!LOW) {
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -6.5;
    dir.shadow.camera.right = 6.5;
    dir.shadow.camera.top = 6.5;
    dir.shadow.camera.bottom = -6.5;
    dir.shadow.camera.near = 0.5;
    dir.shadow.camera.far = 30;
    dir.shadow.bias = -0.0005;
  }

  // 桌面
  const wood = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 0.34, 9.2),
    new THREE.MeshStandardMaterial({ color: 0x3B2A1C, roughness: 0.85 })
  );
  wood.position.set(0, -0.2, 0.9);
  wood.receiveShadow = !LOW;
  scene.add(wood);

  const felt = new THREE.Mesh(
    new THREE.BoxGeometry(9.9, 0.3, 8.5),
    new THREE.MeshStandardMaterial({ color: 0x1E5240, roughness: 0.97 })
  );
  felt.position.set(0, -0.15, 0.9);
  felt.receiveShadow = !LOW;
  scene.add(felt);

  // 材质与几何
  sideMat = new THREE.MeshStandardMaterial({ color: 0xEFE4CB, roughness: 0.9 });
  boxGeo = new THREE.BoxGeometry(CW, TH, CH);
  planeGeo = new THREE.PlaneGeometry(CW, CH);
  backMat = new THREE.MeshStandardMaterial({ map: makeBackTexture(), roughness: 0.95 });
  SPECIES.forEach((sp, i) => {
    faceMats[i] = new THREE.MeshStandardMaterial({
      map: makeFaceTexture(sp), roughness: 0.88, alphaTest: 0.5
    });
  });

  cardLayer = new THREE.Group(); scene.add(cardLayer);
  ghostLayer = new THREE.Group(); scene.add(ghostLayer);
  oppLayer = new THREE.Group(); scene.add(oppLayer);
  collectionLayer = new THREE.Group(); scene.add(collectionLayer);
  colBoxGeo = new THREE.BoxGeometry(0.28, 0.014, 0.386);
  colPlaneGeo = new THREE.PlaneGeometry(0.28, 0.386);

  /* 当前回合玩家区域光圈（柔光衬圈，压在卡牌下方） */
  turnGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), createTurnGlowMaterial());
  turnGlow.rotation.x = -Math.PI / 2;
  turnGlow.position.y = 0.004;
  turnGlow.visible = false;
  scene.add(turnGlow);

  // 牌库：一叠牌背；弃牌堆：空时隐藏，有牌时显示最上面一张
  const pileMat = new THREE.MeshStandardMaterial({ color: 0xD9CCAF, roughness: 1 });
  const drawMats = [pileMat, pileMat, backMat, pileMat, pileMat, pileMat];
  for (let i = 0; i < 3; i++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(CW * 1.02, 0.05, CH * 1.02), drawMats);
    slab.position.set(PILE_DRAW.x, 0.025 + i * 0.052, PILE_DRAW.z);
    slab.rotation.y = (i - 1) * 0.05;
    slab.castShadow = !LOW;
    scene.add(slab);
  }

  discardGroup = new THREE.Group();
  discardGroup.position.set(PILE_DISC.x, 0, PILE_DISC.z);
  const discBase = new THREE.Mesh(new THREE.BoxGeometry(CW * 1.02, 0.06, CH * 1.02), pileMat);
  discBase.position.y = 0.03;
  discardGroup.add(discBase);
  discardTop = new THREE.Mesh(planeGeo, faceMats[0]);
  discardTop.rotation.x = -Math.PI / 2;
  discardTop.position.y = 0.072;
  discardGroup.add(discardTop);
  discardGroup.visible = false;
  scene.add(discardGroup);

  // 8 个幽灵放置位
  const gMat = new THREE.MeshBasicMaterial({
    color: 0x9CFFC4, transparent: true, opacity: 0.42,
    side: THREE.DoubleSide, depthWrite: false
  });
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 2; k++) {
      const m = new THREE.Mesh(planeGeo, gMat.clone());
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.06;
      m.visible = false;
      m.userData.slot = { row: r, side: k === 0 ? 'L' : 'R' };
      ghostLayer.add(m);
      ghostList.push(m);
    }
  }

  el.stage.addEventListener('pointerdown', onPointerDown, { passive: true });
  el.stage.addEventListener('pointermove', onPointerMove, { passive: true });
  el.stage.addEventListener('pointerup', onPointerUp, { passive: true });
  el.stage.addEventListener('pointercancel', onPointerCancel, { passive: true });
  el.stage.addEventListener('wheel', onWheel, { passive: false });
  el.stage.addEventListener('dblclick', resetView);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
  onResize();
  requestAnimationFrame(tick);
}

/* ---------------- 相机自适应 / 自由缩放 ---------------- */
const PITCH_LAND = 58 * Math.PI / 180;
const PITCH_PORT = 63 * Math.PI / 180;
const VIEW = {
  zoom: 1, min: 0.6, max: 2.8, touched: false,
  portrait: null, pitch: PITCH_LAND, baseDist: 30,
  target: new THREE.Vector3(0, 0, 0.95),
  baseTarget: new THREE.Vector3(0, 0, 0.95)
};
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function applyCamera() {
  const dir = new THREE.Vector3(0, Math.sin(VIEW.pitch), Math.cos(VIEW.pitch)).normalize();
  camera.position.copy(VIEW.target).addScaledVector(dir, VIEW.baseDist / VIEW.zoom);
  camera.lookAt(VIEW.target);
  camera.updateMatrixWorld();
}

/* 屏幕坐标 → 桌面（y=0）上的世界坐标 */
function groundPoint(clientX, clientY) {
  if (!renderer) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  const p = new THREE.Vector3();
  return raycaster.ray.intersectPlane(groundPlane, p) ? p : null;
}

function clampTarget() {
  /* 放大越多，允许平移的范围越大；任何倍率下都保留一部分桌面在视野内 */
  const z = Math.max(1, VIEW.zoom);
  const extra = 1 - 1 / z;
  const mx = (VIEW.portrait ? 2.35 : 4.2) * extra * 0.85 + 0.35;
  const mz = 3.8 * extra * 0.85 + 0.3;
  const bx = VIEW.baseTarget.x, bz = VIEW.baseTarget.z;
  VIEW.target.x = Math.max(bx - mx, Math.min(bx + mx, VIEW.target.x));
  VIEW.target.z = Math.max(bz - mz, Math.min(bz + mz, VIEW.target.z));
  VIEW.target.y = 0;
}

/* 以 (mx,my) 为中心缩放；并让 (ax,ay) 处点的世界位置尽量留在 (mx,my) 下 */
function zoomAt(nextZoom, mx, my, ax, ay) {
  const z = Math.max(VIEW.min, Math.min(VIEW.max, nextZoom));
  if (Math.abs(z - VIEW.zoom) < 0.0005) return false;
  const anchor = groundPoint(ax == null ? mx : ax, ay == null ? my : ay);
  VIEW.zoom = z;
  applyCamera();
  const now = groundPoint(mx, my);
  if (anchor && now) {
    VIEW.target.x += anchor.x - now.x;
    VIEW.target.z += anchor.z - now.z;
    clampTarget();
    applyCamera();
  }
  VIEW.touched = true;
  return true;
}

function resetView() {
  VIEW.zoom = 1;
  VIEW.target.copy(VIEW.baseTarget);
  VIEW.touched = false;
  applyCamera();
}

function fitCamera() {
  const w = el.stage.clientWidth || window.innerWidth;
  const h = el.stage.clientHeight || window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  const portrait = h > w * 1.04;
  const was = VIEW.portrait;
  VIEW.portrait = portrait;
  VIEW.pitch = portrait ? PITCH_PORT : PITCH_LAND;

  /* 竖屏裁掉两侧空桌面与角落牌堆（数量在 HUD 里），把 4 行 + 手牌撑满宽度 */
  const bx = portrait ? 2.35 : 4.2;
  const z0 = portrait ? -2.95 : -3.05;
  const z1 = portrait ? 5.15 : 5.05;
  const target = new THREE.Vector3(0, 0, portrait ? 1.2 : 0.95);
  const dir = new THREE.Vector3(0, Math.sin(VIEW.pitch), Math.cos(VIEW.pitch)).normalize();
  const pts = [];
  [-bx, bx].forEach(x => [z0, z1].forEach(z => [0, 1.0].forEach(y =>
    pts.push(new THREE.Vector3(x, y, z)))));

  const marginX = portrait ? 0.97 : 0.94;
  const marginTop = portrait ? 0.92 : 0.94;
  const marginBottom = portrait ? -0.84 : -0.78;
  let lo = 5, hi = 160;
  for (let i = 0; i < 32; i++) {
    const d = (lo + hi) / 2;
    camera.position.copy(target).addScaledVector(dir, d);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    let ok = true;
    for (let j = 0; j < pts.length; j++) {
      const v = pts[j].clone().project(camera);
      if (Math.abs(v.x) > marginX || v.y > marginTop || v.y < marginBottom) { ok = false; break; }
    }
    if (ok) hi = d; else lo = d;
  }

  VIEW.baseDist = hi;
  VIEW.baseTarget.copy(target);
  if (was !== portrait) {
    /* 换方向回到该方向的默认视角，避免缩放后构图错乱 */
    VIEW.zoom = 1;
    VIEW.touched = false;
    VIEW.target.copy(target);
  } else if (!VIEW.touched) {
    VIEW.target.copy(target);
  }
  clampTarget();
  applyCamera();
  renderer.setSize(w, h, false);
}

function onResize() {
  if (!renderer) return;
  fitCamera();
  if (S) syncScene();
}

/* ---------------- 卡牌网格 ---------------- */
function ensureCard(card) {
  let m = cardMap.get(card.id);
  if (m) return m;
  const g = new THREE.Group();
  const box = new THREE.Mesh(boxGeo, sideMat);
  box.castShadow = !LOW;
  g.add(box);
  const front = new THREE.Mesh(planeGeo, faceMats[card.s]);
  front.rotation.x = -Math.PI / 2;
  front.position.y = TH / 2 + 0.002;
  g.add(front);
  const back = new THREE.Mesh(planeGeo, backMat);
  back.rotation.x = Math.PI / 2;
  back.position.y = -TH / 2 - 0.002;
  g.add(back);
  g.userData.cardId = card.id;
  g.visible = false;
  g.position.set(0, 0.02, 0);
  cardLayer.add(g);
  m = { g, front, back };
  cardMap.set(card.id, m);
  return m;
}

function clearCards() {
  cardMap.forEach(m => {
    cardLayer.remove(m.g);
    m.g.userData.tw = null;
  });
  cardMap.clear();
  while (oppLayer.children.length) oppLayer.remove(oppLayer.children[0]);
  if (collectionLayer) {
    while (collectionLayer.children.length) collectionLayer.remove(collectionLayer.children[0]);
  }
  locIndex = null;
  shownRound = null;
  cancelDealAnim();
  selectedSpecies = null;
  ghostList.forEach(m => { m.visible = false; });
}

function tweenTo(g, x, y, z, ry, dur, arc) {
  dur = dur == null ? DUR : dur;
  g.userData.hideAtEnd = false;
  if (dur <= 0) {
    g.position.set(x, y, z);
    g.rotation.set(0, ry || 0, 0);
    g.userData.tw = null;
    return;
  }
  g.userData.tw = {
    t0: performance.now(), dur,
    fx: g.position.x, fy: g.position.y, fz: g.position.z,
    tx: x, ty: y, tz: z,
    fry: g.rotation.y, try_: ry || 0,
    arc: arc || 0
  };
}

/* 玩家位置（手牌/座位附近），供收牌动画的落点使用 */
function seatX(seat) {
  if (seat === humanSeat) return 0;
  const opps = [];
  for (let i = 0; i < S.players.length; i++) if (i !== humanSeat) opps.push(i);
  const xs = oppXs(opps.length);
  const j = opps.indexOf(seat);
  return j >= 0 ? xs[j] : 0;
}

function seatAnchor(seat) {
  if (seat === humanSeat) return { x: 0, y: 0.1, z: HAND_Z };
  return { x: seatX(seat) + 0.16, y: 0.04, z: OPP_Z };
}

/* 收藏小卡标的基座（与 rebuildCollections 使用同一套参数） */
function colAnchor(seat) {
  if (seat === humanSeat) return { x: 0, z: 3.72, step: 0.5 };
  return { x: seatX(seat), z: -2.06, step: VIEW.portrait ? 0.2 : 0.26 };
}

function collectionPos(seat, species) {
  const a = colAnchor(seat);
  const p = S.players[seat];
  const groups = {};
  p.collection.forEach(c => { groups[c.s] = 1; });
  const list = Object.keys(groups).map(Number).sort((x, y) => x - y);
  const j = Math.max(0, list.indexOf(species));
  const n = Math.max(1, list.length);
  return { x: a.x + (j - (n - 1) / 2) * a.step, y: 0.06, z: a.z };
}

/* 当前回合玩家：手牌 + 收藏区域套一圈柔光衬圈（贴合内容边界，切换时缓动） */
const GLOW_PAD = 0.6;
const glowState = { x: 0, z: 4.2, hx: 2.4, hy: 0.85, tx: 0, tz: 4.2, thx: 2.4, thy: 0.85, ready: false };

function glowTarget() {
  if (S.cur === humanSeat) {
    const slots = handSlotList();
    let handW = CW;
    if (slots.length) handW = slots[slots.length - 1].x - slots[0].x + CW;
    const kinds = new Set(S.players[humanSeat].collection.map(c => c.s)).size;
    const colW = Math.max(0, kinds - 1) * 0.5 + 0.434;
    return {
      x: 0, z: 4.24,
      hx: Math.max(1.35, Math.min(2.72, Math.max(handW, colW) / 2 + 0.28)),
      hy: 0.9
    };
  }
  const opps = [];
  for (let i = 0; i < S.players.length; i++) if (i !== humanSeat) opps.push(i);
  const xs = oppXs(opps.length);
  const cx = xs[Math.max(0, opps.indexOf(S.cur))] || 0;
  const p = S.players[S.cur];
  const shown = oppHandOverride ? oppHandOverride[S.cur] : p.hand.length;
  const cnt = Math.min(shown, 8);
  const scale = VIEW.portrait ? 1.05 : 1.2;
  const tokenW = 0.28 * scale;
  const step = VIEW.portrait ? 0.2 : 0.26;
  const kinds = new Set(p.collection.map(c => c.s)).size;
  const tokHalf = kinds ? ((kinds - 1) * step + tokenW) / 2 : 0;
  const left = Math.min(cx - 0.17, cx - tokHalf);
  const right = Math.max(cx + 0.17 + Math.max(0, cnt - 1) * 0.045, cx + tokHalf);
  const spacing = xs.length > 1 ? xs[1] - xs[0] : 0;
  const hx = Math.min(spacing ? spacing / 2 - 0.08 : 1.3, (right - left) / 2 + 0.16);
  return { x: (left + right) / 2, z: -2.22, hx: Math.max(0.55, hx), hy: 0.55 };
}

function applyTurnGlow() {
  const u = turnGlow.material.uniforms;
  u.uHalf.value.set(glowState.hx, glowState.hy);
  u.uPad.value = GLOW_PAD;
  u.uRadius.value = Math.min(0.6, glowState.hy * 0.8);
  turnGlow.position.x = glowState.x;
  turnGlow.position.z = glowState.z;
  turnGlow.scale.set((glowState.hx + GLOW_PAD) * 2, (glowState.hy + GLOW_PAD) * 2, 1);
}

function updateTurnGlow() {
  if (!turnGlow) return;
  if (!S || S.over) { turnGlow.visible = false; return; }
  turnGlow.visible = true;
  const t = glowTarget();
  if (!glowState.ready) {
    glowState.ready = true;
    glowState.x = t.x; glowState.z = t.z;
    glowState.hx = t.hx; glowState.hy = t.hy;
  }
  glowState.tx = t.x; glowState.tz = t.z;
  glowState.thx = t.hx; glowState.thy = t.hy;
  applyTurnGlow();
}

let glowPrev = 0;
function stepTurnGlow(now) {
  if (!turnGlow || !turnGlow.visible) return;
  const dt = Math.min(50, now - (glowPrev || now));
  glowPrev = now;
  const k = FAST ? 1 : 1 - Math.pow(0.84, dt / 16.7);
  glowState.x += (glowState.tx - glowState.x) * k;
  glowState.z += (glowState.tz - glowState.z) * k;
  glowState.hx += (glowState.thx - glowState.hx) * k;
  glowState.hy += (glowState.thy - glowState.hy) * k;
  applyTurnGlow();
  turnGlow.material.uniforms.uOpacity.value = FAST ? 0.95 : 0.82 + 0.18 * Math.sin(now / 560);
}

function place(g, x, y, z, ry) {
  if (!g.visible) {
    g.visible = true;
    g.position.set(x, y, z);
    g.rotation.set(0, ry || 0, 0);
    g.userData.tw = null;
    return;
  }
  g.rotation.z = 0;
  tweenTo(g, x, y, z, ry);
}

/* ---------------- 布局 ---------------- */
function rowMetrics(r) {
  const n = S.rows[r].length;
  const step = n <= 1 ? 0.72 : Math.min(0.72, 3.62 / (n - 1));
  const total = CW + step * Math.max(0, n - 1);
  return { n, step, x0: -total / 2 + CW / 2 };
}

function layoutRows() {
  for (let r = 0; r < 4; r++) {
    const info = rowMetrics(r);
    rowInfo[r] = info;
    const row = S.rows[r];
    for (let i = 0; i < row.length; i++) {
      const m = ensureCard(row[i]);
      place(m.g, info.x0 + i * info.step, 0.02 + i * 0.0007, ROW_Z[r], 0);
    }
  }
}

/* 人类手牌的槽位（与 layoutHand / 重发演出共用） */
function handSlotList() {
  const hand = S.players[humanSeat].hand.slice().sort((a, b) => a.s - b.s || a.id - b.id);
  const n = hand.length;
  const maxStep = 0.58;
  const spanCap = VIEW.portrait ? 4.0 : 4.4;
  const step = n <= 6 ? maxStep : Math.min(maxStep, spanCap / (n - 1));
  const total = CW + step * Math.max(0, n - 1);
  const x0 = -total / 2 + CW / 2;
  return hand.map((c, i) => {
    const off = i - (n - 1) / 2;
    const sel = selectedSpecies != null && c.s === selectedSpecies;
    return {
      c: c, x: x0 + i * step, y: sel ? 0.34 : 0.1,
      z: HAND_Z + Math.abs(off) * 0.015, ry: -off * 0.05
    };
  });
}

function layoutHand() {
  handSlotList().forEach(s => {
    const m = ensureCard(s.c);
    place(m.g, s.x, s.y, s.z, s.ry);
  });
}

/* 对手座位横向分布：竖屏收窄，保证不裁出画面 */
function oppXs(m) {
  if (VIEW.portrait) {
    if (m <= 1) return [0];
    if (m === 2) return [-1.2, 1.2];
    if (m === 3) return [-1.7, 0, 1.7];
    return [-1.95, -0.65, 0.65, 1.95];
  }
  return m === 1 ? [0] : m === 2 ? [-1.6, 1.6] : m === 3 ? [-2.4, 0, 2.4] : [-2.55, -0.85, 0.85, 2.55];
}

function rebuildOpponents() {
  while (oppLayer.children.length) oppLayer.remove(oppLayer.children[0]);
  const opps = [];
  for (let i = 0; i < S.players.length; i++) if (i !== humanSeat) opps.push(i);
  const xs = oppXs(opps.length);
  const mini = new THREE.BoxGeometry(0.34, 0.02, 0.46);
  opps.forEach((seat, j) => {
    const shown = oppHandOverride ? oppHandOverride[seat] : S.players[seat].hand.length;
    const cnt = Math.min(shown, 8);
    for (let k = 0; k < cnt; k++) {
      const mesh = new THREE.Mesh(mini, backMat);
      mesh.position.set(xs[j] + k * 0.045, 0.02 + k * 0.006, OPP_Z + k * 0.01);
      mesh.rotation.y = 0.04;
      oppLayer.add(mesh);
    }
  });
}

/* 收藏（成团成就）：每种鸟一张小卡标，徽记 ×N 标张数 */
function rebuildCollections() {
  while (collectionLayer.children.length) collectionLayer.remove(collectionLayer.children[0]);
  if (!S) return;
  const opps = [];
  for (let i = 0; i < S.players.length; i++) if (i !== humanSeat) opps.push(i);
  const anchor = [];
  opps.forEach((seat) => {
    anchor[seat] = colAnchor(seat);
    anchor[seat].scale = VIEW.portrait ? 1.05 : 1.2;
  });
  anchor[humanSeat] = colAnchor(humanSeat);
  anchor[humanSeat].scale = 1.55;
  S.players.forEach((p, seat) => {
    if (!p.collection.length) return;
    const a = anchor[seat];
    const groups = {};
    p.collection.forEach(c => { (groups[c.s] = groups[c.s] || []).push(c); });
    const species = Object.keys(groups).map(Number).sort((x, y) => x - y);
    const x0 = a.x - (species.length - 1) * a.step / 2;
    species.forEach((sp, j) => {
      const g = new THREE.Group();
      const box = new THREE.Mesh(colBoxGeo, sideMat);
      box.castShadow = !LOW;
      g.add(box);
      const face = new THREE.Mesh(colPlaneGeo, tokenMatFor(SPECIES[sp], groups[sp].length));
      face.rotation.x = -Math.PI / 2;
      face.position.y = 0.009;
      g.add(face);
      g.scale.setScalar(a.scale);
      g.position.set(x0 + j * a.step, 0.016, a.z);
      collectionLayer.add(g);
    });
  });
}

/* 牌的位置索引：按去向播放离场动画（进行、进手牌、进收藏、进弃牌堆） */
let locIndex = null;
let shownRound = null;
/* 重发演出状态：计时器 + 手牌数量覆盖值（座位条 / AI 手牌背堆用） */
let dealAnim = null;
let oppHandOverride = null;
let seatHandOverride = null;
/* 错峰起飞的计时器（换场/新动作时取消） */
let flyTimers = [];

function cancelDealAnim() {
  if (dealAnim) {
    dealAnim.timers.forEach(clearTimeout);
    dealAnim = null;
  }
  oppHandOverride = null;
  seatHandOverride = null;
}

function clearFlyTimers() {
  flyTimers.forEach(clearTimeout);
  flyTimers = [];
}

function buildIndex() {
  const m = new Map();
  S.rows.forEach((r, ri) => r.forEach((c, ci) => m.set(c.id, { z: 'row', r: ri, i: ci, s: c.s })));
  S.players.forEach((p, seat) => {
    p.hand.forEach(c => m.set(c.id, { z: 'hand', seat: seat, s: c.s }));
    p.collection.forEach(c => m.set(c.id, { z: 'col', seat: seat, s: c.s }));
  });
  S.discard.forEach(c => m.set(c.id, { z: 'disc', s: c.s }));
  S.draw.forEach(c => m.set(c.id, { z: 'draw', s: c.s }));
  return m;
}

/* 公共行第 r 行第 i 张的落点（与 layoutRows 同一算法） */
function rowSlot(r, i) {
  const info = rowMetrics(r);
  return { x: info.x0 + i * info.step, y: 0.02 + i * 0.0007, z: ROW_Z[r], ry: 0 };
}

/* 不可视图元的起飞点：用该牌原来所在区域（AI 手牌 → 该 AI 座位；收藏 → 卡标） */
function leavingStart(old, s) {
  if (old.z === 'hand') return seatAnchor(old.seat);
  if (old.z === 'col') return collectionPos(old.seat, s);
  if (old.z === 'disc') return { x: PILE_DISC.x, y: 0.2, z: PILE_DISC.z };
  if (old.z === 'draw') return { x: PILE_DRAW.x, y: 0.2, z: PILE_DRAW.z };
  return null;
}

/* 起飞：从 start 沿抛物线飞到 target；back=先露牌背，flip 落桌翻正 */
function flyTo(id, s, start, target, opts) {
  opts = opts || {};
  const dur = opts.dur == null ? 360 : opts.dur;
  const begin = () => {
    const m = cardMap.get(id) || ensureCard({ id: id, s: s });
    m.g.visible = true;
    m.g.position.set(start.x, start.y, start.z);
    m.g.rotation.set(0, target.ry || 0, 0);
    if (opts.back) m.g.rotation.z = Math.PI;
    if (opts.onLand) m.g.userData.onEnd = opts.onLand;
    else m.g.userData.onEnd = null;
    tweenTo(m.g, target.x, target.y, target.z, target.ry || 0, dur, opts.arc || 0);
    if (opts.hide) m.g.userData.hideAtEnd = true;
  };
  if (opts.delay) {
    const m = cardMap.get(id);
    if (m) { m.g.visible = false; m.g.userData.tw = null; }
    flyTimers.push(setTimeout(begin, opts.delay));
  } else begin();
}

function animateLeaving(prev, next) {
  if (!prev) return;
  const refill = [];
  const flipUp = id => {
    const m = cardMap.get(id);
    if (m) m.g.rotation.z = 0;
  };

  next.forEach((info, id) => {
    const old = prev.get(id);
    if (!old) return;
    if (old.z === info.z && old.seat === info.seat) return;
    if (info.z === 'draw') return;

    if (FAST) {
      if (info.z !== 'row' && !(info.z === 'hand' && info.seat === humanSeat)) {
        const m = cardMap.get(id);
        if (m) m.g.visible = false;
      }
      return;
    }

    /* 出牌 / 补牌：飞到公共行 */
    if (info.z === 'row') {
      if (old.z === 'row') return; // 行内滑动由 layoutRows 负责
      const target = rowSlot(info.r, info.i);
      if (old.z === 'hand') {
        const m = cardMap.get(id);
        const start = (m && m.g.visible && old.seat === humanSeat)
          ? { x: m.g.position.x, y: m.g.position.y, z: m.g.position.z }
          : seatAnchor(old.seat);
        flyTo(id, info.s, start, target, { arc: 0.5, dur: 330 });
      } else if (old.z === 'draw') {
        refill.push({ id: id, s: info.s, target: target });
      } else if (old.z === 'disc') {
        flyTo(id, info.s, { x: PILE_DISC.x, y: 0.3, z: PILE_DISC.z }, target, { arc: 0.4, dur: 330 });
      }
      return;
    }

    /* 进手牌 */
    if (info.z === 'hand') {
      if (info.seat === humanSeat) {
        if (old.z !== 'draw') return; // 收牌滑入由 layoutHand 负责
        const slot = handSlotList().find(s => s.c.id === id);
        if (!slot) return;
        flyTo(id, info.s, { x: PILE_DRAW.x, y: 0.25, z: PILE_DRAW.z }, slot, {
          back: true, arc: 0.25, dur: 330, onLand: () => flipUp(id)
        });
        return;
      }
      const m = cardMap.get(id);
      const start = (m && m.g.visible)
        ? { x: m.g.position.x, y: m.g.position.y, z: m.g.position.z }
        : (leavingStart(old, info.s) || seatAnchor(info.seat));
      flyTo(id, info.s, start, seatAnchor(info.seat), {
        back: old.z === 'draw', hide: true, dur: 360, arc: 0.2
      });
      return;
    }

    /* 进弃牌堆 / 进收藏 */
    let target = null;
    if (info.z === 'disc') target = { x: PILE_DISC.x, y: 0.9, z: PILE_DISC.z };
    else if (info.z === 'col') target = collectionPos(info.seat, info.s);
    if (!target) return;
    const m = cardMap.get(id);
    const start = (m && m.g.visible)
      ? { x: m.g.position.x, y: m.g.position.y, z: m.g.position.z }
      : (leavingStart(old, info.s) || null);
    if (!start) return;
    flyTo(id, info.s, start, target, { hide: true, dur: 360 });
  });

  /* 补牌按落点顺序轻微错峰，像从牌库一张张翻开 */
  refill.sort((a, b) => a.target.z - b.target.z || a.target.x - b.target.x);
  refill.forEach((r, j) => {
    flyTo(r.id, r.s, { x: PILE_DRAW.x, y: 0.22, z: PILE_DRAW.z }, r.target, {
      back: true, arc: 0.5, dur: 330, delay: Math.min(j, 5) * 60, onLand: () => flipUp(r.id)
    });
  });
}

function updateDiscardPile() {
  if (!discardGroup) return;
  const top = S.discard.length ? S.discard[S.discard.length - 1] : null;
  discardGroup.visible = !!top;
  if (top) discardTop.material = faceMats[top.s];
}

/* 新一轮重发演出：全员弃手牌飞向弃牌堆 → 停顿 → 从打空者起轮转发 8 圈 */
function playRedeal(prev, next) {
  const n = S.players.length;
  const starter = S.cur;

  /* 旧手牌（弃牌阶段） */
  const oldCounts = S.players.map(() => 0);
  const oldHand = [];
  prev.forEach((info, id) => {
    if (info.z === 'hand') { oldCounts[info.seat]++; oldHand.push({ id: id, seat: info.seat, s: info.s }); }
  });

  /* 新手牌：发牌落点（人类按手牌槽位，AI 落到座位锚点） */
  const dealt = S.players.map((p, seat) => {
    if (seat === humanSeat) {
      const slots = handSlotList();
      const byId = new Map(slots.map(s => [s.c.id, s]));
      return p.hand.map(c => {
        const s = byId.get(c.id);
        return { id: c.id, s: c.s, x: s.x, y: s.y, z: s.z, ry: s.ry };
      });
    }
    const a = seatAnchor(seat);
    return p.hand.map(c => ({ id: c.id, s: c.s, x: a.x, y: a.y, z: a.z, ry: 0 }));
  });
  const newIds = new Set();
  dealt.forEach(list => list.forEach(d => newIds.add(d.id)));

  const timers = [];
  const later = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
  dealAnim = { timers: timers };

  seatHandOverride = S.players.map(() => 0);
  oppHandOverride = oldCounts.slice();

  /* 1. 弃牌：可见手牌从原位飞出，AI 手牌从座位处生成后飞出 */
  if (discardGroup && oldHand.length) {
    discardGroup.visible = true;
    discardTop.material = faceMats[oldHand[oldHand.length - 1].s];
  }
  oldHand.forEach(c => {
    if (newIds.has(c.id)) return; // 同一张牌又被发回手牌：留给发牌阶段
    let m = cardMap.get(c.id);
    if (m && m.g.visible) {
      tweenTo(m.g, PILE_DISC.x, 0.9, PILE_DISC.z, 0, DEAL_DISCARD);
      m.g.userData.hideAtEnd = true;
      return;
    }
    const a = seatAnchor(c.seat);
    m = ensureCard({ id: c.id, s: c.s });
    m.g.visible = true;
    m.g.position.set(a.x, a.y, a.z);
    /* 对手的旧手牌以牌背飞出，不暴露手牌信息 */
    m.g.rotation.set(0, 0, c.seat === humanSeat ? 0 : Math.PI);
    tweenTo(m.g, PILE_DISC.x, 0.9, PILE_DISC.z, 0, DEAL_DISCARD);
    m.g.userData.hideAtEnd = true;
  });

  /* 人类新牌先隐藏，等发牌阶段逐张飞入 */
  dealt[humanSeat].forEach(d => {
    const m = cardMap.get(d.id);
    if (m) {
      if (m.g.userData.tw) m.g.userData.tw = null;
      m.g.visible = false;
      m.g.position.set(d.x, d.y, d.z);
      m.g.rotation.set(0, 0, d.ry);
    }
  });
  rebuildOpponents();
  renderSeats();

  later(DEAL_DISCARD, () => {
    oppHandOverride = S.players.map(() => 0);
    rebuildOpponents();
  });

  /* 2. 发牌：每人一张一圈，从打空手牌者起 */
  const t0 = DEAL_DISCARD + DEAL_PAUSE;
  let k = 0;
  for (let cyc = 0; cyc < 8; cyc++) {
    for (let j = 0; j < n; j++) {
      const seat = (starter + j) % n;
      const d = dealt[seat][cyc];
      if (!d) continue;
      const idx = k++;
      later(t0 + idx * DEAL_STAGGER, () => {
        const m = ensureCard({ id: d.id, s: d.s });
        m.g.visible = true;
        m.g.position.set(
          PILE_DRAW.x + ((idx % 3) - 1) * 0.06,
          0.12 + (idx % 4) * 0.03,
          PILE_DRAW.z + (((idx * 7) % 3) - 1) * 0.05
        );
        /* 发牌全程只见牌背；人类手牌落位后翻正，对手落位即隐藏 */
        m.g.rotation.set(0, 0, Math.PI);
        m.g.userData.onEnd = seat === humanSeat ? () => { m.g.rotation.z = 0; } : null;
        tweenTo(m.g, d.x, d.y, d.z, d.ry, DEAL_FLY);
        if (seat !== humanSeat) m.g.userData.hideAtEnd = true;
        later(DEAL_FLY, () => {
          if (!dealAnim) return;
          seatHandOverride[seat]++;
          if (seat !== humanSeat) { oppHandOverride[seat]++; rebuildOpponents(); }
          renderSeats();
        });
      });
    }
  }

  const total = t0 + Math.max(0, k - 1) * DEAL_STAGGER + DEAL_FLY + 120;
  lastToastSeq = S.log.length ? S.log[S.log.length - 1].i : lastToastSeq;
  if (!S.over) {
    showRedealBand(starter === humanSeat ? '你打空手牌 · 重新发牌' : nameOf(starter) + ' 打空手牌 · 重新发牌');
  }
  later(total, () => {
    dealAnim = null;
    oppHandOverride = null;
    seatHandOverride = null;
    rebuildOpponents();
    renderSeats();
    updateDiscardPile();
    showToast('第 ' + S.round + ' 轮开始');
  });
}

function syncScene() {
  if (!S) return;
  updateTurnGlow();
  const prev = locIndex;
  const next = buildIndex();
  const redeal = !!prev && !FAST && shownRound != null && S.round > shownRound;
  shownRound = S.round;
  cancelDealAnim();
  clearFlyTimers();
  if (redeal) {
    locIndex = next;
    layoutRows();
    layoutHand();
    rebuildCollections();
    rebuildOpponents();
    updateDiscardPile();
    updateGhosts();
    playRedeal(prev, next);
    return;
  }
  locIndex = next;
  layoutRows();
  layoutHand();
  rebuildOpponents();
  rebuildCollections();
  updateDiscardPile();
  updateGhosts();
  /* 布局就位后再播放飞行（覆盖 layout 的起点，保证从手牌/牌库起飞） */
  animateLeaving(prev, next);
}

function updateGhosts() {
  const can = S && S.phase === 'play' && S.cur === humanSeat && selectedSpecies != null;
  ghostList.forEach(m => {
    if (!can) { m.visible = false; return; }
    const slot = m.userData.slot;
    const info = rowInfo[slot.row];
    if (!info) { m.visible = false; return; }
    const lastX = info.x0 + (info.n - 1) * info.step;
    m.position.set(
      slot.side === 'L' ? info.x0 - info.step : lastX + info.step,
      0.07,
      ROW_Z[slot.row]
    );
    m.visible = true;
  });
}

/* ---------------- 动画循环 ---------------- */
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

function tick(now) {
  requestAnimationFrame(tick);
  cardMap.forEach(m => {
    const tw = m.g.userData.tw;
    if (!tw) return;
    const p = Math.min(1, (now - tw.t0) / tw.dur);
    const e = easeOut(p);
    const lift = (tw.arc || 0) + (m.g.userData.hideAtEnd ? 0.9 : 0);
    m.g.position.set(
      tw.fx + (tw.tx - tw.fx) * e,
      tw.fy + (tw.ty - tw.fy) * e + (lift ? Math.sin(Math.PI * e) * lift : 0),
      tw.fz + (tw.tz - tw.fz) * e
    );
    m.g.rotation.y = tw.fry + (tw.try_ - tw.fry) * e;
    if (p >= 1) {
      m.g.userData.tw = null;
      if (m.g.userData.onEnd) {
        const fn = m.g.userData.onEnd;
        m.g.userData.onEnd = null;
        fn();
      }
      if (m.g.userData.hideAtEnd) {
        m.g.visible = false;
        m.g.userData.hideAtEnd = false;
      }
    }
  });
  if (ghostList[0] && ghostList[0].visible) {
    const a = 0.3 + 0.16 * Math.sin(now / 320);
    ghostList.forEach(m => { if (m.visible) m.material.opacity = a; });
  }
  stepTurnGlow(now);
  renderer.render(scene, camera);
}

/* ---------------- 输入 ---------------- */
let downX = 0, downY = 0, downT = 0;
const touches = new Map();       // pointerId -> {x,y}（仅触摸）
let pinch = null;                // { d0, z0, mx, my }
let pan = null;                  // { id, x, y, sx, sy, moved }
let multiTouch = false;          // 本次手势由多指发起 → 松手不触发出牌
let lastEmptyTap = { t: 0, x: 0, y: 0 };
const PAN_THRESHOLD = 8;

function touchPair() {
  const pts = Array.from(touches.values());
  if (pts.length < 2) return null;
  const a = pts[0], b = pts[1];
  const dx = b.x - a.x, dy = b.y - a.y;
  return { d: Math.hypot(dx, dy) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
}

function onPointerDown(e) {
  downX = e.clientX; downY = e.clientY; downT = performance.now();
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size >= 2) {
      multiTouch = true;
      pan = null;
      if (touches.size === 2) {
        const p = touchPair();
        pinch = p ? { d0: p.d, z0: VIEW.zoom, mx: p.mx, my: p.my } : null;
        if (selectedSpecies != null) { selectedSpecies = null; syncScene(); renderActionbar(); }
      }
      return;
    }
  } else if (e.pointerType === 'mouse' && e.button !== 0) {
    return;
  }
  pan = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
}

function onPointerMove(e) {
  if (e.pointerType === 'touch') {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && touches.size >= 2) {
      const p = touchPair();
      if (!p) return;
      zoomAt(pinch.z0 * p.d / pinch.d0, p.mx, p.my, pinch.mx, pinch.my);
      pinch.mx = p.mx;
      pinch.my = p.my;
      return;
    }
  } else if (e.pointerType === 'mouse' && e.buttons === 0) {
    pan = null;
    return;
  }
  if (!pan || pan.id !== e.pointerId) return;
  if (!pan.moved) {
    if (Math.hypot(e.clientX - pan.sx, e.clientY - pan.sy) <= PAN_THRESHOLD) return;
    pan.moved = true;
    if (selectedSpecies != null) { selectedSpecies = null; syncScene(); renderActionbar(); }
  }
  const a = groundPoint(pan.x, pan.y);
  const b = groundPoint(e.clientX, e.clientY);
  if (a && b) {
    /* 让手指下的桌面点跟着手指走 */
    VIEW.target.x += a.x - b.x;
    VIEW.target.z += a.z - b.z;
    clampTarget();
    VIEW.touched = true;
    applyCamera();
  }
  pan.x = e.clientX;
  pan.y = e.clientY;
}

function onPointerCancel(e) {
  if (pan && pan.id === e.pointerId) pan = null;
  if (e.pointerType !== 'touch') return;
  touches.delete(e.pointerId);
  if (touches.size < 2) pinch = null;
  if (touches.size === 0) multiTouch = false;
}

function onWheel(e) {
  if (!S) return;
  e.preventDefault();
  zoomAt(VIEW.zoom * Math.exp(-e.deltaY * 0.0012), e.clientX, e.clientY);
}

function onPointerUp(e) {
  const dragged = !!pan && pan.id === e.pointerId && pan.moved;
  if (pan && pan.id === e.pointerId) pan = null;
  if (e.pointerType === 'touch') {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (multiTouch) {
      if (touches.size === 0) multiTouch = false;
      return;
    }
  }
  if (dragged) return;
  if (!S || S.phase === 'over') return;
  const dx = e.clientX - downX, dy = e.clientY - downY;
  if (dx * dx + dy * dy > 100 || performance.now() - downT > 700) return;
  if (S.cur !== humanSeat) return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const picks = [];
  S.players[humanSeat].hand.forEach(c => {
    const m = cardMap.get(c.id);
    if (m) picks.push(m.g);
  });
  if (selectedSpecies != null && S.phase === 'play') {
    ghostList.forEach(m => { if (m.visible) picks.push(m); });
  }
  const hits = raycaster.intersectObjects(picks, true);
  if (!hits.length) {
    if (selectedSpecies != null) { selectedSpecies = null; syncScene(); renderActionbar(); }
    if (e.pointerType === 'touch') {
      /* 双击空白桌面 → 回到默认视角 */
      const now = performance.now();
      if (now - lastEmptyTap.t < 320 &&
          Math.hypot(e.clientX - lastEmptyTap.x, e.clientY - lastEmptyTap.y) < 30) {
        resetView();
        lastEmptyTap.t = 0;
      } else {
        lastEmptyTap = { t: now, x: e.clientX, y: e.clientY };
      }
    }
    return;
  }
  let o = hits[0].object, data = null;
  while (o) {
    if (o.userData && (o.userData.slot || o.userData.cardId != null)) { data = o.userData; break; }
    o = o.parent;
  }
  if (!data) return;
  if (data.slot) {
    if (S.phase !== 'play' || selectedSpecies == null) return;
    doAction({ type: 'PLAY_SPECIES', species: selectedSpecies, row: data.slot.row, side: data.slot.side });
    return;
  }
  if (S.phase !== 'play') return;
  const card = S.players[humanSeat].hand.find(c => c.id === data.cardId);
  if (!card) return;
  selectedSpecies = selectedSpecies === card.s ? null : card.s;
  syncScene();
  renderActionbar();
}

/* ---------------- HUD ---------------- */
function nameOf(seat) {
  const p = S.players[seat];
  return seat === humanSeat ? '你' : p.name;
}

function updateHud() {
  el.round.textContent = S.round;
  el.draw.textContent = S.draw.length;
  el.discard.textContent = S.discard.length;
}

function phaseLabel(phase) {
  return phase === 'play' ? '出牌'
    : phase === 'refill' ? '补牌'
    : phase === 'awaitDraw' ? '选择抽牌'
    : phase === 'flock' ? '完成鸟群'
    : '';
}

function updateBanner() {
  if (!S) return;
  if (S.phase === 'over') { el.banner.textContent = '对局结束'; el.banner.classList.remove('their'); return; }
  const finalTag = S.finalAt != null ? ' · 终局轮' : '';
  if (S.cur === humanSeat) {
    el.banner.textContent = '你的回合 · ' + phaseLabel(S.phase) + finalTag;
    el.banner.classList.remove('their');
  } else {
    el.banner.textContent = nameOf(S.cur) + ' 行动中 · ' + phaseLabel(S.phase) + finalTag;
    el.banner.classList.add('their');
  }
}

function renderSeats() {
  el.seats.innerHTML = '';
  S.players.forEach((p, i) => {
    const chip = document.createElement('div');
    chip.className = 'seat' + (i === S.cur ? ' active' : '');
    const nm = document.createElement('span');
    nm.className = 'name' + (i === humanSeat ? ' mine' : '');
    nm.textContent = i === humanSeat ? '你' : p.name;
    chip.appendChild(nm);
    const hd = document.createElement('span');
    hd.className = 'hands';
    hd.textContent = (seatHandOverride ? seatHandOverride[i] : p.hand.length) + '张';
    chip.appendChild(hd);
    const col = document.createElement('span');
    col.className = 'col';
    /* 与桌面上收藏卡标的顺序一致：按鸟种固定顺序（非张数） */
    const cnt = {};
    p.collection.forEach(c => { cnt[c.s] = (cnt[c.s] || 0) + 1; });
    Object.keys(cnt).map(Number).sort((a, b) => a - b).forEach(s => {
      const b = document.createElement('span');
      b.className = 'cb';
      b.style.setProperty('--c', SPECIES[s].color);
      b.textContent = cnt[s];
      b.title = SPECIES[s].name + ' ×' + cnt[s];
      col.appendChild(b);
    });
    chip.appendChild(col);
    el.seats.appendChild(chip);
  });
}

function actButton(label, action, cls) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'act' + (cls ? ' ' + cls : '');
  b.textContent = label;
  b.addEventListener('click', () => doAction(action));
  return b;
}

function hintNode(text) {
  const s = document.createElement('span');
  s.className = 'hint';
  s.textContent = text;
  return s;
}

function renderActionbar() {
  const bar = el.actionbar;
  bar.innerHTML = '';
  if (!S || S.phase === 'over' || S.cur !== humanSeat) return;

  if (S.phase === 'play') {
    if (selectedSpecies != null) {
      const n = S.players[humanSeat].hand.filter(c => c.s === selectedSpecies).length;
      bar.appendChild(hintNode('已选 ' + SPECIES[selectedSpecies].name + ' ×' + n + ' · 点高亮位置放置'));
    } else {
      bar.appendChild(hintNode('点手牌选一种鸟，再点两端高亮处放置'));
    }
  } else if (S.phase === 'refill') {
    bar.appendChild(hintNode('该行只剩一种鸟，补牌到哪端？'));
    bar.appendChild(actButton('补到左端', { type: 'REFILL', side: 'L' }));
    bar.appendChild(actButton('补到右端', { type: 'REFILL', side: 'R' }));
  } else if (S.phase === 'awaitDraw') {
    bar.appendChild(hintNode('没有夹到牌'));
    bar.appendChild(actButton('抽两张', { type: 'DRAW_TWO' }, 'gold'));
    bar.appendChild(actButton('不抽', { type: 'SKIP_DRAW' }));
  } else if (S.phase === 'flock') {
    const hasFlock = CB.legalActions(S).some(a => a.type === 'COMPLETE_FLOCK');
    if (hasFlock) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'act gold';
      b.textContent = '完成鸟群';
      b.addEventListener('click', openFlockChooser);
      bar.appendChild(b);
    }
    bar.appendChild(actButton('结束回合', { type: 'END_TURN' }, hasFlock ? '' : 'gold'));
  }
}

const TOAST_TEXT = {
  draw2: ev => '抽了 ' + ev.cards.length + ' 张',
  skipDraw: () => '选择不抽牌',
  refill: ev => '补牌 ' + ev.cards.length + ' 张',
  roundEnd: ev => nameOf(ev.seat) + ' 打空手牌，全员重发',
  roundStart: ev => '第 ' + ev.round + ' 轮开始',
  reshuffle: ev => '弃牌堆洗回牌库（' + ev.n + ' 张）'
};

function updateToast() {
  const log = S.log;
  for (let i = log.length - 1; i >= 0; i--) {
    const ev = log[i];
    if (ev.i <= lastToastSeq) break;
    lastToastSeq = Math.max(lastToastSeq, ev.i);
    if (ev.t === 'play') {
      const n = ev.cards.length;
      showToast(nameOf(ev.seat) + ' 打出 ' + SPECIES[ev.species].name + (n > 1 ? ' ×' + n : '') +
        (ev.collected.length ? '，夹走 ' + ev.collected.length + ' 张' : ''));
      return;
    }
    if (ev.t === 'flock') {
      showToast(nameOf(ev.seat) + ' 完成' + (ev.size === 'big' ? '大' : '小') + '鸟群 · ' + SPECIES[ev.species].name);
      return;
    }
    if (ev.t === 'declare') {
      showToast(nameOf(ev.seat) + ' 达成获胜条件 · 终局轮');
      return;
    }
    if (ev.t === 'over') {
      showToast(ev.reason === 'deck' ? '牌库耗尽，按收藏张数结算' : '达成胜利条件！');
      return;
    }
    const fn = TOAST_TEXT[ev.t];
    if (fn) { showToast(fn(ev)); return; }
  }
}

function showToast(text) {
  el.toast.textContent = text;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2200);
}

/* 打空手牌触发重发时，斜切色带横扫全屏 */
let redealBandTimer = 0;
function showRedealBand(text) {
  if (!el.band) return;
  el.bandText.textContent = text;
  el.band.classList.remove('hidden', 'out');
  el.band.classList.remove('show');
  void el.band.offsetWidth;
  el.band.classList.add('show');
  clearTimeout(redealBandTimer);
  redealBandTimer = setTimeout(() => {
    el.band.classList.add('out');
    redealBandTimer = setTimeout(() => {
      el.band.classList.add('hidden');
      el.band.classList.remove('show', 'out');
    }, 400);
  }, 1150);
}

/* ---------------- 对局流程 ---------------- */
function refresh() {
  if (!S) return;
  updateHud();
  renderSeats();
  updateBanner();
  renderActionbar();
  syncScene();
  updateToast();
  save();
  if (S.over) scheduleResult();
}

function doAction(a, quiet) {
  if (!S || S.phase === 'over') return;
  try {
    CB.applyAction(S, a);
  } catch (e) {
    showToast('不可执行：' + e.message);
    return;
  }
  selectedSpecies = null;
  refresh();
  if (!quiet && !S.over && S.cur !== humanSeat) maybeAI();
}

function startGame(n, seed) {
  n = Math.max(2, Math.min(5, n | 0));
  playerCount = n;
  aiGen++;
  resultShown = false;
  lastToastSeq = -1;
  selectedSpecies = null;
  const names = ['你'];
  const ai = [false];
  for (let i = 1; i < n; i++) { names.push(AI_NAMES[i - 1] || 'AI ' + i); ai.push(true); }
  S = CB.newGame({ names, ai, seed: seed == null ? (Date.now() >>> 0) : (seed >>> 0) });
  humanSeat = 0;
  clearCards();
  cardMap.clear();
  el.result.classList.add('hidden');
  el.menu.classList.add('hidden');
  showScreen('game');
  refresh();
  maybeAI();
}

function wait(ms) {
  return new Promise(res => setTimeout(res, ms));
}

async function maybeAI() {
  if (!S || S.over || S.cur === humanSeat) return;
  const g = ++aiGen;
  while (S && !S.over && S.cur !== humanSeat && g === aiGen) {
    updateBanner();
    await wait(FAST ? 30 : 560);
    /* 重发演出期间暂停 AI，等发完牌再行动 */
    while (dealAnim && g === aiGen) await wait(120);
    if (!(S && !S.over && S.cur !== humanSeat && g === aiGen)) break;
    let a = null;
    try { a = AI.chooseAction(S, S.cur); } catch (e) { a = null; }
    if (!a) break;
    try { CB.applyAction(S, a); } catch (e) { break; }
    selectedSpecies = null;
    refresh();
    await wait(FAST ? 20 : 280);
  }
  if (g === aiGen) updateBanner();
}

function openFlockChooser() {
  if (!S || S.phase !== 'flock' || S.cur !== humanSeat) return;
  const hand = S.players[humanSeat].hand;
  const cnt = {};
  hand.forEach(c => { cnt[c.s] = (cnt[c.s] || 0) + 1; });
  el.flockList.innerHTML = '';
  Object.keys(cnt).forEach(s => {
    const def = SPECIES[s];
    const n = cnt[s];
    if (n < def.small) return;
    const row = document.createElement('div');
    row.className = 'flock-row';
    const dot = document.createElement('span');
    dot.className = 'flock-dot';
    dot.style.setProperty('--c', def.color);
    row.appendChild(dot);
    const nm = document.createElement('span');
    nm.className = 'flock-name';
    nm.textContent = def.name + ' ×' + n;
    const sub = document.createElement('small');
    sub.textContent = '小群需 ' + def.small + ' · 大群需 ' + def.big;
    nm.appendChild(sub);
    row.appendChild(nm);
    const small = document.createElement('button');
    small.type = 'button';
    small.className = 'flock-btn';
    small.textContent = '小鸟群';
    small.disabled = n < def.small;
    small.addEventListener('click', () => { closeFlock(); doAction({ type: 'COMPLETE_FLOCK', species: +s, size: 'small' }); });
    row.appendChild(small);
    const big = document.createElement('button');
    big.type = 'button';
    big.className = 'flock-btn big';
    big.textContent = '大鸟群';
    big.disabled = n < def.big;
    big.addEventListener('click', () => { closeFlock(); doAction({ type: 'COMPLETE_FLOCK', species: +s, size: 'big' }); });
    row.appendChild(big);
    el.flockList.appendChild(row);
  });
  if (!el.flockList.children.length) { showToast('暂时没有可完成的鸟群'); return; }
  el.flock.classList.remove('hidden');
}

function closeFlock() { el.flock.classList.add('hidden'); }

/* ---------------- 结算 ---------------- */
function reasonText(r) {
  return r === 'seven-species' ? '集齐 7 种小鸟回家'
    : r === 'two-flocks' ? '两种小鸟各 3 张'
    : r === 'win' ? '达成获胜条件'
    : '牌库耗尽，收藏最多者胜';
}

function showResult() {
  if (!S || !S.over) return;
  const win = S.over.seats.indexOf(humanSeat) >= 0;
  const tie = S.over.seats.length > 1;
  el.resultTitle.textContent = tie ? (win ? '共同获胜' : '多人获胜') : (win ? '你赢了' : '你输了');
  let reason;
  if (S.over.reason === 'win') {
    reason = S.over.seats.map(i =>
      (i === humanSeat ? '你' : S.players[i].name) +
      '（' + reasonText(S.over.reasons ? S.over.reasons[i] : 'win') + '）'
    ).join(' · ');
  } else {
    reason = reasonText(S.over.reason);
  }
  el.resultSub.textContent = reason + ' · 共 ' + S.round + ' 轮';
  el.resultStats.innerHTML = '';
  S.players.forEach((p, i) => {
    const line = document.createElement('div');
    line.className = 'stat-line';
    const nm = document.createElement('span');
    nm.textContent = i === humanSeat ? '你' : p.name;
    line.appendChild(nm);
    const sp = document.createElement('span');
    sp.className = 'spacer';
    line.appendChild(sp);
    if (S.over.seats.indexOf(i) >= 0) {
      const w = document.createElement('span');
      w.className = 'win';
      w.textContent = '胜';
      line.appendChild(w);
    }
    const cnt = document.createElement('span');
    cnt.className = 'cnt';
    cnt.textContent = '收藏 ' + p.collection.length;
    line.appendChild(cnt);
    el.resultStats.appendChild(line);
  });
  el.result.classList.remove('hidden');
}

function scheduleResult() {
  if (resultShown) return;
  resultShown = true;
  localStorage.removeItem(SAVE_KEY);
  const win = S.over.seats.indexOf(humanSeat) >= 0;
  recordResult(win);
  setTimeout(showResult, FAST ? 0 : 800);
}

function recordResult(win) {
  try {
    const st = JSON.parse(localStorage.getItem(STATS_KEY)) || { games: 0, wins: 0 };
    st.games = (st.games || 0) + 1;
    if (win) st.wins = (st.wins || 0) + 1;
    localStorage.setItem(STATS_KEY, JSON.stringify(st));
  } catch (e) { /* 忽略存储失败 */ }
}

/* ---------------- 存档 ---------------- */
function save() {
  try {
    if (S && S.phase !== 'over') {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ S, humanSeat }));
    }
  } catch (e) { /* 忽略 */ }
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !data.S || !data.S.players || data.S.phase === 'over') return null;
    return data;
  } catch (e) { return null; }
}

/* ---------------- 屏幕 ---------------- */
function showScreen(which) {
  el.landing.classList.toggle('hidden', which !== 'landing');
  el.game.classList.toggle('hidden', which !== 'game');
  if (which === 'landing') {
    el.seats.innerHTML = '';
    el.actionbar.innerHTML = '';
    el.banner.textContent = '';
    el.toast.classList.remove('show');
    el.btnContinue.classList.toggle('hidden', !loadSave());
  } else {
    maybeZoomTip();
  }
  setTimeout(onResize, 30);
}

function backToLanding() {
  aiGen++;
  closeFlock();
  el.menu.classList.add('hidden');
  el.result.classList.add('hidden');
  showScreen('landing');
}

function continueSave() {
  const data = loadSave();
  if (!data) return;
  aiGen++;
  S = data.S;
  humanSeat = data.humanSeat || 0;
  playerCount = S.players.length;
  S.players.forEach(p => { if (p.turns == null) p.turns = 0; });
  if (S.finalAt === undefined) S.finalAt = null;
  resultShown = false;
  lastToastSeq = -1;
  clearCards();
  cardMap.clear();
  showScreen('game');
  refresh();
  maybeAI();
}

/* ---------------- 绑定 ---------------- */
function openMenu() {
  const over = !!(S && S.over);
  $('btn-resume').classList.toggle('hidden', over);
  $('btn-result').classList.toggle('hidden', !over);
  el.menu.classList.remove('hidden');
}

function bindUI() {
  document.querySelectorAll('#player-pick button').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#player-pick button').forEach(x => x.classList.remove('sel'));
      b.classList.add('sel');
      playerCount = +b.dataset.n;
    });
  });
  el.btnStart.addEventListener('click', () => startGame(playerCount));
  el.btnContinue.addEventListener('click', continueSave);
  $('btn-rules-landing').addEventListener('click', () => el.rules.classList.remove('hidden'));
  $('btn-rules-close').addEventListener('click', () => el.rules.classList.add('hidden'));
  $('btn-rules-menu').addEventListener('click', () => el.rules.classList.remove('hidden'));
  $('btn-menu').addEventListener('click', openMenu);
  el.btnFit.addEventListener('click', resetView);
  $('btn-resume').addEventListener('click', () => el.menu.classList.add('hidden'));
  $('btn-result').addEventListener('click', () => {
    el.menu.classList.add('hidden');
    showResult();
  });
  $('btn-result-close').addEventListener('click', () => el.result.classList.add('hidden'));
  $('btn-restart').addEventListener('click', () => { el.menu.classList.add('hidden'); startGame(playerCount); });
  $('btn-quit').addEventListener('click', backToLanding);
  $('btn-again').addEventListener('click', () => startGame(playerCount));
  $('btn-home').addEventListener('click', backToLanding);
  $('btn-flock-cancel').addEventListener('click', closeFlock);
  /* 结算面板可以关掉，回桌查看终局桌面；菜单里可重新打开 */
  el.result.addEventListener('click', e => { if (e.target === el.result) el.result.classList.add('hidden'); });
  el.menu.addEventListener('click', e => { if (e.target === el.menu) el.menu.classList.add('hidden'); });
  el.rules.addEventListener('click', e => { if (e.target === el.rules) el.rules.classList.add('hidden'); });
}

/* 触摸设备首次进入对局时提示可用手势（只提示一次） */
let zoomTipShown = false;
function maybeZoomTip() {
  if (zoomTipShown || !('ontouchstart' in window)) return;
  zoomTipShown = true;
  el.rotate.classList.remove('hidden');
  clearTimeout(maybeZoomTip.t);
  maybeZoomTip.t = setTimeout(() => el.rotate.classList.add('hidden'), 3600);
}

/* ---------------- 调试 / 自动化 ---------------- */
function worldToClient(p) {
  const v = p.clone().project(camera);
  const rect = renderer.domElement.getBoundingClientRect();
  return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height };
}

window.__CUBIRDS_DEBUG__ = {
  getState: () => S,
  legalActions: () => (S ? CB.legalActions(S) : []),
  start: (n, seed) => { startGame(n, seed); return S; },
  play: (a) => { if (!S) throw new Error('未开局'); doAction(a); return S; },
  screen: () => (el.game.classList.contains('hidden') ? 'landing' : 'game'),
  view: () => ({
    zoom: VIEW.zoom, portrait: VIEW.portrait, baseDist: VIEW.baseDist,
    target: { x: VIEW.target.x, z: VIEW.target.z }
  }),
  zoomTo: (z) => {
    const r = renderer.domElement.getBoundingClientRect();
    zoomAt(z, r.left + r.width / 2, r.top + r.height / 2);
    return VIEW.zoom;
  },
  resetView: () => { resetView(); return VIEW.zoom; },
  /* 手牌 / 幽灵位的屏幕坐标，供自动化点击 */
  points: () => {
    if (!S) return null;
    const hand = S.players[humanSeat].hand;
    const hm = hand.length ? cardMap.get(hand[0].id) : null;
    const g = ghostList[0];
    return {
      hand: hm ? worldToClient(hm.g.position) : null,
      slot: g && g.visible ? worldToClient(g.position) : null
    };
  }
};

/* ---------------- 启动 ---------------- */
initThree();
bindUI();
showScreen('landing');

(function autostart() {
  const q = new URLSearchParams(location.search);
  if (!q.has('autostart')) return;
  let n = q.has('players') ? parseInt(q.get('players'), 10)
    : q.has('ai') ? parseInt(q.get('ai'), 10) + 1 : 2;
  if (!(n >= 2 && n <= 5)) n = 2;
  const seed = q.has('seed') ? parseInt(q.get('seed'), 10) : 20261210;
  startGame(n, seed);
})();
