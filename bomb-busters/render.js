/**
 * 炸弹克星 (Bomb Busters) — 渲染层
 * 职责：着陆页 / 标记阶段 / 对局界面 / 行动交互弹层 / 结算面板 / 动效
 * 依赖：game.js（全局 S、doPairCut、doSoloCut、doScan、_eachCard、EQUIPMENT_LIB…；window.S 访问器）
 */

/* ============================================================
   工具
   ============================================================ */

function _esc(str) {
  const d = document.createElement('div');
  d.textContent = str == null ? '' : String(str);
  return d.innerHTML;
}

/* ============================================================
   UI 本地状态（不共享）与动效快照
   ============================================================ */

let _ui = {
  mode: null,          // null | mark-confirm | pair-target | pair-guess | pair-own | solo | scan | scan-guess | scan-own
                       // | neq | walkie-card | walkie-target | log | sticky | eqtag
                       // | super | super-guess | super-own | ray-target | ray-guess | ray-own
                       // | battery | radar | coffee | alert
  targetSeat: null,
  targetCardId: null,
  guess: null,         // {kind:'blue',num} | {kind:'yellow'}
  ownCard: null,       // 自选公开牌 id
  scanSrc: null,       // 'skill' | 'eq3' | 'eq5'
  scanSel: [],         // 扫描/≠/＝ 选择集 [{seat, si, idx, id}]
  fromCardId: null,    // 对讲机：我挑出的牌
  superShare: null,    // 超级探测器：目标份下标
  rayOpts: [],         // X/Y射线：两个猜测选项 [{kind,num}]
  rayOwn: { a: null, b: null }, // X/Y射线：两选项对应自选牌 id
  batterySel: [],      // 备用电池：已选玩家座位
  markCardId: null,    // 开局标记：待确认的牌 id
  alertSel: [],        // #13 剪所有红色导线：已选牌 id（全场任意未公开牌）
  equipInfoNo: null,   // 正在查看说明的道具编号（中央弹窗）
};

let _prevAnim = { first: true, dealStamp: null, failures: 0, revealed: new Set(), defused: null };

/* ============================================================
   弹窗 / 弹层
   ============================================================ */

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('show');
  if (id === 'modalOverlay') _ui.equipInfoNo = null;
}

function _resetUiFlow() {
  const ov = document.getElementById('sheetOverlay');
  if (ov) ov.classList.remove('show');
  _ui.mode = null;
  _ui.targetSeat = null;
  _ui.targetCardId = null;
  _ui.guess = null;
  _ui.ownCard = null;
  _ui.scanSrc = null;
  _ui.scanSel = [];
  _ui.fromCardId = null;
  _ui.superShare = null;
  _ui.rayOpts = [];
  _ui.rayOwn = { a: null, b: null };
  _ui.batterySel = [];
  _ui.markCardId = null;
  _ui.alertSel = [];
}

/** 联机层收到他人道具锁时清理本端进行中的选择流程（不重绘，由调用方统一渲染） */
window._olCancelLocalFlow = _resetUiFlow;

function closeSheet() {
  _resetUiFlow();
  render();
}

function _openSheet() {
  const ov = document.getElementById('sheetOverlay');
  if (ov) ov.classList.add('show');
}

/** 根据 _ui.mode 刷新弹层内容（弹层在 #app 之外，render 后需独立刷新） */
function _refreshSheet() {
  const content = document.getElementById('sheetContent');
  if (!content) return;
  let html = null;
  if (_ui.mode === 'mark-confirm') html = _markConfirmSheetHTML();
  else if (_ui.mode === 'solo') html = _soloSheetHTML();
  else if (_ui.mode === 'pair-guess' || _ui.mode === 'scan-guess' || _ui.mode === 'super-guess') html = _guessSheetHTML();
  else if (_ui.mode === 'pair-own' || _ui.mode === 'scan-own' || _ui.mode === 'super-own') html = _ownPickSheetHTML();
  else if (_ui.mode === 'walkie-target') html = _walkieTargetSheetHTML();
  else if (_ui.mode === 'ray-guess') html = _rayGuessSheetHTML();
  else if (_ui.mode === 'ray-own') html = _rayOwnSheetHTML();
  else if (_ui.mode === 'battery') html = _batterySheetHTML();
  else if (_ui.mode === 'radar') html = _radarSheetHTML();
  else if (_ui.mode === 'coffee') html = _coffeeSheetHTML();
  else if (_ui.mode === 'log') html = _logListHTML();
  if (html !== null) content.innerHTML = html;
}

/* ============================================================
   基础查询
   ============================================================ */

function _actorSeat() {
  if (!S || !S.players) return null;
  if (S.freeCut) {
    if (S.phase !== 'play') return null;
    const mine = mySeat();
    if (mine !== null) return _freeCutEligible(mine) ? mine : null;
    if (typeof S.currentSeat === 'number' && S.currentSeat >= 0
        && S.players[S.currentSeat] && _freeCutEligible(S.currentSeat)) {
      return S.currentSeat;
    }
    return null;
  }
  if (typeof S.currentSeat !== 'number' || S.currentSeat < 0) return null;
  if (!S.players[S.currentSeat]) return null;
  return S.currentSeat;
}

/** 当前道具选择流程的操作座位（跨回合道具锁优先） */
function _equipFlowSeat() {
  const lock = _equipLockActive();
  if (lock) return _equipLockOwnedBy(mySeat()) ? lock.seat : null;
  return _actorSeat();
}

/** 是否轮到本设备行动 */
function _myTurn() {
  if (!S || S.phase !== 'play' || S.pending || S.result || S.fx) return false;
  const a = _actorSeat();
  return a !== null && canActAs(a);
}

function _playerName(seat) {
  return (S && S.players && S.players[seat]) ? S.players[seat].name : '玩家' + (seat + 1);
}

function _locateCard(seat, cardId) {
  const p = S && S.players && S.players[seat];
  if (!p) return null;
  for (let si = 0; si < (p.shares || []).length; si++) {
    const idx = p.shares[si].findIndex(c => c.id === cardId);
    if (idx >= 0) return { si, idx };
  }
  return null;
}

/* ============================================================
   着陆页
   ============================================================ */

/** 炸药捆+定时器（着陆页装饰与对局头部共用） */
function _bombSVG(className) {
  return `
  <svg class="${className}" viewBox="0 0 170 152" aria-hidden="true">
    <g stroke="#25324e" stroke-width="3.5">
      <rect x="14" y="16" width="34" height="106" rx="17" fill="#e8402a"/>
      <rect x="68" y="10" width="34" height="112" rx="17" fill="#e8402a"/>
      <rect x="122" y="18" width="34" height="104" rx="17" fill="#e8402a"/>
    </g>
    <g stroke="#25324e" stroke-width="3">
      <ellipse cx="31" cy="26" rx="13.5" ry="7.5" fill="#ff9b76"/>
      <ellipse cx="85" cy="20" rx="13.5" ry="7.5" fill="#ff9b76"/>
      <ellipse cx="139" cy="28" rx="13.5" ry="7.5" fill="#ff9b76"/>
    </g>
    <ellipse cx="31" cy="26" rx="6" ry="3" fill="#d33222"/>
    <ellipse cx="85" cy="20" rx="6" ry="3" fill="#d33222"/>
    <ellipse cx="139" cy="28" rx="6" ry="3" fill="#d33222"/>
    <rect x="27" y="46" width="6" height="54" rx="3" fill="#ff7a5c" opacity=".75"/>
    <rect x="81" y="42" width="6" height="58" rx="3" fill="#ff7a5c" opacity=".75"/>
    <rect x="135" y="48" width="6" height="52" rx="3" fill="#ff7a5c" opacity=".75"/>
    <rect x="4" y="62" width="162" height="20" rx="9" fill="#25324e"/>
    <rect x="76" y="64" width="18" height="16" rx="4" fill="#f6b62b"/>
    <rect x="36" y="70" width="98" height="74" rx="11" fill="#1d2a44" stroke="#25324e" stroke-width="3.5"/>
    <rect x="46" y="79" width="78" height="30" rx="5" fill="#0e1a33" stroke="#3d5378" stroke-width="2.5"/>
    <text x="85" y="101" text-anchor="middle" fill="#7fd7ff" font-size="21" font-weight="800" letter-spacing="3" font-family="ui-monospace, Consolas, Menlo, monospace">00:02</text>
    <circle cx="57" cy="124" r="9.5" fill="#e8402a" stroke="#25324e" stroke-width="3"/>
    <circle cx="54" cy="121" r="3" fill="#fff" opacity=".65"/>
    <g fill="#3a4d75">
      <rect x="76" y="108" width="13" height="10" rx="3"/><rect x="92" y="108" width="13" height="10" rx="3"/><rect x="108" y="108" width="13" height="10" rx="3"/>
      <rect x="76" y="121" width="13" height="10" rx="3"/><rect x="92" y="121" width="13" height="10" rx="3"/><rect x="108" y="121" width="13" height="10" rx="3"/>
    </g>
  </svg>`;
}

/** 着陆页散落装饰（纯 SVG，无图片）：炸药捆+定时器 / 导线 / 剪刀 / 兔子 / 猫 / 小狗 / 闪光 */
function _landingDecoHTML() {
  return `
  <svg class="deco deco-wire" viewBox="0 0 168 120" aria-hidden="true">
    <g fill="none" stroke-linecap="round">
      <path d="M14,88 C34,30 60,24 80,62 C94,90 114,94 140,58" stroke="#25324e" stroke-width="13"/>
      <path d="M8,46 C44,64 54,98 86,90 C114,84 120,44 146,42" stroke="#25324e" stroke-width="13"/>
      <path d="M18,66 C58,86 68,42 98,54 C122,64 126,86 142,76" stroke="#25324e" stroke-width="13"/>
      <path d="M14,88 C34,30 60,24 80,62 C94,90 114,94 140,58" stroke="#dc3d36" stroke-width="7.5"/>
      <path d="M8,46 C44,64 54,98 86,90 C114,84 120,44 146,42" stroke="#eac31e" stroke-width="7.5"/>
      <path d="M18,66 C58,86 68,42 98,54 C122,64 126,86 142,76" stroke="#54989e" stroke-width="7.5"/>
    </g>
    <g transform="translate(146,54) rotate(-30)">
      <rect x="-10" y="-8" width="28" height="16" rx="5" fill="#cfd8e8" stroke="#25324e" stroke-width="3.5"/>
      <rect x="-3" y="-3.5" width="14" height="7" rx="2.5" fill="#8b97ad"/>
    </g>
    <g transform="translate(142,78) rotate(16)">
      <rect x="-8" y="-6" width="20" height="12" rx="4" fill="#cfd8e8" stroke="#25324e" stroke-width="3.5"/>
    </g>
  </svg>
  <svg class="deco deco-scissors" viewBox="0 0 90 92" aria-hidden="true">
    <circle cx="30" cy="72" r="11" fill="#f6b62b" stroke="#25324e" stroke-width="3.5"/>
    <circle cx="30" cy="72" r="5" fill="#f8f2e3" stroke="#25324e" stroke-width="2.5"/>
    <circle cx="60" cy="72" r="11" fill="#f6b62b" stroke="#25324e" stroke-width="3.5"/>
    <circle cx="60" cy="72" r="5" fill="#f8f2e3" stroke="#25324e" stroke-width="2.5"/>
    <path d="M26,63 L64,14 L74,22 L36,71 Z" fill="#e7edf6" stroke="#25324e" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M64,63 L26,14 L16,22 L54,71 Z" fill="#e7edf6" stroke="#25324e" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="45" cy="43" r="4" fill="#25324e"/>
  </svg>
  <svg class="deco deco-cat" viewBox="0 0 100 100" aria-hidden="true">
    <path d="M18,42 L26,4 L56,26 Z" fill="#8a93a8" stroke="#25324e" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M82,42 L74,4 L44,26 Z" fill="#8a93a8" stroke="#25324e" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M28,32 L32,14 L45,25 Z" fill="#ffc6d9"/>
    <path d="M72,32 L68,14 L55,25 Z" fill="#ffc6d9"/>
    <ellipse cx="50" cy="58" rx="35" ry="31" fill="#8a93a8" stroke="#25324e" stroke-width="3.5"/>
    <ellipse cx="50" cy="76" rx="21" ry="13" fill="#fff" stroke="#25324e" stroke-width="3"/>
    <ellipse cx="36" cy="55" rx="9.5" ry="10.5" fill="#fff" stroke="#25324e" stroke-width="3"/>
    <ellipse cx="64" cy="55" rx="9.5" ry="10.5" fill="#fff" stroke="#25324e" stroke-width="3"/>
    <circle cx="36" cy="56" r="4.5" fill="#25324e"/><circle cx="38" cy="53" r="1.6" fill="#fff"/>
    <circle cx="64" cy="56" r="4.5" fill="#25324e"/><circle cx="66" cy="53" r="1.6" fill="#fff"/>
    <path d="M45,68 L55,68 L50,74 Z" fill="#ff8fa8" stroke="#25324e" stroke-width="2.5" stroke-linejoin="round"/>
    <ellipse cx="50" cy="80" rx="6.5" ry="4.5" fill="#25324e"/>
    <ellipse cx="50" cy="82.5" rx="3.2" ry="2.2" fill="#ff8fa8"/>
  </svg>
  <svg class="deco deco-bunny" viewBox="0 0 100 104" aria-hidden="true">
    <ellipse cx="33" cy="27" rx="10" ry="24" fill="#fff" stroke="#25324e" stroke-width="3.5" transform="rotate(-14 33 27)"/>
    <ellipse cx="33" cy="27" rx="4.5" ry="16" fill="#ffc6d9" transform="rotate(-14 33 27)"/>
    <ellipse cx="67" cy="27" rx="10" ry="24" fill="#fff" stroke="#25324e" stroke-width="3.5" transform="rotate(14 67 27)"/>
    <ellipse cx="67" cy="27" rx="4.5" ry="16" fill="#ffc6d9" transform="rotate(14 67 27)"/>
    <ellipse cx="50" cy="66" rx="33" ry="28" fill="#fff" stroke="#25324e" stroke-width="3.5"/>
    <circle cx="26" cy="74" r="5.5" fill="#ffc6d9"/>
    <circle cx="74" cy="74" r="5.5" fill="#ffc6d9"/>
    <path d="M30,62 q7,-9 14,0 M56,62 q7,-9 14,0" fill="none" stroke="#25324e" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M46,72 L54,72 L50,77 Z" fill="#ff8fa8" stroke="#25324e" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M50,77 q0,4 -5,5 M50,77 q0,4 5,5" fill="none" stroke="#25324e" stroke-width="2.5" stroke-linecap="round"/>
  </svg>
  <svg class="deco deco-dog" viewBox="0 0 100 100" aria-hidden="true">
    <ellipse cx="17" cy="55" rx="11" ry="20" fill="#57627a" stroke="#25324e" stroke-width="3.5" transform="rotate(14 17 55)"/>
    <ellipse cx="83" cy="55" rx="11" ry="20" fill="#57627a" stroke="#25324e" stroke-width="3.5" transform="rotate(-14 83 55)"/>
    <ellipse cx="50" cy="52" rx="32" ry="28" fill="#fff" stroke="#25324e" stroke-width="3.5"/>
    <defs><clipPath id="bbd-dog-clip"><ellipse cx="50" cy="52" rx="32" ry="28"/></clipPath></defs>
    <ellipse cx="63" cy="44" rx="16" ry="13" fill="#b9c2d4" clip-path="url(#bbd-dog-clip)"/>
    <circle cx="38" cy="48" r="4" fill="#25324e"/>
    <circle cx="63" cy="48" r="4" fill="#25324e"/>
    <ellipse cx="50" cy="68" rx="17" ry="12.5" fill="#fff" stroke="#25324e" stroke-width="3"/>
    <ellipse cx="50" cy="61" rx="7" ry="5" fill="#25324e"/>
    <path d="M50,66 v5 M50,71 q-6,5 -10,1 M50,71 q6,5 10,1" fill="none" stroke="#25324e" stroke-width="3" stroke-linecap="round"/>
    <path d="M43,73 q7,13 14,0 z" fill="#ff8fa8" stroke="#25324e" stroke-width="3" stroke-linejoin="round"/>
  </svg>
  ${_bombSVG('deco deco-bomb')}
  <svg class="deco deco-star1" viewBox="0 0 24 24" aria-hidden="true"><path d="M12,1.5 L14.6,9.4 L22.5,12 L14.6,14.6 L12,22.5 L9.4,14.6 L1.5,12 L9.4,9.4 Z" fill="#f6b62b" stroke="#25324e" stroke-width="2.2" stroke-linejoin="round"/></svg>
  <svg class="deco deco-star2" viewBox="0 0 24 24" aria-hidden="true"><g fill="#fff" stroke="#25324e" stroke-width="2"><rect x="9" y="1" width="6" height="6" rx="1.5"/><rect x="1" y="9" width="6" height="6" rx="1.5"/><rect x="17" y="9" width="6" height="6" rx="1.5"/><rect x="9" y="17" width="6" height="6" rx="1.5"/></g></svg>
  <svg class="deco deco-star3" viewBox="0 0 24 24" aria-hidden="true"><path d="M12,1.5 L14.6,9.4 L22.5,12 L14.6,14.6 L12,22.5 L9.4,14.6 L1.5,12 L9.4,9.4 Z" fill="#f6b62b" stroke="#25324e" stroke-width="2.2" stroke-linejoin="round"/></svg>
  <svg class="deco deco-star4" viewBox="0 0 24 24" aria-hidden="true"><g fill="#fff" stroke="#25324e" stroke-width="2"><rect x="9" y="1" width="6" height="6" rx="1.5"/><rect x="1" y="9" width="6" height="6" rx="1.5"/><rect x="17" y="9" width="6" height="6" rx="1.5"/><rect x="9" y="17" width="6" height="6" rx="1.5"/></g></svg>
  <svg class="deco deco-star5" viewBox="0 0 24 24" aria-hidden="true"><path d="M12,1.5 L14.6,9.4 L22.5,12 L14.6,14.6 L12,22.5 L9.4,14.6 L1.5,12 L9.4,9.4 Z" fill="#f6b62b" stroke="#25324e" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
}

function renderLandingHTML() {
  return `
  <div class="landing">
    ${_landingDecoHTML()}
    <h1 class="landing-title">炸弹克星</h1>
    <div class="landing-sub">2~5 人 · 合作推理桌游</div>
    <div class="landing-tags">
      <span class="landing-tag">🔍 数字推理</span>
      <span class="landing-tag">🤝 全队合作</span>
      <span class="landing-tag">✂️ 剪到红线就爆炸</span>
    </div>
    <div class="landing-btns">
      <!--ONLINE_BTN-->
      <button class="start-btn ghost" onclick="showRules()">📜 规则速览</button>
    </div>
    <div class="credit">@imStar100</div>
  </div>`;
}

/* ============================================================
   规则弹窗（着陆页与对局内共用 #modalOverlay）
   ============================================================ */

function _missionSpecialRulesHTML(mission, pCount) {
  const setup = missionSetup(mission, pCount);
  const blocks = [];
  if (setup.orderCount) {
    const order = (S && S.board && Array.isArray(S.board.orderNums)) ? S.board.orderNums : [];
    const needText = setup.orderNeed > 2 ? `≥${setup.orderNeed} 根（须 4/4 全部公开）` : '≥2 根';
    blocks.push(`<h3>⏱ 剪线顺序</h3>
      <p>开局随机抽出 ${setup.orderCount} 个蓝色数字作为剪线顺序${order.length ? `：<b>${order.join(' → ')}</b>` : ''}。必须按该顺序公开蓝色导线，前一个数字公开 ${needText} 后才能公开下一个；违反顺序立即爆炸。</p>`);
  }
  if (setup.timerSec) {
    const mins = Math.round((mission.timerSec || 0) / 60);
    const mins2 = Math.round((mission.timerSecTwo || mission.timerSec || 0) / 60);
    const timeText = mins === mins2 ? `${mins} 分钟` : `${mins} 分钟（2 人局 ${mins2} 分钟）`;
    blocks.push(`<h3>⌛ 倒计时${setup.freeCut ? '与自由剪线' : ''}</h3>
      <p>从发牌后可查看手牌开始 ${timeText} 倒计时，标记阶段同样计时；归零时仍有导线未公开即失败${setup.freeCut ? '。任意玩家均可剪线，但同一时间只能一人操作；3 人及以上时，刚剪过线的玩家不能连续再剪' : ''}。</p>`);
  }
  if (setup.excludeEquip.length) {
    const names = setup.excludeEquip.map(n => `【${EQUIPMENT_LIB[n] ? EQUIPMENT_LIB[n].name : n}】`).join('、');
    blocks.push(`<p>本关不会抽到 ${names}。</p>`);
  }
  if (setup.redBlueCount) {
    const nums = (S && S.board && Array.isArray(S.board.redBlueNums)) ? S.board.redBlueNums : [];
    blocks.push(`<h3>🔴 蓝线视为红导线</h3>
      <p>开局随机选出 ${setup.redBlueCount} 个数字${nums.length ? `（本局：<b>${nums.join('、')}</b>）` : ''}，这些数字的蓝导线本局视为红色导线：不能作为蓝色被猜测/扫描；只能在该玩家手上只剩这些牌时通过「公开红色导线」公开。对应数字的道具不会出现。</p>
      <p>开局蓝线信息标记仍可正常放置。2 人局：队长不能进行开局蓝线信息标记。</p>`);
  }
  if (setup.equipLocks) {
    const locks = (S && Array.isArray(S.equipment))
      ? S.equipment.filter(e => typeof e.lockNum === 'number').map(e => `道具${e.no} (🔒${e.lockNum})`)
      : [];
    blocks.push(`<h3>🔒 失踪的装备</h3>
      <p>每张道具都被锁上了${locks.length ? `（${locks.join('、 ')}）` : ''}。道具激活需同时满足：原编号蓝色导线公开 ≥2 张 + 🔒数字在场上公开 ≥2 张。</p>`);
  }
  if (setup.equipChain) {
    const ch = (S && S.equipChain) ? S.equipChain : null;
    const target = ch && typeof ch.target === 'number' ? ch.target : null;
    const hiddenLeft = (S && Array.isArray(S.equipment)) ? S.equipment.filter(e => e.hidden).length : 0;
    blocks.push(`<h3>🔧 隐藏道具 · 链式解锁</h3>
      <p>本局道具区的牌全部隐藏并锁上。开局随机选择 1 个蓝色数字${target ? `（本局当前目标：<b>蓝色 ${target}</b>）` : ''}；该数字的 4 根蓝色导线全部公开后，自动解锁并激活，再随机选择下一个目标，依此类推。</p>
      <p>所有道具都已解锁并激活、或蓝色导线已全部公开时，不再选择数字；${hiddenLeft > 0 ? `剩余 ${hiddenLeft} 张` : '尚未解锁的'}道具保持隐藏、不再揭示。</p>`);
  }
  if (setup.redAlert) {
    blocks.push(`<h3>🚨 红色警报</h3>
      <p>本局 3 根红色导线从队长起按座位逐人发放 1 根（2 人局队长 2 根、两份手牌各 1 张；4~5 人局后置位可能没有红线），其余 48 根蓝导线均分；没有黄色导线。</p>
      <p>本局跳过开局信息标记：${pCount === 2 ? '2 人局队长不进行任何标记，队友随机标记 1 张蓝色导线。' : '由系统随机标记每名玩家 1 张蓝色导线。'}</p>
      <p>「公开红色导线」替换为「剪所有红色导线」：自己回合从全场未公开导线中恰好选择 3 张（可含自己），3 张全部为红色导线则一起公开；含任意非红线立即爆炸判负（不计失误次数，稳定剂无效）。</p>`);
  }
  if (setup.expert) {
    const cap = (S && Array.isArray(S.players) && typeof S.captainSeat === 'number'
      && S.players[S.captainSeat]) ? S.players[S.captainSeat].name : '';
    blocks.push(`<h3>⚠️ 高危拆弹专家</h3>
      <p>本局队长成为「高危拆弹专家」${cap ? `：<b>${_esc(cap)}</b>` : ''}。专家进行双人剪线时若失误，炸弹立即爆炸。</p>
      <p>专家不能使用【稳定剂】；其他玩家与单人剪线、道具扫描等行动不受影响。</p>`);
  }
  if (setup.liar) {
    const cap = (S && Array.isArray(S.players) && typeof S.captainSeat === 'number'
      && S.players[S.captainSeat]) ? S.players[S.captainSeat].name : '';
    blocks.push(`<h3>🤥 匹诺曹</h3>
      <p>本局队长是<b>「匹诺曹」</b>${cap ? `：<b>${_esc(cap)}</b>` : ''}，不能进行开局信息标记，也不能使用双重探测器或任何道具。</p>
      <p>系统会在匹诺曹手牌放置 2 个错误信息标记：显示的数字不等于该牌真实数字。对匹诺曹发起双人剪线失误时，该牌只按「被猜的数字」显示错误标记。</p>
      <p>匹诺曹作为猜测方时行为正常。</p>`);
  }
  if (setup.bat) {
    blocks.push(`<h3>🦇 蝙蝠之友</h3>
      <p>本局没有开局信息标记，发牌后由队长直接开始。道具区只有【通用雷达】，开局即生效、不消耗、不能手动使用。</p>
      <p>每回合开始系统从 1~12 洗混队列中揭示一个数字 N，并同步触发一次【通用雷达】。回合玩家指定 1 名持有未公开蓝色 N 的玩家（可为自己）执行剪线行动，行动者只能对 N 进行双人/单人剪线；结算后从回合玩家的下一位继续。</p>
      <p>若当前玩家手上只剩红色导线时，本回合不触发雷达，只能公开红色导线。</p>`);
  }
  if (setup.wolf) {
    blocks.push(`<h3>🐺 大灰狼</h3>
      <p>每份手牌随机 1 张不参与排序，固定钉在该份最右侧并公开标记【X】。</p>
      <p>【X】牌不能被任何道具选中或探测：双重/三重探测器不能选择包含 X 的相邻组；超级探测器与通用雷达忽略 X；便利贴、＝、≠、X/Y 射线不能以 X 为目标。双人剪线、开局信息标记、失误落标不受限制。</p>
      <p>本局不会出现【对讲机】。</p>`);
  }
  if (setup.parity) {
    blocks.push(`<h3>🦆 烤鸭危机</h3>
      <p>本局所有信息标记只显示【奇】/【偶】：开局标记、便利贴、双人剪线失误标记，以及探测器/射线失误落下的身份标记，均只公开该蓝线的奇偶。</p>
      <p>标记以外的信息仍为真实数字：命中后公开的牌面、探测器命中/未命中日志、雷达结果都不受影响。</p>`);
  }
  return blocks.join('');
}

/** 对局内关卡标签：查看本关规则（含本局随机结果） */
function showMissionRules() {
  if (!S || !S.missionId || !MISSIONS[S.missionId]) return;
  const mission = MISSIONS[S.missionId];
  const meta = _missionMeta(mission);
  const pCount = S.pCount || 2;
  const el = document.getElementById('modalContent');
  if (!el) return;
  const setup = missionSetup(mission, pCount);
  const hidden = missionHasHiddenPick(mission)
    ? '<p>数轴板会标出全部候选导线，同时牌库只随机混入其中使用的导线。</p>'
    : '';
  const actionLine = setup.redAlert
    ? '双人剪线、单人剪线或「剪所有红色导线」'
    : (setup.bat
      ? '按系统揭示的数字 N 进行双人/单人剪线，或在仅剩红导线时公开红色导线'
      : '双人剪线、单人剪线或公开红色导线');
  const markLine = setup.redAlert
    ? '本局跳过开局信息标记。'
    : (setup.bat
      ? '本局跳过开局信息标记，发牌后由队长直接开始。'
      : (setup.liar
        ? '本局跳过匹诺曹的开局信息标记，其余玩家正常标记。'
        : (setup.parity
          ? '开局每人必须公开标记 1 张自己的蓝色导线（本关只宣告奇/偶）。'
          : '开局每人必须公开标记 1 张自己的蓝色导线。')));
  el.innerHTML = `
    <h2>📜 ${_esc(meta.code)} ${_esc(meta.name)}</h2>
    <div class="rules-scroll">
      <h3>🧵 本局导线（${pCount} 人局）</h3>
      <p>${_esc(missionWiresText(setup) || '无红/黄导线')}</p>
      ${hidden}
      ${_missionSpecialRulesHTML(mission, pCount)}
      <h3>🎯 胜利条件</h3>
      <p>全场所有导线全部公开即拆弹成功${setup.timerSec ? '；倒计时内未完成则失败' : ''}。</p>
      <h3>🔁 回合与行动</h3>
      <p>每回合可使用已解锁道具（每张限 1 次），并执行 1 次行动：${actionLine}。${markLine}</p>
      <h3>💥 失误</h3>
      <p>${pCount} 人局允许 ${pCount - 1} 次失误，第 ${pCount} 次失误失败；指认到红色导线立即爆炸。${setup.expert ? '高危拆弹专家的双人剪线失误立即爆炸。' : ''}</p>
    </div>
    <button class="btn-full btn-primary" data-testid="mission-rules-close" onclick="closeModal('modalOverlay')">知道了</button>
    <button class="btn-full btn-secondary" onclick="showRules()">📜 查看完整规则</button>`;
  const ov = document.getElementById('modalOverlay');
  if (ov) ov.classList.add('show');
}

function showRules() {
  const el = document.getElementById('modalContent');
  if (!el) return;
  el.innerHTML = `
    <h2>📜 规则速览</h2>
    <div class="rules-scroll">
      <h3>🎯 胜利条件</h3>
      <p>全队合作：场上所有导线（48 个蓝导线 + X 个黄导线 + X 个红导线）<b>全部公开</b> = 拆弹成功</p>
      <h3>🧩 开局导线分配</h3>
      <p>① 导线构成<u>（红/黄线开局将自动标记到数轴）</u><br>
      · 蓝线 1~12 <b>各 4 张</b>（共 48 张）<br>
      · 红线 1.5~11.5 按关卡随机抽取<br>
      · 黄线 1.1~11.1 按关卡随机抽取<br>
      ② 随机选中一名玩家成为队长，随后全部导线洗混尽可能均分给各个玩家，每份从小到大排列，发牌后每人<b>必须</b>公开标记自己 1 张蓝色导线</p>
      <table>
        <thead><tr><th>人数</th><th>手牌分配</th></tr></thead>
        <tbody>
          <tr><td>2 人</td><td>将导线分成 4 份，每人 2 份</td></tr>
          <tr><td>3 人</td><td>将导线分成 4 份，队长 2 份，其余各 1 份</td></tr>
          <tr><td>4 人</td><td>将导线分成 4 份，每人 1 份</td></tr>
          <tr><td>5 人</td><td>将导线分成 5 份，每人 1 份</td></tr>
        </tbody>
      </table>
      <h3>🔁 回合内操作</h3>
      <p>可随意使用道具、技能，并执行<b>1 次行动</b></p>
      <table>
        <thead><tr><th>行动</th><th>说明</th></tr></thead>
        <tbody>
          <tr><td>✂️ 双人剪线</td><td>指认其他玩家 1 张未公开牌，猜「蓝色 N」或「黄色」<br>
          ✔ 命中 → 该牌与你的同数字（或黄色）牌各公开 1 张<br>
          × 失误 → 该牌真实信息将被标记，并累计 1 次失误<br>
          <b>💥若指认到红色导线 → 立即爆炸！</b></td></tr>
          <tr><td>✂️ 单人剪线</td><td>仅以下场景可以进行：<br>① 某数字已公开 2 张且剩余 2 张都在你手上 → 可公开这 2 张；<br>② 你持有某数字全部 4 张 → 可全部公开；<br>③ 全部未公开黄线都在你手上 → 可全部公开（清收）；</td></tr>
          <tr><td>🚨 公开红线</td><td>持红色导线玩家在自己其他导线全部公开后，可在回合中公开自己剩余的全部红色导线。</td></tr>
          <tr><td>🚨 剪所有红色导线</td><td>仅关卡 #13（替换「公开红线」）：自己回合从全场未公开导线中恰好选 3 张（可含自己）；3 张全红 → 一起公开，否则<b>立即爆炸判负</b>（不计失误，稳定剂无效）。</td></tr>
        </tbody>
      </table>
      <p>⏭️ 已公开全部手牌的玩家，轮到其回合时将<b>自动跳过</b></p>
      <h3>🔧 道具介绍</h3>
      <p>开局随机抽「人数」张道具加入游戏；某编号蓝色导线公开 ≥2 张时，自动解锁对应编号道具，每张每局限用 1 次。道具 1、4、12 可在任意玩家回合使用，其余道具仅在自己回合使用</p>
      <table>
        <thead><tr><th>道具</th><th>效果</th></tr></thead>
        <tbody>
          <tr><td>① ≠标签</td><td>选自己同一份相邻 2 张（编号不同、至少 1 张蓝、可含已公开）标【≠】，宣告两张编号不同；<b>任意回合可用</b></td></tr>
          <tr><td>② 📻 对讲机</td><td>与另一名玩家各选 1 张未公开导线交换；双方拿到新导线后<b>自动按照顺序</b>加入手牌</td></tr>
          <tr><td>③ 🔍 三重探测器</td><td>立即剪线：选其他玩家同一份相邻 3 张手牌，猜「其中至少 1 张为蓝色 N」</td></tr>
          <tr><td>④ 📃 便利贴</td><td>再标记自己 1 张未标记的蓝色导线，向全场宣告其数字；<b>任意回合可用</b></td></tr>
          <tr><td>⑤ 🛰️ 超级探测器</td><td>立即剪线：选其他玩家一整份手牌，猜「其中有蓝色 N」，命中者自选 1 张公开</td></tr>
          <tr><td>⑥ 🧯 抑制器</td><td>失误 −1（失误为 0 时不可用）</td></tr>
          <tr><td>⑦ 🔋 备用电池</td><td>恢复 1~2 名本局已用过「双重探测器」者的使用次数</td></tr>
          <tr><td>⑧ 📡 通用雷达</td><td>选一个数字：自动公布每人各手牌是否还有该数字蓝线未公开</td></tr>
          <tr><td>⑨ 🧪 稳定剂</td><td>本回合剪线失误不计、红线不引爆</td></tr>
          <tr><td>⑩ ➿ X/Y射线</td><td>立即剪线：指定其他玩家 1 张牌，进行 2 个选项猜测「（蓝A/蓝B）或（蓝A/黄）」</td></tr>
          <tr><td>⑪ ☕ 咖啡瓶</td><td>跳过自己回合，指定 1 名仍有未公开手牌的玩家接续</td></tr>
          <tr><td>⑫ ＝标签</td><td>选自己同一份相邻 2 张（蓝蓝同数字 / 黄黄 / 红红，至少 1 张未公开）标【＝】，宣告两张编号相同；<b>任意回合可用</b></td></tr>
        </tbody>
      </table>
      <h3>💥 失误</h3>
      <p>允许 人数−1 次失误，第 N 次失误（N = 人数）时游戏失败。（双人剪线时，指认到红色导线时，立刻游戏失败）</p>
      <h3>🔎 双重探测器（每人每局 1 次）</h3>
      <p>本回合的双人剪线升级为：指定他人同一份内相邻 2 张，猜「其中至少 1 张是蓝色 N」。命中 → 对方自选 1 张公开、你公开同数字导线；未命中 → 对方标记 1 张非红色导线。</p>
    </div>
    <button class="btn-full btn-primary" onclick="closeModal('modalOverlay')">知道了</button>`;
  const ov = document.getElementById('modalOverlay');
  if (ov) ov.classList.add('show');
}

/* ============================================================
   日志弹层
   ============================================================ */

function showLogSheet() {
  _ui.mode = 'log';
  _openSheet();
  _refreshSheet();
}

function _lastLogHTML() {
  const list = (S && S.log) || [];
  const last = list[list.length - 1];
  if (!last) return '<span class="log-hint">💬 日志</span>';
  return `<span class="log-msg ${last.cls || ''}">${_esc(last.msg)}</span><span class="log-hint">💬 日志</span>`;
}

function _logListHTML() {
  const list = (S && S.log) ? S.log.slice().reverse() : [];
  return `
  <div class="sheet-head"><span>💬 对局日志</span><button class="sheet-close" onclick="closeSheet()">✕</button></div>
  <div class="log-list">
    ${list.map(l => `<div class="log-item ${l.cls || ''}">${_esc(l.msg)}</div>`).join('')}
  </div>`;
}

/* ============================================================
   主渲染
   ============================================================ */

function render() {
  const app = document.getElementById('app');
  if (!app) { _refreshSheet(); return; }

  if (!S || S.phase === 'landing' || !S.players || !S.players.length) {
    _clearBubbles();
    app.innerHTML = (typeof window.renderLanding === 'function')
      ? window.renderLanding() : renderLandingHTML();
    _refreshSheet();
    _refreshEquipInfo();
    if (typeof onlineAfterRender === 'function') onlineAfterRender();
    return;
  }

  if (S.phase === 'mark') app.innerHTML = _gameShellHTML(_markViewHTML());
  else app.innerHTML = _gameShellHTML(_gameViewHTML());

  // 发牌后吐司提示全员进入标记操作（按局去重，联机各端各自弹出）
  if (S.phase === 'mark' && window._markToastFor !== S.dealStamp) {
    window._markToastFor = S.dealStamp;
    showToast('📌 已发牌！请点击自己的 1 张蓝色导线放置信息标记');
  }

  // 结算弹窗：按 局标识+结果 去重，每局每设备只自动弹一次
  if (S.phase === 'over' && S.result) {
    const key = (S.dealStamp || 0) + '|' + (S.result.win ? 'win' : (S.result.reason || 'boom'));
    if (window._endShownFor !== key) {
      window._endShownFor = key;
      showEndModal();
    }
  } else {
    // 新一局/回对局：关掉遗留的上一局结算弹窗（房主「再来一局」时远端设备必须自动关闭）
    const em = document.getElementById('endModal');
    if (em && em.classList.contains('show')) em.classList.remove('show');
  }

  _applyAnimations(app);
  _fitCardRows(app);
  if (S.fx) _fxAdopt(S.fx);             // 刷新/重进后捡回自己未结算的宣告
  _refreshSheet();
  _refreshEquipInfo();
  if (typeof onlineAfterRender === 'function') onlineAfterRender();
}

/** 当前关卡小标签（#4 等），点击查看本关规则 */
function _missionTagHTML() {
  if (!S || !MISSIONS || !MISSIONS[S.missionId]) return '';
  const meta = _missionMeta(MISSIONS[S.missionId]);
  if (!meta.code) return '';
  return `<button class="mission-tag" data-testid="mission-tag" onclick="showMissionRules()" title="查看本关规则">${_esc(meta.code)}</button>`;
}

/** 游戏页公共外壳：头部（标题左 / 按钮右）+ 内容 */
function _gameShellHTML(core) {
  return `
  <div class="game-header">
    <span class="header-title">${_bombSVG('header-bomb')}<span>炸弹克星</span>${_missionTagHTML()}</span>
    <span class="header-btns">
      <button class="icon-btn" onclick="showRules()">📜 规则</button>
      <button class="icon-btn" onclick="resetGame()">🚪 退出</button>
    </span>
  </div>
  ${core}`;
}

/** 日志条（移至数轴板上方） */
function _logBarHTML() {
  return `<div class="log-bar" onclick="showLogSheet()">${_lastLogHTML()}</div>`;
}

/* ============================================================
   本设备可见的座位（本人）
   ============================================================ */

function _ownSeats() {
  const out = [];
  if (!S || !S.players) return out;
  for (let s = 0; s < S.pCount; s++) if (canActAs(s)) out.push(s);
  return out;
}

/* ============================================================
   标记阶段视图
   ============================================================ */

function _markViewHTML() {
  const ownSeats = _ownSeats();
  const waiting = [];
  for (let s = 0; s < S.pCount; s++) if (!S.ready[s]) waiting.push(_playerName(s));

  const rows = [];
  for (let s = 0; s < S.pCount; s++) if (!ownSeats.includes(s)) rows.push(_playerRowHTML(s));

  const allMineReady = ownSeats.every(s => S.ready[s]);

  return `
  ${_logBarHTML()}
  ${_equipRowHTML()}
  ${_boardHTML()}
  <div class="players">${rows.join('')}</div>
  <div class="own-area">${ownSeats.map(s => _ownHandHTML(s)).join('')}</div>
  <div class="action-bar">
    ${(allMineReady || !ownSeats.length)
      ? `<div class="waiting-hint">⏳ 等待 ${waiting.map(_esc).join('、')} 完成标记…</div>`
      : `<div class="waiting-hint">👉 点击你手牌中的一张蓝色导线完成标记</div>`}
  </div>`;
}

/* ============================================================
   对局视图（play / over）
   ============================================================ */

function _gameViewHTML() {
  const ownSeats = _ownSeats();
  const rows = [];
  for (let s = 0; s < S.pCount; s++) if (!ownSeats.includes(s)) rows.push(_playerRowHTML(s));

  return `
  ${_logBarHTML()}
  ${_equipRowHTML()}
  ${_boardHTML()}
  ${_radarPanelHTML()}
  ${_walkiePanelHTML()}
  <div class="players">${rows.join('')}</div>
  <div class="own-area">${ownSeats.map(s => _ownHandHTML(s)).join('')}</div>
  ${S.phase === 'over' ? _endActionHTML() : _actionBarHTML()}`;
}

/** 【通用雷达】瞬态结果面板（回合结束时清空；各端同步显示） */
function _radarPanelHTML() {
  const r = S && S.radar;
  if (!r || !r.rows) return '';
  const rows = r.rows.map(row => {
    const per = row.per || [];
    const multi = per.length > 1;
    const chips = per.map((has, i) =>
      `<span class="radar-chip ${has ? 'yes' : 'no'}">${multi ? `第${i + 1}份手牌` : '手牌'}${has ? '有' : '无'}数字${r.num}</span>`).join('');
    const mine = mySeat() !== null && row.seat === mySeat();
    return `<div class="radar-row${mine ? ' mine' : ''}">
      <span class="radar-name">${_esc(_playerName(row.seat))}</span>
      <span class="radar-chips">${chips}</span>
    </div>`;
  }).join('');
  return `<div class="radar-panel${r.bat ? ' radar-bat' : ''}" data-testid="radar-panel">
    <div class="radar-head">${r.bat ? '🦇' : '📡'} 通用雷达：蓝色 ${r.num} 的未公开残留</div>
    ${rows}
  </div>`;
}

/** 【对讲机】交换结果面板：双方挑出/落点位次（牌面保持隐藏） */
function _walkiePanelHTML() {
  const w = S && S.walkieInfo;
  if (!w) return '';
  const pos = p => `第 ${p.si + 1} 份 · 第 ${p.idx + 1} 张`;
  const row = (seat, out, into) => `<div class="walkie-row">
    <span class="walkie-name">${_esc(_playerName(seat))}</span>
    <span class="walkie-line">交出 ${pos(out)} → 收到牌落点 ${pos(into)}</span>
  </div>`;
  return `<div class="walkie-panel" data-testid="walkie-panel">
    <div class="walkie-head">📻 对讲机交换完成（带 ⇄ 的为换入牌，牌面保持隐藏）</div>
    ${row(w.aSeat, w.aOut, w.aIn)}
    ${row(w.bSeat, w.bOut, w.bIn)}
  </div>`;
}

/* ============================================================
   终局按钮区（own-area 下方：再来一局 / 返回房间）
   ============================================================ */

function _endActionHTML() {
  if (!isHost()) {
    return `<div class="action-bar" data-testid="end-actions">
      <div class="bar-title">🏁 本局已结束</div>
      <div class="waiting-hint">⏳ 等待房主操作…</div>
    </div>`;
  }
  return `<div class="action-bar" data-testid="end-actions">
    <div class="bar-title">🏁 本局已结束</div>
    <div class="bar-btns">
      <button class="action-btn primary" data-testid="btn-again" onclick="onEndRestart()">🔄 再来一局</button>
      <button class="action-btn" data-testid="btn-back-room" onclick="onEndBackToRoom()">🌐 返回房间</button>
    </div>
    <div class="waiting-hint">🌐 返回房间后新玩家可加入，可再重新开始</div>
  </div>`;
}

/** 结算后「再来一局」（房主侧按钮）：重开本局 */
function onEndRestart() {
  if (!S || S.phase !== 'over') return;
  const r = restartGame();
  if (!r.ok) showToast(r.msg || '无法再来一局');
}

/** 结算后「返回房间」：房间回到等候室（各端切回，支持新玩家加入/重新选关） */
function onEndBackToRoom() {
  if (!S || S.phase !== 'over') return;
  if (typeof window._olReturnToWaiting === 'function') {
    window._olReturnToWaiting();
  } else {
    showToast('仅联机房间内支持返回房间');
  }
}

/* ============================================================
   数轴板（1~12 蓝 + 红/黄位置 + 拆除印章 + 失误计数）
   ============================================================ */

/** 倒计时 mm:ss */
function _fmtClock(msLeft) {
  const sec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function _boardHTML() {
  const b = (S && S.board) || {};
  const yellowNums = b.yellowNums || [];
  const redNums = Array.isArray(b.redNums)
    ? b.redNums
    : (typeof b.redNum === 'number' ? [b.redNum] : []);
  const redBlueNums = Array.isArray(b.redBlueNums) ? b.redBlueNums : [];
  const redHollow = b.redMark === 'hollow';
  const yellowHollow = b.yellowMark === 'hollow';
  const redNote = b.redNote || '';
  const yellowNote = b.yellowNote || '';
  const deadline = b.deadline || 0;
  const left = deadline ? deadline - Date.now() : 0;
  const cells = [];
  for (let n = 1; n <= 12; n++) {
    const hasYellow = yellowNums.indexOf(n + 0.1) >= 0;
    const hasRed = redNums.indexOf(n + 0.5) >= 0;
    const redLike = redBlueNums.indexOf(n) >= 0;
    const defused = !!(b.defused || [])[n - 1];
    const rev = blueRevealedCount(n);
    const yellowDot = hasYellow
      ? `<span class="dot dot-y${yellowHollow ? ' dot-hollow' : ''}" title="黄导线${yellowNote ? '（' + yellowNote + '）' : ''}"></span>`
      : '';
    const redDot = hasRed
      ? `<span class="dot dot-r${redHollow ? ' dot-hollow' : ''}" title="红导线${redNote ? '（' + redNote + '）' : ''}"></span>`
      : '';
    cells.push(`<div class="cell${defused ? ' defused' : ''}${rev >= 4 ? ' full' : ''}${redLike ? ' red-blue' : ''}" data-cell="${n}"${redLike ? ' title="本局该数字蓝线视为红色导线"' : ''}>
      <span class="cell-num">${n}</span>
      <span class="cell-rev">${rev}/4</span>
      ${redLike ? '<span class="cell-rb">蓝→红</span>' : ''}
      ${(hasYellow || hasRed) ? `<span class="cell-dots">${yellowDot}${redDot}</span>` : ''}
      ${defused ? '<span class="cell-check">✓</span>' : ''}
    </div>`);
  }
  const redIcon = redHollow ? '<span class="legend-ring"></span>' : '🚨';
  const yellowIcon = yellowHollow ? '<span class="legend-ring"></span>' : '🟡';
  const orderNums = Array.isArray(b.orderNums) ? b.orderNums : [];
  let orderHTML = '';
  if (orderNums.length) {
    const need = b.orderNeed || 2;
    const steps = orderNums.map((n, i) => {
      const prev = i > 0 ? orderNums[i - 1] : null;
      const prevRev = prev === null ? 0 : blueRevealedCount(prev);
      const locked = i > 0 && prevRev < need;
      const rev = blueRevealedCount(n);
      const sub = locked ? `🔒 先 ${prev}×${need}` : `${rev}/4`;
      const tip = i === 0
        ? '首个数字，无需前置'
        : locked
          ? `需先公开 ${need} 根蓝色 ${prev}（当前 ${prevRev} 根）`
          : `已解锁：蓝色 ${prev} 已公开 ${prevRev} 根`;
      const arrow = i > 0 ? '<span class="order-arrow">→</span>' : '';
      return `${arrow}<span class="order-step${i === 0 ? ' first' : ''}${locked ? ' locked' : ''}" data-order-num="${n}" title="${tip}">
        <span class="order-num">${n}</span><span class="order-sub">${sub}</span>
      </span>`;
    }).join('');
    orderHTML = `<div class="board-order" data-testid="cut-order" data-order-nums="${orderNums.join(',')}">
      <span class="order-title">⏱ 剪线顺序</span>
      <span class="order-steps">${steps}</span>
      <span class="order-tip">${need > 2 ? `前序 4/4 公开解锁下一数字` : '前序公开 ≥2 根解锁下一数字'}</span>
    </div>`;
  }
  let batHTML = '';
  if (S.bat) {
    const bat = S.bat;
    const cur = bat.onlyRed
      ? '仅剩红导线（不揭示）'
      : (typeof bat.current === 'number' ? `当前数字 ${bat.current}` : '无可用数字');
    const desig = (typeof bat.designatedSeat === 'number' && S.players && S.players[bat.designatedSeat])
      ? S.players[bat.designatedSeat].name : '待指定';
    batHTML = `<div class="board-bat" data-testid="bat-info" data-bat-current="${typeof bat.current === 'number' ? bat.current : ''}">
      <span class="bat-title">🦇 蝙蝠之友</span>
      <span>${_esc(cur)}</span>
      <span>行动者：${_esc(desig)}</span>
      <span>待揭示 ${bat.queue.length}</span>
      <span>已揭示 ${bat.revealed.length}</span>
    </div>`;
  }
  const countdownHTML = deadline
    ? `<span class="countdown${left <= 60000 ? ' urgent' : ''}${left <= 0 ? ' expired' : ''}" data-deadline="${deadline}" data-testid="countdown" title="倒计时结束仍未公开全部导线即失败">⏳ <span class="cd-time">${_fmtClock(left)}</span></span>`
    : '';
  const lastCutter = (S.freeCut && typeof S.lastCutterSeat === 'number' && S.players[S.lastCutterSeat])
    ? S.players[S.lastCutterSeat].name : '';
  const freeHTML = S.freeCut
    ? `<div class="board-free" data-testid="free-cut">
        🔓 自由剪线：任意玩家可行动${S.pCount > 2 ? '，但不能连续剪线' : ''}${lastCutter ? ` · 上一位：${_esc(lastCutter)}` : ''}
      </div>`
    : '';
  const rbLegend = redBlueNums.length
    ? `<div class="legend legend-rb">🔴 蓝线 ${redBlueNums.join('、')} 本局视为红导线：只能在自己手上只剩这些牌时用「公开红线」公开</div>`
    : '';
  return `<div class="board" id="board">
    <div class="board-head">
      <span class="board-title">数轴板</span>
      <span class="board-head-right">${countdownHTML}<span class="fail-count" data-testid="fail-count">💥 失误 ${S.failures}/${S.pCount}</span></span>
    </div>
    ${freeHTML}
    ${orderHTML}
    ${batHTML}
    <div class="board-cells">${cells.join('')}</div>
    <div class="board-legend">
      <span class="legend legend-r">${redIcon} 红导线${redNote ? `（${redNote}）` : ''}：${redNums.join('、') || '—'}</span>
      <span class="legend legend-y">${yellowIcon} 黄导线${yellowNote ? `（${yellowNote}）` : ''}：${yellowNums.join('、') || '—'}</span>
      ${rbLegend}
    </div>
  </div>`;
}

/** #10 倒计时走秒：各端按同一 deadline 展示；归零时任意端触发判负 */
function _tickCountdown() {
  if (!S || (S.phase !== 'mark' && S.phase !== 'play')) return;
  const deadline = S.board && S.board.deadline;
  if (!deadline) return;
  const left = deadline - Date.now();
  document.querySelectorAll('[data-deadline]').forEach(el => {
    const t = el.querySelector('.cd-time');
    if (t) t.textContent = _fmtClock(left);
    el.classList.toggle('urgent', left > 0 && left <= 60000);
    el.classList.toggle('expired', left <= 0);
  });
  if (left <= 0 && typeof timeoutGameIfNeeded === 'function') timeoutGameIfNeeded();
}

if (typeof window !== 'undefined' && typeof setInterval === 'function') {
  setInterval(_tickCountdown, 1000);
}

/* ============================================================
   牌面 HTML
   ============================================================ */

function _fmtNum(n) { return typeof n === 'number' ? String(n) : ''; }

function _kindLabel(kind) {
  return kind === 'blue' ? '蓝' : kind === 'yellow' ? '黄' : kind === 'red' ? '红' : '';
}

function _locateCardAnywhere(cardId) {
  const own = _findCardOwner(cardId);
  if (!own) return null;
  const loc = _locate(own.card, S.players[own.seat].shares);
  return loc ? { seat: own.seat, si: loc.si, idx: loc.idx } : null;
}

function _scanCount() {
  return (S.scanMode && S.scanMode.src === 'skill') || _ui.scanSrc === 'skill' ? 2 : 3;
}

function _isSelected(cardId) {
  return _ui.scanSel.some(x => x.id === cardId)
    || _ui.alertSel.indexOf(cardId) >= 0
    || _ui.targetCardId === cardId
    || _ui.fromCardId === cardId;
}

/** 处于 ≠/＝ 配对中的牌：*-l = 左侧（渲染横条）/ *-r = 右侧（徽章让位） */
function _pairSpanCls(card, share, idx) {
  if (!share) return '';
  let out = '';
  for (const [field, tag] of [['neq', 'neq'], ['eqp', 'eqp']]) {
    const pid = card[field];
    if (!pid) continue;
    if (share[idx + 1] && share[idx + 1][field] === pid) out += ' ' + tag + '-l';
    else if (idx > 0 && share[idx - 1][field] === pid) out += ' ' + tag + '-r';
  }
  return out;
}

/** 对讲机交换过的牌（全场可见的落点标记） */
function _isWalkieSwapped(card) {
  const w = S && S.walkieInfo;
  return !!(w && card && (w.aCardId === card.id || w.bCardId === card.id));
}

function _cardMarkersHTML(card, share, idx) {
  let span = '';
  let out = '';
  if (card.x) out += `<span class="marker marker-x" title="X：本牌不能被任何道具选中">✕</span>`;
  if (card.info) out += `<span class="marker marker-info" title="信息标记">📌 ${S.parityMarks ? _parityText(card.info.num) : _fmtNum(card.info.num)}</span>`;
  if (card.fail) {
    const failText = card.fail.type === 'blue'
      ? (S.parityMarks ? _parityText(card.fail.num) : _fmtNum(card.fail.num))
      : '黄';
    out += `<span class="marker marker-fail" title="信息标记">🔖 ${failText}</span>`;
  }
  if (_isWalkieSwapped(card)) out += `<span class="marker marker-walkie" title="经对讲机交换的牌">⇄</span>`;
  const pairCls = _pairSpanCls(card, share, idx);
  if (pairCls.includes('neq-l')) span += `<span class="neq-span" title="编号不同">≠</span>`;
  else if (card.neq && !pairCls.includes('neq-r')) out += `<span class="marker marker-neq" title="编号不同">≠</span>`;
  if (pairCls.includes('eqp-l')) span += `<span class="eqp-span" title="编号相同">＝</span>`;
  else if (card.eqp && !pairCls.includes('eqp-r')) out += `<span class="marker marker-eqp" title="编号相同">＝</span>`;
  return span + (out ? `<span class="markers">${out}</span>` : '');
}

/** 超级探测器：点选一张即代表整份，整份未公开牌一起高亮 */
function _isSuperShareSelected(card, seat, si) {
  const m = _ui.mode;
  return (m === 'super' || m === 'super-guess' || m === 'super-own')
    && _ui.superShare !== null
    && seat === _ui.targetSeat
    && si === _ui.superShare
    && !card.revealed;
}

/** 他人牌：未公开 = 牌背；已公开 = 亮面 */
function _enemyCardHTML(card, share, idx, seat, si) {
  const sel = _ui.scanSel.some(x => x.id === card.id) || _ui.alertSel.indexOf(card.id) >= 0
    || _ui.targetCardId === card.id;
  const superSel = _isSuperShareSelected(card, seat, si);
  const picked = S.pending && S.pending.type === 'walkie' && S.pending.fromCardId === card.id;
  const markers = _cardMarkersHTML(card, share, idx);
  const byMePicker = S.pending ? canActAs(S.pending.toSeat) : false;

  let selectable = false;
  if (!_equipLockActive() && !card.revealed && !S.result && !byMePicker && !S.pending) {
    if ((_ui.mode === 'pair-target' || _ui.mode === 'ray-target') && _myTurn()) selectable = true;
    if (_ui.mode === 'scan' || _ui.mode === 'super') selectable = true;
    if (_ui.mode === 'alert' && _myTurn()) selectable = true;
  }

  const cls = ['card'];
  const fxSpot = !!(S.fx && S.fx.ids && S.fx.ids.indexOf(card.id) >= 0);
  if (fxSpot) cls.push('fx-target');
  if (_isWalkieSwapped(card)) cls.push('walkie-swapped');
  _pairSpanCls(card, share, idx).trim().split(' ').forEach(c => c && cls.push(c));
  let body;
  let attrs = ` data-cardid="${card.id}"`;
  if (card.revealed) {
    cls.push('revealed', 'kind-' + card.kind);
    if (sel || superSel) cls.push('selected');
    attrs += ` data-kind="${card.kind}" data-num="${_fmtNum(card.num)}"`;
    body = `<span class="card-num">${_fmtNum(card.num)}</span><span class="card-kind">${_kindLabel(card.kind)}</span>${markers}`;
  } else {
    cls.push('card-back');
    if (sel || superSel) cls.push('selected');
    if (picked) cls.push('picked');
    if (selectable) cls.push('selectable');
    body = `${markers}`;
  }
  const onclick = selectable ? ` onclick="onEnemyCardClick('${card.id}')"` : '';
  return `<div class="${cls.join(' ')}"${attrs}${onclick}>${body}</div>`;
}

/** 本设备可见的手牌：始终亮面 */
function _ownCardHTML(seat, si, card, share, idx) {
  const sel = _isSelected(card.id);
  const selectable = _ownCardSelectable(seat, card);
  const cls = ['card', 'card-own', 'kind-' + card.kind];
  const fxSpot = !!(S.fx && S.fx.ids && S.fx.ids.indexOf(card.id) >= 0);
  if (fxSpot) cls.push('fx-target');
  if (_isWalkieSwapped(card)) cls.push('walkie-swapped');
  _pairSpanCls(card, share, idx).trim().split(' ').forEach(c => c && cls.push(c));
  if (card.revealed) cls.push('revealed');
  if (sel) cls.push('selected');
  if (selectable) cls.push('selectable');
  const onclick = selectable ? ` onclick="onOwnCardClick(${seat},${si},'${card.id}')"` : '';
  return `<div class="${cls.join(' ')}" data-cardid="${card.id}" data-kind="${card.kind}" data-num="${_fmtNum(card.num)}"${onclick}>
    <span class="card-num">${_fmtNum(card.num)}</span>
    <span class="card-kind">${_kindLabel(card.kind)}</span>
    ${_cardMarkersHTML(card, share, idx)}
  </div>`;
}

/** 本设备手牌可点选的场合（标记 / 对讲机 / ≠/＝ / 便利贴） */
function _ownCardSelectable(seat, card) {
  if (!S || S.result) return false;
  if (S.phase === 'mark') {
    return !S.ready[seat] && card.kind === 'blue' && !card.revealed;
  }
  if (S.pending) {
    return S.pending.type === 'walkie' && seat === S.pending.toSeat && canActAs(seat) && !card.revealed;
  }
  const lock = _equipLockActive();
  if (lock) {
    if (!_equipLockOwnedBy(mySeat()) || seat !== lock.seat) return false;
    if (_ui.mode === 'neq') return lock.no === 1 && !card.x;
    if (_ui.mode === 'sticky') {
      return lock.no === 4 && card.kind === 'blue' && !card.revealed && !card.info && !card.x;
    }
    if (_ui.mode === 'eqtag') return lock.no === 12 && !card.x;
    return false;
  }
  if (!_myTurn()) return false;
  if (seat !== _actorSeat()) return false;
  if (_ui.mode === 'alert') return !card.revealed;         // #13 可选自己任意未公开牌
  if (_ui.mode === 'neq') return !card.x;                  // ≠ 标签可含已公开牌
  if (_ui.mode === 'walkie-card') return !card.revealed && !card.x;
  if (_ui.mode === 'sticky') return card.kind === 'blue' && !card.revealed && !card.info && !card.x;
  if (_ui.mode === 'eqtag') return !card.x;                // ＝ 标签可含已公开牌
  return false;
}

/* ============================================================
   其他玩家行 / 本设备手牌区
   ============================================================ */

function _playerRowHTML(seat) {
  const p = S.players && S.players[seat];
  if (!p) return '';
  const isCur = S.phase === 'play' && !S.result && seat === _actorSeat();
  const noMark = (S.noMarkSeats || []).indexOf(seat) >= 0;
  // 其他人已无手牌时不再展示「刚剪线」限制（唯一持牌者可以继续剪）
  const lastCut = S.freeCut && S.phase === 'play' && S.lastCutterSeat === seat
    && !(S.pCount > 2 && !_freeCutEligible(seat));
  const color = PLAYER_COLORS[seat % PLAYER_COLORS.length];
  const shares = (p.shares || []).map((share, si) =>
    `<div class="cards" data-share="${si}">${share.map((c, i) => _enemyCardHTML(c, share, i, seat, si)).join('')}</div>`).join('');
  const markBadge = S.phase === 'mark'
    ? (S.ready[seat]
      ? `<span class="mark-badge ok">${isLiarSeat(seat) ? '🤥 匹诺曹（系统标记）' : (noMark ? '🎖 免标记' : '✅ 已标记')}</span>`
      : '<span class="mark-badge wait">⏳ 标记中</span>')
    : '';
  const lastBadge = lastCut
    ? `<span class="last-cut-badge">✂️ ${S.pCount > 2 ? '刚剪线' : '上一位'}</span>`
    : '';
  const expertBadge = isExpertSeat(seat) ? '<span class="expert-badge">💣 高危专家</span>' : '';
  const liarBadge = isLiarSeat(seat) ? '<span class="liar-badge">🤥 匹诺曹</span>' : '';
  const batOwnerBadge = (S.bat && S.phase === 'play' && S.bat.turnSeat === seat)
    ? `<span class="bat-owner-badge" data-testid="bat-owner">🦇 ${S.bat.designatedSeat === null ? '等待指定' : '本回合'}</span>` : '';
  return `<div class="player-row${isCur ? ' current' : ''}" data-seat="${seat}">
    <div class="pr-head">
      <span class="p-chip${isCur ? ' active' : ''}" style="--pc:${color}">${_esc(p.name)}${seat === S.captainSeat ? ' 🎖' : ''}</span>
      ${markBadge}${lastBadge}${expertBadge}${liarBadge}${batOwnerBadge}
      <span class="pr-meta">未公开 ${hiddenCards(seat).length}</span>
    </div>
    <div class="pr-shares">${shares}</div>
  </div>`;
}

function _ownHandHTML(seat) {
  const p = S.players && S.players[seat];
  if (!p) return '';
  const mine = mySeat() === seat;
  const isCur = S.phase === 'play' && !S.result && seat === _actorSeat();
  const noMark = (S.noMarkSeats || []).indexOf(seat) >= 0;
  const color = PLAYER_COLORS[seat % PLAYER_COLORS.length];
  const shares = (p.shares || []).map((share, si) =>
    `<div class="cards" data-share="${si}">${share.map((c, i) => _ownCardHTML(seat, si, c, share, i)).join('')}</div>`).join('');
  let status = '';
  if (S.phase === 'mark') {
    status = S.ready[seat]
      ? `<span class="mark-badge ok">${isLiarSeat(seat) ? '🤥 匹诺曹：系统已放错误标记' : (noMark ? '🎖 本关免标记（队长）' : '✅ 已放置信息标记')}</span>`
      : '<span class="mark-badge wait">⏳ 请点选 1 张蓝色导线</span>';
  } else if (S.bat && S.bat.turnSeat === seat && S.bat.designatedSeat === null && !S.result) {
    status = '<span class="mark-badge now">🦇 请指定本回合行动者</span>';
  } else if (isCur) {
    status = `<span class="mark-badge now">${S.bat ? '🦇 本回合行动者' : (S.freeCut ? '✂️ 轮到你剪线' : '🎯 你的回合')}</span>`;
  } else if (S.phase === 'play' && S.freeCut && !S.result) {
    if (hiddenCards(seat).length === 0) {
      status = '<span class="mark-badge ok">✅ 手牌已全部公开</span>';
    } else if (S.pCount > 2 && S.lastCutterSeat === seat) {
      status = '<span class="mark-badge wait">⏳ 刚剪线，等待其他玩家</span>';
    } else {
      status = '<span class="mark-badge now">✂️ 可随时剪线</span>';
    }
  }
  return `<div class="own-hand${isCur ? ' current' : ''}" data-seat="${seat}" style="--pc:${color}">
    <div class="oh-head">
      <span class="p-chip${isCur ? ' active' : ''}">${mine ? '🙋 你' : _esc(p.name)}</span>
      ${isExpertSeat(seat) ? '<span class="expert-badge">💣 高危专家</span>' : ''}
      ${isLiarSeat(seat) ? '<span class="liar-badge">🤥 匹诺曹</span>' : ''}
      ${status}
    </div>
    <div class="own-shares">${shares}</div>
  </div>`;
}

/* 手牌单行自适应：每份手牌独立占一行；不够宽时先压缩间距、再缩放牌面 */
function _fitCardRows(scope) {
  if (!scope || !scope.querySelectorAll) return;
  scope.querySelectorAll('.pr-shares > .cards, .own-shares > .cards').forEach(row => {
    const n = row.children.length;
    if (!n) return;
    const avail = row.clientWidth;
    if (!avail) return;
    const max = row.closest('.own-shares') ? 26 : 24;
    let gap = 3;
    let w = max;
    for (const g of [3, 2, 1]) {
      gap = g;
      w = Math.floor((avail - (n - 1) * g) / n);
      if (w >= 14) break;
    }
    if (w > max) w = max;
    if (w < 8) w = 8;
    row.style.setProperty('--cw', w + 'px');
    row.style.setProperty('--cgap', gap + 'px');
  });
}

window.addEventListener('resize', () => {
  const app = document.getElementById('app');
  if (app) _fitCardRows(app);
});

/* ============================================================
   道具行 / 行动条
   ============================================================ */

function _equipLabel(no) {
  const lib = (typeof EQUIPMENT_LIB === 'object' && EQUIPMENT_LIB[no]) || null;
  return lib ? lib.name : ('道具 ' + no);
}

/** 该道具是否已进入选择流程（尚未真正使用；再点 = 取消） */
function _equipModeActive(no) {
  return (no === 1 && _ui.mode === 'neq')
    || (no === 2 && _ui.mode === 'walkie-card')
    || (no === 3 && _ui.mode === 'scan' && _ui.scanSrc === 'eq3')
    || (no === 4 && _ui.mode === 'sticky')
    || (no === 5 && (_ui.mode === 'super' || _ui.mode === 'super-guess' || _ui.mode === 'super-own'))
    || (no === 10 && (_ui.mode === 'ray-target' || _ui.mode === 'ray-guess' || _ui.mode === 'ray-own'))
    || (no === 12 && _ui.mode === 'eqtag');
}

/** 道具处于「使用中」：再次点击道具即为取消，不弹说明窗 */
function _equipInUse(no) {
  const lock = _equipLockActive();
  if (lock && lock.no === no && _equipLockOwnedBy(mySeat())) return true;
  if (_equipModeActive(no)) return true;
  if (no === 9 && S && S.cutMods && S.cutMods.stabilize !== null && S.cutMods.stabilize !== undefined) return true;
  return false;
}

/**
 * 道具说明窗的按钮状态预览（无副作用，渲染期可安全调用）。
 * 只判断「解锁 + 未使用 + 通用条件」；动作性前置（如抑制器失败数为 0）留到点击时提示。
 */
function _equipInfoState(no) {
  const eq = (S && S.equipment || []).find(e => e.no === no);
  if (!eq) return { ok: false, reason: '该道具不在本局道具区中' };
  if (eq.hidden) return { ok: false, reason: '该道具仍处于隐藏状态，暂不可用' };
  if (eq.used) return { ok: false, reason: '该道具本局已使用' };
  if (!eq.unlocked) {
    const p = Math.min(blueRevealedCount(no), 2);
    if (typeof eq.lockNum === 'number') {
      const pl = Math.min(blueRevealedCount(eq.lockNum), 2);
      return { ok: false, reason: `尚未解锁：蓝色 ${no} 公开 ${p}/2，且 🔒${eq.lockNum} 公开 ${pl}/2` };
    }
    return { ok: false, reason: `尚未解锁：蓝色 ${no} 公开 ${p}/2` };
  }
  if (!(typeof EQUIPMENT_LIB === 'object' && EQUIPMENT_LIB[no])) return { ok: false, reason: '该道具规则后续开放' };
  if (!S || S.phase !== 'play') return { ok: false, reason: '当前不在对局中' };
  if (S.result) return { ok: false, reason: '本局已结束' };
  if (S.pending || S.fx) return { ok: false, reason: '请先完成当前操作' };
  if (S.scanMode) return { ok: false, reason: '已启动探测器，本回合只能扫描' };
  if (S.bat && no === 8) return { ok: false, reason: '本关【通用雷达】随回合开始自动触发，不能手动使用' };
  const user = _canUseEquipAnytime(no)
    ? (mySeat() !== null ? mySeat() : _actionSeat())
    : _actionSeat();
  if (isLiarSeat(user)) return { ok: false, reason: '匹诺曹不能使用道具' };
  if (no === 9 && isExpertSeat(user)) return { ok: false, reason: '高危拆弹专家不能使用稳定剂' };
  const lock = _equipLockActive();
  if (lock) {
    return _equipLockOwnedBy(mySeat())
      ? { ok: false, reason: `你正在使用【${_equipLabel(lock.no)}】，请先完成或取消` }
      : { ok: false, reason: `${_playerName(lock.seat)} 正在使用【${_equipLabel(lock.no)}】，请稍候` };
  }
  if (!_canUseEquipAnytime(no) && !_myTurn()) return { ok: false, reason: '只能在自己回合使用' };
  if (_canUseEquipAnytime(no) && mySeat() === null && !_myTurn()) return { ok: false, reason: '现在不能行动' };
  return { ok: true, reason: '' };
}

function _renderEquipInfo() {
  const el = document.getElementById('modalContent');
  const ov = document.getElementById('modalOverlay');
  const no = _ui.equipInfoNo;
  if (!el || !ov || no === null) return;
  const eq = (S && S.equipment || []).find(e => e.no === no);
  const lib = (typeof EQUIPMENT_LIB === 'object' && EQUIPMENT_LIB[no]) || null;
  if (!eq || !lib) return;
  const st = _equipInfoState(no);
  const lockNum = typeof eq.lockNum === 'number' ? eq.lockNum : null;
  const lockLine = lockNum !== null && !eq.unlocked
    ? `<div class="equip-info-lock" data-testid="equip-info-lock">🔒 额外条件：蓝色 ${lockNum} 公开 ≥2（${Math.min(blueRevealedCount(lockNum), 2)}/2）</div>`
    : '';
  const stateText = st.ok ? '✅ 已解锁，可以使用' : '⛔ ' + st.reason;
  el.innerHTML = `
    <h2>${lib.icon || '🔧'} 道具 ${no} · ${_esc(lib.name)}</h2>
    <div class="equip-info-desc" data-testid="equip-info-desc">${_esc(lib.desc)}</div>
    <div class="equip-info-status ${st.ok ? 'ok' : 'bad'}" data-testid="equip-info-status">${_esc(stateText)}</div>
    ${lockLine}
    <button class="btn-full btn-primary" data-testid="equip-info-use"${st.ok ? '' : ' disabled'} onclick="useEquipFromInfo()">使用道具</button>
    <button class="btn-full btn-secondary" onclick="closeModal('modalOverlay')">关闭</button>`;
  ov.classList.add('show');
}

function showEquipInfo(no) {
  if (!S || !S.players) return;
  const eq = (S.equipment || []).find(e => e.no === no);
  if (!eq || eq.hidden) return;
  _ui.equipInfoNo = no;
  _renderEquipInfo();
}

/** 状态变化后同步弹窗；弹窗已失效（道具消失/进入使用中/对局结束）时自动关闭 */
function _refreshEquipInfo() {
  if (_ui.equipInfoNo === null) return;
  const no = _ui.equipInfoNo;
  const eq = (S && S.equipment || []).find(e => e.no === no);
  if (!eq || eq.hidden || !S || S.phase !== 'play' || _equipInUse(no)) {
    _ui.equipInfoNo = null;
    const ov = document.getElementById('modalOverlay');
    if (ov) ov.classList.remove('show');
    return;
  }
  _renderEquipInfo();
}

function useEquipFromInfo() {
  const no = _ui.equipInfoNo;
  if (no === null) return;
  const st = _equipInfoState(no);
  if (!st.ok) { showToast(st.reason || '该道具不可用'); _renderEquipInfo(); return; }
  closeModal('modalOverlay');
  onEquipClick(no);
}

/** 道具行点击：使用中直接取消（不弹窗），否则打开说明弹窗 */
function onEquipRowClick(no) {
  if (_equipInUse(no)) { onEquipClick(no); return; }
  showEquipInfo(no);
}

function _equipRowHTML() {
  if (!S.equipment || !S.equipment.length) return '';
  const stabActive = !!(S.cutMods && S.cutMods.stabilize !== null && S.cutMods.stabilize !== undefined);
  const lock = _equipLockActive();
  const lockMine = !!lock && _equipLockOwnedBy(mySeat());
  const chain = S.equipChain || null;
  const liarMe = isLiarSeat(mySeat());
  const btns = S.equipment.map((e, idx) => {
    // #15：隐藏道具只显示牌背，不泄露编号/名称
    if (e.hidden) {
      return `<button class="equip-btn hidden" data-testid="equip-hidden" data-slot="${idx + 1}" disabled>
        <span class="equip-no">?</span><span class="equip-name">🔒 ？？？</span><span class="equip-tip">待解锁</span>
      </button>`;
    }
    const lib = (typeof EQUIPMENT_LIB === 'object' && EQUIPMENT_LIB[e.no]) || null;
    const name = lib ? lib.name : '道具 ' + e.no;
    // #18：唯一的通用雷达由回合开始自动触发，不消耗、不可手动点击
    if (S.bat && e.no === 8) {
      return `<button class="equip-btn bat-auto" data-testid="equip-8" data-no="8" disabled>
        <span class="equip-no">8</span><span class="equip-name">📡 ${_esc(name)}</span>
        <span class="equip-tip">回合开始自动触发，不消耗</span>
      </button>`;
    }
    const lockNum = typeof e.lockNum === 'number' ? e.lockNum : null;
    const itLocked = !!lock && !(lockMine && lock.no === e.no);
    // #14：高危拆弹专家不能使用稳定剂
    const expertNoStab = e.no === 9 && isExpertSeat(_actorSeat());
    // 该道具已进入选择流程（尚未使用）：按钮呈激活态，再点可取消
    const active = !itLocked && !e.used && e.unlocked
      && (_equipModeActive(e.no) || (e.no === 9 && stabActive));
    // 未隐藏的道具一律可点开说明窗（含已使用 / 未解锁 / 他人操作锁中）
    let cls = 'equip-btn';
    if (e.used) cls += ' used';
    else if (liarMe) cls += ' locked liar-blocked';
    else if (expertNoStab) cls += ' locked expert-blocked';
    else if (e.unlocked && !itLocked) { cls += ' ready'; if (active) cls += ' active'; }
    else cls += ' locked';
    const onclk = liarMe ? '' : ` onclick="onEquipRowClick(${e.no})"`;
    const tipText = lib && lib.desc ? _esc(lib.desc) : '';
    const lockTip = lockNum !== null
      ? `解锁条件：蓝色 ${e.no} 公开 ≥2（${Math.min(blueRevealedCount(e.no), 2)}/2）+ 🔒${lockNum} 公开 ≥2（${Math.min(blueRevealedCount(lockNum), 2)}/2）`
      : '';
    const expertTip = expertNoStab ? '高危拆弹专家不能使用稳定剂' : '';
    const liarTip = liarMe ? '匹诺曹不能使用任何道具' : '';
    const tip = (tipText || lockTip || expertTip || liarTip)
      ? `<span class="equip-tip">${[tipText, lockTip ? _esc(lockTip) : '', _esc(expertTip), _esc(liarTip)].filter(Boolean).join(' ｜ ')}</span>`
      : '';
    const lockCleared = lockNum !== null && blueRevealedCount(lockNum) >= 2;
    const lockBadge = lockNum !== null
      ? `<span class="equip-lock${e.unlocked ? ' open' : ''}${lockCleared ? ' cleared' : ''}" data-testid="equip-lock-${e.no}" title="${_esc(lockTip)}">${lockCleared ? '🔓' : '🔒'}${lockNum}</span>`
      : '';
    return `<button class="${cls}" data-testid="equip-${e.no}" data-no="${e.no}"${lockNum !== null ? ` data-lock-num="${lockNum}"` : ''}${expertNoStab ? ' data-expert-blocked="1"' : ''}${liarMe ? ' data-liar-blocked="1"' : ''}${onclk}>
      ${lockBadge}<span class="equip-no">${e.no}</span><span class="equip-name">${_esc(name)}${active ? ' ✕' : ''}</span>${tip}
    </button>`;
  }).join('');
  const hiddenLeft = chain ? S.equipment.filter(e => e.hidden).length : 0;
  const chainLine = !chain ? ''
    : (typeof chain.target === 'number'
      ? `<div class="equip-chain" data-testid="equip-chain-target">🎯 解锁目标：蓝色 ${chain.target}（${blueRevealedCount(chain.target)}/4）</div>`
      : (hiddenLeft > 0
        ? `<div class="equip-chain stopped" data-testid="equip-chain-stopped">🔒 剩余 ${hiddenLeft} 张道具保持隐藏</div>`
        : ''));
  return `<div class="equip-row" data-testid="equipment">
    <span class="equip-label">🔧 道具</span>
    <div class="equip-btns">${btns}</div>
    ${liarMe ? '<div class="equip-liar-hint" data-testid="equip-liar-hint">🤥 匹诺曹不能使用任何道具</div>' : ''}
    ${chainLine}
  </div>`;
}

function _waitHTML(msg) {
  return `<div class="action-bar"><div class="waiting-hint">${msg}</div></div>`;
}

function _cancelBtn() {
  return `<button class="action-btn cancel" data-testid="btn-cancel" onclick="cancelFlow()">取消</button>`;
}

function _modeHintBar() {
  if (!_ui.mode) return null;
  if (_ui.mode === 'alert') {
    const n = _ui.alertSel.length;
    return `<div class="action-bar">
      <div class="mode-hint">🚨 从全场点选恰好 3 张未公开导线（含自己，已选 ${n}/3）</div>
      <div class="arm-row">
        ${_cancelBtn()}
        <button class="action-btn primary" data-testid="alert-confirm"${n === 3 ? '' : ' disabled'} onclick="onAlertConfirm()">确认剪线（${n}/3）</button>
      </div>
    </div>`;
  }
  if (_ui.mode === 'pair-target') {
    return `<div class="action-bar"><div class="mode-hint">✂️ 点击其他玩家的一张未公开导线（牌背）</div>${_cancelBtn()}</div>`;
  }
  if (_ui.mode === 'scan') {
    const count = _scanCount();
    return `<div class="action-bar"><div class="mode-hint">🔎 依次点选同一份内相邻的 ${count} 张未公开牌（已选 ${_ui.scanSel.length}/${count}）</div>${_cancelBtn()}</div>`;
  }
  if (_ui.mode === 'neq') {
    return `<div class="action-bar"><div class="mode-hint">≠ 点选自己同一份内相邻的 2 张牌（已选 ${_ui.scanSel.length}/2）</div>${_cancelBtn()}</div>`;
  }
  if (_ui.mode === 'eqtag') {
    return `<div class="action-bar"><div class="mode-hint">＝ 点选自己同一份内相邻的 2 张同色牌（已选 ${_ui.scanSel.length}/2）</div>${_cancelBtn()}</div>`;
  }
  if (_ui.mode === 'walkie-card') {
    return `<div class="action-bar">
      <div class="mode-desc">📻 用法：选自己 1 张未公开导线，再指定另一名玩家；对方选定 1 张后双方交换并各自按顺序重排，被交换牌原标记自动废弃。</div>
      <div class="mode-hint">请先点选自己的 1 张未公开导线</div>
      ${_cancelBtn()}
    </div>`;
  }
  if (_ui.mode === 'sticky') {
    return `<div class="action-bar"><div class="mode-hint">📃 点选自己 1 张未公开且无信息标记的蓝色导线</div>${_cancelBtn()}</div>`;
  }
  if (_ui.mode === 'super') {
    return `<div class="action-bar"><div class="mode-hint">🛰️ 点击其他玩家某一份中的一张未公开牌（将扫描该整份手牌）</div>${_cancelBtn()}</div>`;
  }
  if (_ui.mode === 'ray-target') {
    return `<div class="action-bar"><div class="mode-hint">➿ 点击其他玩家的一张未公开导线（将猜「两个选项之一」）</div>${_cancelBtn()}</div>`;
  }
  return null;
}

function _actionBarHTML() {
  if (S.phase !== 'play' || S.result) return '';
  if (S.fx) {
    const who = (typeof S.fx.by === 'number') ? `${_esc(_playerName(S.fx.by))} ` : '';
    const what = S.fx.kind === 'alert' ? '剪红线结算中…'
      : (S.fx.kind === 'solo' || S.fx.kind === 'red') ? '公开结算中…' : '猜测结算中…';
    return _waitHTML(`💬 ${who}${what}`);
  }
  if (S.pending) return _pendingHTML();

  // 道具 1/4/12 跨回合操作锁：持有者提交/取消前，全场行动暂停
  const lock = _equipLockActive();
  if (lock && !_equipLockOwnedBy(mySeat())) {
    return _waitHTML(`🔧 ${_esc(_playerName(lock.seat))} 正在使用【${_esc(_equipLabel(lock.no))}】，请稍候…`);
  }
  if (lock && !_ui.mode) {
    return `<div class="action-bar">
      <div class="mode-hint">🔧 你正在使用【${_esc(_equipLabel(lock.no))}】，请继续选牌或取消</div>
      ${_cancelBtn()}
    </div>`;
  }

  // 技能探测器已启动：本回合只允许扫描（未执行前可取消）
  if (S.scanMode && S.scanMode.src === 'skill') {
    const scanBy = (typeof S.scanMode.by === 'number') ? S.scanMode.by : S.currentSeat;
    const canScan = canActAs(scanBy)
      && (S.freeCut ? _actorSeat() === scanBy : scanBy === S.currentSeat);
    if (canScan) {
      if (_ui.mode !== 'scan') {
        return `<div class="action-bar">
          <div class="mode-hint">🔎 已启动双重探测器：请扫描相邻 ${S.scanMode.count} 张手牌</div>
          <div class="arm-row">
            <button class="action-btn cancel" data-testid="btn-cancel-skill" onclick="cancelSkillFlow()">取消</button>
            <button class="action-btn primary" data-testid="btn-scan" onclick="startScanFlow('skill')">开始扫描</button>
          </div>
        </div>`;
      }
    } else {
      return _waitHTML(`🔎 ${_esc(_playerName(scanBy))} 正在使用探测器…`);
    }
  }

  const modeBar = _modeHintBar();
  if (modeBar) return modeBar;

  if (S.bat) return _batActionBarHTML();

  const stabSeat = (S.cutMods && S.cutMods.stabilize !== null && S.cutMods.stabilize !== undefined)
    ? S.cutMods.stabilize : null;

  // 自由剪线（本机多人）：先在可行动玩家中选择当前操作者
  if (S.freeCut && mySeat() === null && !_myTurn()) {
    const seats = [];
    for (let s = 0; s < S.pCount; s++) if (_freeCutEligible(s)) seats.push(s);
    if (!seats.length) return _waitHTML('✅ 已没有可剪线的玩家…');
    return `<div class="action-bar free-seat-bar" data-testid="free-seat-bar">
      <div class="bar-title">🔓 自由剪线：选择本机操作的玩家</div>
      <div class="bar-btns">${seats.map(s => `<button class="action-btn" data-testid="free-seat-${s}" onclick="onFreeSeatPick(${s})">${_esc(_playerName(s))}</button>`).join('')}</div>
      <div class="waiting-hint">同一时间只能一名玩家剪线${S.pCount > 2 ? '；刚剪过线的玩家需等待其他人行动' : ''}</div>
    </div>`;
  }

  if (!_myTurn()) {
    if (S.freeCut) {
      const mine = mySeat();
      if (mine !== null && hiddenCards(mine).length === 0) {
        return _waitHTML('✅ 你的手牌已全部公开，等待队友完成拆弹…');
      }
      if (mine !== null && S.pCount > 2 && S.lastCutterSeat === mine) {
        return _waitHTML('⏳ 你刚完成一次剪线，等待其他玩家剪线…');
      }
      return _waitHTML('⏳ 等待其他玩家行动…');
    }
    const stab = stabSeat !== null ? `（🧪 ${_esc(_playerName(stabSeat))} 已使用稳定剂）` : '';
    return _waitHTML(`⏳ 等待 ${_esc(_playerName(S.currentSeat))} 行动…${stab}`);
  }

  const actor = _actorSeat();
  if (actor === null) return _waitHTML('⏳ 等待其他玩家行动…');
  const soloOK = soloOptions(actor).length > 0;
  const redOK = canRevealRed(actor);
  const alertOK = canRedAlert(actor);
  const liar = isLiarSeat(actor);
  const skillOK = !S.players[actor].skillUsed && !liar;
  return `<div class="action-bar">
    <div class="bar-title">${S.freeCut ? '🔓 自由剪线：选择 1 次行动' : '🎯 你的回合：选择 1 次行动'}（可选用道具）</div>
    ${stabSeat !== null ? '<div class="mode-hint stabilize-hint">🧪 稳定状态生效中：本回合剪线失误不计、红线不爆（点道具 9 可取消）</div>' : ''}
    ${isExpertSeat(actor) ? '<div class="mode-hint expert-hint">⚠️ 高危拆弹专家：双人剪线失误立即爆炸；不能使用稳定剂</div>' : ''}
    ${liar ? '<div class="mode-hint liar-hint">🤥 匹诺曹：不能使用双重探测器或任何道具</div>' : ''}
    <div class="bar-btns">
      <button class="action-btn" data-action="pair" data-testid="btn-pair" onclick="startPairCut()">✂️ 双人剪线</button>
      <button class="action-btn" data-action="solo" data-testid="btn-solo"${soloOK ? '' : ' disabled'} onclick="startSoloCut()">🎯 单人剪线</button>
      ${S.redAlert
        ? `<button class="action-btn" data-action="alert" data-testid="btn-red-alert"${alertOK ? '' : ' disabled'} onclick="startRedAlert()">🚨 剪所有红色导线</button>`
        : `<button class="action-btn" data-action="red" data-testid="btn-red"${redOK ? '' : ' disabled'} onclick="startRevealRed()">🚨 公开红线</button>`}
      <button class="action-btn" data-action="skill" data-testid="btn-skill"${skillOK ? '' : ' disabled'} onclick="startSkill()">🔎 双重探测器</button>
    </div>
  </div>`;
}

/** #18 蝙蝠之友：仅红手 → 公开红线；未指定 → 选择行动者；已指定 → 限数字 N 的行动栏 */
function _batActionBarHTML() {
  const b = S.bat;
  const owner = b.turnSeat;
  const desig = b.designatedSeat;
  const own = canActAs(owner);
  const actor = _actorSeat();
  if (b.onlyRed) {
    const ok = own && actor === owner && canRevealRed(owner);
    if (!own) return _waitHTML(`🦇 ${_esc(_playerName(owner))} 手上只剩红色导线，等待其公开…`);
    return `<div class="action-bar bat-bar" data-testid="bat-only-red">
      <div class="bar-title">🦇 仅剩红色导线：本回合不揭示数字</div>
      <div class="mode-hint">只能公开自己剩余的全部红色导线。</div>
      <div class="bar-btns">
        <button class="action-btn" data-action="red" data-testid="btn-red"${ok ? '' : ' disabled'} onclick="startRevealRed()">🚨 公开红色导线</button>
      </div>
    </div>`;
  }
  if (typeof b.current !== 'number') {
    return own ? _waitHTML('🦇 已没有可揭示的数字…') : _waitHTML(`⏳ 等待 ${_esc(_playerName(owner))} 行动…`);
  }
  if (desig === null) {
    if (!own) {
      return _waitHTML(`🦇 等待 ${_esc(_playerName(owner))} 指定本回合行动者（数字 ${b.current}）…`);
    }
    const seats = [];
    for (let s = 0; s < S.pCount; s++) {
      if (hiddenBlueCount(s, b.current) > 0) {
        seats.push(`<button class="action-btn${s === owner ? ' primary' : ''}" data-testid="bat-seat-${s}" onclick="onBatPick(${s})">${_esc(_playerName(s))}${s === owner ? '（自己）' : ''}</button>`);
      }
    }
    if (!seats.length) return _waitHTML(`🦇 没有人持有未公开的蓝色 ${b.current}…`);
    return `<div class="action-bar bat-bar" data-testid="bat-designate-bar">
      <div class="bar-title">🦇 揭示数字 ${b.current}：指定本回合行动者</div>
      <div class="bar-btns">${seats.join('')}</div>
      <div class="waiting-hint">行动者只能对蓝色 ${b.current} 进行双人/单人剪线；结算后从你的下一位继续</div>
    </div>`;
  }
  if (!canActAs(desig)) {
    return _waitHTML(`🦇 ${_esc(_playerName(desig))} 正在执行剪线（回合归属 ${_esc(_playerName(owner))}）…`);
  }
  const soloOK = soloOptions(desig).some(o => o.kind !== 'yellow' && o.num === b.current);
  const skillOK = !S.players[desig].skillUsed;
  return `<div class="action-bar bat-bar" data-testid="bat-act-bar">
    <div class="bar-title">🦇 本回合行动者：${_esc(_playerName(desig))} · 只能剪蓝色 ${b.current}</div>
    <div class="mode-hint">回合结束后从 ${_esc(_playerName(owner))} 的下一位继续</div>
    <div class="bar-btns">
      <button class="action-btn" data-action="pair" data-testid="btn-pair" onclick="startPairCut()">✂️ 双人剪线（蓝色 ${b.current}）</button>
      <button class="action-btn" data-action="solo" data-testid="btn-solo"${soloOK ? '' : ' disabled'} onclick="startSoloCut()">🎯 单人剪线（蓝色 ${b.current}）</button>
      <button class="action-btn" data-action="skill" data-testid="btn-skill"${skillOK ? '' : ' disabled'} onclick="startSkill()">🔎 双重探测器</button>
    </div>
  </div>`;
}

/** #18：指定本回合行动者 */
function onBatPick(seat) {
  if (!S || !S.bat) return;
  const r = chooseBatExecutor(seat);
  if (!r.ok) showToast(r.msg);
}

/** 单机自由剪线：选定本机当前操作的玩家 */
function onFreeSeatPick(seat) {
  if (!S || !S.freeCut) return;
  if (!_freeCutEligible(seat)) { showToast('该玩家当前不能剪线'); return; }
  if (mySeat() !== null && mySeat() !== seat) return;
  S.currentSeat = seat;
  render();
}

/* ============================================================
   被动选择面板（scanPick / scanMark / walkie）
   ============================================================ */

function _pendingHTML() {
  const pd = S.pending;
  if (!pd) return '';
  const iAmPicker = canActAs(pd.toSeat);

  if (pd.type === 'scanPick' || pd.type === 'superPick') {
    if (iAmPicker) {
      const num = pd.guessNum;
      const icon = pd.type === 'superPick' ? '🛰️' : '🔎';
      const btns = pd.cards.map(id => {
        const loc = _locateCard(pd.toSeat, id);
        return `<button class="pick-card" data-cardid="${id}" onclick="onScanPickChoose('${id}')">
          <span class="pc-num">蓝色 ${num}</span>
          <span class="pc-pos">第 ${loc ? loc.si + 1 : '?'} 份 · 第 ${loc ? loc.idx + 1 : '?'} 张</span>
        </button>`;
      }).join('');
      return `<div class="action-bar pending">
        <div class="pending-title">${icon} 命中！请选择公开哪一张蓝色 ${num}</div>
        <div class="pick-row">${btns}</div>
      </div>`;
    }
    return _waitHTML(`🔎 等待 ${_esc(_playerName(pd.toSeat))} 选择公开的导线…`);
  }

  if (pd.type === 'scanMark' || pd.type === 'superMark') {
    if (iAmPicker) {
      const btns = pd.cards.map(id => {
        const loc = _locateCard(pd.toSeat, id);
        return `<button class="pick-card" data-cardid="${id}" onclick="onScanMarkChoose('${id}')">
          <span class="pc-num">? ? ?</span>
          <span class="pc-pos">第 ${loc ? loc.si + 1 : '?'} 份 · 第 ${loc ? loc.idx + 1 : '?'} 张</span>
        </button>`;
      }).join('');
      const title = pd.type === 'superMark'
        ? '🔖 未命中！请从该份未公开蓝线中选 1 张放置信息标记'
        : '🔖 未命中！请从下面选 1 张非红色导线放置信息标记';
      return `<div class="action-bar pending">
        <div class="pending-title">${title}</div>
        <div class="pick-row">${btns}</div>
      </div>`;
    }
    return _waitHTML(`🔖 等待 ${_esc(_playerName(pd.toSeat))} 放置信息标记…`);
  }

  if (pd.type === 'walkie') {
    if (iAmPicker) {
      return `<div class="action-bar pending">
        <div class="pending-title">📻 ${_esc(_playerName(pd.fromSeat))} 想和你交换导线</div>
        <div class="mode-hint">请在自己的手牌中点选 1 张未公开导线交给对方</div>
      </div>`;
    }
    return _waitHTML(`📻 等待 ${_esc(_playerName(pd.toSeat))} 选择交换的导线…`);
  }
  return '';
}

/* ============================================================
   弹层内容：猜测 / 自选公开 / 单人剪线 / 对讲机对象
   ============================================================ */

function _sheetHead(title) {
  return `<div class="sheet-head"><span>${title}</span><button class="sheet-close" data-testid="sheet-close" onclick="closeSheet()">✕</button></div>`;
}

function _flowTargetSeat() {
  if (_ui.mode === 'scan-guess' || _ui.mode === 'scan-own') {
    return _ui.scanSel.length ? _ui.scanSel[0].seat : null;
  }
  return _ui.targetSeat;
}

function _cardPosLabel(seat, cardId) {
  const loc = _locateCard(seat, cardId);
  return loc ? `第 ${loc.si + 1} 份 · 第 ${loc.idx + 1} 张` : '';
}

function _ownGuessCandidates(seat, guess, isScan) {
  if (!guess || seat === null) return [];
  const p = S.players[seat];
  const cards = ((p && p.shares) || []).flat().filter(c => !c.revealed);
  if (guess.kind === 'blue') return cards.filter(c => c.kind === 'blue' && c.num === guess.num && !isRedLikeCard(c));
  return isScan ? [] : cards.filter(c => c.kind === 'yellow');
}

function _orderWarnHTML() {
  const order = (S && S.board && Array.isArray(S.board.orderNums)) ? S.board.orderNums : [];
  if (!order.length) return '';
  return `<div class="order-warn">⏱ 剪线顺序：${order.join(' → ')}；命中未解锁数字会立即爆炸</div>`;
}

function _guessSheetHTML() {
  const actor = _actorSeat();
  const isSuper = _ui.mode === 'super-guess';
  const isScan = _ui.mode === 'scan-guess' || isSuper;
  const tSeat = _flowTargetSeat();
  const tName = tSeat === null ? '' : _esc(_playerName(tSeat));

  if (actor === null) {
    return `${_sheetHead('🔎 猜测')}<div class="sheet-body"><div class="sheet-empty">等待中…</div></div>`;
  }

  const opts = legalGuessOptions(actor);
  const btns = opts.nums.map(n => {
    const sel = _ui.guess && _ui.guess.kind === 'blue' && _ui.guess.num === n;
    return `<button class="guess-btn${sel ? ' selected' : ''}" data-guess="blue-${n}" onclick="onGuessPick('blue-${n}')">${isScan ? '' : '蓝 '}${n}</button>`;
  }).join('');
  const yellowBtn = (!isScan && opts.yellow)
    ? `<button class="guess-btn yellow${_ui.guess && _ui.guess.kind === 'yellow' ? ' selected' : ''}" data-guess="yellow" onclick="onGuessPick('yellow')">黄色</button>`
    : '';
  const empty = (opts.nums.length === 0 && (isScan || !opts.yellow))
    ? '<div class="sheet-empty">你没有可猜的类型</div>' : '';
  const head = isSuper ? `🛰️ 猜${tName}的整份手牌里有——` : `🔎 猜${tName}的这张牌是——`;
  const sub = isSuper ? '猜「该份手牌中至少 1 张是蓝色 N」'
    : isScan ? '猜「其中至少 1 张是蓝色 N」'
    : '仅可猜你手上持有的未公开类型';

  return `${_sheetHead(head)}
  <div class="sheet-body">
    <div class="sheet-sub">${sub}（蓝色每数字各 4 张）</div>
    ${_orderWarnHTML()}
    <div class="guess-grid">${btns}${yellowBtn}</div>
    ${empty}
    <button class="btn-full btn-secondary" onclick="closeSheet()">取消</button>
  </div>`;
}

function _ownPickSheetHTML() {
  const actor = _actorSeat();
  const isScan = _ui.mode === 'scan-own' || _ui.mode === 'super-own';
  if (actor === null) {
    return `${_sheetHead('✂️ 公开你的导线')}<div class="sheet-body"><div class="sheet-empty">等待中…</div></div>`;
  }
  const cands = _ownGuessCandidates(actor, _ui.guess, isScan);
  const btns = cands.map(c =>
    `<button class="pick-card${_ui.ownCard === c.id ? ' selected' : ''}" data-cardid="${c.id}" onclick="onOwnPick('${c.id}')">
      <span class="pc-num">${_kindLabel(c.kind)} ${_fmtNum(c.num)}</span>
      <span class="pc-pos">${_cardPosLabel(actor, c.id)}</span>
    </button>`).join('');
  const guessLabel = _ui.guess
    ? (_ui.guess.kind === 'blue' ? '蓝色 ' + _ui.guess.num : '黄色')
    : '—';
  return `${_sheetHead('✂️ 命中后公开你的导线')}
  <div class="sheet-body">
    <div class="sheet-sub">命中时你需同步公开 1 张「${guessLabel}」牌（预先选定）</div>
    <div class="pick-row">${btns}</div>
    <button class="btn-full btn-primary${_ui.ownCard ? '' : ' dim'}" data-testid="confirm" onclick="onConfirmCut()">确认${isScan ? '扫描' : '剪线'}</button>
    <button class="btn-full btn-secondary" onclick="closeSheet()">取消</button>
  </div>`;
}

function _soloSheetHTML() {
  const actor = _actorSeat();
  const opts = actor === null ? [] : soloOptions(actor);
  const btns = opts.map((o, i) => {
    let label;
    if (o.kind === 'pair') label = `公开蓝色 ${o.num} ×2（场上已公开 2 张）`;
    else if (o.kind === 'all') label = `公开蓝色 ${o.num} 全部 4 张（都在你手上）`;
    else label = '清收全部剩余黄导线';
    return `<button class="pick-card" data-testid="solo-opt" data-idx="${i}" onclick="onSoloOpt(${i})">
      <span class="pc-num">🎯</span>
      <span class="pc-pos">${label}</span>
    </button>`;
  }).join('');
  return `${_sheetHead('🎯 单人剪线')}
  <div class="sheet-body">
    <div class="sheet-sub">符合条件即可一次公开多张</div>
    ${_orderWarnHTML()}
    <div class="pick-row">${opts.length ? btns : '<div class="sheet-empty">当前没有可用的单人剪线</div>'}</div>
    <button class="btn-full btn-secondary" onclick="closeSheet()">取消</button>
  </div>`;
}

function _walkieTargetSheetHTML() {
  const actor = _actorSeat();
  const btns = [];
  for (let s = 0; s < S.pCount; s++) {
    if (s === actor) continue;
    btns.push(`<button class="pick-card" data-testid="walkie-to" data-seat="${s}" onclick="onWalkieTarget(${s})">
      <span class="pc-num">📻 ${_esc(_playerName(s))}</span>
      <span class="pc-pos">未公开 ${hiddenCards(s).length} 张</span>
    </button>`);
  }
  return `${_sheetHead('📻 对讲机：选择交换对象')}
  <div class="sheet-body">
    <div class="sheet-sub">你已挑出 1 张未公开导线，请选择与谁交换（对方再选 1 张）</div>
    <div class="pick-row">${btns.join('')}</div>
    <div class="mode-desc">📻 对方选定后立即交换，双方手牌按顺序重新排列；被交换牌原标记自动废弃。</div>
    <button class="btn-full btn-secondary" onclick="closeSheet()">取消</button>
  </div>`;
}

/* ── 道具 10【X/Y射线】/ 7【备用电池】/ 8【通用雷达】/ 11【咖啡瓶】 ── */

/** 某选项对应的自选公开候选（蓝 N 未公开牌 / 未公开黄线） */
function _ownCandsFor(seat, opt) {
  if (!opt || seat === null) return [];
  const p = S.players[seat];
  const cards = ((p && p.shares) || []).flat().filter(c => !c.revealed);
  if (opt.kind === 'blue') return cards.filter(c => c.kind === 'blue' && c.num === opt.num && !isRedLikeCard(c));
  return cards.filter(c => c.kind === 'yellow');
}

function _rayOptKey(o) { return o.kind === 'yellow' ? 'yellow' : 'blue-' + o.num; }
function _rayOptLabel(o) { return o.kind === 'blue' ? '蓝色 ' + o.num : '黄色'; }

function _rayGuessSheetHTML() {
  const actor = _actorSeat();
  const tSeat = _ui.targetSeat;
  const tName = (tSeat === null || tSeat === undefined) ? '' : _esc(_playerName(tSeat));
  if (actor === null) {
    return `${_sheetHead('➿ X/Y射线')}<div class="sheet-body"><div class="sheet-empty">等待中…</div></div>`;
  }
  const opts = legalGuessOptions(actor);
  const picked = _ui.rayOpts.map(_rayOptKey);
  const btns = opts.nums.map(n => {
    const k = 'blue-' + n;
    const sel = picked.indexOf(k) >= 0;
    const dim = !sel && picked.length >= 2;
    return `<button class="guess-btn${sel ? ' selected' : ''}${dim ? ' dim' : ''}" data-guess="${k}" onclick="onRayOptTg('${k}')">蓝 ${n}</button>`;
  }).join('');
  const ySel = picked.indexOf('yellow') >= 0;
  const yDim = !ySel && (picked.length >= 2 || !opts.yellow);
  const yellowBtn = (opts.yellow || ySel)
    ? `<button class="guess-btn yellow${ySel ? ' selected' : ''}${yDim ? ' dim' : ''}" data-guess="yellow" onclick="onRayOptTg('yellow')">黄色</button>`
    : '';
  return `${_sheetHead(`➿ 声明${tName}的这张牌是——`)}
  <div class="sheet-body">
    <div class="sheet-sub">一次声明 2 个选项：「蓝A 或 蓝B」/「蓝A 或 黄」；两个选项都须持有对应未公开导线</div>
    ${_orderWarnHTML()}
    <div class="guess-grid">${btns}${yellowBtn}</div>
    <button class="btn-full btn-primary" data-testid="ray-confirm"${_ui.rayOpts.length === 2 ? '' : ' disabled'} onclick="onRayConfirm()">确认选项（${_ui.rayOpts.length}/2）</button>
    <button class="btn-full btn-secondary" onclick="closeSheet()">取消</button>
  </div>`;
}

function _rayOwnSheetHTML() {
  const actor = _actorSeat();
  if (actor === null) {
    return `${_sheetHead('➿ 公开你的导线')}<div class="sheet-body"><div class="sheet-empty">等待中…</div></div>`;
  }
  const rowFor = (opt, which, pickedId) => {
    const cands = _ownCandsFor(actor, opt);
    const btns = cands.map(c =>
      `<button class="pick-card${pickedId === c.id ? ' selected' : ''}" data-cardid="${c.id}" onclick="onRayOwnPick('${which}','${c.id}')">
        <span class="pc-num">${_kindLabel(c.kind)} ${_fmtNum(c.num)}</span>
        <span class="pc-pos">${_cardPosLabel(actor, c.id)}</span>
      </button>`).join('');
    return `<div class="sheet-sub">选项 ${which.toUpperCase()}「${_rayOptLabel(opt)}」命中时，你公开 1 张：</div>
      <div class="pick-row">${btns || '<div class="sheet-empty">没有对应的未公开导线</div>'}</div>`;
  };
  const ok = _ui.rayOpts.length === 2 && _ui.rayOwn.a && _ui.rayOwn.b;
  return `${_sheetHead('➿ 命中时公开你的导线')}
  <div class="sheet-body">
    <div class="sheet-sub">两个选项各自预先选定 1 张（命中哪项就公开哪张）</div>
    ${_ui.rayOpts.length === 2 ? rowFor(_ui.rayOpts[0], 'a', _ui.rayOwn.a) : ''}
    ${_ui.rayOpts.length === 2 ? rowFor(_ui.rayOpts[1], 'b', _ui.rayOwn.b) : ''}
    <button class="btn-full btn-primary" data-testid="ray-settle"${ok ? '' : ' disabled'} onclick="onConfirmRay()">确认射线</button>
    <button class="btn-full btn-secondary" onclick="closeSheet()">取消</button>
  </div>`;
}

function _batterySheetHTML() {
  const actor = _actorSeat();
  const btns = [];
  for (let s = 0; s < S.pCount; s++) {
    const p = S.players[s];
    if (!p) continue;
    const sel = _ui.batterySel.indexOf(s) >= 0;
    const dis = !p.skillUsed;
    btns.push(`<button class="pick-card${sel ? ' selected' : ''}${dis ? ' dim' : ''}" data-testid="battery-p${s}" data-seat="${s}"${dis ? ' disabled' : ''} onclick="onBatteryToggle(${s})">
      <span class="pc-num">🔋 ${_esc(p.name)}${s === actor ? '（你）' : ''}</span>
      <span class="pc-pos">${p.skillUsed ? '双重探测器已使用，可恢复' : '未使用过双重探测器'}</span>
    </button>`);
  }
  const okCount = _ui.batterySel.length >= 1 && _ui.batterySel.length <= 2;
  return `${_sheetHead('🔋 备用电池：恢复双重探测器')}
  <div class="sheet-body">
    <div class="sheet-sub">选择 1~2 名本局已使用过双重探测器的玩家（可含自己）</div>
    <div class="pick-row">${btns.join('')}</div>
    <button class="btn-full btn-primary" data-testid="battery-confirm"${okCount ? '' : ' disabled'} onclick="onBatteryConfirm()">确认（${_ui.batterySel.length}/2）</button>
    <button class="btn-full btn-secondary" onclick="closeSheet()">取消</button>
  </div>`;
}

function _radarSheetHTML() {
  const btns = [];
  for (let n = 1; n <= 12; n++) {
    btns.push(`<button class="guess-btn" data-guess="radar-${n}" onclick="onRadarPick(${n})">${n}</button>`);
  }
  return `${_sheetHead('📡 通用雷达：选择探测数字')}
  <div class="sheet-body">
    <div class="sheet-sub">系统将自动公布每名玩家每份手牌「是否还有未公开的该数字蓝线」（含你自己）</div>
    <div class="guess-grid">${btns.join('')}</div>
    <button class="btn-full btn-secondary" onclick="closeSheet()">取消</button>
  </div>`;
}

function _markConfirmSheetHTML() {
  const card = _findCardById(_ui.markCardId);
  const loc = _locateCardAnywhere(_ui.markCardId);
  if (!card || !loc) {
    return `${_sheetHead('📌 确认放置信息标记')}
    <div class="sheet-body">
      <div class="sheet-empty">该牌状态已变化，请重新选择</div>
      <button class="btn-full btn-secondary" data-testid="mark-cancel" onclick="closeSheet()">关闭</button>
    </div>`;
  }
  return `${_sheetHead('📌 确认放置信息标记')}
  <div class="sheet-body">
    <div class="sheet-sub">你选中了自己手牌中的这张蓝色导线：</div>
    <div class="pick-card">
      <span class="pc-num">${S.parityMarks ? `奇/偶标记：${_parityText(card.num)}` : `蓝色 ${card.num}`}</span>
      <span class="pc-pos">第${loc.si + 1}份 · 第${loc.idx + 1}张</span>
    </div>
    <div class="sheet-sub">确认后将立即向全场宣告其${S.parityMarks ? '奇偶' : '数字'}，且不可撤销。</div>
    <button class="btn-full btn-primary" data-testid="mark-confirm" onclick="onMarkConfirm()">确认标记</button>
    <button class="btn-full btn-secondary" data-testid="mark-cancel" onclick="closeSheet()">取消</button>
  </div>`;
}

function onMarkConfirm() {
  const r = placeInfoToken(_ui.markCardId);
  if (r && !r.ok) showToast(r.msg);
  closeSheet();
}

function _coffeeSheetHTML() {
  const actor = _actorSeat();
  const btns = [];
  for (let s = 0; s < S.pCount; s++) {
    if (s === actor || !S.players[s]) continue;
    const hidden = hiddenCards(s).length;
    btns.push(`<button class="pick-card${hidden === 0 ? ' dim' : ''}" data-testid="coffee-to" data-seat="${s}"${hidden === 0 ? ' disabled' : ''} onclick="onCoffeePick(${s})">
      <span class="pc-num">☕ ${_esc(_playerName(s))}</span>
      <span class="pc-pos">未公开 ${hidden} 张</span>
    </button>`);
  }
  return `${_sheetHead('☕ 咖啡瓶：跳过回合，请选择交给谁？')}
  <div class="sheet-body">
    <div class="sheet-sub">你本回合不行动；从所选玩家开始继续后续回合（该玩家须仍有未公开手牌）</div>
    <div class="pick-row">${btns.join('') || '<div class="sheet-empty">没有符合条件的其他玩家</div>'}</div>
    <button class="btn-full btn-secondary" onclick="closeSheet()">取消</button>
  </div>`;
}

/* ============================================================
   交互：流程启动
   ============================================================ */

function startPairCut() {
  if (!_myTurn()) return;
  _ui.mode = 'pair-target';
  _ui.targetSeat = null; _ui.targetCardId = null;
  _ui.guess = null; _ui.ownCard = null;
  render();
}

function startSoloCut() {
  if (!_myTurn()) return;
  _ui.mode = 'solo';
  _openSheet();
  _refreshSheet();
  render();
}

function startRevealRed() {
  if (!_myTurn()) return;
  const plan = _planRevealRed();
  if (!plan.ok) { showToast(plan.msg || '无法公开红线'); return; }
  _startFxSequence('red', plan);
}

/** #13：进入「剪所有红色导线」3 张选牌流程（全场任意未公开牌，直接点牌选择） */
function startRedAlert() {
  if (!_myTurn() || !S.redAlert) return;
  if (_hiddenAllCount() < 3) { showToast('未公开导线不足 3 张'); return; }
  _ui.mode = 'alert';
  _ui.alertSel = [];
  render();
}

/** #13 选牌：点选/取消全场未公开牌，最多 3 张 */
function _toggleAlertPick(cardId) {
  if (_ui.mode !== 'alert') return;
  const card = _findCardById(cardId);
  if (!card || card.revealed) return;
  const i = _ui.alertSel.indexOf(cardId);
  if (i >= 0) _ui.alertSel.splice(i, 1);
  else if (_ui.alertSel.length >= 3) { showToast('最多选择 3 张'); return; }
  else _ui.alertSel.push(cardId);
  render();
}

function onAlertConfirm() {
  if (_ui.mode !== 'alert') return;
  if (_ui.alertSel.length !== 3) { showToast('请恰好选择 3 张未公开导线'); return; }
  const plan = _planRedAlert(_ui.alertSel.slice());
  if (!plan.ok) { showToast(plan.msg || '无法执行'); return; }
  _resetUiFlow();
  _startFxSequence('alert', plan);
}

function startSkill() {
  if (!_myTurn()) return;
  const r = useSkill();
  if (r && !r.ok) { showToast(r.msg || '无法使用'); return; }
  _ui.mode = 'scan';
  _ui.scanSrc = 'skill';
  _ui.scanSel = [];
  render();
}

function startScanFlow(src) {
  if (!_myTurn()) return;
  _ui.mode = 'scan';
  _ui.scanSrc = src || (S.scanMode && S.scanMode.src) || 'eq3';
  _ui.scanSel = [];
  _ui.guess = null; _ui.ownCard = null;
  render();
}

/** 取消已启动的双重探测器（返回普通行动栏） */
function cancelSkillFlow() {
  if (!_myTurn()) return;
  const r = cancelSkill();
  if (r && !r.ok) { showToast(r.msg || '无法取消'); return; }
  _ui.mode = null;
  _ui.scanSrc = null; _ui.scanSel = [];
  _ui.guess = null; _ui.ownCard = null;
  render();
}

function onEquipClick(no) {
  const lock = _equipLockActive();
  // 该道具已进入选择流程但尚未真正使用：再次点击 = 取消
  const active = _equipModeActive(no);
  if (lock) {
    if (active) { cancelFlow(); showToast('已取消使用道具'); return; }
    if (_equipLockOwnedBy(mySeat()) && lock.no === no) {
      cancelFlow(); showToast('已取消使用道具'); return;
    }
    showToast(_equipLockOwnedBy(mySeat())
      ? `你正在使用【${_equipLabel(lock.no)}】，请先完成或取消`
      : `${_playerName(lock.seat)} 正在使用【${_equipLabel(lock.no)}】，请稍候`);
    return;
  }
  if (!S || S.phase !== 'play' || S.result || S.fx || S.pending) {
    showToast((S && (S.pending || S.fx)) ? '请先完成当前操作' : '现在不能使用道具');
    return;
  }
  const eq = (S.equipment || []).find(e => e.no === no);
  if (!eq) return;
  const stabArmed = !!(S.cutMods && S.cutMods.stabilize !== null && S.cutMods.stabilize !== undefined);
  if (active) { cancelFlow(); showToast('已取消使用道具'); return; }
  if (no === 9 && stabArmed) {          // 稳定剂：取消 = 撤销稳定状态（未消耗）
    const rc = cancelStabilizer();
    if (rc && !rc.ok) showToast(rc.msg || '无法取消');
    return;
  }
  if (eq.used) { showToast('该道具已使用过'); return; }
  if (!eq.unlocked) {
    showToast(typeof eq.lockNum === 'number'
      ? `该道具尚未解锁（蓝色 ${eq.no} 公开 ≥2，且 🔒${eq.lockNum} 公开 ≥2）`
      : `该道具尚未解锁（蓝色 ${eq.no} 公开 ≥2 后解锁）`);
    return;
  }
  if (S.scanMode) { showToast('已启动探测器，本回合只能扫描'); return; }
  const offTurn = _canUseEquipAnytime(no);
  if (!offTurn && !_myTurn()) { showToast('只能在自己回合使用道具'); return; }
  if (offTurn && mySeat() === null && !_myTurn()) { showToast('现在不能行动'); return; }
  const lib = (typeof EQUIPMENT_LIB === 'object' && EQUIPMENT_LIB) ? EQUIPMENT_LIB[no] : null;
  if (!lib) { showToast('该道具规则后续开放'); return; }

  if (offTurn) {
    // 道具 1/4/12：先占住全场操作锁，再由持有者选自己的手牌
    if (no === 1) {
      _ui.mode = 'neq'; _ui.scanSel = [];
    } else if (no === 4) {
      _ui.mode = 'sticky';
    } else {
      _ui.mode = 'eqtag'; _ui.scanSel = [];
    }
    const r = _acquireEquipLock(no);
    if (r && !r.ok) {
      _resetUiFlow();
      showToast(r.msg || '无法使用');
      render();
    }
    return;
  }

  if (no === 2) {
    _ui.mode = 'walkie-card'; _ui.fromCardId = null;
  } else if (no === 3) {
    _ui.mode = 'scan'; _ui.scanSrc = 'eq3';
    _ui.scanSel = []; _ui.guess = null; _ui.ownCard = null;
  } else if (no === 5) {
    _ui.mode = 'super';
    _ui.targetSeat = null; _ui.targetCardId = null; _ui.superShare = null;
    _ui.guess = null; _ui.ownCard = null;
  } else if (no === 6) {
    const r = useSuppressor();
    if (r && !r.ok) showToast(r.msg || '无法使用');
    return;
  } else if (no === 7) {
    _ui.mode = 'battery'; _ui.batterySel = [];
    _openSheet();
  } else if (no === 8) {
    _ui.mode = 'radar';
    _openSheet();
  } else if (no === 9) {
    const r = useStabilizer();
    if (r && !r.ok) showToast(r.msg || '无法使用');
    return;
  } else if (no === 10) {
    _ui.mode = 'ray-target';
    _ui.targetSeat = null; _ui.targetCardId = null;
    _ui.rayOpts = []; _ui.rayOwn = { a: null, b: null };
  } else if (no === 11) {
    _ui.mode = 'coffee';
    _openSheet();
  }
  render();
}

function cancelFlow() {
  const hadLock = _cancelMyEquipLock();
  _resetUiFlow();
  if (hadLock) saveStateDirect();
  render();
}

/* ============================================================
   交互：选牌
   ============================================================ */

function onEnemyCardClick(cardId) {
  if (_equipLockActive()) return;
  if (_ui.mode === 'alert') {
    _toggleAlertPick(cardId);
    return;
  }
  if (_ui.mode === 'pair-target') {
    const loc = _locateCardAnywhere(cardId);
    const card = _findCardById(cardId);
    if (!loc || loc.seat === _actorSeat()) { showToast('请选择其他玩家的牌'); return; }
    if (!card || card.revealed) { showToast('只能选择未公开的牌'); return; }
    _ui.targetSeat = loc.seat;
    _ui.targetCardId = cardId;
    _ui.guess = null; _ui.ownCard = null;
    _ui.mode = 'pair-guess';
    _openSheet();
    _refreshSheet();
    render();
    return;
  }
  if (_ui.mode === 'super') {
    const loc = _locateCardAnywhere(cardId);
    const card = _findCardById(cardId);
    if (!loc || loc.seat === _actorSeat()) { showToast('请选择其他玩家的牌'); return; }
    if (!card || card.revealed) { showToast('只能选择未公开的牌'); return; }
    _ui.targetSeat = loc.seat;
    _ui.targetCardId = cardId;      // 高亮所选份中的这张（代表整份）
    _ui.superShare = loc.si;
    _ui.guess = null; _ui.ownCard = null;
    _ui.mode = 'super-guess';
    _openSheet();
    _refreshSheet();
    render();
    return;
  }
  if (_ui.mode === 'ray-target') {
    const loc = _locateCardAnywhere(cardId);
    const card = _findCardById(cardId);
    if (!loc || loc.seat === _actorSeat()) { showToast('请选择其他玩家的牌'); return; }
    if (!card || card.revealed) { showToast('只能选择未公开的牌'); return; }
    if (_isXCard(card)) { showToast('带有【X】标记的手牌不能被 X/Y 射线选中'); return; }
    _ui.targetSeat = loc.seat;
    _ui.targetCardId = cardId;
    _ui.rayOpts = []; _ui.rayOwn = { a: null, b: null };
    _ui.mode = 'ray-guess';
    _openSheet();
    _refreshSheet();
    render();
    return;
  }
  if (_ui.mode === 'scan') {
    _scanSelect(cardId);
  }
}

function onOwnCardClick(seat, si, cardId) {
  const card = _findCardById(cardId);
  if (!card) return;

  if (S.phase === 'mark') {
    if (S.ready[seat]) { showToast('该玩家已完成标记'); return; }
    if (card.kind !== 'blue') { showToast('只能标记蓝色导线'); return; }
    if (card.revealed) { showToast('只能标记未公开的导线'); return; }
    _ui.mode = 'mark-confirm';
    _ui.markCardId = cardId;
    _openSheet();
    _refreshSheet();
    render();
    return;
  }

  if (S.pending) {
    if (S.pending.type === 'walkie' && seat === S.pending.toSeat && canActAs(seat)) {
      const r = resolveWalkie(cardId);
      if (r && !r.ok) showToast(r.msg);
    }
    return;
  }

  const lock = _equipLockActive();
  if (lock) {
    const flowOK = (lock.no === 1 && _ui.mode === 'neq')
      || (lock.no === 4 && _ui.mode === 'sticky')
      || (lock.no === 12 && _ui.mode === 'eqtag');
    if (!flowOK || !_equipLockOwnedBy(mySeat()) || seat !== lock.seat) return;
  } else if (!_myTurn() || seat !== _actorSeat()) {
    return;
  }

  if (_ui.mode === 'alert') {
    _toggleAlertPick(cardId);
    return;
  }
  if (_ui.mode === 'neq') {
    _neqSelect(seat, cardId);
    return;
  }
  if (_ui.mode === 'eqtag') {
    _eqtagSelect(seat, cardId);
    return;
  }
  if (_ui.mode === 'sticky') {
    const r = useStickyNote(cardId);
    if (r && r.ok) cancelFlow();
    else showToast((r && r.msg) || '无法使用便利贴');
    return;
  }
  if (_ui.mode === 'walkie-card') {
    if (card.revealed) { showToast('请选择未公开导线'); return; }
    _ui.fromCardId = cardId;
    _ui.mode = 'walkie-target';
    _openSheet();
    _refreshSheet();
    render();
  }
}

/** 扫描选牌：同一份内相邻、未公开、他人 */
function _scanSelect(cardId) {
  const count = _scanCount();
  const i = _ui.scanSel.findIndex(x => x.id === cardId);
  if (i >= 0) {
    _ui.scanSel.splice(i, 1);
    render();
    return;
  }
  const found = _locateCardAnywhere(cardId);
  if (!found) return;
  if (found.seat === _actorSeat()) { showToast('请选择其他玩家的牌'); return; }
  if (_isXCard(_findCardById(cardId))) { showToast('带有【X】标记的手牌不能被探测器选中'); return; }
  const entry = { id: cardId, seat: found.seat, si: found.si, idx: found.idx };
  const cur = _ui.scanSel;
  if (cur.length === 0) {
    cur.push(entry);
  } else if (found.seat !== cur[0].seat) {
    _ui.scanSel = [entry];
    showToast('已切换目标玩家');
  } else if (found.si !== cur[0].si) {
    _ui.scanSel = [entry];
    showToast('已切换为新的手牌');
  } else {
    const idxs = cur.map(x => x.idx).concat(found.idx).sort((a, b) => a - b);
    let contiguous = true;
    for (let k = 1; k < idxs.length; k++) if (idxs[k] !== idxs[k - 1] + 1) contiguous = false;
    if (!contiguous) { showToast('须选择相邻的牌'); return; }
    cur.push(entry);
  }
  render();
  if (_ui.scanSel.length === count) {
    _ui.mode = 'scan-guess';
    _ui.guess = null; _ui.ownCard = null;
    _openSheet();
    _refreshSheet();
  }
}

/** ≠ 标签选牌：自己同一份内相邻 2 张（可含已公开牌），满 2 张立即执行 */
function _neqSelect(seat, cardId) {
  const found = _locateCardAnywhere(cardId);
  if (!found || found.seat !== _equipFlowSeat()) return;
  if (_isXCard(_findCardById(cardId))) { showToast('带有【X】标记的手牌不能被【≠】选中'); return; }
  const i = _ui.scanSel.findIndex(x => x.id === cardId);
  if (i >= 0) {
    _ui.scanSel.splice(i, 1);
    render();
    return;
  }
  const cur = _ui.scanSel;
  if (cur.length === 0) {
    cur.push({ id: cardId, seat: found.seat, si: found.si, idx: found.idx });
    render();
    return;
  }
  const first = cur[0];
  if (found.si !== first.si || Math.abs(found.idx - first.idx) !== 1) {
    showToast('须选择同一份手牌内相邻的 2 张牌');
    return;
  }
  const a = first.idx < found.idx ? first.id : cardId;
  const b = first.idx < found.idx ? cardId : first.id;
  const r = useNeqTag(first.si, a, b);
  if (r && r.ok) {
    cancelFlow();
  } else {
    showToast((r && r.msg) || '无法标记');
    _ui.scanSel = [];
    render();
  }
}

/** ＝ 标签选牌：自己同一份内相邻 2 张（可含已公开牌，须同色），满 2 张立即执行 */
function _eqtagSelect(seat, cardId) {
  const found = _locateCardAnywhere(cardId);
  if (!found || found.seat !== _equipFlowSeat()) return;
  if (_isXCard(_findCardById(cardId))) { showToast('带有【X】标记的手牌不能被【＝】选中'); return; }
  const i = _ui.scanSel.findIndex(x => x.id === cardId);
  if (i >= 0) {
    _ui.scanSel.splice(i, 1);
    render();
    return;
  }
  const cur = _ui.scanSel;
  if (cur.length === 0) {
    cur.push({ id: cardId, seat: found.seat, si: found.si, idx: found.idx });
    render();
    return;
  }
  const first = cur[0];
  if (found.si !== first.si || Math.abs(found.idx - first.idx) !== 1) {
    showToast('须选择同一份手牌内相邻的 2 张牌');
    return;
  }
  const r = useEqTag(first.si, first.id, cardId);
  if (r && r.ok) {
    cancelFlow();
  } else {
    showToast((r && r.msg) || '无法标记');
    _ui.scanSel = [];
    render();
  }
}

/* ============================================================
   猜测对话气泡：宣告 → 回应 → 结算（各端同节奏）
   ============================================================ */

/** 宣告锁：气泡播放时长（到点结算）与失联兜底时长（超时由其他端清锁） */
const FX_DECLARE_MS = 2000;
const FX_WATCHDOG_MS = 8000;

/** 宣告锁本端态：pending=本端持有的结算权；done=已结算的宣告；watch=发起端失联兜底 */
const _fx = {
  seenIds: new Set(),
  done: new Set(),
  timers: [],
  pending: null,   // { id, by, kind, spec, dealStamp, timer }
  watch: null,
  watchId: null,
};

function _clearBubbles() {
  _fx.timers.forEach(t => clearTimeout(t));
  _fx.timers = [];
  const layer = document.getElementById('bubble-layer');
  if (layer) layer.innerHTML = '';
  document.querySelectorAll('.fx-target').forEach(el => el.classList.remove('fx-target', 'fx-hit', 'fx-miss'));
}

/** 聚光灯：高亮被指认的牌（declare=金色脉冲；reply=命中绿/失误红） */
function _spotlight(fx, phase) {
  const ids = (fx && fx.ids) || [];
  ids.forEach(id => {
    document.querySelectorAll('[data-cardid="' + id + '"]').forEach(el => {
      el.classList.add('fx-target');
      el.classList.toggle('fx-hit', phase === 'hit');
      el.classList.toggle('fx-miss', phase === 'miss');
    });
  });
}

function _bubbleText(fx, phase) {
  const mine = mySeat() !== null && fx.by === mySeat();
  if (phase === 'declare') {
    const by = mine ? '' : _playerName(fx.by) + '：';
    if (fx.kind === 'pair') return `${by}这张是「${fx.label}」！`;
    if (fx.kind === 'solo') return `${by}我公开我手上的 ${fx.count} 张「${fx.label}」！`;
    if (fx.kind === 'red') return `${by}我公开我手上最后${(fx.count || 1) > 1 ? ` ${fx.count} 张` : '一张'}红色导线！`;
    if (fx.kind === 'alert') return `${by}剪掉这 3 张——全都是红色导线！`;
    if (fx.superScan) return `${by}超级探测器扫描你整份手牌——我猜有「${fx.label}」！`;
    return `${by}扫描这 ${fx.count} 张——我猜有「${fx.label}」！`;
  }
  const toMine = mySeat() !== null && fx.to === mySeat();
  const to = toMine ? '' : _playerName(fx.to) + '：';
  if (fx.kind === 'pair') return fx.hit ? `${to}被你猜中了！` : `${to}猜错啦～`;
  if (fx.superScan) return fx.hit ? `${to}命中了！这份手牌里有「${fx.label}」` : `${to}这份手牌里没有「${fx.label}」…`;
  return fx.hit ? `${to}命中了！有「${fx.label}」` : `${to}这里没有「${fx.label}」…`;
}

function _bubbleEl(seat, phase, text, extra) {
  const mine = mySeat() !== null && seat === mySeat();
  const el = document.createElement('div');
  el.className = 'bubble ' + phase + ' ' + (mine ? 'mine' : 'theirs') + (extra ? ' ' + extra : '');
  el.textContent = text;
  return el;
}

function _playBubbles(fx) {
  _clearBubbles();
  const layer = document.getElementById('bubble-layer');
  if (!layer) return;
  const put = (seat, phase, text, extra) => {
    layer.appendChild(_bubbleEl(seat, phase, text, extra));
    while (layer.children.length > 2) layer.removeChild(layer.firstChild);
  };
  put(fx.by, 'declare', _bubbleText(fx, 'declare'));
  _spotlight(fx, 'declare');
  if (fx.kind !== 'solo' && fx.kind !== 'red' && fx.kind !== 'alert') {   // 单人剪线 / 公开红线 / 剪所有红色导线只有宣告，无回应气泡
    _fx.timers.push(setTimeout(() => {
      put(fx.to, 'reply', _bubbleText(fx, 'reply'), fx.hit ? 'hit' : 'miss');
      _spotlight(fx, fx.hit ? 'hit' : 'miss');
    }, 650));
  }
  _fx.timers.push(setTimeout(_clearBubbles, 1950));
}

/** 本端发起：写 S.fx 广播宣告（各端同节奏播放气泡），到点按计划结算 */
function _startFxSequence(kind, plan) {
  const ids = kind === 'scan' ? plan.targetCards.map(c => c.id)
    : kind === 'solo' ? plan.cards.map(c => c.id)
    : kind === 'red' ? plan.cards.map(c => c.id)
    : kind === 'alert' ? plan.cards.map(c => c.id)
    : [plan.card.id];                     // pair / ray：单张目标
  const spec = _fxPlanSpec(kind, plan);
  const fx = {
    id: 'fx' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    kind,
    by: plan.actor,
    to: kind === 'pair' ? plan.toSeat : kind === 'scan' ? plan.targetSeat : plan.actor,
    label: plan.label,
    hit: !!plan.hit,
    count: kind === 'scan' || kind === 'solo' || kind === 'red' || kind === 'alert' ? plan.count : 0,
    superScan: kind === 'scan' && plan.src === 'eq5',
    ids,                                  // 被指认的牌：气泡期间聚光高亮
    at: Date.now(),                       // 宣告端时钟：刷新重进后据此重排剩余结算时间
    plan: spec,                           // 结算计划按牌 id 序列化：远端快照替换 S 后可重建
  };
  _fx.seenIds.add(fx.id);
  if (_fx.pending && _fx.pending.timer) clearTimeout(_fx.pending.timer);
  _fx.pending = { id: fx.id, by: fx.by, kind, spec, dealStamp: S && S.dealStamp, timer: null };
  if (S) S.fx = fx;
  saveStateDirect();                    // 气泡宣告先行同步（其他端收到即进入等待）
  render();                             // 立即进入等待态并点亮目标牌
  _playBubbles(fx);
  _armSettleTimer(fx.id, FX_DECLARE_MS);
}

/** 排定结算（刷新重进后按已流逝时间缩短等待） */
function _armSettleTimer(fxId, delay) {
  const p = _fx.pending;
  if (!p || p.id !== fxId) return;
  if (p.timer) clearTimeout(p.timer);
  p.timer = setTimeout(() => { p.timer = null; _settleFx(fxId); }, Math.max(0, delay));
}

/** 把结算计划压成可随状态快照传输的 id 序列（fx.plan） */
function _fxPlanSpec(kind, plan) {
  if (kind === 'pair') {
    if (plan.src === 'eq10') {
      return {
        src: 'eq10', actor: plan.actor, toSeat: plan.toSeat,
        cardId: plan.card.id, a: plan.a, b: plan.b,
        ownAId: plan.ownA.id, ownBId: plan.ownB.id,
        matchedOwnId: plan.matchedOwn ? plan.matchedOwn.id : null,
        label: plan.label, hit: !!plan.hit,
      };
    }
    return {
      src: 'pair', actor: plan.actor, toSeat: plan.toSeat,
      cardId: plan.card.id, ownCardId: plan.own.id, guess: plan.guess,
      label: plan.label, hit: !!plan.hit,
    };
  }
  if (kind === 'scan') {
    return {
      src: plan.src, actor: plan.actor, targetSeat: plan.targetSeat,
      targetIds: plan.targetCards.map(c => c.id),
      matchedIds: plan.matched.map(c => c.id),
      count: plan.count, num: plan.num, ownCardId: plan.ownCardId,
      label: plan.label, hit: !!plan.hit,
    };
  }
  if (kind === 'solo') {
    return {
      src: 'solo', actor: plan.actor, kind: plan.kind, num: plan.num,
      cardIds: plan.cards.map(c => c.id), count: plan.count, label: plan.label,
    };
  }
  if (kind === 'alert') {
    return {
      src: 'alert', actor: plan.actor, cardIds: plan.cards.map(c => c.id),
      count: plan.count, label: plan.label,
    };
  }
  return {
    src: 'red', actor: plan.actor, cardIds: plan.cards.map(c => c.id),
    cardId: plan.card ? plan.card.id : (plan.cards[0] && plan.cards[0].id),
    count: plan.count, label: plan.label,
  };
}

/** 用当前 S 的牌对象重建计划（远端快照替换 S 后，宣告时的对象引用已失效） */
function _fxPlanFromSpec(spec) {
  if (!spec || !S) return null;
  const find = id => (typeof _findCardById === 'function') ? _findCardById(id) : null;
  const eq = no => (S.equipment || []).find(e => e.no === no) || null;
  if (spec.src === 'eq10') {
    const card = find(spec.cardId), ownA = find(spec.ownAId), ownB = find(spec.ownBId);
    if (!card || !ownA || !ownB) return null;
    return {
      actor: spec.actor, toSeat: spec.toSeat, card, a: spec.a, b: spec.b,
      ownA, ownB, matchedOwn: spec.matchedOwnId ? find(spec.matchedOwnId) : null,
      eq10: eq(10), label: spec.label, hit: !!spec.hit, src: 'eq10',
    };
  }
  if (spec.src === 'pair') {
    const card = find(spec.cardId), own = find(spec.ownCardId);
    if (!card || !own) return null;
    return {
      actor: spec.actor, toSeat: spec.toSeat, card, own, guess: spec.guess,
      label: spec.label, hit: !!spec.hit,
    };
  }
  if (spec.src === 'eq5' || spec.src === 'skill' || spec.src === 'eq3') {
    const targetCards = (spec.targetIds || []).map(find);
    const matched = (spec.matchedIds || []).map(find);
    if (!targetCards.length || targetCards.some(c => !c) || matched.some(c => !c)) return null;
    if (!find(spec.ownCardId)) return null;
    return {
      actor: spec.actor, targetSeat: spec.targetSeat, targetCards,
      count: spec.count, num: spec.num, ownCardId: spec.ownCardId, src: spec.src,
      eq5: spec.src === 'eq5' ? eq(5) : null,
      eq3: spec.src === 'eq3' ? eq(3) : null,
      matched, label: spec.label, hit: !!spec.hit,
    };
  }
  if (spec.src === 'solo') {
    const cards = (spec.cardIds || []).map(find);
    if (!cards.length || cards.some(c => !c)) return null;
    return { actor: spec.actor, kind: spec.kind, num: spec.num, cards, count: spec.count, label: spec.label };
  }
  if (spec.src === 'red') {
    const cards = (spec.cardIds || []).map(find);
    if (!cards.length || cards.some(c => !c)) return null;
    return { actor: spec.actor, cards, card: cards[0], count: spec.count, label: spec.label };
  }
  if (spec.src === 'alert') {
    const cards = (spec.cardIds || []).map(find);
    if (!cards.length || cards.some(c => !c)) return null;
    return { actor: spec.actor, cards, count: spec.count, label: spec.label };
  }
  return null;
}

/** 结算前校验牌面仍可执行（并发迟到快照可能已改变牌面） */
function _fxPlanValid(kind, plan) {
  if (!S || !S.players || !S.players[plan.actor]) return false;
  const hidden = c => !!(c && c.id && !c.revealed);
  if (kind === 'pair') {
    if (plan.src === 'eq10') {
      return hidden(plan.card) && hidden(plan.ownA) && hidden(plan.ownB)
        && (!plan.hit || hidden(plan.matchedOwn));
    }
    return hidden(plan.card) && hidden(plan.own);
  }
  if (kind === 'scan') {
    return plan.targetCards.every(hidden) && (!plan.hit || plan.matched.every(hidden));
  }
  return !!(plan.cards && plan.cards.length && plan.cards.every(hidden));
}

/** 记录已结算宣告（写入共享状态 fxDone）：携带同一 fx 的迟到快照据此识别并丢弃 */
function _markFxDone(fxId) {
  _fx.done.add(fxId);
  if (_fx.done.size > 40) _fx.done.delete(_fx.done.values().next().value);
  if (!S) return;
  const arr = Array.isArray(S.fxDone) ? S.fxDone.filter(id => id !== fxId) : [];
  arr.push(fxId);
  S.fxDone = arr.slice(-12);
}

function _clearFxIf(fxId) {
  if (S && S.fx && S.fx.id === fxId) S.fx = null;
}

/** 宣告到点结算：只认 fx.id，不再依赖 S.fx 对象身份（远端快照替换 S 也能继续） */
function _settleFx(fxId) {
  const p = _fx.pending;
  if (!p || p.id !== fxId) return;
  _fx.pending = null;
  if (p.timer) { clearTimeout(p.timer); p.timer = null; }
  _clearBubbles();
  if (!S || S.phase !== 'play' || S.result) { _clearFxIf(fxId); render(); return; }
  if (Array.isArray(S.fxDone) && S.fxDone.includes(fxId)) { _clearFxIf(fxId); render(); return; }
  if (p.dealStamp && S.dealStamp && p.dealStamp !== S.dealStamp) { _clearFxIf(fxId); render(); return; }
  // 同一时刻他人也宣告：按座位号定序，小座优先，避免两端互等看门狗
  if (S.fx && S.fx.id !== fxId) {
    const rival = (typeof S.fx.by === 'number') ? S.fx.by : 99;
    if (!(typeof p.by === 'number' && p.by < rival)) {
      showToast('⚠️ 其他玩家抢先行动，本次操作已取消');
      render();
      return;
    }
    _markFxDone(S.fx.id);
    S.fx = null;
  }
  const plan = _fxPlanFromSpec(p.spec);
  if (!plan || !_fxPlanValid(p.kind, plan)) {
    _markFxDone(fxId);
    _clearFxIf(fxId);
    showToast('⚠️ 牌面已变化，本次操作已取消');
    saveStateDirect();
    render();
    return;
  }
  _markFxDone(fxId);
  _clearFxIf(fxId);
  if (p.kind === 'pair') { if (plan.src === 'eq10') _applyRayCut(plan); else _applyPairCut(plan); }
  else if (p.kind === 'scan') { if (plan.src === 'eq5') _applySuperScan(plan); else _applyScan(plan); }
  else if (p.kind === 'solo') _applySoloCut(plan);
  else if (p.kind === 'alert') _applyRedAlert(plan);
  else _applyRevealRed(plan);
}

/** 刷新/重进页面后捡回自己的宣告：按已流逝时间重排结算，避免失去结算权 */
function _fxAdopt(fx) {
  if (!fx || !fx.id || !S) return;
  if (mySeat() === null || fx.by !== mySeat()) return;
  if (_fx.done.has(fx.id) || (Array.isArray(S.fxDone) && S.fxDone.includes(fx.id))) return;
  if (_fx.pending) return;
  const spec = fx.plan || null;
  if (!spec) { _armFxWatchdog(fx.id); return; }   // 旧格式宣告无计划可恢复
  _fx.seenIds.add(fx.id);
  _fx.pending = { id: fx.id, by: fx.by, kind: fx.kind, spec, dealStamp: S.dealStamp, timer: null };
  const elapsed = (typeof fx.at === 'number') ? Math.max(0, Date.now() - fx.at) : FX_DECLARE_MS;
  _armSettleTimer(fx.id, Math.max(0, FX_DECLARE_MS - elapsed));
}

function _armFxWatchdog(fxId) {
  if (_fx.watchId === fxId) return;
  if (_fx.watch) { clearTimeout(_fx.watch); _fx.watch = null; }
  _fx.watchId = fxId;
  _fx.watch = setTimeout(() => _watchdogFx(fxId), FX_WATCHDOG_MS);
}

/** 兜底：宣告端失联（刷新/掉线）时清掉悬挂宣告，否则全场永久卡在「结算中…」 */
function _watchdogFx(fxId) {
  _fx.watch = null;
  _fx.watchId = null;
  if (!S || !S.fx || S.fx.id !== fxId || S.phase !== 'play') return;
  if (_fx.done.has(fxId) || (Array.isArray(S.fxDone) && S.fxDone.includes(fxId))) return;
  if (_fx.pending && _fx.pending.id === fxId) return;   // 本端仍持有结算权，交给它
  _markFxDone(fxId);
  S.fx = null;
  addLog('⏳ 一次宣言超时未结算，已自动取消', 'warn');
  render();
  saveStateDirect();
}

/** 联机层钩子：远端 fx 宣告 → 本地重放气泡；fx 清空 → 收尾 */
window._fxReplay = function (fx) {
  if (!fx) {
    if (_fx.watch) { clearTimeout(_fx.watch); _fx.watch = null; _fx.watchId = null; }
    _clearBubbles();
    return;
  }
  if (_fx.done.has(fx.id) || (S && Array.isArray(S.fxDone) && S.fxDone.includes(fx.id))) {
    // 已结算的宣告仍挂在本地状态：清掉并落盘，避免刷新后界面停在等待态
    if (S && S.fx && S.fx.id === fx.id) { S.fx = null; saveStateDirect(); render(); }
    return;
  }
  if (_fx.seenIds.has(fx.id)) {
    // 同一宣告被旧快照反复送回且仍无结算权：补挂看门狗，避免无人清锁
    if (!(_fx.pending && _fx.pending.id === fx.id) && _fx.watchId !== fx.id) _armFxWatchdog(fx.id);
    return;
  }
  _fx.seenIds.add(fx.id);
  if (_fx.seenIds.size > 40) _fx.seenIds.delete(_fx.seenIds.values().next().value);
  if (mySeat() !== null && fx.by === mySeat()) { _fxAdopt(fx); return; }
  _armFxWatchdog(fx.id);
  // 他人宣告即互斥：中止本端半途操作，进入等待（与道具 1/4/12 操作锁同款语义）
  if (typeof window._olCancelLocalFlow === 'function') window._olCancelLocalFlow();
  _playBubbles(fx);
};

/** 联机层判断某个宣告是否已被本端结算过（供 applyOnlineState 丢弃迟到快照） */
window._fxSettled = function (fxId) {
  return !!fxId && _fx.done.has(fxId);
};

/* ============================================================
   交互：弹层选择与确认
   ============================================================ */

function onGuessPick(v) {
  if (v === 'yellow') {
    _ui.guess = { kind: 'yellow' };
  } else {
    const m = /^blue-(\d+)$/.exec(v);
    if (!m) return;
    _ui.guess = { kind: 'blue', num: parseInt(m[1], 10) };
  }
  const actor = _actorSeat();
  const isSuper = _ui.mode === 'super-guess';
  const isScan = _ui.mode === 'scan-guess' || isSuper;
  const cands = _ownGuessCandidates(actor, _ui.guess, isScan);
  _ui.ownCard = cands.length === 1 ? cands[0].id : null;
  _ui.mode = isSuper ? 'super-own' : (isScan ? 'scan-own' : 'pair-own');
  _refreshSheet();
  render();
}

function onOwnPick(cardId) {
  _ui.ownCard = cardId;
  _refreshSheet();
  render();
}

function onConfirmCut() {
  if (!_ui.ownCard) { showToast('请先选择要公开的牌'); return; }
  if (_ui.mode === 'pair-own') {
    const plan = _planPairCut(_ui.targetSeat, _ui.targetCardId, _ui.guess, _ui.ownCard);
    if (!plan.ok) { showToast(plan.msg || '无法执行'); return; }
    closeSheet();
    _startFxSequence('pair', plan);
  } else if (_ui.mode === 'scan-own') {
    const ids = _ui.scanSel.map(x => x.id);
    const src = _ui.scanSrc || (S.scanMode && S.scanMode.src) || 'eq3';
    const plan = _planScan(ids, _ui.guess.num, _ui.ownCard, src);
    if (!plan.ok) { showToast(plan.msg || '无法执行'); return; }
    closeSheet();
    _startFxSequence('scan', plan);
  } else if (_ui.mode === 'super-own') {
    const plan = _planSuperScan(_ui.targetSeat, _ui.superShare, _ui.guess.num, _ui.ownCard);
    if (!plan.ok) { showToast(plan.msg || '无法执行'); return; }
    closeSheet();
    _startFxSequence('scan', plan);
  }
}

/* ── 道具 10/7/8/11 的回调 ── */

function onRayOptTg(v) {
  const m = /^blue-(\d+)$/.exec(v);
  const opt = m ? { kind: 'blue', num: parseInt(m[1], 10) } : { kind: 'yellow' };
  const i = _ui.rayOpts.findIndex(o => o.kind === opt.kind && (o.kind !== 'blue' || o.num === opt.num));
  if (i >= 0) {
    _ui.rayOpts.splice(i, 1);
  } else {
    if (_ui.rayOpts.length >= 2) { showToast('最多选择 2 个猜测选项'); return; }
    _ui.rayOpts.push(opt);
  }
  _refreshSheet();
  render();
}

function onRayConfirm() {
  if (_ui.rayOpts.length !== 2) { showToast('请选择 2 个猜测选项'); return; }
  _ui.rayOwn = { a: null, b: null };
  const actor = _actorSeat();
  _ui.rayOpts.forEach((o, k) => {          // 仅 1 张候选时自动选中
    const cands = _ownCandsFor(actor, o);
    if (cands.length === 1) _ui.rayOwn[k === 0 ? 'a' : 'b'] = cands[0].id;
  });
  _ui.mode = 'ray-own';
  _refreshSheet();
  render();
}

function onRayOwnPick(which, cardId) {
  if (which === 'a') _ui.rayOwn.a = cardId; else _ui.rayOwn.b = cardId;
  _refreshSheet();
  render();
}

function onConfirmRay() {
  if (!_ui.rayOwn.a || !_ui.rayOwn.b) { showToast('请为两个选项各选 1 张自选牌'); return; }
  if (_ui.rayOpts.length !== 2) { showToast('请先选择 2 个猜测选项'); return; }
  const plan = _planRayCut(_ui.targetSeat, _ui.targetCardId, _ui.rayOpts[0], _ui.rayOpts[1], _ui.rayOwn.a, _ui.rayOwn.b);
  if (!plan.ok) { showToast(plan.msg || '无法执行'); return; }
  closeSheet();
  _startFxSequence('pair', plan);
}

function onBatteryToggle(seat) {
  const i = _ui.batterySel.indexOf(seat);
  if (i >= 0) _ui.batterySel.splice(i, 1);
  else {
    if (_ui.batterySel.length >= 2) { showToast('最多选择 2 名玩家'); return; }
    _ui.batterySel.push(seat);
  }
  _refreshSheet();
  render();
}

function onBatteryConfirm() {
  const r = useBattery(_ui.batterySel);
  if (r && r.ok) closeSheet();
  else showToast((r && r.msg) || '无法使用');
}

function onRadarPick(n) {
  const r = useRadar(n);
  if (r && r.ok) closeSheet();
  else showToast((r && r.msg) || '无法使用');
}

function onCoffeePick(seat) {
  const r = useCoffee(seat);
  if (r && r.ok) closeSheet();
  else showToast((r && r.msg) || '无法使用');
}

function onSoloOpt(i) {
  const actor = _actorSeat();
  if (actor === null) return;
  const opts = soloOptions(actor);
  if (!opts[i]) { showToast('选项已失效，请重新打开'); return; }
  const plan = _planSoloCut(opts[i]);
  if (!plan.ok) { showToast(plan.msg || '无法执行'); return; }
  closeSheet();
  _startFxSequence('solo', plan);
}

function onWalkieTarget(seat) {
  if (!_ui.fromCardId) { showToast('请先选择要交换出去的牌'); return; }
  const r = useWalkie(_ui.fromCardId, seat);
  if (r && r.ok) closeSheet();
  else showToast((r && r.msg) || '无法执行');
}

function onScanPickChoose(cardId) {
  const r = resolveScanPick(cardId);
  if (r && !r.ok) showToast(r.msg || '无法选择');
}

function onScanMarkChoose(cardId) {
  const r = resolveScanMark(cardId);
  if (r && !r.ok) showToast(r.msg || '无法选择');
}

/* ============================================================
   动效：发牌渐入 / 翻牌 / 拆除盖印 / 道具解锁 / 失误红闪
   ============================================================ */

function _applyAnimations(app) {
  if (!app || !S || !S.players) return;
  const first = _prevAnim.first;
  const dealChanged = _prevAnim.dealStamp !== S.dealStamp;

  if (dealChanged || first) {
    const els = app.querySelectorAll('.card-own, .card-back, .player-row, .own-hand');
    els.forEach((el, i) => {
      el.classList.add('deal-in');
      el.style.animationDelay = Math.min(i * 18, 720) + 'ms';
    });
  }

  // 翻牌：新公开的牌
  const curRev = new Set();
  _eachCard(c => { if (c.revealed) curRev.add(c.id); });
  if (!first && !dealChanged) {
    app.querySelectorAll('.card.revealed').forEach(el => {
      const id = el.getAttribute('data-cardid');
      if (id && !_prevAnim.revealed.has(id)) el.classList.add('anim-reveal');
    });
  }
  _prevAnim.revealed = curRev;

  // 拆除盖印
  const def = (S.board && S.board.defused) || [];
  if (!first && !dealChanged) {
    app.querySelectorAll('.cell[data-cell]').forEach(el => {
      const n = parseInt(el.getAttribute('data-cell'), 10);
      if (!n) return;
      const was = _prevAnim.defused && _prevAnim.defused[n - 1];
      if (def[n - 1] && !was) el.classList.add('anim-defuse');
    });
  }
  _prevAnim.defused = def.slice();

  // 道具解锁翻牌
  const unlockedNow = new Set((S.equipment || []).filter(e => e.unlocked).map(e => e.no));
  if (!first && !dealChanged && _prevAnim.unlocked) {
    app.querySelectorAll('.equip-btn[data-no]').forEach(el => {
      const no = parseInt(el.getAttribute('data-no'), 10);
      if (no && unlockedNow.has(no) && !_prevAnim.unlocked.has(no)) el.classList.add('anim-unlock');
    });
  }
  _prevAnim.unlocked = unlockedNow;

  // 失误 → 屏幕红闪
  if (!first && !dealChanged && S.failures > _prevAnim.failures) {
    document.body.classList.add('boom-flash');
    clearTimeout(_prevAnim._boomT);
    _prevAnim._boomT = setTimeout(() => document.body.classList.remove('boom-flash'), 650);
  }
  _prevAnim.failures = S.failures;

  _prevAnim.first = false;
  _prevAnim.dealStamp = S.dealStamp;
}

/* ============================================================
   结算面板（#endModal；行动入口在 own-area 下方终局按钮区）
   ============================================================ */

function showEndModal() {
  const el = document.getElementById('endModalContent');
  if (!el || !S || !S.result) return;
  const win = !!S.result.win;
  const reason = S.result.reason || '';
  const reasonText = win
    ? '全场导线全部公开，完美拆弹！'
    : reason === 'boom-red'
      ? '指认到了红色导线——炸弹起爆！'
      : reason === 'boom-alert'
        ? '剪开的 3 张导线中有非红线——炸弹起爆！'
        : reason === 'boom-expert'
          ? '高危拆弹专家双人剪线失误——炸弹立即起爆！'
          : reason === 'boom-order'
            ? '未按剪线顺序公开蓝色导线——炸弹起爆！'
            : reason === 'boom-timeout'
              ? '倒计时结束，仍有导线未公开——炸弹起爆！'
              : '失误达到上限——炸弹起爆！';
  let hiddenTotal = 0;
  _eachCard(c => { if (!c.revealed) hiddenTotal++; });
  const defusedN = ((S.board && S.board.defused) || []).filter(Boolean).length;

  el.innerHTML = `
  <div class="end-wrap ${win ? 'win' : 'lose'}">
    <div class="end-icon">${win ? '🎉' : '💥'}</div>
    <h2 class="end-title">${win ? '拆弹成功！' : '炸弹起爆…'}</h2>
    <div class="end-sub">${reasonText}</div>
    <div class="end-stats">
      <div class="stat"><span class="stat-num">${S.failures}/${S.pCount}</span><span class="stat-label">失误</span></div>
      <div class="stat"><span class="stat-num">${defusedN}/12</span><span class="stat-label">拆除数字</span></div>
      <div class="stat"><span class="stat-num">${hiddenTotal}</span><span class="stat-label">未公开导线</span></div>
    </div>
    ${isHost()
      ? `<button class="btn-full btn-primary" data-testid="btn-restart" onclick="closeModal('endModal');restartGame();">🔄 再来一局</button>`
      : '<div class="end-wait">⏳ 等待房主开始下一局…</div>'}
    <button class="btn-full btn-secondary" data-testid="btn-end-confirm" onclick="closeModal('endModal')">确认</button>
  </div>`;

  const ov = document.getElementById('endModal');
  if (ov) ov.classList.add('show');
}
