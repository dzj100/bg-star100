# 冒牌艺术家闯纽约OL（A Fake Artist Goes to New York）— 合作绘画推理联机版 规格说明

3~10 人在线合作绘画推理桌游，接入本站 Supabase 房间体系。
玩家每轮轮流在同一张画纸上落笔，其中混入一名不知道题目的「伪画家」；两圈作画后讨论投票，被抓到的伪画家还有一次猜题翻盘机会。

- 项目目录：`fake-artist/`
- 房间前缀：`fa-`（用户可见 4 位房间号），3~10 人
- 命名空间：`window.FAGame`（规则引擎 `game.js`）/ `window.FA_WORDS`（词库 `words.js`）/ `window.FACanvas`（画布 `canvas.js`）/ `window.FAR`（界面 `render.js`）/ `window.FAN`（联机 `online.js`）
- 参考实现：`https://dbd-boardgame-8qky.onrender.com/?game=fa`（Socket.IO + 服务端权威 + WebRTC 语音的线上改编版）
- 参考桌游：《A Fake Artist Goes to New York》，无「主持人/出题人」的线上自动主持改编：全员（含伪画家）参与作画与投票，主题由房主在每局开始前直接选择
- 状态：已实现（`game.js` / `canvas.js` / `render.js` / `online.js` / `net.js` / `words.js` + `test-core.js` + `test-e2e.js`；规则单测 395 项通过，真实 Supabase 三端/四端 e2e 通过）

---

## 1. 范围与关键决策

### 1.1 复用参考实现的机制

- 对局阶段：`DRAW（共同创作）→ DISCUSS（讨论时间）→ VOTE（找出伪画家）→ OBSERVE（最后一次观察）→ GUESS（猜出这幅画）→ RESULT（本局结束）`。
- 每人每圈画一笔，共 **2 圈**；按座位顺序依次进行，全员（含伪画家）都画。
- 只有一名伪画家；每局开始前由房主直接选定本局主题（6 个主题之一），再从该主题词库随机抽题并随机指定伪画家；伪画家被抓后自由输入一个词来猜题（最多 12 个字，仅可提交一次），猜中翻盘。
- 自由讨论由玩家线下语音/面对面完成，系统不采集、不记录、不校验讨论内容。
- 界面文案、阶段标题、结算判定与参考实现保持一致（见 §2.4、§2.5）。

### 1.2 与参考实现的主要差异

| 项目 | 参考实现 | 本平台实现 | 原因 |
| --- | --- | --- | --- |
| 实时通信 | Socket.IO + 服务端权威 | Supabase Realtime（`rooms` 表 + rev 乐观锁）+ 房主权威推进 | 复用本站 `shared/online`，不新部署服务端 |
| 主题决定 | 全员主题投票（含随机项），最高票决定 | **取消主题投票阶段；每局开始前由房主在等候室直接选择 6 个主题之一** | 需求明确由房主直接决定 |
| 语音 | WebRTC 语音房间 + TURN | **不做任何语音/聊天** | 需求明确去掉语音；讨论走站外语音或线下 |
| 画布同步 | 笔画分块流式上传，其他人实时看到落笔过程 | **仅在当前玩家点击「提交本笔」时上传最终笔画**；他人只看到已提交结果 | 需求明确简化：不记录过程、不直播笔迹 |
| 当前回合绘画 | 抬笔即提交 | 本地草稿，可「清空重画」后手动「提交本笔」；「跳过本回合」不产生笔画 | 需求明确允许清空重画 |
| 限时 | 各阶段有 deadline 倒计时 | **本期不做自动倒计时/超时托管**；讨论由房主推进，其余阶段全员行动后自动推进 | 无服务端时钟；避免一笔未画完被截断或超时提交草稿 |
| 隐私 | 服务端按玩家裁剪视图 | 状态整行共享，仅 UI 隔离隐藏信息（信任模式，同站内其他联机游戏） | 沿用平台架构，不部署权威反作弊 |

### 1.3 不做（本期明确排除）

- 站内语音、文字聊天、表情、旁观席、中途加入对局（等候室可加入）、投降投票、踢人、托管、机器人、观战。
- 主题投票、随机主题选项、自定义主题与自定义词库。
- 绘画过程录制、笔画流式同步、分块/时间戳、回放、画笔路径动画、撤销历史（仅允许清空当前回合草稿重画）。
- 橡皮擦工具、自定义颜色/画笔。
- 阶段倒计时、超时自动提交/自动投票。
- 主持人（Question Master）角色；主题由房主直接选择，已覆盖出题职责。
- 排行榜持久化、房间密码、服务端权威反作弊、房主迁移（房主离开即解散房间，同站内其他联机游戏）。

---

## 2. 规则与流程

### 2.1 人数与身份

- 人数：**3~10 人**；开局要求房间内至少 3 个在座玩家。
- 身份：1 名伪画家（`fakeSeat`），其余为真画家；在房主点击开局时随机指定。
- 题目：从房主所选主题的词库中随机抽取；开局时与伪画家、初始玩家一并确定。
- 伪画家同样参与两圈作画和投票（可投票给他人，也可被投票），但不知道题目。
- 座位顺序：按 `seatIndex` 升序组成 `order`；颜色按 `order` 中位置分配（每座位固定一种颜色）。开局时从在座玩家中随机抽取 `startSeat` 作为初始玩家，仅轮转起点变化，`order`、座位顺序与颜色均不变。
- 主题在整局公开显示。

### 2.2 阶段流转

| 阶段 | 进入条件 | 可行动者 / 动作 | 推进条件（房主落盘） |
| --- | --- | --- | --- |
| 等候室 `waiting` | 建房 / 结算后「再来一局」/ 房主结束本局 | 房主选择本局主题（6 选 1）、「开始游戏」；成员加入/离开 | 房主点击「开始游戏」且 ≥3 人在座 → 抽题、定伪画家、随机初始玩家 → `draw` |
| 共同创作 `draw` | 房主开局 | 轮到的玩家在本地草稿画 **1 笔**，可清空重画后提交；或「跳过本回合」 | 共 `2 × order.length` 回合（`turn` 从 0 到 `2N-1`）；全部完成（含跳过/离席）→ `discuss` |
| 讨论时间 `discuss` | 全部画完 | 无系统动作；玩家线下讨论 | 房主点击「开始投票 →」→ `vote` |
| 投票 `vote` | 房主结束讨论 | 所有在座玩家各投 1 名其他在座玩家，不可投自己，一次提交不可改 | 所有在座玩家已投（或离席后剩余在座玩家已投）→ 计票并结算 |
| 最后一次观察 `observe` | 计票后唯一最高票且该玩家是伪画家 | 仅伪画家可点「我想好了 · 开始猜题 →」；其他人等待 | 伪画家点击 → `guess` |
| 猜出这幅画 `guess` | 伪画家开始猜题 | 仅伪画家输入一个词来猜题目（最多 12 个字），一次提交不可改 | 伪画家提交 → 归一化后与题目比对判定胜负 → `result` |
| 本局结束 `result` | 投票未抓到伪画家，或伪画家完成猜题 | 房主「再来一局 →」（回到等候室）；所有人可「看看画作」 | 房主点击「再来一局 →」→ 回到 `waiting`（保留在座玩家，默认沿用本局主题，可重选） |

补充流转：

- 投票计票若**未抓到伪画家**（最高票平票，或唯一最高票是某个真画家），直接进入 `result`，伪画家获胜，跳过 `observe` / `guess`。
- 只有伪画家被抓到才进入 `observe → guess`。
- 房主可在任何对局阶段点击「结束本局」（二次确认）：放弃本局，回到等候室（`waiting`），不产生胜负。
- 每局（含 `result`）期间房间 `status = 'playing'`，禁止新玩家加入；回到等候室后 `status = 'waiting'`，可再加入。
- 每局开始前都在等候室由房主选择主题并点击「开始游戏」；结算页的「再来一局」只是回到等候室，不直接开始下一局。

### 2.3 主题决定、开局与共同创作

**主题决定与开局**

- 等候室中仅房主可操作主题选择器：从 6 个固定主题（`animal` 动物 / `food` 食物 / `object` 日常物品 / `place` 地点 / `activity` 运动娱乐 / `role` 职业角色）中选 1 个具体主题；**没有「随机」选项**。
- 默认选中 `animal`（或沿用上一局主题）；房主每次修改通过等待态 `pending.category` 实时同步给成员（约 160ms 防抖），成员只读展示「本局主题：XX」。
- 房主点击「开始游戏」时（要求 ≥3 人在座）：
  - 以 `pending.category` 作为本局 `category`；
  - 从该主题词库随机抽 `word`；
  - 从当前在座玩家中随机抽 `fakeSeat`；
  - 从当前在座玩家中随机抽 `startSeat` 作为初始玩家（`order` 仍升序，座位、颜色与玩家条顺序不变）；
  - 初始化 `turn = 0`、`strokes = []` 等，房间 `status = 'playing'`，**直接进入 `draw`**（无主题投票阶段）；
  - 开局后各端显示吐司「由 XXX 第一个绘画」（同一局去重，仅提示一次）。
- 主题在整局公开；题目仅真画家可通过题牌秘密查看。

**共同创作（DRAW）**

- `rounds = 2`；`turn` 为从 0 开始的全局回合序号，最多 `2N - 1`；当前作画座位 `seatAtTurn(state, turn)`：先手为 `startSeat`，按 `order` 循环（即 `order[(order.indexOf(startSeat) + turn) % N]`；旧状态缺失/非法 `startSeat` 回退 `order[0]`）；圈数 `Math.floor(turn / N) + 1`（1 或 2），圈内笔序 `(turn % N) + 1 / N` 保持不变。
- 轮到某玩家时：
  - 仅该玩家可在画布上绘制**一笔**（单次按下→抬笔的一条连续笔画）；绘制只发生在本地，不写入共享状态、不发给任何人。
  - 抬笔后可「清空」草稿后重画（可反复）；存在草稿时不能开始第二笔，必须清空或直接提交。
  - 点「提交本笔」：校验并写入共享状态 `strokes`，`turn + 1`。
  - 点「跳过本回合」：不产生笔画，`turn + 1`。
  - 提交/跳过请求提交后锁定操作区，等待房主落盘并切到下一回合。
- 其他人看到的始终是已提交的 `strokes` 画面，加上提示「正在观看 XX 作画」；**看不到任何草稿或实时笔迹**。
- 当前作画者离席：房主立即跳过其回合；`turn` 照常 +1 并记录该回合无笔画。下一回合继续按随机先手起的轮转顺序推进。
- 所有 `turn` 消耗完（实际笔画数 ≤ `2N`，跳过/离席回合无笔画）→ `discuss`。

**讨论（DISCUSS）**

- 全员查看最终画作并在线下/外部语音讨论；系统无输入框、无计时。
- 仅房主可点「开始投票 →」。

**投票（VOTE）**

- 每名在座玩家选择 1 名**其他**在座玩家（不能投自己，不能投已离席者），确认后不可更改。
- 未全部投完前，UI 仅显示「已投 · 等待其他画家（已投 k / N）」，不展示他人投给谁；计票完成后在结算中公开全部投票明细。
- 计票（在全部在座玩家完成投票，或离席后剩余在座玩家全部完成时由房主执行）：
  - 只统计在座投票人投给在座被投人的票；离席者的票作废（若其已投），投给离席者的票也作废。
  - 统计每名在座玩家得票；取最高票。
  - 最高票为 0 或最高票并列 → **无人被抓** → 伪画家胜 → `result`（`endReason: 'tie'`）。
  - 唯一最高票玩家不是伪画家 → **抓错人** → 伪画家胜 → `result`（`endReason: 'not-caught'`）。
  - 唯一最高票玩家是伪画家 → **抓到伪画家** → `observe`。
- 投票期间有玩家离席：删除其投票与待处理动作；如剩余在座玩家均已完成投票则立即计票；否则继续等待。

**最后一次观察（OBSERVE）**

- 仅伪画家可点「我想好了 · 开始猜题 →」；其他人显示等待提示。
- 不再生成候选词；伪画家在 `observe` 可观察画作；点击后进入 `guess`。

**猜题（GUESS）**

- 仅伪画家可见输入框与「提交」按钮，自由输入一个词来猜题目；一次提交不可改。
- 答案归一化：去首尾空白、合并内部连续空白；去空白后为空或长度超过 12 个字（`MAX_GUESS_LENGTH`）视为无效并拒绝（不推进，可重新输入）。
- 猜中（归一化后的 `guess === word`）→ 伪画家胜（`endReason: 'caught-guessed'`）。
- 猜错（任意其他非空词）→ 真画家胜（`endReason: 'caught-wrong'`）。
- 进入 `result`，立即公开伪画家人选、题目、猜测与投票明细。

### 2.4 结算、文案与胜负

- 获胜方：`winner = 'fake'`（伪画家胜利 / `FAKE ARTIST WINS`）或 `winner = 'artists'`（真画家胜利 / `REAL ARTISTS WIN`）。
- 结算结论（`endReason` → 文案）：

| `endReason` | 胜负 | 文案 |
| --- | --- | --- |
| `'tie'` | fake | 最高票打平，无人被投出。伪画家没有被大家识破，成功蒙混过关。 |
| `'not-caught'` | fake | 大家投出了 {最高票玩家}，但伪画家另有其人。伪画家没有被大家识破，成功蒙混过关。 |
| `'caught-guessed'` | fake | 被抓到了，却猜中了题目「{word}」，完美翻盘！ |
| `'caught-wrong'` | artists | 被识破，还猜错了题目（猜的是「{guess}」）。 |
| `'fake-left'` | artists | 伪画家中途离席，真画家直接获胜。 |

- `result` 界面必须展示：
  - 胜利横幅与英文副标；
  - 「伪画家是 {name}」（头像/色点 + 昵称）；
  - 本局题目与主题；猜题结果（`guess`，猜对/猜错）；若未进入猜题则标明「未进入猜题」；
  - 投票统计：每名在座玩家得票数、横条、得票者名单、最高票标记；平票/抓错提示；
  - 完整画作（可点「看看画作」关闭结算层查看，再点返回结算）；
  - 房主操作：「再来一局 →」（回到等候室，保留当前在座玩家，主题选择器默认沿用本局主题，可重新选择后再次开局）；非房主显示「等房主选好主题开始下一局」。
- 再来一局：回到 `waiting`（`status = 'waiting'`），保留当前在座玩家（已离席者已不在房间座位中）；在座不足 3 人时不能开局，可等待新玩家加入后由房主选择主题开始。

### 2.5 阶段界面文案（对齐参考实现）

| 阶段 | 阶段标签 | 主提示 / 副标题 |
| --- | --- | --- |
| `waiting` | 等候室 | 房主选择本局主题；≥3 人在座可「开始游戏」 |
| `draw` 轮到本人 | 共同创作 | 轮到你了 · 一笔完成创作，确认后提交；副标题「轮到你了！请用一笔完成创作。」 |
| `draw` 轮到他人 | 共同创作 | 正在观看 {name} 作画；副标题「你们之中有一个不知道题目的伪画家。」 |
| `discuss` | 讨论时间 | 谁在假装知道？副标题「仔细看看每一笔，谁在假装知道？」 |
| `vote` | 找出伪画家 | 投票 · 找出伪画家；副标题「谁的画笔露出了破绽？」 |
| `observe`（伪画家） | 最后一次观察 | 你被抓到了 · 还有翻盘机会：猜中题目；副标题「最后一次机会，记住这幅画。」 |
| `observe`（真画家） | 最后一次观察 | 抓到了！· 伪画家还能猜题翻盘 |
| `guess` | 猜出这幅画 | 卧底的最后翻盘机会（界面统一称「伪画家」）；问题「这幅画的题目是什么？」；提示「只能选一次 · 相信你的直觉」 |
| `result` | 本局结束 | 伪画家，成功蒙混过关！/ 真画家，识破了伪装！ |

其他固定文案：

- 题牌：标题「本局题目」；真画家默认显示 `?` +「点此秘密查看」，点开后显示 `word` +「再点隐藏」；伪画家显示 `?` +「你是伪画家」，下方额外提示「看不到本轮绘画主题」；主题始终公开显示；`result` 阶段直接公开。参考文案中的「卧底」在本作统一改为「伪画家」。
- 作画回合：「第 {round} / 2 圈」；作画者按钮「清空」「提交本笔」「跳过本回合」；圈内笔序 `第 {k} / {N} 笔`。
- 投票限制提示：「只能选一次」；确认按钮「确认投票」。
- 观察阶段伪画家按钮：「我想好了 · 开始猜题 →」。
- 房主讨论推进按钮：「开始投票 →」。
- 房主结束：「结束本局」（二次确认）。
- 等候室主题选择：标题「本局主题」，6 个主题按钮（动物 / 食物 / 日常物品 / 地点 / 运动娱乐 / 职业角色）；成员只读展示「本局主题：XX」。
- 结算按钮：「看看画作」「返回结算」「再来一局 →」「等房主选好主题开始下一局」。

### 2.6 离席、房主离开与异常处理

- **玩家离席**：房间 `seats` 中移除该座位后，房主调用 `FAGame.markDeparted(state, seat)` 并推状态：
  - `departed` 追加该座位；删除其 `acts` 与已投票记录；`votes` 中投给该座位的票保留但计票时作废。
  - `vote`：若剩余在座玩家全部已行动，立即结算推进。
  - `draw`：若当前作画座位正是离席者，立即跳过该回合；若已全部完成则进入 `discuss`。
  - `observe` / `guess`：若离席者是伪画家，立即判真画家胜（`endReason: 'fake-left'`）进入 `result`。
  - 任意阶段：离席导致在座人数 < 2 时（仅剩伪画家或仅剩 1 人），无法继续，房主将房间置回等候室（不产生胜负）；在座恰为 2 人（伪画家 + 1 真画家）时可继续，计票平票则伪画家胜。
- **临时断网/切后台**：平台不检测在线状态，座位保留，游戏等待该玩家返回；房主可「结束本局」回到等候室（不做超时托管）。
- **房主离开**：沿用共享 `sync.leave()`，房间标记 `finished` + `state.closed = 'host-left'`；成员进入「房主已离开」状态页。
- **重复/过期动作**：非当前阶段、非当前作画座位、非本座位、重复 `id`、已计票后的动作一律拒绝并丢弃；同一座位只保留最新一笔待处理动作。
- **页面刷新/重连**：通过 `localStorage['fa-online']` 恢复会话并重新拉取房间状态；已提交的 `strokes` 与全部阶段状态从 `state` 恢复。**未提交的本地草稿仅存内存，刷新后丢失**，若仍轮到自己可重新绘制。

---

## 3. 状态模型（`game.js`）

`game.js` 为纯规则引擎 `window.FAGame`，不依赖 DOM、网络、存储；所有随机通过注入 `rng`（默认 `Math.random`），时间/ID 通过参数注入，便于测试。`words.js` 词库由调用方传入引擎（浏览器中为 `window.FA_WORDS`）。

### 3.1 共享状态结构

状态整体写入 `rooms.state`，由 `shared/online` 附加 `rev` / `_ts` / `_pushId`。业务字段：

```js
{
  schema: 1,
  gameNo: 1,                         // 递增局号（每开一局 +1）
  phase: 'draw' | 'discuss' | 'vote' | 'observe' | 'guess' | 'result' | 'waiting',
  order: [0, 1, 2],                  // 本局参与座位，按 seatIndex 升序
  names: { "0": "房主", "1": "玩家B" }, // 本局座位昵称快照
  departed: [],                      // 本局已离席座位
  rounds: 2,

  category: 'animal',                // 本局主题 id（房主开局前选定，整局公开）
  word: '长颈鹿',                    // 本局题目（开局时从 category 词库随机抽取）
  fakeSeat: 1,                       // 伪画家座位（开局时从 order 随机抽取）
  startSeat: 2,                      // 初始玩家座位（开局时从 order 随机抽取；order/座位/颜色不变）

  turn: 0,                           // draw 阶段的全局回合序号 0 .. 2N-1
  strokes: [                         // 仅已提交的最终笔画（不含草稿/过程）
    {
      id: "s1-0",
      seat: 0,
      turn: 0,
      color: "#ed5368",
      width: 8,
      points: [[120, 210], [130, 220], [148, 226]]
    }
  ],

  votes: {},                         // { voterSeat: targetSeat }；完成后公开
  voteResult: null,                  // { counts:{seat:n}, topSeats:[seat], topSeat:seat|null, fakeCaught:bool }
  guess: null,                       // 伪画家输入的猜测（归一化后；或 null）
  guessCorrect: null,                // boolean | null
  winner: null,                      // 'fake' | 'artists'
  endReason: null,                   // 'tie' | 'not-caught' | 'caught-guessed' | 'caught-wrong' | 'fake-left'

  acts: {                            // 成员待房主处理的请求，按座位存最新一条
    "1": { id: "1-1730000000000-1", seat: 1, type: "vote", payload: { target: 2 }, at: 1730000000000 }
  },
  closed: null                       // 仅供共享层关闭标记，见 shared/online
}
```

等待态（`phase: 'waiting'`）结构：

```js
{
  schema: 1,
  phase: 'waiting',
  gameNo: 1,                         // 已完成的局号（新开局 gameNo + 1）
  pending: { category: 'animal' }    // 房主选择的本局主题，等待室期间实时同步
}
```

等候室座位、昵称与房主仍由房间行 `seats` / `host_name` 提供；`pending.category` 由房主维护，成员只读。

### 3.2 派生信息（不落库，引擎函数计算）

- `startOffset(state)`：`order.indexOf(startSeat)`；非法/缺失回退 `0`。
- `seatAtTurn(state, turn)`：`order[((startOffset + turn) % N + N) % N]`；`order` 为空返回 `null`。
- `currentSeat(state)`：`phase === 'draw'` 时 `seatAtTurn(state, turn)`，否则 `null`。
- `roundInfo(state)`：`{ round: floor(turn/N)+1, inRound: turn%N+1, totalRounds: 2, totalTurns: 2N, totalStrokes }`。
- `activeSeats(state)`：`order` 去掉 `departed`。
- `eligibleVoters(state)`：`activeSeats(state)`。
- `myRole(state, seat)`：`fakeSeat === seat ? 'fake' : 'artist'`（仅 UI 判断可见性用；不落库）。
- `roundTurnOrder(state)`：从 `turn` 起按随机先手轮转顺序（`seatAtTurn`）循环到 `2N-1`，跳过 `departed` 的回合（当前作画者若已离席由房主推进跳过）。
- 判定辅助：`isMyDrawTurn`、`hasActed`、`canStartVote`、`canPickCategory`（房主、`waiting`）。
- `normalizePending(pending)`：校验并补齐 `{ category }`，非法值回退默认 `animal`。

### 3.3 待处理动作 `acts` 与房主权威

- **成员**不直接改写阶段/笔画/票等房主字段，只把意图写入 `acts[seat]`（同一座位只保留最新一条，提交后 UI 进入等待态并锁定操作）：
  - `stroke`：`{ id, seat, type:'stroke', payload:{ stroke }, at }`，其中 `stroke` 已含最终校验后的点列/颜色/线宽，`id` 建议以 `s{gameNo}-{turn}` 保证单回合幂等；
  - `skip`：`{ id, seat, type:'skip', payload:{}, at }`；
  - `vote`：`{ id, seat, type:'vote', payload:{ target }, at }`；
  - `startVote`：`{ id, seat, type:'startVote', payload:{}, at }`（仅房主座位在 `discuss` 阶段有效）；
  - `beginGuess`：`{ id, seat, type:'beginGuess', payload:{}, at }`；
  - `guess`：`{ id, seat, type:'guess', payload:{ answer }, at }`。
- **房主**收到状态变化后在自己的 `hostTick` 中逐个应用 `acts`（仅处理一次、应用后删除该 `acts[seat]`），校验座位/阶段/内容后调用引擎推进并 `sync.pushState`；房主自己的操作（选主题、开始游戏、开始投票、结束本局、再来一局，以及自己回合的作画/投票/猜题）直接由引擎处理并推送，不写 `acts`。
- `acts` 只是传输意图，不是规则真相；引擎暴露 `applyAct(state, act, ctx)` 供房主统一处理并返回 `{ state, accepted, reason }`。任何非法/过期/重复动作返回 `accepted:false`，房主仅清除该 act、不推进状态。
- 成员写入 `acts` 时若已有未处理动作，不允许再提交第二份；远端状态已推进到下一回合/下一阶段后，本地旧动作视为过期丢弃。

### 3.4 合并规则与防回退

- `FAGame.mergeState(local, remote, { isHost, seat })`：
  - `gameNo` 大者为准；同局内房主视图以房主字段（`phase/order/names/departed/category/word/fakeSeat/startSeat/turn/strokes/votes/voteResult/guess/guessCorrect/winner/endReason`）为准。
  - 房主合并：保留本地房主字段，合并远端 `acts`（按座位取 `at` 较新者；同 `at` 取 `id` 字典序较大者，保证确定）与 `departed` 并集，再执行本地待处理动作。
  - 成员合并：采用远端房主字段；只保留仍与远端状态相关的 `acts`（已过期/其他座位旧动作直接丢弃，避免回推后被房主误应用）；本地尚未被远端确认的 `acts[seat]` 保留供 `checkOwnMismatch` 补推，直到远端出现相同 `id` 或状态推进使其过期。
  - 等候室（`phase === 'waiting'`）：`pending` 以房主为准，成员以远端为准；房主本地修改 `pending.category` 防抖推送，成员只读展示；`beforeWaitingPush` 保护——房主本地仍为 `waiting` 而远端已开局时拒绝推送等待态，避免把对局覆盖回等候室。
- `online.js` 的 `checkHostDrift` 按上述房主字段（含等待态 `pending.category`）做键顺序无关深度比较；`checkOwnMismatch` 比较成员自己 `acts[seat].at/id`；被旧快照覆盖时由 `shared/online/sync.js` 自动补推。
- 推送成功回调 `onPushApplied` 会把同步层合并后的状态回灌渲染层：房主发现推送里带回远端待处理 `acts` 时立即触发 `hostPump`，避免只写回不处理；成员的补推若合并到了更新的远端状态（如新一局）也立即应用，避免本地停留在旧局。
- `gameNo` 不同（新一局）时丢弃旧局 `acts`，草稿、局部 UI 状态清空。

### 3.5 画布数据校验与上限

逻辑画布固定为正方形 1:1：`W = 1024, H = 1024`（点坐标 `x ∈ [0,1024]`、`y ∈ [0,1024]`，均为四舍五入后的整数）。

- 颜色盘（按 `order` 位置固定分配，校验必须属于该色盘）：
  `['#242333', '#ed5368', '#e6a52d', '#25a78c', '#4576dc', '#a658c7', '#ce6f30', '#45a9bf', '#d6408f', '#6f9a2a']`
- 线宽档位：`[4, 8, 16, 28]`，默认 `8`；本局内可随时切换（仅影响当前草稿，不改变历史笔画）。
- 单笔限制：`points.length ∈ [2, 400]`；坐标有限数并 clamp 到画布范围后取整；去除连续重复点后不足 2 点视为无效。
- 全局限制：`strokes.length ≤ 2N ≤ 20`；全画布总点数 `≤ 12000`（正常远低于此值：20 笔 × ≤300 点）。
- 客户端在提交前对原始指针采样做抽稀（移动距离阈值 + 上限 300 点），保证状态行体积小；引擎仍按上述上限做最终校验，非法笔画拒绝（不推进回合）。
- 参考实现中的分块 `chunks`、点数时间戳 `t`、`seq`、分片 revision 等流式字段**全部不需要**。

### 3.6 引擎 API（约定）

```js
FAGame = {
  normalizePending(pending),                      // → { category }
  createWaitingState({ gameNo, category }),       // 等候态（默认主题 animal 或沿用上一局）
  createGame({ seatNames, seats, gameNo, category, bank, rng }), // 3~10 人开局，校验主题 → 直接 draw 状态
  createStroke({ seat, turn, color, width, points }),            // 构造并校验笔画
  validateStroke(stroke, state) → { ok, error?, stroke? },
  applyAct(state, act, { bank, rng, now }) → { state, accepted, reason? },
  markDeparted(state, seat, { bank, rng }) → state,
  hostAdvance(state, { bank, rng, now }) → state, // 推进因离席/全员完成而应进入的下一阶段
  normalizeGuessAnswer(raw) → string,             // 归一化猜题输入；空或超过 MAX_GUESS_LENGTH(12) 返回 ''
  toWaiting(state, { category }),                 // 结算/结束本局 → 等候态（保留 gameNo，设置默认 pending）
  mergeState(local, remote, { isHost, seat }),
  startOffset, seatAtTurn, currentSeat, activeSeats, roundInfo, myRole,
  verdictText(state, bank?),                      // 文案辅助
  canStart(seats),
}
```

`applyAct` 接受的 `type` 与阶段严格对应；属于以下情形会被引擎内部结算：`vote` 最后一个有效投票、猜题提交（`guess` 的答案归一化后判定）。房主 `hostAdvance` 在每次合并远端状态/离席后调用，处理「已满足推进条件但尚未推进」的状态（幂等）。

---

## 4. 画布与绘画同步（核心）

### 4.1 坐标与渲染

- 纸张正方形 1:1（`aspect-ratio: 1 / 1`），CSS 宽度自适应容器（桌面画纸最大 560px 居中；竖屏手机宽高相等，更利于触屏作画）。逻辑坐标统一 `1024 × 1024`，**x、y 等比映射**，避免非等比变换导致笔触变形。
- 双层画布（同一位置叠放）：
  - **底图 canvas**：渲染共享状态中的 `strokes`（已提交结果）。所有玩家可见；`strokes` 引用或 `rev` 变化时重绘。重连/刷新/中途观察结果都只依赖这一层。
  - **草稿 canvas**：仅当前玩家本人本地绘制草稿，绝不写入状态、不发网络请求、不渲染到他人页面；清空/提交后清空。
- 高 DPI：按 `devicePixelRatio`（上限 2）设置 backing store，`ResizeObserver` 触发重算并重绘；所有笔画用统一的平滑路径（相邻点中点二次贝塞尔或 `lineJoin/lineCap='round'` 折线）按最终结果绘制，不做逐笔动画。
- 指针采样：`pointerdown`（仅当 `canDraw`）捕获指针 → `pointermove` 累积点（距离阈值约 2 逻辑像素）→ `pointerup/pointercancel` 结束草稿；触摸滚动按状态动态切换 `touch-action`：仅「轮到我且未落笔 / 正在落笔」时为 `none` 防止画布滚动，非我回合或草稿完成后为 `pan-y`，允许从画布区域上下滑动页面；支持鼠标、触屏、触控笔。桌面上仅主键绘制。
- 渲染校验：读取 `state.strokes` 时仍按颜色/线宽白名单与坐标范围绘制，防止异常状态破坏画布。

### 4.2 本地草稿状态机（仅当前玩家）

```
idle ──pointerdown/move/up──▶ drafted（已有 1 笔，不可再起笔）
drafted ──点击「清空」──▶ idle（可重画）
drafted ──点击「提交本笔」──▶ pending（上传 stroke 意图，锁定画布/按钮）
pending ──房主落盘且 turn 前进 / 回合切换──▶ idle（草稿清除，底图出现该笔）
pending ──推送失败/动作被拒──▶ drafted（保留草稿可重试或清空；toast 提示）
任意 ──当前回合结束/离席/离开/切局──▶ idle（丢弃草稿）
```

- 存在草稿时再次按下画布不产生新笔画（必须先「清空」），严格保证「每回合 1 笔」。
- 草稿不持久化（不写 localStorage、不入状态）；刷新/断线期间的草稿丢弃。
- 提交前本地显示草稿，底图仍只显示此前已提交的笔画；提交成功后由底图渲染该笔，草稿层清空，不出现重影/闪烁。
- 「跳过本回合」与提交一样锁定等待房主确认；跳过后该回合无笔画。

### 4.3 提交流程与并发安全

1. 当前玩家本地完成草稿 → 抽稀 → 构造 `stroke`（`id = s{gameNo}-{turn}`、`seat`、`color`、`width`、`points`）→ 写 `state.acts[seat] = { type:'stroke', payload:{ stroke }, ... }`，乐观更新本地等待态并向 Supabase 推状态（rev 乐观锁，冲突自动重试）。
2. 房主收到（Realtime 或 2.5s 轮询兜底）→ `FAGame.applyAct` 校验（当前阶段、作画座位、笔画合法性、回合/ID 不重复、全局上限）→ 追加到 `strokes`、`turn + 1`、清除 act、必要时进入 `discuss` → 推新状态。
3. 其他玩家收到新状态 → 底图重绘，显示新提交的笔画、下一回合/阶段提示；全程看不到绘制过程。
4. 幂等与冲突：
   - 仅当前座位在当前回合的 `stroke`/`skip` 被接受；同回合重复提交（同 `id` 或 `turn` 已前进）被丢弃；
   - 房主对该回合已落盘后，迟到/重复动作不会重复加笔；
   - 两位玩家同时操作不会互相覆盖：房间状态 rev 乐观锁 + `mergeState` 按座位合并 `acts`；房主只顺序处理，`turn` 单调递增。
5. 为何不需要流式/分片/Broadcast：一回合只有一名写者，且只有一次最终提交；一次 `strokes` 追加即可完成同步，状态体积可控，天然支持晚到/重连恢复，避免为绘画过程引入额外通道与服务端。

### 4.4 状态体积与性能

- 典型一笔 50~150 个整数点（约 0.6~1.8 KB JSON）；单局最多 20 笔，典型全画 < 20 KB，上限约 100 KB，远低于 Supabase 行限制。
- 每次提交只推一次状态；草稿绘制期间零网络请求。底图仅在 `state` 变化时重绘，草稿层仅本地逐帧重绘。
- 移动端限制 10 人局 20 笔；无实时流后轮询/Realtime 负载与站内其他联机游戏相同。

---

## 5. 联机同步与平台接入

### 5.1 复用 `shared/online`（不新增服务端）

- `transport.js`：Supabase 客户端、`no-store` 8s 超时请求、`join_room_free` / `leave_room` RPC（未部署自动回退）、房间 CRUD、`state->>rev` 乐观锁、Realtime `UPDATE/DELETE` 订阅。
- `room.js`：会话恢复、`joinGuard`、房间操作封装。
- `sync.js`：Realtime + 2.5s 轮询、推送串行队列、冲突合并重试、订阅异常重连、`visibilitychange/online/pageshow` 恢复、等待室防抖、离席/解散；忽略 `rev` 小于已应用 `rev` 的迟到房间行（避免旧 `playing/finished/waiting` 污染状态），推送成功或应用新远端状态后取消旧补推定时器（避免结算/再来一局时旧快照回写引发 rev 冲突风暴）。
- **无需部署 `server/` 的 Socket.IO 服务端**（该目录为早期探索保留，与本游戏无关）；仅对共享 `sync.js` 做了上述迟到行与补推定时器修复，其它联机内核复用 `shared/online`。

### 5.2 `net.js`

- `NET_CONFIG`：
  - `SUPABASE_URL` / `SUPABASE_ANON`：沿用站内现有配置；
  - `ROOM_PREFIX: 'fa-'`、`MAX_PLAYERS: 10`、`LOG_TAG: '[fa]'`。
- 使用 `OnlineSDK.createTransport` + `OnlineSDK.createRoomClient`；保留与站内其他游戏一致的 `netCreateRoom / netJoinRoom / netLeaveRoom / netGetRoom / netSubscribeRoom / netUpdateGameState` 兼容函数；`netUpdateGameState` 保留 `BG.onlineState` 与终局 `BG.onlineEnd(result)` 埋点。
- 房间号：`fa-` + 4 位数字；邀请链接 `fake-artist/index.html?room=XXXX`；会话 key `fa-online`；埋点 key `fa-track`。
- 房间 `status`：`waiting`（等候室，可加入，房主选主题）→ `playing`（房主开始游戏；含结算与结束本局前）→ `waiting`（结算后「再来一局」/「结束本局」回到等候室）或 `finished`（房主离开，`closed:'host-left'`）。

### 5.3 `online.js`（`OnlineSDK.createSyncController` + hooks）

对外导出 `window.FAN`，包含 `init({...})` 与 `FAGame` 相关的同步适配：

- `getState` / `mergeState`：委托 `FAGame.mergeState`；`mergeWaiting` 维护等候室座位/房主与局部刷新。
- 等待室设置：`PENDING_KEYS = ['category']`，`getPending` / `normalizePending` / `makeWaitingState` 输出 `{ schema:1, phase:'waiting', gameNo, pending:{ category } }`；房主切换主题以约 160ms 防抖推送 `pending.category`，`_viewSig` 包含 `category`，成员端实时更新只读主题摘要与底部说明；成员不可修改。
- `isWaitingPush` / `beforeWaitingPush`：房主本地等待态不覆盖远端已开局的对局（同站内其他联机游戏）。
- `statusFor` / `onNet`：网络状态胶囊与重连提示。
- `checkHostDrift`：按 §3.4 的房主字段（对局字段 + 等待态 `pending.category`）做深度比较，被旧快照覆盖时自动补推。
- `checkOwnMismatch`：成员比较自己 `acts[seat]` 的 `at/id`，自己的动作未被房主确认时补推。
- `hostTick`（房主）：状态每次更新、轮询 tick、本地动作后运行——清理/应用 `acts`、调用 `FAGame.hostAdvance` 处理离席/自动推进，然后推状态；保证幂等。无倒计时定时器。
- 房主开局：校验 `waiting`、在座 3~10 人、`pending.category` 合法 → 调用 `FAGame.createGame({ ..., category: pending.category })` → 推送新状态并将房间置为 `playing`。
- `onSeatLeft`：房主在等候室仅刷新座位；对局中调用 `FAGame.markDeparted` + `pushState`；成员仅提示。
- `onPushApplied`：房主首次进入新对局（`phase` 由 waiting 进入 draw 且 `gameNo` 更新）时记录 `fa-track` 并 `BG.onlineStart(players)`；进入 `result` 时在结算落盘后 `BG.onlineEnd(winner)`（仅一次）；结束本局回等候室记 `BG.onlineEnd('abort')`。
- `onBeforeLeave`：对局中房主/成员离开时 `BG.onlineEnd('left')`；房主离开走共享 `sync.leave()` 解散逻辑。
- `tryRestore`：从 `localStorage['fa-online']` 恢复会话；恢复后拉取最新状态。
- `getRoomView`：`{ code, seat, isHost, status, hostName, seats, pending, canStart }`；`canStart` 要求房主、`waiting`、在座 3~10 人。
- 会话与状态页：`not-found` / `host-left` / `closed` 沿用平台现有页面与文案结构。

### 5.4 平台注册点

- 根目录 `index.html`：新增图标 `ICO_FA`（调色盘/画笔）与 `GAMES` 条目：
  `{ mode:'online', name:'冒牌艺术家OL', players:'3~10人', min:3, max:10, type:'聚会绘画推理', icon:ICO_FA, url:'fake-artist/index.html', released:'2026-12-25' }`。
- 根目录 `rooms.html`：新增房间图标与 `fa-` 前缀映射：`{ key:'fa-', name:'冒牌艺术家OL', short:'伪画家', icon:'🎨', max:10, url:'fake-artist/index.html' }`。
- `README.md`：游戏列表与联机对战版列表补充「冒牌艺术家OL（3~10 人，绘画推理）」并补充 `fake-artist/` 目录结构说明。
- `about-data.js`：更新日期与更新日志（新游戏上线），按平台现有格式追加。
- `.gitignore`：追加 `fake-artist/shots/*`（E2E 截图不提交）。
- `admin.html` 本地后台映射按现有方式补充（该文件不入库）。

---

## 6. 界面与交互（`render.js` / `canvas.js` / `index.html`）

### 6.1 页面与布局

移动端优先，最大宽度约 480px（画作区域在横屏/桌面可加宽），视觉主题采用「亮紫波普画室 / 奶油画纸」：以 `#391b71` 亮紫画室底为主色，暖白画纸卡片、金黄主按钮、玫红/青绿/钴蓝点缀与贴纸边框、色点标识玩家，全界面使用纯色（无渐变），其余颜色按 `#391b71` 的亮度与饱和度协调，呼应《A Fake Artist Goes to New York》原盒的紫红 + 明黄配色，同时保证长时间观看舒适不刺眼，与站内其他游戏区分。

- **首页（着陆）**：标题「冒牌艺术家闯纽约」、`OL` 标签、3~10 人 / 2 圈 / 每回合 1 笔摘要、创建房间 / 加入房间入口、规则说明、支持 `?room=XXXX` 自动弹出加入；底部 `@imStar100` 落款。
- **规则弹窗**：身份、房主选主题、两圈作画、讨论投票、平票未抓到、抓到的伪画家猜题翻盘、单笔/清空重画/提交说明、无语音无聊天说明。
- **创建/加入弹层**：昵称 1~12 字；加入输入 4 位房间号；邀请链接复制/系统分享/手动复制。
- **等候室**：房间号与邀请链接；最多 10 个座位（房主/自己/空位标记）；房主可点选 6 个主题按钮（动物 / 食物 / 日常物品 / 地点 / 运动娱乐 / 职业角色），选中态实时同步到成员；成员只读显示「本局主题：XX」与固定说明；至少 3 人在座时房主可「开始游戏」；成员加入/退出只局部更新座位与按钮，不整页重绘；离开房间。
- **对局页**：
  - 顶部 HUD：阶段标签（共同创作 / 讨论时间 / 找出伪画家 / 最后一次观察 / 猜出这幅画 / 本局结束）、局内进度（圈数、笔序或已投人数）、网络状态、规则按钮、房主「结束本局」、离开。
  - 主区域：阶段横幅与副标题（见 §2.5）；题牌（主题 + 秘密题目/伪画家提示）；画作（1:1 画纸）；玩家条（按顺序显示昵称、固定颜色、当前作画者高亮、是否已行动；伪画家在结算前不以任何特殊样式暴露）。
  - 底部操作区按阶段切换：
    - `draw` 本人：画笔线宽选择（4/8/16/28）、清空、提交本笔（无草稿时禁用）、跳过本回合；`pending` 时全部禁用并显示「已提交，等待确认…」。
    - `draw` 他人：只读画布 + 「正在观看 {name} 作画」+ 当前回合进度。
    - `discuss`：全员显示画作与讨论提示；房主「开始投票 →」，成员「等待房主开始投票」。
    - `vote`：其他在座玩家列表（不含自己），选中后「确认投票」；已投后显示「已投 · 等待其他画家（k / N）」。
    - `observe`：伪画家「我想好了 · 开始猜题 →」，真画家等待提示；画作保持可见。
    - `guess`：仅伪画家显示单行输入框 +「提交」按钮（空/纯空白/超长时提交禁用，回车可提交，提交即定，无二次修改）；真画家等待提示。
    - `result`：结算卡片覆盖层（见 §2.4），可切换「看看画作」；房主「再来一局 →」（回等候室），非房主「等房主选好主题开始下一局」。
  - 局部更新：对局中状态更新（他人提交笔画、投票进度、阶段切换）只刷新发生变化的区域与画布，不整页替换 DOM；阶段容器、画布节点保持稳定。
- **状态页**：`not-found`、`host-left`、`closed`：提示 + 返回首页/看规则入口。

### 6.2 交互细节

- 画布仅当前作画者可绘制；他人或非 `draw` 阶段不响应指针绘制。绘制期间禁止页面滚动/缩放误触（`touch-action: none`），离开画布区域抬笔仍结束草稿。
- 清空草稿立即生效（仅清本地草稿），无需确认；提交后该回合不可撤回。
- 房主「结束本局」按站内风格二次确认；离席者回合自动跳过无需确认。
- 所有远端状态通过统一 `applyRemote` 进入渲染；切换阶段/新局自动关闭旧的弹层、清空草稿与选区。
- 题牌显隐是本机 UI 状态，不写入共享状态；切换回合/阶段不自动泄露题目；伪画家始终只看到 `?` 与身份提示。
- 结算中的投票明细与猜题只在 `result` 公开；`observe/guess` 阶段只提示「抓到了」及当前阶段信息，不提前在玩家条/弹窗渲染伪画家身份（题牌在 `result` 才公开题目）。
- 网络异常/动作被拒通过 toast 提示（沿用站内文案风格），不阻塞画布查看；推送中显示轻量等待态。
- 键盘可操作所有按钮与选项；提供 `aria-label` 与明确焦点样式；遵循 `prefers-reduced-motion`（不做多余动画）。

---

## 7. 文件结构与实现顺序

```
fake-artist/
  index.html      页面骨架、脚本加载顺序（含 ../track.js、shared/online 脚本）
  style.css       画室主题、移动端优先布局、画布/结算/弹层样式
  words.js        6 个主题词库 window.FA_WORDS（动物/食物/日常物品/地点/运动娱乐/职业角色，每类 ≥24 词，全局去重）
  game.js         纯规则引擎 window.FAGame（无 DOM/网络/存储）
  canvas.js       逻辑坐标映射、草稿绘制/抽稀/平滑、已提交笔画渲染 window.FACanvas
  render.js       页面渲染与交互 window.FAR（首页/等候室/对局/结算/规则/局部更新）
  net.js          shared/online 薄适配器（ROOM_PREFIX:'fa-'、MAX_PLAYERS:10、BG 埋点）
  online.js       联机控制器 window.FAN（OnlineSDK.createSyncController + FA hooks + hostTick）
  supabase.min.js Supabase 客户端副本（从现有游戏目录复制）
  test-core.js    Node 规则引擎单测
  test-e2e.js     Playwright 真实 Supabase 房间端到端测试
  shots/          e2e 截图（不提交）
  SPEC.md         本文件
```

加载顺序（`index.html` 底部）：

```
words.js → game.js → canvas.js → render.js →
supabase.min.js →
../shared/online/transport.js?v=20261225a → room.js → sync.js →
net.js → online.js
```

建议实现顺序：

1. `words.js` + `game.js` + `test-core.js`（先跑通完整规则与边界，纯 Node）。
2. `canvas.js`（本地草稿、抽稀、双画布；可配最小测试页手动验证）。
3. `index.html` + `style.css` + `render.js`（单人 UI 各阶段骨架、题牌、结算）。
4. `net.js` + `online.js`（接入等候室主题选择、Realtime、acts/hostTick、离席、刷新恢复、再来一局回等候室）。
5. 平台注册（根 `index.html` / `rooms.html` / `README.md` / `about-data.js` / `.gitignore`）。
6. `test-e2e.js` 真实三端联机验证 + 修复，`SPEC.md` 状态更新为已实现。

---

## 8. 测试与验收

### 8.1 自动测试

```bash
node fake-artist/test-core.js
node --check fake-artist/words.js
node --check fake-artist/game.js
node --check fake-artist/canvas.js
node --check fake-artist/render.js
node --check fake-artist/net.js
node --check fake-artist/online.js

# e2e 前置：node take-time/serve.js（8123 端口服务项目根）
node fake-artist/test-e2e.js
```

`test-core.js` 至少覆盖：

1. 词库：6 个主题、每类 ≥24 词、全局词条唯一、主题 id 列表与引擎校验一致；
2. 等候态与主题：`createWaitingState` 默认 `animal`；`normalizePending` 对合法/非法主题归一；主题只能为 6 个固定 id 之一；换主题保留 `gameNo`；
3. 开局校验：3~10 人可开局，2 人 / 11 人 / 重复座位 / 非法主题被拒；`order` 升序；`startSeat` 在 `order` 内；开局直接进入 `draw`（无主题投票阶段与相关字段）；`gameNo` 递增；
4. 题目、伪画家与初始玩家：`word` 必来自房主所选主题词库；`fakeSeat` 必在 `order` 内；`startSeat` 随 rng 随机覆盖所有座位；主题在状态中正确落库；
5. 笔画校验：非法座位/颜色/线宽/坐标/非整数/点数不足/超过 400 点/总点数超限被拒；抽稀后合法点列通过；`points` 规范化；
6. 回合推进：每位玩家 2 圈共 `2N` 回合；提交后 `strokes` 追加且 `turn+1`；跳过不产生笔画；非当前玩家被拒；重复提交同一 `turn`/`id` 幂等丢弃；第 `2N` 回合后进入 `discuss`；随机先手仅轮转起点，不改变 `order` 与座位颜色，`roundTurnOrder`/`currentSeat` 按先手循环，圈数/笔序公式不变；缺失/非法 `startSeat` 回退 `order[0]`；先手离席自动跳过；
7. 讨论与投票：非房主不能开始投票；不能投自己/重复投/投离席者；未全员投完不结算；全员投完进入计票；
8. 计票分支：平票 → fake 胜 `tie` 且直接 `result`；唯一最高票是真画家 → fake 胜 `not-caught` 且 `result`；唯一最高票是伪画家 → `observe`；
9. 猜题（自由输入）：不再生成 `options`；`normalizeGuessAnswer` 校验去首尾空白、合并内部空白、1~12 字；`observe` 仅伪画家可 `beginGuess`；`guess` 仅伪画家可提交；空/纯空白/超长/非字符串被拒且不推进；任意其他非空词作为猜错 → artists 胜 `caught-wrong`；猜中 → fake 胜 `caught-guessed`；重复猜/改猜被拒；
10. 离席：`markDeparted` 删除其动作与票；当前作画者离席自动跳过；剩余玩家投完自动计票；伪画家离席 → artists 胜 `fake-left`；在座 <2 处理；
11. 房主结束本局 / 再来一局：`toWaiting` 回 `waiting` 且不产生胜负、保留 `gameNo`、默认 `pending.category` 为原主题；`toWaiting` 输出可再次 `createGame` 开启新一局（`gameNo+1`、状态全部重置、可选择新主题）；
12. `mergeState`：房主字段以房主为准；成员待确认 `acts` 保留；`acts` 按 `at/id` 合并；跨局 `gameNo` 丢弃旧 `acts`；等待态 `pending.category` 以房主为准、防覆盖；
13. 文案：各 `endReason` 与阶段文案/标签输出与 §2.4、§2.5 一致。

`test-e2e.js`（Playwright Chromium + 真实 Supabase 房间，3 个独立上下文玩家）：

- 首页/规则弹窗/320·390·480 宽度无横向溢出；创建房间、2 人不可开局、3 人可开局。
- 等候室主题选择：房主切换主题（如 食物 → 地点），成员只读摘要实时同步；成员无法修改；房主点「开始游戏」后直接进入 `draw`（无主题投票 UI/阶段），且 `state.category` 等于房主所选主题；各端断言 `startSeat` 一致且首回合 `currentSeat === startSeat`，收到吐司「由 XXX 第一个绘画」。
- 随机先手：后续绘画/跳过按 `startSeat` 起的轮转顺序驱动（包括 4 人离席场景），验证非固定首手时回合推进与离席自动跳过仍正确。
- `draw` 关键验收（简化画布同步）：
  - 当前玩家落笔后未点提交：共享状态无该笔画；其他玩家画布与状态不出现草稿；刷新他人页面也不会出现。
  - 点「清空」后草稿消失，可重新绘制；再点「提交本笔」：其他玩家收到新状态并看到该笔画；`turn+1`，下一玩家可画。
  - 非当前玩家画布不响应绘制；「跳过本回合」不产生笔画并推进。
  - 3 人完成 2 圈（6 回合，包含 1 次跳过）后进入 `discuss`。
- `discuss` 仅房主可「开始投票 →」；`vote` 不可投自己，全员投完后：
  - 路径 A（伪画家最高票）：进入 `observe` → 伪画家「开始猜题」→ `guess` 输入一个词提交（验证空输入禁用、空白禁用、输入可提交、回车可提交、首尾空白被归一化）→ 猜中/猜错分别验证胜负与结算文案、票数条、画作查看。
  - 路径 B（平票或最高票为真画家）：直接 `result`，伪画家胜，无猜题。
- 结算 → 等候室 → 下一局：房主点「再来一局 →」后全员回到等候室（保留座位、默认沿用上一局主题），房主改选另一个主题并开始下一局，`gameNo+1` 且新局 `category` 为新主题。
- 离席：成员离开后其回合自动跳过/投票自动结算；伪画家离开立即判真画家胜；房主离开成员进入状态页。
- 刷新恢复：对局中任一非作画玩家刷新，能从 `state` 恢复阶段、画作与自己的座位；作画者刷新后未提交草稿丢失、仍轮到自己可重画。
- 等候室与对局局部更新：座位增减、主题切换与状态更新不整页替换关键 DOM 节点（保持画布节点）；无 `pageerror`、`console.error` 与 HTTP ≥400。

### 8.2 验收标准

- 3~10 人可建房/加入，2 人不可开局；满 10 席锁定；房间可在 `rooms.html` 列表与根首页进入。
- 等候室中房主可从 6 个主题中直接选择本局主题，成员实时看到且不可修改；开局后直接进入作画阶段，题目来自所选主题。
- 完整一局可走通：房主选主题开局 → 每人每圈 1 笔共 2 圈 → 房主开始投票 → 投票计票 → （抓到伪画家时）最后一次观察/猜题 → 结算；平票或抓错人直接判伪画家胜；猜中翻盘/猜错真画家胜；结算后「再来一局」回等候室由房主重新选主题开局。
- 画布严格满足简化同步：只有提交后的最终笔画进入共享状态；清空重画只在本地；其他玩家看不到草稿、绘画过程或画笔路径；提交后所有人看到相同画作；刷新/重连从状态恢复；并发/重复提交不产生重复笔画或错乱回合。
- 题牌与身份在结算前不通过界面泄露：伪画家不见题目、真画家默认隐藏题目可点开、投票明细与伪画家身份在结算时公开；离席/房主离开有明确处理；阶段推进与 `gameNo` 无回退。
- 无主题投票、无语音、无聊天、无倒计时自动托管、无服务端依赖（仅静态站点 + 现有 Supabase）。

---

## 9. 已知限制与后续可选扩展

- **信任模式**：完整状态（含 `word`、`fakeSeat`、未截止的 `votes`/`acts`）仍存于公共 `rooms.state`，技术玩家可通过开发者工具/网络请求查看隐藏信息；与站内其他 Supabase 房间游戏一致，不额外做加密或服务端裁剪。
- **主题由房主决定**：取消主题投票与随机主题；房主每次开局前在等候室从 6 个固定主题中手动选择，成员为只读视图。
- **无临时断线检测**：仅显式离席会推进跳过；掉线玩家会卡住当前回合/投票，需等待回归或房主结束本局。
- **未提交草稿不跨刷新**：刷新/切页后需重画当前回合草稿；已提交笔画不受影响。
- **无倒计时**：后续如需要，可在不改变画布模型的前提下为 `draw/vote/guess` 增加房主 `hostTick` 超时策略（如绘画超时自动跳过而非提交草稿），本期不做。
- **固定词库与画具**：题目与干扰项均来自内置 `words.js`；不支持自定义词库、自定义颜色与橡皮擦。
- **绘画能力**：每回合仅一笔连续曲线，无撤销/重做/橡皮；靠「清空重画」修正整笔。
