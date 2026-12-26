# 驴桥（Eselsbrücke / Donkey Bridge）— 编故事记词联机桌游 规格说明（v1.1）

纯文字版「编故事记词」联机桌游，接入本站 Supabase 房间体系。
抽几个词编成一个好记的小故事，过几轮再把故事里的词**手动输入**回忆出来；猜错不扣牌。
当前仅保留《新版》（Donkey Bridge，Mandoo Games 2022）规则，支持 **3~6 人**。

- 项目目录：`lvqiao/`
- 房间前缀：`lvqiao-`（用户可见 4 位房间号），最多 6 人，最少 3 人开局
- 命名空间：`window.LQG`（规则引擎 `game.js`，词库 `cards.js`）/ `window.LQR`（渲染层 `render.js`）/ `window.LQN`（联机层 `online.js`）
- 平台入口：`lvqiao/index.html`
- 规则参考：Eselsbrücke（Schmidt Spiele，2011）与 Donkey Bridge（Mandoo Games，2022）官方规则，以及小王桌游站《驴桥》公开规则页
- 状态：**v1.1，已裁剪为仅新版 / 手动输入 / 3~6 人（2026-12-21）**

---

## 1. 规则概述（仅新版）

### 1.1 公共基础

- 「驴桥」是德语 Eselsbrücke（记忆口诀 / 助记桥）的意思。玩家用几个互不相关的词编一个小故事帮助全桌记忆，随后凭记忆说出故事里的词。
- 每位玩家一个独立座位，昵称 1~12 个 Unicode 码点，允许重名，以座位颜色和序号区分；座位数 3~6。
- 官方图卡 158 张（中德对照 `cards.js`），每张卡唯一；不复制原作美术素材，界面用纯文字词卡与内联 SVG。
- 数字版没有站内语音/聊天，提供两种**叙事模式**（等候室由房主切换）：
  - **线下语音（默认）**：玩家面对面或用外部语音口头描述故事，只需选牌打出，系统不记录故事文字（空文本），属于朋友间信任模式；
  - **线上文字**：叙事阶段用输入框续写故事，系统记录故事文字。
- 回忆阶段在两种叙事模式下都统一为**手动输入词名**，不再提供点选候选词。
- 可选「行动时限」：不限时（默认）/ 15 / 30 / 60 秒，超时按各阶段规则自动处理。

### 1.2 新版流程

没有阻挡牌、没有基础底牌、没有失手扣牌，也没有玩家故事板。整局分两个阶段，每个阶段的轮数 = 开局在座人数（3~6）。

- **叙事阶段**：
  - 每人初始 6 张手牌，每轮故事中每名玩家按叙事顺序各打出 1 张手牌；线上文字模式下续写 1~2 句（最多 240 字），线下语音模式下口头描述后直接出牌（无需/不记录文字），可多轮循环直到完成本轮故事。
  - 每个故事每人出牌数：在座 ≤3 人时每人 3 张；4~5 人时每人 2 张；6 人时每人 1 张。
  - 一轮故事的出牌顺序从本轮首位玩家开始顺时针循环（例如 3 人时：0→1→2→0→1→2→0→1→2）。
  - 故事完成后，本轮首位玩家将故事牌收起（进入回忆队列），所有在座玩家补满 6 张手牌（不会抽到当前手牌和未完成故事中已有的牌），首位玩家顺时针移交。
  - 每轮故事完成后（包括线下语音模式最后一人出牌后）进入至少 5 秒的故事停顿，展示本轮故事摘要与倒计时，停顿结束后由房主开始下一轮故事；最后一个故事完成后停顿 5 秒再进入回忆阶段。
  - 完成与人数相同的若干个故事后进入回忆阶段（手牌清空）。
- **回忆阶段**：
  - 按完成顺序逐个回忆故事。每个故事先把该故事的词卡洗混，从该故事首位玩家开始顺时针一人一张发完（3 人各 3 张 / 4~5 人各 2 张 / 6 人各 1 张）。
  - 从该故事首位玩家开始顺时针轮流，每人**手动输入**一张故事里且不在自己手里的词卡名称。
  - 猜中：拿走该词卡计 1 分，轮到下一位；猜错 / 跳过：不扣牌，只算一次失手，轮到下一位。
  - 若剩余未命名词卡全部都在当前玩家手里：这些牌直接归当前玩家，本轮故事回忆结束。
  - 连续一整圈（失手计数达到当前轮转人数）无人猜中：该故事结束，剩余未命名词卡弃掉。
  - 回忆阶段每轮结算时弹出「本轮回忆结算」弹窗，列出本轮各玩家获得的卡牌与触发结算的原因（故事词卡全部猜出 / 一整圈无人猜中 / 剩余词卡自动收下），停顿至少 5 秒后由房主进入下一轮回忆；若已是最后一轮，停顿后进入最终结算。
  - 所有故事回忆完后结算：得分最多者获胜，同分共同获胜。
- **离席**：离席者的叙事回合直接跳过，不代打出牌；在座不足 2 人时提前结束（`result:'giveup'`）；开局要求至少 3 个在座玩家。

---

## 2. 数字版处理与产品范围

### 2.1 本期实现

- 3~6 人联机房间（4 位房间号、邀请链接、复制/分享、断线恢复、房主解散）。
- 等候室：房主可设置叙事模式（线上文字 / 线下语音）与行动时限（0/15/30/60 秒），设置实时同步给成员；规则固定为「新版 · 手动输入」；3~6 人在座可开局。
- 新版完整对局流程、终局排名、同分共同获胜、房主「再来一局」。
- 线下语音叙事分支：叙事行动区隐藏故事输入框，只选牌打出；故事行文本保持为空并在展示时以「（线下语音描述）」占位；回忆阶段仍要求手动输入猜词。
- 叙事停顿与回忆结算停顿：`S.gap` 由房主时钟控制，分别持续至少 5 秒（`LQG.GAP_MS = 5000`），期间展示故事摘要或回忆结算弹窗与倒计时。
- 回忆阶段信息展示：展示每位玩家当前剩余未猜出的手牌数量；已猜出的词卡标记获得来源（从谁手中获得 / 自动收下），新猜中时带弹跳动效与吐司提示。
- 手动输入猜词：输入词名后经 `LQG.validateGuess` 校验，再由 `LQG.findCardIdByWord` 映射到词卡并提交 `LQG.guess`。
- 行动时限：房主时钟计算 `deadline`，到点由房主 `hostTick` 自动推进：
  - 出牌超时：自动打出第一张可用手牌并续写「（超时自动出牌）」；
  - 猜词超时：按放弃处理（仅记一次失手，不扣牌）。
- 离席处理：房主监听座位移除并 `markDeparted`；离席者回合自动跳过；在座不足 2 人时提前结束；等候室/重开要求至少 3 个在座玩家。
- 私密信息 UI 隔离：叙事阶段仅展示公开的故事文字与已打出词；回忆阶段只展示自己手里的牌与已命中的公开信息。
- 移动端优先布局（最大宽度 480px），支持键盘/焦点基础操作与 `prefers-reduced-motion`。
- 视觉主题：参考 Donkey Bridge 桌游盒的奶油纸底、深棕粗描边、硬投影贴纸与暖黄木桥；手绘驴头徽章 + 自绘涂鸦底纹，与《贴我头上》的毛毡小屋风格区分。

### 2.2 历史逻辑备份（不参与加载）

旧版三规则（经典版 / 首版思考泡）与点选候选词逻辑已从现役代码移除，并备份在 `lvqiao/backup/`，方便后续需要时人工拉回：

- `lvqiao/backup/game-three-rules.js`：裁剪前的三规则完整引擎（含经典版、首版、`seen` 候选池、阻挡牌与思考泡）。
- `lvqiao/backup/render-candidate-pool.js`：裁剪前的渲染层（含三规则界面、候选词按钮、规则切换与候选池开关）。
- `lvqiao/backup/test-core-three-rules.js`：裁剪前的 14 项规则引擎测试。

以上文件不被任何 HTML 引用；现役 `game.js` / `render.js` / `test-core.js` 均不含经典版、首版或候选词逻辑。

### 2.3 不做

- 站内语音聊天 / 文字聊天 / 旁观席 / 中途加入 / 投降投票 / 踢人 / 托管 / 机器人 / 观战（线下语音模式依赖玩家自行使用外部语音或面对面交流，系统不采集、不校验、不回放故事文字）。
- 经典版 / 首版规则、点选候选词作答、规则版本切换。
- 官方美术图卡、音频、动画级别的实体演出。
- 服务端权威反作弊：沿用本站「朋友间信任模式」，完整状态存于房间 `state`，由各端 UI 只渲染本人可见视图。
- 排行榜持久化、自定义词卡、房间密码。

---

## 3. 技术架构与文件

纯静态站点（Cloudflare Pages），无构建步骤；所有脚本为原生 JS / IIFE。

```
lvqiao/
  index.html      页面骨架、内联 SVG 图标库、脚本初始化（maxPlayers: 6）
  style.css       驴桥专属样式（基于平台共用毛毡主题扩展）
  cards.js        158 张官方词卡（id / zh / de），window.LQ_CARDS
  game.js         纯规则引擎 window.LQG（仅新版、3~6 人，无 DOM / 存储 / 网络）
  render.js       界面控制器 window.LQR（仅新版、手动输入）
  net.js          房间层薄适配器（shared/online transport + room，保留 net* 兼容函数与 BG 埋点）
  online.js       联机控制器 window.LQN（OnlineSDK.createSyncController + 驴桥 hooks）
  supabase.min.js Supabase 客户端副本
  test-core.js    Node 规则引擎单测（14 项）
  test-e2e.js     Playwright 联机端到端测试（真实 Supabase 房间）
  shots/          e2e 运行截图
  backup/         裁剪前的三规则与候选词逻辑备份（不加载）
  SPEC.md         本文件

共享联机 SDK（同级目录，按顺序加载）：

```
shared/online/transport.js   Supabase 客户端、统一 fetch、房间 CRUD、rev 乐观锁、RPC 回退、Realtime
shared/online/room.js        房间客户端封装（createRoom / joinRoom / leaveRoom / updateState / subscribeRoom）
shared/online/sync.js        同步状态机（订阅 + 轮询、rev 串行推送与冲突重试、生命周期恢复、等待室防抖、离席/解散）
```

`index.html` 加载顺序：`game.js → cards.js → render.js → supabase.min.js →
../shared/online/transport.js?v=20261220a → room.js?v=20261220a → sync.js?v=20261220a →
net.js?v=20261221a → online.js?v=20261221a`。
```

平台接入点（根目录）：

- `index.html`：新增 `ICO_LVQIAO` 图标与 `GAMES` 条目 `驴桥OL`（3~6 人，online，released 2026-12-20）。
- `rooms.html`：新增房间图标与 `lvqiao-` 前缀映射（max 6）。
- `admin.html`：后台目录中文名 `lvqiao → 驴桥OL`。
- `about-data.js`：更新日期 `2026-12-20` 与更新日志「新游戏《驴桥》上线」。
- `README.md`：游戏列表与联机对战版列表补充驴桥OL（3~6 人，新版规则，手动输入猜词）。

---

## 4. 状态模型（`game.js`）

`createState({ settings, seatNames, departed, now, rng, gameNo })` 返回状态对象；要求 3~6 个座位且至少 3 个在座，否则返回 `null`。

顶层关键字段：

| 字段 | 说明 |
| --- | --- |
| `schema` | 状态版本，当前 1 |
| `ruleset` / `rulesetName` / `settings` | 固定 `modern` / `新版`；设置 `{ruleset:'modern', turnSeconds, narrateMode}`（`narrateMode` 为 `text` / `voice`，默认 `voice`，不再包含 `guessPool`） |
| `seatNames` / `departed` | 昵称数组与离席座位 |
| `gameNo` | 对局序号（重开 +1） |
| `phase` / `result` | `playing` / `finished`；`done` / `giveup` |
| `round` / `rounds` | 当前故事序号与总故事数（= 开局在座人数） |
| `phaseName` | `narrate` / `recollect` / `done`（`gap` 期间按停顿去向显示 `recollect` 或 `narrate`） |
| `storiesModern` | 故事记录 `{round,starter,cards,lines,text,resolved,result}` |
| `hands` / `bag` | 玩家手牌与牌袋 |
| `piles` | 各座位得分堆：`{type:'card',cardId}` 数组（仅新版样式，无 base/stop） |
| `recall` | 回忆上下文 `{round, cards, holders, dealt, named, out, tempWon, wonBy, order, turnIdx, turnSeat, failStreak}`；`wonBy[cardId] = {seat, holder, kind:'guess'|'auto', at}` 记录获得者、来源座位与方式 |
| `narr` | 叙事上下文 `{round, starter, perPlayer, order, pos, cards, lines}` |
| `gap` | 停顿上下文：`null` 或 `{kind:'nextStory'|'recallEnd', until, ...}`；`nextStory` 带 `afterRound/next/nextRound`，`recallEnd` 带 `round/storyRound/reason/awards/nextIdx/finished`，`awards` 为 `{seat, cards:[cardId]}` 列表 |
| `pending` | 当前待行动：`{nonce,seat,kind,...}`，`kind` 为 `playCard` / `guess` |
| `deadline` / `hostNow` | 房主时钟截止时间与同步时间 |
| `seq` / `acts` | 行动序号；`acts[seat] = {nonce,type,...,at}` 由客户端写入 |
| `journal` | 最近 120 条事件（UI 取最近 8 条展示） |
| `winners` / `rankings` / `scores` | 终局结果（同分共同获胜） |

`HOST_FIELDS` 仅包含新版字段；不再存在 `board` / `seen` / `bubbleCard` / `stories` / `stops` / `fieldDefs` 等旧字段。

### 4.1 引擎 API（`window.LQG`）

- 常量：`SEAT_COLORS`（6 色）、`LIMITS`（昵称 12 / 故事 240 / 猜词 40 / 座位 3~6 / 手牌 6）、`TURN_OPTIONS`、`DEFAULT_SETTINGS`、`RULESETS`（仅 `modern`）、`RULESET_ORDER`（`['modern']`）、`HOST_FIELDS`、`GAP_MS`（5000）。
- 校验/设置：`validateName`、`validateStory`、`validateGuess`、`normalizeSettings`（强制归一为 `{ruleset:'modern', turnSeconds, narrateMode}`）、`isVoiceNarrate`、`validateNarrateStory`（语音模式允许空故事文本）、`rulesetMeta`。
- 词卡：`allCards`、`allCardIds`、`cardById`、`cardZh`、`findCardIdByWord`、`resolveCardId`、`resetCardMaps`。
- 查询：`seatCount`、`activeSeats`、`isActive`、`isDeparted`、`nameOf`、`activeClockwiseFrom`、`pileScore`。
- 流程：`createState`、`restartGame`、`hostTick`、`playCard`、`guess`、`passGuess`、`markDeparted`、`finishGame`。
- 合并：`mergeState(local, remote, { seat, isHost })`。

已移除的旧 API：`tellStory`、`pileStops` 以及所有经典版 / 首版辅助逻辑。

### 4.2 房主权威推进

- 客户端只调用 `playCard / guess / passGuess` 写入 `S.acts[seat]`（带 `pending.nonce` 与 `at`）；手动输入的词名在 UI 层解析为 `cardId` 后传给 `guess`。
- 叙事文本校验按模式分支：线上文字模式必须填写 1~240 字；线下语音模式允许空文本，故事行 `text` 保持为空，展示/汇总时以「（线下语音描述）」兜底。
- 房主每 600ms 调用 `hostTick(S, now, rng)`：校验 `acts`、推进状态机、处理超时与离席跳过、产生新 `pending` 并清空 `acts`。
- 故事结束与回忆结算不立即进入下一阶段，而是由 `scheduleGap` 写入 `S.gap.until = now + GAP_MS`；`hostTick` 在 `until` 之前直接返回，到点后由 `advanceGap` 开始下一轮故事/回忆或最终结算；停顿期间清空 `pending` / `deadline` / `acts`，客户端不可行动。
- `hostTick` 保证确定性：同状态同 `acts` 推进到相同下一状态；所有随机发牌/洗牌在房主端完成。
- `mergeState` 合并规则：房主字段以房主为准（成员以远端为准），`acts` 按座位和 `at` 保留较新动作；`gameNo` 变化时丢弃旧局 `acts`。

---

## 5. 联机同步（`net.js` / `online.js` + `shared/online`）

已从旧版自带同步迁移为 `shared/online` 共享 SDK 的薄适配器，与 `same-word`、`stuck-on-me` 采用同一套联机策略；不再在驴桥内重复实现 Supabase 客户端、fetch、订阅/轮询或 `state->>rev` 乐观锁。

### 5.1 共享层职责

- 房间表 `rooms`，`room_id = 'lvqiao-' + 4 位大写数字`；`state` JSONB 含引擎状态及 `rev` / `_ts` / `_pushId`。
- 最多 6 人（`NET_CONFIG.MAX_PLAYERS: 6`）；创建/加入优先走 `join_room_free` RPC，离开走 `leave_room` RPC，未部署时自动回退旧逻辑。
- 请求统一走 SDK `netFetch`（`cache: 'no-store'` + 8s 超时）；传输超时/断网不会误判为「不支持 rev 过滤」。
- 乐观锁：`state->>rev` 条件更新；冲突时重读远端、重新合并、最多重试 3 次；仅 PostgREST 明确拒绝过滤时降级为无条件更新 + 读回校验。
- 同步内核：Realtime 订阅 + 2.5s 轮询兜底、频道异常 2s 重订阅、`visibilitychange` / `online` / `pageshow` 恢复、回声过滤与旧快照回退补推、推送串行队列、等待室参数 160ms 防抖。

### 5.2 驴桥适配层

- `net.js`：`NET_CONFIG`（`ROOM_PREFIX: 'lvqiao-'`、`MAX_PLAYERS: 6`）+ `OnlineSDK.createTransport` / `createRoomClient`；保留 `netCreateRoom` / `netJoinRoom` / `netLeaveRoom` / `netGetRoom` / `netSubscribeRoom` / `netUpdateGameState` 兼容函数；`netUpdateGameState` 保留 `BG.onlineState` 与终局 `BG.onlineEnd(result)` 埋点。
- `online.js`：`OnlineSDK.createSyncController` + 驴桥 hooks，对外继续导出 `window.LQN`：
  - `init({sessionKey:'lvqiao-online', title:'驴桥', maxPlayers:6, getState, onWaiting, onState, onClosed, onPlayerLeft, onNet})`。
  - `getState` / `mergeState`（委托 `LQG.mergeState`，房主字段以房主为准，成员以远端为准，`acts` 按座位与 `at` 保留较新动作） / `mergeWaiting`。
  - `beforeWaitingPush`：房主本地尚无 `phase` 而远端已开局时拒绝等待态覆盖，避免把对局推回等候室。
  - `checkHostDrift`：按驴桥房主字段（`phase/round/rounds/phaseName/gameNo/pending/recall/narr/storiesModern/piles/hands/scores/winners/result/deadline/departed/settings/gap`）做键顺序无关深度比较，被旧快照覆盖时由 sync 自动补推。
  - `checkOwnMismatch`：成员比较本地 `acts[seat]` 的 `at`，自己动作被远端旧快照抹掉时补推。
  - `onSeatLeft`：房主在非等候室调用 `LQG.markDeparted` 并 `sync.pushState`；成员仅提示；等待室只刷新座位。
  - `onPushApplied`：房主首次进入新对局时记录 `lvqiao-track` 并调用 `BG.onlineStart(players)`；正常结算（`phase === 'finished'`）时调用 `BG.onlineEnd(state.result)`；`onBeforeLeave` 在房主对局中离开时兜底 `BG.onlineEnd('left')`。
  - 会话恢复 `localStorage['lvqiao-online']`（`tryRestore`）；等待室设置 `PENDING_KEYS = ['turnSeconds', 'narrateMode']`，`getPending` / `normalizePending` / `makeWaitingState` 仅输出 `{ruleset:'modern', turnSeconds, narrateMode}`（旧房间缺省补 `narrateMode:'voice'`），兼容读取旧 `state.pending` / `state.settings`；`_viewSig` 包含 `narrateMode`，确保切换实时渲染到成员端。
  - `getRoomView` 输出 `{code, seat, isHost, status, hostName, seats, pending, canStart}`；`canStart` 要求房主、等待室、在座 3~6 人。
  - 房主离开由共享 `sync.leave()` 写 `finished` + `state.closed='host-left'`，失败自动退回移除 seat0 的兜底路径；成员走 `leaveRoom`；均清理本地会话/埋点并触发 `onClosed('left')`。

---

## 6. 界面与交互（`render.js` / `index.html`）

### 6.1 页面

- **首页**：驴桥徽章、标题、3~6 人标签、创建房间/加入房间按钮、规则入口；主体内容在视口内垂直居中，底部展示规则摘要与 `@imStar100` 落款；支持 `?room=XXXX` 自动打开发起加入。
- **创建/加入弹层**：昵称校验（1~12 字），加入需 4 位房间号；邀请链接复制/系统分享/手动复制回退。
- **等候室**：房间号与邀请链接、6 座位网格（含房主标记/自己标记/离席空位）、房主设置叙事模式（线上文字 / 线下语音）与行动时限、非房主只读摘要（显示当前叙事模式、时限与固定「新版 · 手动输入」）、顶部摘要条与底部说明同步更新、开始按钮（3~6 人在座可点）、离开房间；成员加入/退出只增量更新座位区、人数与按钮状态，不整页重绘。
- **对局中**：
  - HUD：新版 / 阶段与轮次、叙事模式标签、网络状态、倒计时胶囊、规则与离开按钮；房主超过 6 秒未同步时显示等待同步提示。
  - 叙事阶段：当前故事叙事列表以自动换行的小卡片展示每条叙事（玩家名称 + 打出词卡 + 续写文字；线下语音模式显示「（线下语音描述）」占位）、你的手牌（轮到自己时变为可点选卡片；线下语音模式隐藏故事输入框并提示口头描述）、等待状态。
  - 故事停顿（`gap.kind === 'nextStory'`）：展示本轮故事摘要（语音模式词卡 / 文字模式叙事行）、倒计时与「N 秒后由房主开始第 X 轮故事 / 进入回忆阶段」，期间隐藏行动区与手牌。
  - 回忆阶段：不展示故事原文（`.recall-story` 移除）、展示各家剩余未猜出的手牌数量（`.recall-hands`）、已猜出词卡及其获得来源（「X 从 Y 手中获得」/「自动收下」）、轮到提示、自己手里的牌与猜词行动区（手动输入框 + 确认按钮 + 「跳过这次猜测」）。
  - 回忆结算弹窗（`gap.kind === 'recallEnd'`）：居中弹窗展示轮次、结算原因（全部猜出 / 一整圈无人猜中 / 剩余词卡自动收下）与说明、每位玩家本轮获得的卡牌列表、倒计时及「N 秒后由房主进入下一轮回忆 / 自动进入最终结算」；`.recap-overlay` 阻止误触背景。
  - 动效与吐司：新猜中或自动收下的词卡带 `is-pop` 弹跳动画；最近动态同步新增事件时弹出吐司（猜中者、词名、来源玩家）。
  - 最近动态：只展示公开安全的事件文案（猜中事件附带「从 X 手中获得」）。
- **终局**：获胜标题（单人/多人共同/提前结束）、最终排名、房主「再来一局」（沿用座位/时限/离席）、离开房间。
- **状态页**：`not-found` / `host-left` / `closed` 提示与回首页/看规则入口。
- **规则弹窗**：新版规则摘要与数字版操作说明（3~6 人、手动输入、猜错不扣牌）。

### 6.2 交互与私密性

- 猜词行动区在两种叙事模式下都始终渲染 `<input id="guessInput">`；不再渲染候选词按钮。
- 回忆提交：输入词名后校验非空并调用 `LQG.findCardIdByWord` 映射到词卡，再调用 `LQG.guess`；放弃走二次确认后调用 `LQG.passGuess`。
- 出牌续写：线上文字模式渲染 `#storyInput` 并实时计数 240 字上限；线下语音模式不渲染输入框，点选牌后直接提交空文本；提交后显示等待房主结算。
- 所有远端状态更新通过 `applyRemote`；新 pending/新局自动清空草稿；弹层在状态切换时自动关闭。
- 计时器基于房主时钟校准（`timerOffset`），显示剩余秒数并在 ≤5 秒高亮；`data-gap-countdown` 停顿倒计时复用同一时钟校准，不依赖 `.timer-pill` 是否存在。
- 叙事/回忆停顿期间状态由 `gap` 驱动，所有客户端从同一份同步状态渲染摘要/结算弹窗与倒计时。

---

## 7. 测试与验收

### 7.1 自动测试

```bash
node lvqiao/test-core.js
node --check lvqiao/game.js
node --check lvqiao/render.js
node --check lvqiao/net.js
node --check lvqiao/online.js

# e2e 前置：node take-time/serve.js（8123 端口服务项目根）
node lvqiao/test-e2e.js
```

`test-core.js` 覆盖 17 项：

1. 卡牌库 158 张且 id/中文名唯一；
2. 昵称 / 故事 / 猜测 / 设置校验（仅新版、无候选词设置、`narrateMode` 归一）；
3. 3 人新版开局（6 手牌、9 步叙事、无经典残留字段）；
4. 4~6 人人数与每人出牌数；2 人 / 7 人 / 在座不足 3 人拒绝；
5. 3 人整局跑通（手动输入中文词解析、补牌轮转、回忆、终局与赢家）；
6. 叙事完成后停顿至少 5 秒、补满 6 张手牌、首位顺时针移交、下一故事顺序正确；
7. 线下语音叙事最后一个故事打完后也需停顿至少 5 秒才进入回忆；
8. 猜错 / 跳过不扣牌，连续一整圈失手结束故事并弃余牌，触发回忆结算停顿与原因记录；
9. 剩余未命名词卡全在轮到者手里时自动归其所有，记录自动收下来源并在停顿后继续；
10. 回忆结算停顿：展示本轮各玩家获得的卡牌与原因，5 秒后房主才进下一轮或终局；
11. 行动时限超时自动出牌与超时跳过猜测直到终局；
12. 离席跳过叙事回合、在座不足 2 人提前结束；
13. `mergeState` 房主字段 / acts / 跨局合并；
14. 线下语音叙事：空故事文本可出牌推进并进入回忆，故事文本兜底，猜词仍手动输入；
15. 回忆阶段按在座人数均分当前故事词卡，轮转顺序无重复（并校验 `wonBy` 来源）；
16. 重开保留座位、时限与叙事模式设置、`gameNo+1`、状态重置；
17. 输入校验：非当前玩家 / 错误阶段 / 空内容 / 重复词被拒绝。

`test-e2e.js`（Playwright Chromium 移动视口 + 真实 Supabase 房间）：

- 着陆页 / 规则弹层（新版、手动输入、猜错、叙事模式说明）与 320 / 390 / 480 无横向溢出；
- 创建房间、2 人时不可开局、房主改行动时限同步到成员、3 人开局；
- 3 人线上文字整局：完整叙事出牌 → 故事停顿摘要与倒计时 → 回忆阶段手动输入（无候选词按钮、无效词拦截不推进状态、猜中取牌、跳过确认）→ 回忆结算弹窗（原因与各玩家获牌）→ 停顿后继续 → 终局排名；
- 回忆阶段展示各家剩余手牌数量（3 行且计数 > 0）；首次猜中后校验房主状态 `recall.wonBy` 的 seat/holder、已猜出词卡来源文案与吐司提示；
- 对局中成员刷新恢复座位与状态、房主再来一局、成员离席标记 `departed`、房主离开解散（成员状态页）；
- 等待室成员加入 / 退出仅局部更新座位区与人数/按钮状态，不整页替换 DOM（保留页面节点与滚动位置）；
- 等待室房主切换线上文字 / 线下语音并同步成员（摘要条、只读设置、底部说明、按钮选中态）；
- 对局中打出词卡后的两次更新（本地「词卡已打出」等待态、房主同步下一行动）仅局部更新变化区域，保留对局页与各区块容器节点；
- 线下语音局：无 `#storyInput`、选牌即打并推进状态、最后一个故事打完后出现故事停顿卡片与倒计时、叙事线空文本与「（线下语音描述）」兜底、进入回忆后仍为手动输入猜词并命中；
- 验收要求 `pageerror=0`、`console.error=0`、无 HTTP >= 400。

### 7.2 验收标准

- 3~6 人均可创建房间并在等候室看到 6 席位上限；2 人无法开局。
- 等候室可切换叙事模式（线上文字 / 线下语音）与行动时限，成员实时看到；规则固定显示新版与手动输入，无规则版本切换和候选池开关。
- 叙事阶段可依次出牌、补牌、轮转首位；每名玩家手牌 6 张且同轮故事内不重复出牌；线下语音模式无需故事文本即可出牌。
- 回忆阶段在两种叙事模式下都可手动输入有效词命中取牌；无效词或非故事词按猜错处理且不扣牌；输入为空时提交被拒。
- 每轮故事最后一人出牌后（含线下语音模式）停顿至少 5 秒，再由房主开始下一轮故事或进入回忆。
- 回忆阶段展示各家剩余手牌数量；猜中词卡标明获得来源并触发动效与吐司提示。
- 每轮回忆结算弹出获牌与原因弹窗，停顿至少 5 秒后由房主进入下一轮回忆或最终结算。
- 连续一圈失手会结束故事且不扣牌；剩余牌全在轮到者手中时自动归属并结束该故事。
- 计时器到点后房主自动出牌/记失手；断线重连可恢复房间与当前状态。
- 房主离开时成员进入提示页；普通玩家离开后其回合自动跳过。

---

## 8. 关键决策与已知限制

- **仅保留新版**：经典版（6 回合、4 色格、阻挡牌）与首版（7 回合、思考泡）已移出现役代码，备份见 §2.2。
- **统一手动输入**：点选候选词、`seen` 候选池与 `guessPool` 设置已移除，备份见 §2.2；因此回忆难度更贴近实体游戏。
- **人数范围 3~6**：引擎、渲染、联机层（`net.js` / `online.js` / `index.html`）、根目录入口与房间配置全部同步为 3~6，满 6 席锁定。
- **人数不足**：开局/重开要求至少 3 个在座；对局中只剩 1 人在座时提前结束为 `giveup`。2 人仍可继续直到结束。
- **叙事模式**：线下语音模式只改变叙事阶段的输入方式与校验（隐藏输入框、允许空文本），不改变故事推进、补牌、回忆猜词与计分；由于系统无法采集或校验口头故事，线下语音完全依赖玩家自觉，默认即为线下语音，仍可显式切换为线上文字。
- **信任模式**：完整状态经房间广播，理论上可被技术玩家查看隐藏信息；本站沿用平台既有信任模式，不额外部署权威服务端。
- **操作时长**：故事最多 240 字、猜词 40 字，均按 Unicode 码点计数。
