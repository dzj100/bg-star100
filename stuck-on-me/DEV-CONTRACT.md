# 贴我头上 · 并行开发接口契约（内部）

> 3 个 agent 并行写不同文件，必须严格遵守本契约；`SPEC.md` 是产品规则唯一来源（v1.0 已确认）。
> 若实现中确实需要改契约，先在自己的交付说明里写明，不要擅自改别人的文件或接口。

## 0. 文件所有权

| Agent | 独占文件 | 禁止修改 |
|---|---|---|
| Core | `game.js`, `words.js`, `test-core.js` | 其他所有文件 |
| Net | `net.js`, `online.js`, `supabase.min.js`（从 `../same-word/` 复制） | 其他所有文件 |
| UI | `index.html`, `style.css`, `render.js` | 其他所有文件 |

- 无构建步骤、无框架、无 npm 依赖。浏览器 ES2017+；`node --check` 必须通过。
- 代码注释从简。UI 文案用中文，严格按 `SPEC.md` 的措辞。
- 不提交 git，不删 `SPEC.md`，不改根目录文件（集成阶段统一处理）。
- 参考实现：`../same-word/`（同词相遇，最成熟的同架构联机游戏：`game.js / online.js / net.js / render.js / index.html / style.css / test-core.js`）。

## 1. 全局命名空间

- `window.SOM`：纯游戏规则（`game.js`，不碰 DOM，不在加载时读 `document`）。
- `window.SOM_WORDS`：文字词库（`words.js`）。
- `window.SOR`：界面控制器（`render.js`），持有全局 `S`（当前共享状态）与本地界面状态。
- `window.SON`：联机控制器（`online.js`），持有房间/座位/会话，不直接画 DOM。
- 脚本顺序：`game.js → words.js → render.js → supabase.min.js → net.js → online.js`，最后一段内联脚本初始化。

## 2. 共享状态 `S`（由 `SOM` 创建/修改，`SOR` 持有）

```js
S = {
  schema: 1,
  settings: { packId:'mixed', rounds:5, turnTime:60, lifeMode:false, lifeCount:3, askMode:'voice' },
  seatNames: ['阿山','小海','橙子'],          // 开局快照（长度 2..8），离开者仍保留
  cards: { 0:'苹果', 1:'乌龟', 2:'牙刷' },    // 本局额头词（互不相同，共享但 UI 隐藏自己的）
  racks: { 0:['苹果','椅子',...], ... },       // 本局各座位候选牌架，长度 min(24, 词池数)，互不重复且含自己的牌
  phase: 'playing' | 'roundend' | 'finished',
  gameNo: 1,
  round: 1,

  turn: null | { n: 1, seat: 0, step: 'ask'|'answer', lastChance: false, question: '' },
  deadline: 1710000060000 | null,   // 房主时钟；当前回合截止时间
  hostNow: 1710000000000,           // 房主写状态时的 Date.now()

  // 本人可写字段（按座位归属）
  asks:    { 0: { n:1, text:'我是动物吗？', at:1710000000000 } },          // 行动者提问
  answers: { 1: { n:1, value:'yes'|'no'|'sorta'|'idk', at:... } },        // 回答者作答（可改选）
  acts:    { 0: { n:1, type:'pass'|'guess', word:'苹果'?, at:... } },     // 行动者本回合行动
  ready:   { 0: { on:true, at:... } },                                    // roundend / finished 准备

  // host-owned（见 §3）
  qCount:  { 0: 2 },
  solved:  { 0: { word:'苹果', turnN:2, questions:2, order:1, at:... } }, // order=本局第几个猜中（1 起）
  out:     { 1: { at:... } },
  lives:   { 0: 3, 1: 3 },          // 始终初始化，仅 lifeMode 下使用
  lastReveal: null | { n:2, seat:0, type:'correct', word:'苹果', at }
                  | { n:2, seat:1, type:'wrong', guess:'玉米', answer:'香蕉', at },
  roundResult: null | {
    round, endedAt, reason: 'clear' | 'lastChancePass',
    rows: [{ seat, word, status:'solved'|'out'|'unsolved', questions, pts }],
    awards: { fastest: seat|null, fewest: [seat...] },
    crown: seat|null,
  },
  scores:  { 0: 2, 1: 1 },          // 整场累计
  history: [ /* roundResult[] */ ],
  result: null | 'done' | 'giveup',
  resultBy: 0 | null,
  departed: [2],
  rev: 12, _ts: 1710000000000, _pushId: '0-1710000000000-12',
};
```

- 座位号 `0..seatNames.length-1`；房主永远 seat 0。
- 所有 `at` 都是写入者本地 `Date.now()`，只用于同座位新旧比较。
- `settings.askMode`：`'voice'` 线下语音（默认，缺省/非法回退）/ `'text'` 线上文字。
- 线下语音模式下：`turn.step` 仍以 `'ask'` 初始化作为结构兼容，但 hostTick 与 UI 忽略提问/回答阶段；`asks` / `answers` 始终为 `{}`、`qCount` 全 0；行动者直接在 `acts[seat]` 写 `pass` 或 `guess`（无需先提问）；`solved[].questions` / `rows[].questions` 为 0，`awards.fewest = []`。
- 等待室 `rooms.state`（开局前）：`{ schema:1, pending:{ packId, rounds, turnTime, lifeMode, lifeCount, askMode }, rev, _ts, _pushId }`。
- 上表标注"host-owned"的字段只能由 host 写；成员只写自己座位的 `asks/answers/acts/ready`。

## 3. `SOM`（game.js）必需 API

```js
SOM.SEAT_COLORS = ['#D9534F','#3E7C59','#4E8FA8','#E9B949','#9B6BB0','#D98A4E','#5B8C7A','#8A6E52']; // 8 色
SOM.ROUND_OPTIONS = [3,5,8];
SOM.TURN_OPTIONS  = [45,60,90];
SOM.ANSWER_VALUES = ['yes','no','sorta','idk'];
SOM.ANSWER_LABELS = { yes:'是', no:'不是', sorta:'算吧', idk:'不知道' };
SOM.LIMITS = { NAME:12, QUESTION:40, RACK:24, SEATS_MIN:2, SEATS_MAX:8 };
SOM.DEFAULT_SETTINGS = { packId:'mixed', rounds:5, turnTime:60, lifeMode:false, lifeCount:3, askMode:'voice' };
SOM.SCORE = { HIT:1, FIRST_BONUS:1 };   // 极简计分：猜中 +1，本局首个猜中额外 +1

SOM.validateName(raw);        // {ok:true,name} | {ok:false,error:'EMPTY'|'TOO_LONG'}；1~12 码点
SOM.validateQuestion(raw);    // {ok:true,text} | {ok:false,error:'EMPTY'|'TOO_LONG'}；1~40 码点，去首尾空白
SOM.normalizeSettings(patch); // 校验/补全 settings；非法值回落到默认（packId 需存在于 SOM_WORDS.packs，否则 'mixed'；askMode 仅 'text' 保留，否则 'voice'）
SOM.isVoiceMode(S);           // boolean：S.settings.askMode !== 'text'（缺省按默认 voice）；对 null/无 settings 安全（false）

// 词池（读 window.SOM_WORDS；node 测试可自行挂载 window.SOM_WORDS）
SOM.poolWords(packId);        // string[]：该包去重词条；'mixed' = 合并所有主题包去重；未知包 -> []

// 发牌/开局（pool 可选，缺省 SOM.poolWords(settings.packId)）
SOM.dealRound(S, pool, now, rng);       // 重置本局字段并发牌；rng 默认 Math.random；返回 S
SOM.createState({settings, seatNames, pool, now, rng}); // 新场：gameNo=1, round=1, scores 全 0, history=[], rev=1
SOM.startNextRound(S, now, rng, pool);  // host：round++，清 per-round 字段，重新发牌；返回 true
SOM.restartGame(S, now, rng, pool);     // host：gameNo++，round=1，清 scores/history/roundResult/result/lastReveal，发牌；返回 true

// 成员动作（仅校验并写本人字段，不推进阶段；阶段由 hostTick 推进）
SOM.ask(S, seat, rawText, at);          // {ok:true,text} | {ok:false,error}；线下语音返回 {ok:false,error:'VOICE_MODE'}
                                        // 要求：非 voice、playing、step==='ask'、seat===turn.seat、未离席
SOM.answer(S, seat, value, at);         // {ok:true} | {ok:false,error}；线下语音返回 {ok:false,error:'VOICE_MODE'}
                                        // 要求：非 voice、playing、step==='answer'、seat!==turn.seat、未离席、value 合法；可覆盖改选
SOM.passTurn(S, seat, at);              // {ok:true} | {ok:false,error}；两种模式均可；写 acts[seat]={n,type:'pass',at}
SOM.guess(S, seat, word, at);           // {ok:true} | {ok:false,error:'NOT_YOUR_TURN'|'NOT_ASKED'|'NOT_IN_RACK'|'DEPARTED'}
                                        // 要求：线上文字需 step==='answer'（先提问）；线下语音任意回合阶段可直接猜；racks[seat] 含 word；写 acts[seat]={n,type:'guess',word,at}

// 准备/离席/结束
SOM.setReady(S, seat, on, at);          // {ok:true,on} | {ok:false,error}；仅 roundend/finished；写 ready[seat]={on,at}
SOM.markDeparted(S, seat, at);          // boolean：记入 departed、清 ready[seat]；hostTick 会跳过其回合并处理人数不足
SOM.activeSeats(S);                     // number[]：未离席座位
SOM.activeSolvers(S);                   // number[]：未离席且未 solved/out 的求解者
SOM.canAnswer(S, seat);                 // boolean：非 voice && playing && step==='answer' && seat!==turn.seat && 未离席；语音模式恒 false
SOM.hostNextRound(S, now, rng, pool);   // host 强制推进：roundend -> 下一局 或 finish('done')；返回 boolean
SOM.hostFinishMatch(S, now);            // host 提前结束：finish('giveup', 0)
SOM.finish(S, result, by, now);         // 置 phase='finished'/result/resultBy/turn=null/deadline=null/ready={}

// 房主自动推进（只房主调用；有变化返回 true；同一 tick 幂等）
SOM.hostTick(S, now);
// 语义：
// - finished：全员（未离席）ready -> restartGame
// - activeSeats < 2（playing/roundend）-> finish('giveup', 0)
// - roundend：全员 ready -> round < settings.rounds ? startNextRound : finish('done')
// - playing：
//     * 当前回合 seat 已离席 → 视作 pass 推进（lastChance 则 endRound('lastChancePass')）
//     * 无活跃求解者 → endRound('clear')
//     * voice：忽略 step，直接检查 acts[turn.seat].n===turn.n：pass → 推进（lastChance 则 endRound）；guess → 校验词在牌架后判定（非法词忽略）；now>=deadline → 代 pass
//     * 线上文字 step==='ask'：存在 acts[turn.seat].n===turn.n 的 pass → 推进；asks[turn.seat].n===turn.n → step='answer'、question 落库、qCount[turn.seat]++、deadline 重置；now>=deadline → 代 pass
//     * 线上文字 step==='answer'：存在 acts[turn.seat].n===turn.n → pass 推进 / guess 判定；now>=deadline → 代 pass
//     * pass：turn.lastChance ? endRound('lastChancePass') : advanceTurn
//     * guess：word 不在 racks[seat] → 忽略（等 timeout 代 pass）；猜中写 solved（order=已猜中数+1）/猜错写 lastReveal 并扣生命或 out；然后 无活跃求解者 ? endRound('clear') : advanceTurn
//     * advanceTurn：从当前 seat 循环找下一个活跃求解者；无 -> endRound('clear')；否则 turn={n+1, seat, step:'ask', lastChance: activeSolvers.length===1, question:''}，deadline=now+turnTime*1000，hostNow=now
// - 超时/进入 answer 时均更新 hostNow=now。
// 计分（endRound 内）：pts = solved ? (order===1 ? 2 : 1) : 0；awards.fastest=order1 的 seat|null；
//   awards.fewest=线上文字模式猜中者中 questions 最小者列表（并列都列；无人猜中为 []）；线下语音模式固定为 []；crown=fastest；scores[seat]+=pts；history.push(roundResult)。

// 网络合并（纯函数，不 mutate 入参）
SOM.mergeState(local, remote, {seat, isHost});
// host-owned 字段：isHost ? local : remote（含 pending 的等待态：isHost ? local : remote）
// 若 local.gameNo/round 与 remote 不同：per-round 字段（asks/answers/acts/ready）取自较新一方（isHost ? local : remote）
// 同场同局：asks/answers/acts/ready 按座位并集，同座位比较 at 新者胜
// rev/_ts/_pushId 用 remote（由 SON 递增后写入）
```

实现补充约定：

- `dealRound`：
  - 词池去重、去空；`pool.length < seatNames.length` 时抛错（词库包保证 ≥24 词）。
  - 洗牌取前 n 个作为 `cards[seat]`（互不相同）；每个座位卡牌架 = `[自己的牌] + 从词池其余词中随机取 (min(24, pool.length)-1) 个`，再整体洗牌。
  - 重置：`asks/answers/acts/ready={}`、`qCount` 全 0、`solved/out={}`、`lives[seat]=settings.lifeCount`、`lastReveal=null`、`roundResult=null`、`phase='playing'`；`departed` 保留并过滤到有效座位。
  - 新回合 `turn={n:1, seat:0, step:'ask', lastChance: n===1 ? false : false}`（初始多人，lastChance 恒为 false）、`question:''`、`deadline=now+turnTime*1000`、`hostNow=now`。
- `endRound`：清 `ready={}`、`turn=null`、`deadline=null`。
- `createState` 的 `seatNames` 长度 2..8；`settings` 经 `normalizeSettings`。
- 词库 `words.js`：
  ```js
  window.SOM_WORDS = {
    packs: [
      { id:'animals', name:'动物王国', icon:'🐘', desc:'毛茸茸的动物朋友们', words:[...] }, // 主题包 11 个，见 SPEC §8，每个去重 ≥24 词（目标词数 30~40）
      // ...
      { id:'mixed', name:'大杂烩大乱斗', icon:'🎲', desc:'汇总以上全部词条', words:[] }, // 必须放最后
    ],
    chips: function(packId){ return ['我是动物吗？', ...]; }, // 通用 7~8 条 + 该包主题 3~5 条，字符串 ≤40 字
  };
  ```
- Core 的 `test-core.js` 必须覆盖 SPEC §11.1 全部条目（用 node `vm` 挂载 `window`/`SOM_WORDS`，或直接 `require` 后挂 global）。

## 4. `SON`（online.js）与 `net.js` 必需 API

`net.js`：从 `../same-word/net.js` 复制，仅改：
- `ROOM_PREFIX: 'stuckonme-'`、`MAX_PLAYERS: 8`；
- 文件头注释/`window.SWN` 判断改为 `window.SON`；
- 保留 `join_room_free` / `leave_room`（已部署的 RPC，`p_max_players` 传 `MAX_PLAYERS`）、`expectRev` 条件更新与降级；
- 保留 `BG.onlineStart/onlineEnd/onlineState` 上报（`status==='finished'` 且有 `gameState.result` 时 `BG.onlineEnd(String(gameState.result))`）。

`online.js`：从 `../same-word/online.js` 复制改造为 `SON`：
- `sessionKey` 默认 `stuckonme-online`、`prefsKey: 'stuckonme-prefs'`、`title: '贴我头上'`、`maxPlayers: 8`；
- `DEFAULT_PENDING = Object.assign({}, SOM.DEFAULT_SETTINGS)`；`_normPending` 用 `SOM.normalizeSettings` 校验 `{packId, rounds, turnTime, lifeMode, lifeCount, askMode}`（6 字段白名单；缺省/非法 askMode 回退 `'voice'`）；
- `_merge` 调用 `SOM.mergeState`；离席调用 `SOM.markDeparted`；等待态合并保留 `pending`（host 值优先）；
- 轮询 2.5s、重订阅 2s、重试退避、推送串行化、会话恢复、`tryRestore` 行为全部沿用 same-word；
- `TRACK_ROUND_KEY = 'stuckonme-track'`、本地键 `stuckonme-pending` 等改为 `stuckonme-` 前缀（检查 same-word 里所有 `sameword` 字面量并替换）；
- 导出：
  ```js
  window.SON = {
    init, createRoom, joinRoom, startGame, setWaiting, pushState, pull,
    getRoomView, getSeats, getSeat, isHost, leave, tryRestore,
  };
  ```
- 方法语义与 same-word `SWN` 完全一致：
  - `SON.init({ sessionKey, title, maxPlayers, getState, onWaiting, onState, onClosed, onPlayerLeft, onNet })`
  - `SON.createRoom({ name, pending }) -> Promise<{code, seat:0}>`（pending 可省略，默认 `SOM.DEFAULT_SETTINGS`）
  - `SON.joinRoom({ code, name }) -> Promise<{seat}>`（4 位数字；仅 waiting 可加入）
  - `SON.startGame(state) -> Promise<boolean>`（仅 host；status='playing'）
  - `SON.setWaiting(patch) -> Promise<boolean>`（仅 host；patch 为部分 pending，规范化后合并并推送）
  - `SON.pushState(state) -> Promise<{ok, state}>`（任意在座玩家；内部 merge + rev 乐观锁 + 重试）
  - `SON.getRoomView()` → `{ code, seat, isHost, status, hostName, seats:[{seatIndex,name}], pending, canStart }`；`canStart = isHost && 2<=seats.length<=8`（waiting 态）
  - `SON.getSeats()`、`SON.getSeat()`、`SON.isHost()`、`SON.leave()`、`SON.tryRestore()`

### 联机不变量（必须实现，细则见 SPEC §6）

- 任何在座玩家都可推送；合并由 `SOM.mergeState` 保证字段所有权（成员推送不会覆盖 host 字段，host 推送不会覆盖成员刚写的新字段）。
- `rev` 单调递增；写前读最新，`rev = remote.rev + 1` 带 `expectRev` 写；冲突重读重合并重试 3 次；`rev <= lastRev` 丢弃。
- Realtime 订阅 + 2.5s 轮询兜底；断线/切前后台/`online` 强制重同步。
- 房间行 `status`：等待 `waiting`；`phase==='finished'` → `finished`；其余带 phase 的状态 → `playing`；无 phase 的等待态保持 `waiting`。
- 会话恢复 `localStorage['stuckonme-online']` 同 token 回原座位；房间不存在/已解散清会话。
- 离席：成员 `netLeaveRoom` 移除 seat；房主检测到座位消失 → `onPlayerLeft` + 内部 `SOM.markDeparted` + 推送（UI 不重复处理）；房主离开 → 成员 `onClosed('host-left')`。
- 不做服务端鉴权，信任模型同 same-word。

## 5. `SOR`（render.js）必需 API 与 UI 约定

```js
SOR.init();                       // 绑定事件、启动 600ms 房主 tick、200ms 计时器、visibility 处理
SOR.getState();                   // 返回全局 S
SOR.renderLanding();
SOR.renderWaiting(view);
SOR.applyRemote(state, meta);     // 设 S、按 hostNow 校准 timerOffset、round 变化时清本地回合缓存、renderGame
SOR.renderGame();                 // 按 S.phase 渲染 playing/roundend/finished
SOR.onRoomClosed(reason);         // 'host-left' | 'closed' | 'left' | 'not-found'
SOR.onPlayerLeft(info);           // {name, seat, isHost}：房主侧已在 SON 内部 markDeparted+push，UI 只 toast/重绘；成员侧 toast
SOR.setNet(online, silent);
SOR.pushState = async () => { const r = await SON.pushState(S); if (r && r.state) { S = r.state; SOR.renderGame(); } };
SOR.toast(msg, type?);
SOR.showSheet(html, onMount?);
SOR.closeSheet();
SOR.showRules();
```

UI 点击处理约定：

- 创建房间：`SOM.validateName` → `SON.createRoom({ name, pending: SOM.DEFAULT_SETTINGS })` → 进入 `renderWaiting`。
- 开局（房主）：从 view 取 `seats` 按 `seatIndex` 排序生成 `seatNames`；`S = SOM.createState({ settings: pending, seatNames, pool: SOM.poolWords(pending.packId), now: Date.now() })` → `SON.startGame(S)` → `renderGame()`。
- 成员动作：先调 `SOM.ask / SOM.answer / SOM.passTurn / SOM.guess / SOM.setReady` 改本地 `S`，成功则 `SOR.pushState()`。
- 房主强制：`SOM.hostNextRound(S, Date.now())` / `SOM.hostFinishMatch(S, Date.now())` 后 `pushState()`。
- 房主自动推进：
  ```js
  setInterval(function(){ if (!S || !SON.isHost()) return; if (SOM.hostTick(S, Date.now())) SOR.pushState(); }, 600);
  ```
- 房主改等待设置：`SON.setWaiting(patch)`；成员只读。
- 倒计时：`S.hostNow` 校准 `timerOffset = hostNow - Date.now()`（持久化到 `localStorage['stuckonme-timer']`，同 hostNow 复用）；剩余 = `deadline - (Date.now()+timerOffset)`。
- `lastReveal` 动画：按 `room+gameNo+turn n` 只播一次（内存 Set + sessionStorage 兜底）。
- 卡牌架本地状态：`localStorage['stuckonme-rack']`，结构 `{ [room+'-'+gameNo+'-'+round+'-'+seat]: { flipped: ['词', ...] } }`；开新局/新回合切键，旧键可清理；已 solved/out/departed 或非 playing 时卡牌架只读；仅剩 1 张立着时高亮 + 轻提示「仅剩最后一张卡牌」。
- 必须覆盖 SPEC §4 全部页面/状态与 §7 视觉规范：封面（说明线上文字/线下语音双模式）、创建/加入弹层、等候室（8 席、房主设置含提问模式 `set-ask-mode` 与卡包下拉 `SOM_WORDS.packs` 与词数、局数/回合时间/生命模式、模式说明与底部提示）、对局页（牌桌区显示他人额头词+自己 `?`、状态徽章、卡牌架 24 张翻牌、线上文字按角色与 step 切换提问/回答/等待视图、线下语音行动者仅有「我猜是…/跳过本回合」且不设输入框/快捷问题/回答列表/「我问完了」、非行动者等待线下提问且无回答按钮、已猜中/出局语音提示、快捷问题芯片 `SOM_WORDS.chips(packId)`、猜中彩带/猜错爆炸动画层、最后机会横幅按模式显示「还能再问一次/还能再行动一次」）、局间结算（答案揭示、得分明细、奖项、累计分；线下语音不显示最少提问与提问次数，结果行显示「线下语音模式」，HUD 显示当前模式；准备/房主推进/结束整场）、终局结算（冠军、排名、每局回顾、再来一局、回首页）、规则弹层（说明双模式与线上四种回答，线下语音不使用回答按钮）、断线/房间关闭状态。
- 首页/规则/等候室/对局/结算文案均需随 `askMode` 切换；语音模式下 `turn.step` 仍为 `'ask'`，但 UI 不可依赖它显示提问/回答控件。
- 隐私：除 guess 正确揭晓与本局结算外，任何 DOM/文本不得渲染 `S.cards[mySeat]`。
- 移动优先、`env(safe-area-inset-*)`、触控 ≥44px、输入框 ≥16px、`prefers-reduced-motion` 降级、320/390/480px 无横向滚动。
- 邀请链接：`location.origin + location.pathname + '?room=' + code`；页面加载若带 `?room=` 自动打开加入弹层并预填。

## 6. 初始化（index.html 末尾）

```html
<script src="game.js"></script>
<script src="words.js"></script>
<script src="render.js"></script>
<script src="supabase.min.js"></script>
<script src="net.js"></script>
<script src="online.js"></script>
<script>
  SOR.init();
  SON.init({
    sessionKey: 'stuckonme-online',
    title: '贴我头上',
    maxPlayers: 8,
    getState: function(){ return SOR.getState(); },
    onWaiting: function(v){ SOR.renderWaiting(v); },
    onState: function(s, m){ SOR.applyRemote(s, m); },
    onClosed: function(r){ SOR.onRoomClosed(r); },
    onPlayerLeft: function(i){ SOR.onPlayerLeft(i); },
    onNet: function(on, silent){ SOR.setNet(on, silent); }
  });
  SON.tryRestore().then(function(ok){
    if (!ok && window.SOR) SOR.renderLanding();
  }).catch(function(){ if (window.SOR) SOR.renderLanding(); });
</script>
<script src="../track.js?v=20261125" data-mode="online"></script>
```

## 7. 验收

- 三个 agent 各自：`node --check <自己的 js>` 通过；Core 额外 `node test-core.js` 全绿。
- UI 至少能在无房间时打开封面、规则、创建/加入弹层，无控制台报错。
- 集成（所有 agent 完成后统一进行）：根 `index.html` 增加 `ICO_SOM` 与 GAMES 条目、`rooms.html` 增加 `stuckonme-` 条目、`test-e2e.js` 多端冒烟与全流程；新增语音模式场景需验证无 `pageerror`、`console.error`、无 `HTTP >= 400`。
